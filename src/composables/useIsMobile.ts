import { onScopeDispose, ref, type Ref } from 'vue'

/** Same width as $bp-mobile in styles/tokens.scss */
const MOBILE_QUERY = '(max-width: 768px)'

/** Returns whether the screen is phone-sized, for layouts that need different markup, not only different styles. */
export function useIsMobile(): Ref<boolean> {
  const query = window.matchMedia(MOBILE_QUERY)
  const isMobile = ref(query.matches)
  function update(event: MediaQueryListEvent): void {
    isMobile.value = event.matches
  }
  query.addEventListener('change', update)
  onScopeDispose(() => query.removeEventListener('change', update))
  return isMobile
}
