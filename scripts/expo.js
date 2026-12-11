import { mkdir } from 'node:fs/promises'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { resolve } from 'node:path'
import { MongoMemoryServer } from 'mongodb-memory-server-core'

// Pass a persistent directory so local expo accounts survive a restart.
const dbPath = resolve('.tempo-data')
await mkdir(dbPath, { recursive: true })
const mongo = await MongoMemoryServer.create({
  instance: { dbPath, ip: '127.0.0.1', storageEngine: 'wiredTiger' },
})
const server = spawn(process.execPath, ['server.js'], {
  env: { ...process.env, MONGODB_URI: mongo.getUri(), HOST: '127.0.0.1' },
  stdio: 'inherit',
})
const stopServer = () => server.kill()
process.once('SIGINT', stopServer)
process.once('SIGTERM', stopServer)

try {
  const [code] = await once(server, 'exit')
  process.exitCode = code ?? 0
} finally {
  await mongo.stop({ doCleanup: false })
}
