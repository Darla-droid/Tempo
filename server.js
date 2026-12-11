import express from 'express'
import { MongoClient } from 'mongodb'
import { randomBytes, scrypt as derive, timingSafeEqual, createHash } from 'node:crypto'
import { promisify } from 'node:util'
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const scrypt = promisify(derive)
const app = express()
const port = Number(process.env.PORT || 3001)
const cookie = { httpOnly: true, sameSite: 'strict', secure: process.env.COOKIE_SECURE === 'true' }
const digest = token => createHash('sha256').update(token).digest('hex')
const { MONGODB_URI } = process.env
const db = MONGODB_URI && new MongoClient(MONGODB_URI, { serverSelectionTimeoutMS: 4000 }).db('tempo')
const accounts = db && db.collection('accounts')
const sessions = db && db.collection('sessions')
let indexes

app.use(express.json({ limit: '32kb' }))
app.use('/api', async (req, res, next) => {
  if (!db) return res.status(503).json({ error: 'Connect MongoDB to use accounts, or try the demo.' })
  indexes ??= Promise.all([
    accounts.createIndex({ email: 1 }, { unique: true }),
    sessions.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
  ]).catch(error => { indexes = undefined; throw error })
  await indexes
  next()
})

function sessionId(req) {
  const token = req.headers.cookie?.match(/(?:^|;\s*)tempo_session=([a-f0-9]{64})(?:;|$)/)?.[1]
  return token && digest(token)
}

app.post('/api/auth/:action', async (req, res) => {
  const { action } = req.params
  if (!['register', 'login'].includes(action)) return res.sendStatus(404)
  const { name, password } = req.body ?? {}
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : ''
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254 ||
      typeof password !== 'string' || password.length < 8 || password.length > 128 ||
      (action === 'register' && (typeof name !== 'string' || !name.trim() || name.length > 60))) {
    return res.status(400).json({ error: 'Enter a valid email and a password of 8–128 characters. A name is required to sign up.' })
  }
  let account = await accounts.findOne({ email })
  if (action === 'register') {
    if (account) return res.status(409).json({ error: 'An account already uses that email.' })
    const salt = randomBytes(16).toString('hex')
    const hash = (await scrypt(password, salt, 64)).toString('hex')
    account = { name: name.trim(), email, salt, hash, practice: {} }
    try {
      await accounts.insertOne(account)
    } catch (error) {
      if (error.code === 11000) return res.status(409).json({ error: 'An account already uses that email.' })
      throw error
    }
  } else {
    const actual = await scrypt(password, account?.salt ?? 'missing-account', 64)
    if (!account || !timingSafeEqual(actual, Buffer.from(account.hash, 'hex'))) {
      return res.status(401).json({ error: 'Email or password is incorrect.' })
    }
  }
  const previous = sessionId(req)
  if (previous) await sessions.deleteOne({ _id: previous })
  const token = randomBytes(32).toString('hex')
  const maxAge = 7 * 86400000
  await sessions.insertOne({ _id: digest(token), accountId: account._id, expiresAt: new Date(Date.now() + maxAge) })
  res.cookie('tempo_session', token, { ...cookie, maxAge }).json({ id: account._id, name: account.name, practice: account.practice })
})

app.delete('/api/session', async (req, res) => {
  const id = sessionId(req)
  if (id) await sessions.deleteOne({ _id: id })
  res.clearCookie('tempo_session', cookie).sendStatus(204)
})

app.use('/api', async (req, res, next) => {
  const id = sessionId(req)
  const session = id && await sessions.findOne({ _id: id, expiresAt: { $gt: new Date() } })
  if (!session) return res.status(401).json({ error: 'Sign in to continue.' })
  req.accountId = session.accountId
  next()
})

app.get('/api/session', async (req, res) => {
  const account = await accounts.findOne({ _id: req.accountId }, { projection: { name: 1, practice: 1 } })
  if (!account) return res.sendStatus(401)
  res.json({ id: account._id, name: account.name, practice: account.practice })
})

app.patch('/api/practice', async (req, res) => {
  const { field, value, date } = req.body ?? {}
  const instruments = ['Guitar', 'Piano', 'Violin', 'Drums', 'Voice', 'Bass', 'Flute', 'Ukulele']
  let path = field
  const validDate = typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date) &&
    Number.isFinite(Date.parse(date)) && new Date(date).toISOString().slice(0, 10) === date
  if (field === 'session' && validDate &&
      (value === null || (Number.isInteger(value?.minutes) && value.minutes > 0 &&
        value.minutes <= 600 && instruments.includes(value.instrument)))) {
    path = `sessions.${date}`
  } else if (
    !(field === 'instrument' && instruments.includes(value)) &&
    !(field === 'goal' && Number.isInteger(value) && value >= 1 && value <= 600) &&
    !(field === 'reminder' && (value === '' || (typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value))))
  ) {
    return res.status(400).json({ error: 'Invalid practice setting.' })
  }
  const key = `practice.${path}`
  const update = value === null ? { $unset: { [key]: '' } } : { $set: { [key]: value } }
  const account = await accounts.findOneAndUpdate({ _id: req.accountId }, update, { returnDocument: 'after', projection: { practice: 1 } })
  if (!account) return res.sendStatus(401)
  res.json(account.practice)
})

app.use('/api', (_req, res) => res.status(404).json({ error: 'Endpoint not found.' }))
if (existsSync('dist/index.html')) {
  app.use(express.static('dist'))
  app.get('/', (_req, res) => res.sendFile(resolve('dist/index.html')))
}
app.use((error, _req, res, next) => {
  if (res.headersSent) return next(error)
  if (error.status === 400 || error.status === 413) return res.status(error.status).json({ error: 'Invalid request body.' })
  console.error(error.name)
  res.status(503).json({ error: 'The server could not save or load your data. Check the MongoDB connection and try again.' })
})

export default app

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const server = app.listen(port, process.env.HOST, () => {
    const host = process.env.HOST || 'localhost'
    console.log(`Tempo listening on http://${host}:${server.address().port}`)
  })
}
