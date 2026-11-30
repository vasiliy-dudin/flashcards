// @vitest-environment node
import { afterEach, describe, expect, it } from 'vitest'
import { db } from '../db/index.js'
import { appSettings } from '../db/schema.js'
import app from './settings.js'

function putJson(body: unknown): Promise<Response> {
  return Promise.resolve(app.request('/', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  }))
}

afterEach(() => {
  db.delete(appSettings).run()
})

describe('/api/settings', () => {
  it('saves an update and returns the stored settings', async () => {
    const res = await putJson({ limitNewCardsPerDay: 8 })
    expect(res.status).toBe(200)
    const json = await res.json() as { settings: { limitNewCardsPerDay: number }; isStored: boolean }
    expect(json.settings.limitNewCardsPerDay).toBe(8)
    expect(json.isStored).toBe(true)
    const stored = await (await app.request('/')).json() as { settings: { limitNewCardsPerDay: number } }
    expect(stored.settings.limitNewCardsPerDay).toBe(8)
  })

  it('returns 400 for an invalid update', async () => {
    expect((await putJson({ fsrsTargetRetention: 2 })).status).toBe(400)
  })
})
