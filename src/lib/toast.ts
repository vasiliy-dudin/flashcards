import WaToast, { type ToastCreateOptions } from '@awesome.me/webawesome/dist/components/toast/toast.js'

/** Longer than the default 5 s: an error says what to do next */
const ERROR_DURATION_MS = 10_000

/** Shows a short success message in the app's toast stack (rendered once in App.vue). */
export function showSuccessToast(message: string): void {
  showToast(message, { variant: 'success' })
}

/** Shows an error message in the app's toast stack, for actions with no place of their own to show it. */
export function showErrorToast(message: string): void {
  showToast(message, { variant: 'danger', duration: ERROR_DURATION_MS })
}

function showToast(message: string, options: ToastCreateOptions): void {
  const stack = document.querySelector('wa-toast')
  if (!(stack instanceof WaToast)) return
  stack.create(message, { size: 's', ...options }).catch((err: unknown) => {
    console.error('[toast] Could not show the message:', message, err)
  })
}
