import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { HashRouter as RouterHashRouter, Router, createPath, parsePath, type Navigator, type To } from 'react-router-dom';
import { EMBEDDED, onShellPath, requestShellNav, shellHref, shellPath } from '@/lib/host';

/**
 * The app's router.
 *
 * Standalone that is react-router's own HashRouter, as always: the route lives
 * in the address's hash.
 *
 * Embedded the history belongs to the platform's app shell, and so does the
 * address (0.0.702; the way through the hash that 0.0.695 had is gone — the
 * shell's router reloaded the page on entries it did not make, and it stamps no
 * `path` on the start page, so „no path“ cannot mean „the old way“).
 */
function path(to: To): string {
  const p = typeof to === 'string' ? to : createPath(to);
  return p.startsWith('/') ? p : `/${p}`;
}

/**
 * Embedded: the shell's router is the only
 * owner of the address and the history. The route is what the shell stamps;
 * every navigation is a request to the shell (`nav:action-request` with the full
 * shell address, `replace` for redirects) and takes effect when `path` changes.
 * Nothing here writes the history or the hash. Links carry the real address.
 */
function ShellPathRouter({ children }: { children: ReactNode }) {
  const [at, setAt] = useState(shellPath);
  useEffect(() => {
    setAt(shellPath());
    return onShellPath(() => setAt(shellPath()));
  }, []);
  const navigator = useMemo<Navigator>(() => ({
    createHref: to => shellHref(path(to)),
    push: to => requestShellNav(path(to)),
    replace: to => requestShellNav(path(to), true),
    go: delta => window.history.go(delta),
  }), []);
  const location = useMemo(() => {
    const { pathname = '/', search = '', hash = '' } = parsePath(at);
    return { pathname, search, hash, state: null, key: 'default' };
  }, [at]);
  return <Router location={location} navigator={navigator}>{children}</Router>;
}

/** Named like react-router's: App.tsx keeps the tag the update flow's merge looks for. */
export function HashRouter({ children }: { children: ReactNode }) {
  return EMBEDDED ? <ShellPathRouter>{children}</ShellPathRouter> : <RouterHashRouter>{children}</RouterHashRouter>;
}
