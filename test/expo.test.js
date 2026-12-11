import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { test } from 'node:test'
import { MongoMemoryServer } from 'mongodb-memory-server-core'
import { chromium } from 'playwright'

test('Tempo expo workflow with MongoDB and a browser', { timeout: 240_000 }, async t => {
  const mongo = await MongoMemoryServer.create()
  t.after(() => mongo.stop())
  const server = spawn(process.execPath, ['server.js'], {
    env: { ...process.env, HOST: '127.0.0.1', PORT: '0', MONGODB_URI: mongo.getUri() },
  })
  t.after(async () => {
    if (server.exitCode !== null || server.signalCode !== null) return
    const closed = once(server, 'close')
    server.kill()
    await closed
  })
  let origin
  for await (const chunk of server.stdout) {
    origin = String(chunk).match(/http:\/\/127\.0\.0\.1:\d+/)?.[0]
    if (origin) break
  }
  assert.ok(origin, 'Express printed its assigned port')
  const browser = await chromium.launch({ channel: process.env.TEMPO_BROWSER || undefined })
  t.after(() => browser.close())
  const context = await browser.newContext({ timezoneId: 'Asia/Kolkata' })
  const page = await context.newPage()
  await page.clock.install({ time: new Date('2026-12-09T12:58:00Z') })
  await page.clock.pauseAt(new Date('2026-12-09T12:59:50Z'))
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  const nav = name => page.getByRole('navigation').getByRole('button', { name }).click()
  const visible = locator => locator.waitFor({ state: 'visible' })
  const button = name => page.getByRole('button', { name, exact: true })

  await page.goto(origin)
  await visible(page.getByRole('heading', { name: 'Practice dashboard' }))
  await visible(page.getByRole('heading', { name: 'Next song unlock' }))
  await button('Browse songs').click()
  await visible(page.getByRole('heading', { name: 'Songs for Piano' }))
  await nav('Overview')
  assert.equal((await context.request.get(origin + '/api/session')).status(), 401)
  await button('Sign in').click()
  await button('Create an account').click()
  await page.getByLabel('Name', { exact: true }).fill('Expo Student')
  await page.getByLabel('Email').fill('expo@example.test')
  await page.getByLabel('Password').fill('test-password-123')
  await button('Create account').click()
  await visible(page.getByRole('heading', { name: 'Welcome, Expo.' }))
  assert.equal((await context.request.patch(origin + '/api/practice', {
    data: { field: 'goal', value: -1 },
  })).status(), 400)
  await nav('Instruments')
  await button('Guitar').click()
  await visible(page.getByRole('button', { name: 'Guitar', pressed: true }))
  await visible(page.getByRole('heading', { name: 'Songs for Guitar' }))
  await visible(page.getByText('C: x32010', { exact: false }))
  await button('Mary Had a Little Lamb').click()
  await visible(page.getByRole('heading', { name: 'Mary Had a Little Lamb' }))
  await button('Hear melody').click()
  await visible(button('Stop preview'))
  await button('Stop preview').click()
  await button('Piano').click()
  await visible(page.getByRole('heading', { name: 'Songs for Piano' }))
  await visible(page.getByText('Left-hand chords'))
  await button('Guitar').click()
  await visible(page.getByRole('heading', { name: 'Songs for Guitar' }))
  await page.getByLabel('Daily goal (minutes)').fill('25')
  await button('Save goal').click()
  await visible(page.locator('input[name="goal"][value="25"]'))
  await nav('Reminders')
  await page.getByLabel('Reminder time').fill('18:30')
  await button('Save reminder').click()
  await visible(page.getByText('Reminder set for 18:30 (local time).'))
  await page.clock.runFor(20_000)
  await visible(page.getByText('Time for your guitar practice.'))
  await button('Dismiss').click()
  await nav('Overview')
  assert.equal(await page.getByLabel('Minutes practiced').inputValue(), '25')
  await page.getByLabel('Minutes practiced').fill('35')
  await button('Mark as practiced').click()
  await visible(page.getByRole('heading', { name: 'You showed up.' }))
  await nav('Progress')
  await visible(page.locator('.history li').filter({ hasText: /Guitar.*35 min/ }))
  await button('Log out').click()
  await button('Sign in').click()
  await page.getByLabel('Email').fill('expo@example.test')
  await page.getByLabel('Password').fill('wrong-password')
  await page.getByRole('dialog').getByRole('button', { name: 'Sign in' }).click()
  await visible(page.getByRole('alert').filter({ hasText: 'Email or password is incorrect.' }))
  await page.getByLabel('Password').fill('test-password-123')
  await page.getByRole('dialog').getByRole('button', { name: 'Sign in' }).click()
  await visible(page.getByRole('heading', { name: 'You showed up.' }))
  await button('Undo check-off').click()
  await visible(button('Mark as practiced'))
  await nav('Progress')
  await visible(page.getByText('Your completed sessions will appear here.'))
  await nav('Reminders')
  await button('Turn off').click()
  await visible(page.getByText('No reminder set.'))
  await page.reload()
  await visible(page.getByRole('heading', { name: 'Welcome, Expo.' }))
  await nav('Progress')
  await visible(page.getByText('Your completed sessions will appear here.'))
  await page.setViewportSize({ width: 375, height: 812 })
  for (const section of ['Overview', 'Instruments', 'Progress', 'Reminders']) {
    await nav(section)
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, section)
  }
  await nav('Instruments')
  const intermediate = page.getByRole('button', { name: /^Frère Jacques/ })
  const advanced = page.getByRole('button', { name: /^Evening Etude/ })
  assert.equal(await intermediate.isDisabled(), true)
  assert.equal(await advanced.isDisabled(), true)
  async function recordDays(first, last) {
    for (let day = first; day <= last; day++) {
      const response = await context.request.patch(origin + '/api/practice', {
        data: { field: 'session', date: `2026-12-0${day}`, value: { instrument: 'Guitar', minutes: 25 } },
      })
      assert.equal(response.status(), 200)
    }
    await page.reload()
    await visible(page.getByRole('heading', { name: 'Welcome, Expo.' }))
    await nav('Instruments')
  }
  await recordDays(1, 3)
  assert.equal(await intermediate.isEnabled(), true)
  assert.equal(await advanced.isDisabled(), true)
  await recordDays(4, 7)
  await advanced.click()
  await visible(page.getByText('Advanced · Tempo original · 112 BPM'))
  await button('Piano').click()
  await visible(page.getByRole('heading', { name: 'Songs for Piano' }))
  assert.equal(await intermediate.isDisabled(), true)
  assert.equal(await advanced.isDisabled(), true)
  assert.deepEqual(errors, [])
})
