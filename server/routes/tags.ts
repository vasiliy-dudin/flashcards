import { Hono } from 'hono'
import { listTags, removeTagFromCards } from '../services/tagList.js'

const app = new Hono()

app.get('/', (c) => c.json(listTags()))

// The name goes in the query, because a nested tag ("Phrasal-verb/Get") contains a path separator
app.delete('/', (c) => {
  const name = c.req.query('name')?.trim() ?? ''
  if (name === '') return c.json({ error: 'Query must have name=<tag>' }, 400)
  try {
    return c.json({ cards: removeTagFromCards(name) })
  } catch (err) {
    console.error('[tags] Tag removal failed:', name, err)
    return c.json({ error: 'Failed to delete the tag' }, 500)
  }
})

export default app
