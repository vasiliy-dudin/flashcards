import '@awesome.me/webawesome/dist/styles/webawesome.css'
import '@awesome.me/webawesome/dist/components/badge/badge.js'
import '@awesome.me/webawesome/dist/components/button/button.js'
import '@awesome.me/webawesome/dist/components/callout/callout.js'
import '@awesome.me/webawesome/dist/components/checkbox/checkbox.js'
import '@awesome.me/webawesome/dist/components/details/details.js'
import '@awesome.me/webawesome/dist/components/dialog/dialog.js'
import '@awesome.me/webawesome/dist/components/divider/divider.js'
import '@awesome.me/webawesome/dist/components/drawer/drawer.js'
import '@awesome.me/webawesome/dist/components/dropdown/dropdown.js'
import '@awesome.me/webawesome/dist/components/dropdown-item/dropdown-item.js'
import '@awesome.me/webawesome/dist/components/icon/icon.js'
import '@awesome.me/webawesome/dist/components/input/input.js'
import '@awesome.me/webawesome/dist/components/option/option.js'
import '@awesome.me/webawesome/dist/components/popup/popup.js'
import '@awesome.me/webawesome/dist/components/progress-bar/progress-bar.js'
import '@awesome.me/webawesome/dist/components/radio/radio.js'
import '@awesome.me/webawesome/dist/components/radio-group/radio-group.js'
import '@awesome.me/webawesome/dist/components/select/select.js'
import '@awesome.me/webawesome/dist/components/spinner/spinner.js'
import '@awesome.me/webawesome/dist/components/switch/switch.js'
import '@awesome.me/webawesome/dist/components/tag/tag.js'
import '@awesome.me/webawesome/dist/components/textarea/textarea.js'
import '@awesome.me/webawesome/dist/components/toast/toast.js'
import { registerIconLibrary } from '@awesome.me/webawesome/dist/components/icon/library.js'

const LOCAL_ICONS_PATH = '/icons'

// The built-in default library loads Font Awesome from a CDN, which breaks the offline PWA;
// local SVGs are precached by the service worker instead.
registerIconLibrary('default', {
  resolver: (name: string): string => `${LOCAL_ICONS_PATH}/${name}.svg`,
  mutator: (svg: SVGElement): void => svg.setAttribute('fill', 'currentColor'),
})

// Line icons (Lucide) for the sidebar navigation; they draw with stroke="currentColor" already.
registerIconLibrary('outline', {
  resolver: (name: string): string => `${LOCAL_ICONS_PATH}/outline/${name}.svg`,
})
