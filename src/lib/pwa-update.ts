const VISIBLE_STATE: DocumentVisibilityState = 'visible'

/** Keeps an installed app on the latest build: checks for one on resume and reloads when it takes over. */
export function keepAppUpdated(): void {
  if (!('serviceWorker' in navigator)) return
  reloadWhenNewBuildTakesOver()
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== VISIBLE_STATE) return
    void checkForUpdate()
  })
}

// The new service worker claims open pages once it activates; the page still runs the old
// build's code until it reloads.
function reloadWhenNewBuildTakesOver(): void {
  // The first install also claims the page, but that page already runs the current build
  const hadController = navigator.serviceWorker.controller !== null
  let isReloading = false
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController || isReloading) return
    isReloading = true
    window.location.reload()
  })
}

// A phone resumes an installed app from the background instead of loading it again, and the
// browser does not check for a new build then, so an old build could keep running for days.
async function checkForUpdate(): Promise<void> {
  if (!navigator.onLine) return
  try {
    const registration = await navigator.serviceWorker.getRegistration()
    if (!registration || registration.installing) return
    await registration.update()
  } catch (err) {
    console.error('[pwa-update] Update check failed:', err)
  }
}
