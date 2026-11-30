/// <reference types="vite/client" />
// Typed wa-* tags in Vue templates; the package does not export this path, so it is referenced by file.
/// <reference path="../node_modules/@awesome.me/webawesome/dist/types/vue/index.d.ts" />

declare module '*.scss' {
  const styles: Record<string, string>
  export default styles
}
