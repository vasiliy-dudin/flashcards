import { existsSync, renameSync, unlinkSync } from 'fs'

const SIDECAR_SUFFIXES = ['-wal', '-shm', '-journal']

/** Deletes the WAL, shared-memory and rollback-journal files that belong to a database file. */
export function removeSidecarFiles(dbPath: string): void {
  for (const suffix of SIDECAR_SUFFIXES) {
    const sidecarPath = dbPath + suffix
    if (existsSync(sidecarPath)) unlinkSync(sidecarPath)
  }
}

/** Deletes a database file together with its sidecar files. */
export function removeDatabaseFiles(dbPath: string): void {
  removeSidecarFiles(dbPath)
  if (existsSync(dbPath)) unlinkSync(dbPath)
}

/**
 * Puts the previous database back if a restore crashed after moving the live file away.
 * Returns true when the previous database had to be moved back into place.
 */
export function recoverInterruptedRestore(dbPath: string, previousDbPath: string): boolean {
  // When both files exist the restore finished; the previous file is kept on purpose as a manual undo
  if (!existsSync(previousDbPath) || existsSync(dbPath)) return false

  // The crash happened between moving the old file away and moving the new one in
  removeSidecarFiles(dbPath)
  renameSync(previousDbPath, dbPath)
  return true
}
