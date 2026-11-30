import type { SharedSettings } from '../../shared/settings'
import { apiFetch } from './fetch'

export interface StoredSettingsResponse {
  settings: SharedSettings
  /** False until some device has saved settings to the server */
  isStored: boolean
}

async function readSettingsResponse(res: Response, action: string): Promise<StoredSettingsResponse> {
  if (!res.ok) {
    const body = await res.json().catch(() => null) as { error?: string } | null
    throw new Error(body?.error ?? `Failed to ${action} settings: ${res.status}`)
  }
  return res.json() as Promise<StoredSettingsResponse>
}

/** Fetches the settings shared by all devices. */
export async function fetchSharedSettings(): Promise<StoredSettingsResponse> {
  return readSettingsResponse(await apiFetch('/api/settings'), 'load')
}

/** Saves a partial update of the shared settings; returns the settings now stored on the server. */
export async function saveSharedSettings(patch: Partial<SharedSettings>): Promise<StoredSettingsResponse> {
  const res = await apiFetch('/api/settings', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  })
  return readSettingsResponse(res, 'save')
}
