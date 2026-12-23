import { StrictMode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { prepare, release, routeHash, setShellPath, type ShellRoute } from './lib/host'

/**
 * The one start of the dashboard: render it into `node`.
 *
 * Standalone (`/objects/<appgroup>/`) the page's own `#root` is that node and
 * the call below makes it — the behaviour the base template's entry had.
 * Embedded, `<la-klar-dashboard>` loads this bundle and calls
 * `window.__klarDashboard.mount(shadowRoot, route?)`; what differs there lives in
 * `lib/host.ts`. The shell's router owns the address there and stamps
 * every change through `setPath()`.
 * Same code on both ways, no second start.
 */
let mounted: Root | null = null

/**
 * The first screen's chunks, asked for together. App.tsx loads the chrome and the pages lazily, and
 * React asks for them one after the other: the layout first, and the start page only once the layout
 * has rendered — two waits of a request each (measured 22.12.2026: about 200 ms per request under
 * /objects, whatever its size). These are the same modules the lazy() calls import, so nothing loads
 * twice. A public page (`#/public/…`) needs neither and asks for neither.
 */
function firstScreen(): void {
  const inner = routeHash().replace(/^#/, '') || '/'
  if (inner.startsWith('/public')) return
  const quiet = () => undefined // a hint: lazy() reports the real failure
  void import('./components/Layout').catch(quiet)
  if (inner === '/' || inner.startsWith('/?')) void import('./pages/DashboardReady').catch(quiet)
}

export function mount(node: Element | DocumentFragment, route?: ShellRoute): Root {
  const root = createRoot(prepare(node, route))
  firstScreen() // after prepare(): embedded, the route is the one the shell stamped
  mounted = root
  root.render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
  return root
}

/** The shell took the dashboard's element out of the page: what it put outside its node goes with it. */
export function unmount(): void {
  mounted?.unmount()
  mounted = null
  release()
}

declare global {
  interface Window {
    __klarDashboard?: { mount: typeof mount; unmount: typeof unmount; setPath: typeof setShellPath }
  }
}

window.__klarDashboard = { mount, unmount, setPath: setShellPath }

const own = document.getElementById('root')
if (own) mount(own)
