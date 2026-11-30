import { Hono } from 'hono'
import { mkdirSync, writeFileSync, rmSync, renameSync, existsSync } from 'fs'
import { join, basename, resolve } from 'path'
import { unzipSync, strFromU8 } from 'fflate'
import { restoreDb } from '../db/index.js'
import type { BackupManifest } from '../types/backup.js'

const AUDIO_DIR = resolve(process.cwd(), 'data', 'audio')
const AUDIO_STAGING_DIR = resolve(process.cwd(), 'data', 'audio.restore')
const AUDIO_PREVIOUS_DIR = resolve(process.cwd(), 'data', 'audio.previous')

const MAX_RESTORE_SIZE = 500 * 1024 * 1024

interface ExtractedBackup {
  dbBytes: Uint8Array
  audioEntries: Array<{ filename: string; bytes: Uint8Array }>
  settings: Record<string, unknown>
}

function validateAndExtract(zipBytes: Uint8Array): ExtractedBackup {
  const files = unzipSync(zipBytes)

  const manifestEntry = files['manifest.json']
  if (!manifestEntry) throw new Error('Not a valid backup: manifest.json missing')

  const manifest = JSON.parse(strFromU8(manifestEntry)) as BackupManifest
  if (manifest.version !== 1) throw new Error(`Unsupported backup version: ${manifest.version}`)

  const dbEntry = files['db/flashcards.db']
  if (!dbEntry) throw new Error('Not a valid backup: db/flashcards.db missing')

  const settingsEntry = files['settings.json']
  const settings = settingsEntry
    ? JSON.parse(strFromU8(settingsEntry)) as Record<string, unknown>
    : {}

  const audioEntries = Object.entries(files)
    .filter(([name]) => name.startsWith('audio/') && name.length > 'audio/'.length)
    .map(([name, bytes]) => ({ filename: basename(name), bytes }))

  return { dbBytes: dbEntry, audioEntries, settings }
}

function stageAudioFiles(audioEntries: Array<{ filename: string; bytes: Uint8Array }>): void {
  if (existsSync(AUDIO_STAGING_DIR)) rmSync(AUDIO_STAGING_DIR, { recursive: true, force: true })
  mkdirSync(AUDIO_STAGING_DIR, { recursive: true })
  for (const { filename, bytes } of audioEntries) {
    writeFileSync(join(AUDIO_STAGING_DIR, filename), bytes)
  }
}

function settleLeftoverPreviousAudioDir(): void {
  if (!existsSync(AUDIO_PREVIOUS_DIR)) return
  // A missing audio dir means an earlier swap crashed midway; the leftover is the only copy
  if (existsSync(AUDIO_DIR)) {
    rmSync(AUDIO_PREVIOUS_DIR, { recursive: true, force: true })
  } else {
    renameSync(AUDIO_PREVIOUS_DIR, AUDIO_DIR)
  }
}

/** Moves the staged audio into place; the old audio is deleted only after the new one is in place. */
function swapAudioDirs(): void {
  settleLeftoverPreviousAudioDir()
  const hadAudioDir = existsSync(AUDIO_DIR)
  if (hadAudioDir) renameSync(AUDIO_DIR, AUDIO_PREVIOUS_DIR)
  try {
    renameSync(AUDIO_STAGING_DIR, AUDIO_DIR)
  } catch (err) {
    if (hadAudioDir) renameSync(AUDIO_PREVIOUS_DIR, AUDIO_DIR)
    throw err
  }
  rmSync(AUDIO_PREVIOUS_DIR, { recursive: true, force: true })
}

const app = new Hono()

app.post('/', async (c) => {
  let formData: FormData
  try {
    formData = await c.req.formData()
  } catch {
    return c.json({ error: 'Expected multipart/form-data' }, 400)
  }

  const file = formData.get('file')
  if (!(file instanceof File)) {
    return c.json({ error: 'Missing "file" field in form data' }, 400)
  }

  if (file.size > MAX_RESTORE_SIZE) {
    return c.json({ error: 'Backup file too large (max 500MB)' }, 413)
  }

  let extracted: ExtractedBackup
  try {
    const buffer = new Uint8Array(await file.arrayBuffer())
    extracted = validateAndExtract(buffer)
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    console.error('[restore] ZIP validation failed:', message)
    return c.json({ error: `Invalid backup file: ${message}` }, 422)
  }

  try {
    stageAudioFiles(extracted.audioEntries)
    restoreDb(extracted.dbBytes)
    swapAudioDirs()
  } catch (err) {
    if (existsSync(AUDIO_STAGING_DIR)) rmSync(AUDIO_STAGING_DIR, { recursive: true, force: true })
    const message = err instanceof Error ? err.message : String(err)
    console.error('[restore] Restore operation failed:', message)
    return c.json({ error: `Restore failed: ${message}` }, 500)
  }

  return c.json({ settings: extracted.settings })
})

export default app
