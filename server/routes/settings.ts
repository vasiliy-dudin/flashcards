import { Hono } from 'hono'
import { InvalidSettingsError, readSettings, saveSettings } from '../services/settings.js'

const app = new Hono()

app.get('/', (c) => c.json(readSettings()))

app.put('/', async (c) => {
  let body: unknown
  try { body = await c.req.json() } catch {
    return c.json({ error: 'Invalid JSON body' }, 400)
  }
  try {
    const settings = await saveSettings(body)
    return c.json({ settings, isStored: true })
  } catch (err) {
    if (err instanceof InvalidSettingsError) return c.json({ error: err.message }, 400)
    const message = err instanceof Error ? err.message : String(err)
    console.error('[settings] PUT failed:', message)
    return c.json({ error: `Saving settings failed: ${message}` }, 500)
  }
})

export default app
