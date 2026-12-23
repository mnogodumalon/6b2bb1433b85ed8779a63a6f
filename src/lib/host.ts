/**
 * Where this dashboard runs: on its own page, or inside another page.
 *
 * Standalone (`/objects/<appgroup>/`) it owns the document: `#root`, <body>,
 * <html>. Embedded, the platform's app shell loads this bundle through
 * `<la-klar-dashboard>` and hands `mount()` the element's shadow root; the
 * document then belongs to the shell. The loader says so BEFORE the bundle is
 * imported (`window.__klarDashboardHost`), so every module can ask at load.
 *
 * Everything that would reach past the dashboard's own node asks here:
 *   portalRoot()  where an overlay goes (never `document.body` directly)
 *   byId(id)      an element of this dashboard (`document.getElementById` finds nothing in a shadow root)
 *   schemeRoot()  the element that carries the class `dark`
 *   appUrl(rel)   a file next to the bundle (version.json, locales, artifacts)
 *   shellFooter() a place in the shell's sidebar that is the dashboard's while it stands
 *
 * The route, embedded: the shell's router owns the address and the history. The
 * dashboard shows what the element's `path` attribute says (`shellPath()`; no
 * attribute is the start page), writes nothing, and asks for every navigation
 * with a `nav:action-request` carrying the full shell address
 * (`requestShellNav()`). Tools, files and public pages are sections of the
 * shell: a link to one of them asks for the shell's address of it.
 */
import ReactDOM from 'react-dom';

interface HostInfo {
  /** Absolute URL of the dashboard's own directory, with trailing slash. */
  base: string;
}

declare global {
  interface Window {
    __klarDashboardHost?: HostInfo;
  }
}

const info: HostInfo | undefined = typeof window !== 'undefined' ? window.__klarDashboardHost : undefined;

/** True inside the platform's app shell: no chrome, no document-wide writes. */
export const EMBEDDED = !!info;

/** A file that is deployed next to the bundle. */
export function appUrl(rel: string): string {
  return info ? new URL(rel, info.base).toString() : `./${rel}`;
}

/**
 * Is a window-level error this dashboard's own? Standalone every error is.
 * Embedded the window is the shell's: only an error whose script or stack names
 * the bundle's own directory counts, the shell's failures are not ours to show.
 */
export function ownError(stack: string, filename = ''): boolean {
  return !info || stack.includes(info.base) || filename.startsWith(info.base);
}

/** The URL relative artifact paths resolve against. */
export function appBase(): string {
  return info ? info.base : window.location.href.split('#')[0];
}

let root: Document | ShadowRoot | null = null;
let frame: HTMLElement | null = null;
let portal: HTMLElement | null = null;
let footerHost: HTMLElement | null = null;
let footer: HTMLElement | null = null;

/** The shell's routing: the inner path it stamped and the address prefix of the dashboard section. */
export interface ShellRoute {
  /** The inner path with its query, as the shell stamps it: `/ablaeufe/x?step=2`. Null: the start page. */
  path: string | null;
  /** The shell address the inner path hangs under: `/app/<appgroup>/dashboard`. */
  prefix: string;
}

/** What the dashboard hung onto the page outside its own node, taken back by `release()`. */
const cleanups: (() => void)[] = [];

function listen(target: EventTarget, type: string, fn: EventListener, capture = false): void {
  target.addEventListener(type, fn, capture);
  cleanups.push(() => target.removeEventListener(type, fn, capture));
}

/** What modules hang onto the window or the document for as long as the dashboard stands. */
const setups: (() => () => void)[] = [];
/** Standalone the page is the dashboard's for good. */
let standing = !EMBEDDED;

/**
 * For a module that listens on the window or the document: `setup` runs while
 * the dashboard stands and its return value takes it back. Standalone that is
 * once and for good; inside the app shell it follows every mount and unmount —
 * the shell changes sections and applications without reloading, and a
 * listener left behind would go on working for a dashboard that is gone.
 */
export function whileMounted(setup: () => () => void): void {
  setups.push(setup);
  if (standing) cleanups.push(setup());
}

let shellPrefix: string | null = null;
let at = '/';

/** `/objects/<appgroup>/`: the dashboard's own page, the address older links and the API's flow links carry. */
const OWN_PAGE = info ? new URL(info.base).pathname : '';
/** `/app/<appgroup>`: the application in the shell. */
const SHELL_APP = `/app/${OWN_PAGE.split('/').filter(Boolean)[1] ?? ''}`;

/**
 * The inner pages the shell has as sections of its own (agreed 21.12.2026):
 * tools and files with their details, public pages as one page without sub-paths.
 * Null for a page that is the dashboard's.
 */
function shellSection(p: string): string | null {
  const [pathname] = p.split('?');
  const first = pathname.split('/')[1];
  if (first === 'werkzeuge' || first === 'dateien') return `${SHELL_APP}${p}`;
  if (first === 'oeffentliche-seiten') return `${SHELL_APP}/oeffentliche-seiten`;
  return null;
}
const pathSubs = new Set<() => void>();

function inner(path: string | null | undefined): string {
  const p = (path ?? '').trim();
  if (!p) return '/';
  return p.startsWith('/') ? p : `/${p}`;
}

/** True when the shell's router owns the address: the dashboard follows `path` and only asks. Embedded, always. */
export function shellRouted(): boolean {
  return shellPrefix !== null;
}

/** The inner path the shell says the dashboard shows. */
export function shellPath(): string {
  return at;
}

export function onShellPath(fn: () => void): () => void {
  pathSubs.add(fn);
  return () => { pathSubs.delete(fn); };
}

/** The shell stamped `path`. The value the dashboard shows already changes nothing. */
export function setShellPath(path: string | null): void {
  const next = inner(path);
  if (next === at) return;
  at = next;
  pathSubs.forEach(fn => fn());
}

/** The full shell address of an inner path. */
export function shellHref(path: string): string {
  const p = inner(path);
  return shellSection(p) ?? `${shellPrefix ?? ''}${p === '/' ? '' : p}`;
}

function ask(href: string, replace: boolean): boolean {
  const request = new CustomEvent('nav:action-request', {
    bubbles: true,
    composed: true,
    cancelable: true,
    detail: { meta: replace ? { href, replace: true } : { href } },
  });
  return !(frame ?? document).dispatchEvent(request);
}

/** `#/x`, the same on the dashboard's own page (`/objects/<appgroup>/#/x`) or the shell address of an inner page → the inner path; null for anything else. */
function innerOf(href: string): string | null {
  if (href.startsWith('#/')) return href.slice(1);
  if (OWN_PAGE && href.startsWith(`${OWN_PAGE}#/`)) return href.slice(OWN_PAGE.length + 1);
  if (shellPrefix !== null && (href === shellPrefix || href.startsWith(`${shellPrefix}/`) || href.startsWith(`${shellPrefix}?`))) {
    return inner(href.slice(shellPrefix.length));
  }
  return null;
}

/** The route as the hash would carry it (`#/intents/x?record=1`), on every way. Read THIS, not `location.hash`. */
export function routeHash(): string {
  return shellRouted() ? `#${at}` : window.location.hash;
}

/**
 * Go somewhere from code: an inner page (`#/x`) or any other address. Under the
 * shell's router both are a request to the shell; an address nobody takes is
 * opened the plain way.
 */
export function goTo(href: string): void {
  if (!shellRouted()) {
    if (href.startsWith('#')) window.location.hash = href.slice(1);
    else window.location.href = href;
    return;
  }
  const to = innerOf(href);
  if (to !== null) requestShellNav(to);
  else if (!ask(href, false)) window.location.href = href;
}

/** The same page under another address (a picked record, a step): no new history entry. */
export function replaceRoute(path: string): void {
  const p = inner(path);
  if (shellRouted()) requestShellNav(p, true);
  else window.history.replaceState(window.history.state, '', `${window.location.pathname}${window.location.search}#${p}`);
}

const PLAIN_CLICK = (e: MouseEvent) => e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey;

/**
 * Under the shell's router no link navigates by itself. A click on a link is a
 * request: an inner one (`#/x` — every link older code and the agent's pages
 * write — or the shell address a router link carries) for the inner path, any
 * other same-origin address as it stands. Only an address the shell does not
 * take is opened the plain way. New-tab links, downloads and foreign origins
 * are the browser's.
 */
function linkClick(e: Event): void {
  const click = e as MouseEvent;
  if (click.defaultPrevented || !PLAIN_CLICK(click)) return;
  const a = click.composedPath().find((n): n is HTMLAnchorElement => n instanceof HTMLAnchorElement && n.hasAttribute('href'));
  if (!a || a.hasAttribute('download') || (a.target && a.target !== '_self')) return;
  const href = a.getAttribute('href') ?? '';
  const to = innerOf(href);
  if (to !== null) {
    click.preventDefault();
    requestShellNav(to);
    return;
  }
  if (!href.startsWith('/') || href.startsWith('//')) return; // an anchor in the page, mailto:, another origin
  click.preventDefault();
  if (!ask(href, false)) window.location.href = href;
}

/** A Klar element inside the dashboard asks for `#/x` (or the same on the dashboard's own page): that is an inner page, and the request the shell hears carries its address. */
function innerRequest(e: Event): void {
  const href = (e as CustomEvent<{ meta?: { href?: string } }>).detail?.meta?.href;
  if (typeof href !== 'string') return;
  // only the two old shapes: a request that already carries a shell address is our own, on its way out
  const to = href.startsWith('#/') || (OWN_PAGE && href.startsWith(`${OWN_PAGE}#/`)) ? innerOf(href) : null;
  if (to === null) return;
  e.preventDefault();
  e.stopPropagation();
  requestShellNav(to);
}

/**
 * Code that still assigns `location.hash` (the agent's older pages): the browser
 * has made a hash entry by then, and the history is not ours to repair. The
 * shell is asked to REPLACE it with the page's real address — one entry, no hash.
 * The same for an old address that arrives with a hash.
 */
function hashWritten(): void {
  const hash = window.location.hash;
  if (shellRouted() && hash.startsWith('#/')) ask(shellHref(hash.slice(1)), true);
}

/**
 * Asks the shell to go to an inner path. Nothing changes here: the page follows
 * when the shell stamps `path`. `replace` is a redirect or a step inside a page —
 * the shell replaces its entry instead of adding one.
 */
export function requestShellNav(path: string, replace = false): void {
  const p = inner(path);
  if (p === at) return;
  const section = shellSection(p);
  if (section === null) ask(shellHref(p), replace);
  else if (!ask(section, replace)) window.location.href = section; // a section of the shell: nobody stamps `path` for it
}

/** The tree this dashboard lives in. */
export function hostRoot(): Document | ShadowRoot {
  return root ?? document;
}

/** Where overlays (dialogs, menus, drag ghosts) are rendered. */
export function portalRoot(): HTMLElement {
  return portal ?? document.body;
}

export function byId(id: string): HTMLElement | null {
  return hostRoot().getElementById(id);
}

/** The element whose class `dark` decides the colour scheme. */
export function schemeRoot(): Element {
  return frame ?? document.documentElement;
}

/** The focused element of this dashboard (in a shadow root `document.activeElement` is only the host). */
export function activeElement(): Element | null {
  return hostRoot().activeElement;
}

/** The platform's verdict, read from the shell's document: its class, else the cookie, else the system. */
function shellIsDark(): boolean {
  const cl = document.documentElement.classList;
  if (cl.contains('la-color-scheme-dark') || cl.contains('klar-dark')) return true;
  if (cl.contains('la-color-scheme-light') || cl.contains('klar-light')) return false;
  const m = /(?:^|;\s*)la-color-scheme=(auto|light|dark)/.exec(document.cookie);
  if (m && m[1] !== 'auto') return m[1] === 'dark';
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

function syncScheme(): void {
  const dark = shellIsDark();
  frame?.classList.toggle('dark', dark);
  footer?.classList.toggle('dark', dark);
}

/**
 * A node in the foot of the shell's sidebar, above its legal line — the place
 * the dashboard's version row has on its own page. It is the dashboard's only
 * while the dashboard stands: `release()` takes it out again, so the row shows
 * in the dashboard section and nowhere else. The sidebar is the shell's markup
 * and outside our shadow root, so the node carries its own shadow root with the
 * dashboard's stylesheet. Null standalone, and when the shell has no sidebar.
 */
export function shellFooter(): HTMLElement | null {
  if (!EMBEDDED || !root || root === document) return null;
  if (footer && footerHost?.isConnected) return footer;
  const drawer = document.querySelector('la-drawer');
  if (!drawer) return null;
  footerHost?.remove();
  footerHost = document.createElement('div');
  footerHost.setAttribute('data-klar-dashboard-footer', '');
  footerHost.style.display = 'block';
  const shadow = footerHost.attachShadow({ mode: 'open' });
  root.querySelectorAll('link[rel="stylesheet"], style[data-klar-property-defaults]').forEach(n => shadow.appendChild(n.cloneNode(true)));
  footer = document.createElement('div');
  footer.setAttribute('data-klar-root', '');
  footer.style.background = 'transparent';
  shadow.appendChild(footer);
  footer.addEventListener('click', linkClick, true);
  const legal = drawer.querySelector(':scope > la-drawer-standard-footer');
  const slot = legal ? legal.getAttribute('slot') : 'footer';
  if (slot) footerHost.setAttribute('slot', slot);
  drawer.insertBefore(footerHost, legal);
  syncScheme();
  return footer;
}

/** The dashboard leaves the page: everything it put outside its own node goes with it. */
export function release(): void {
  footerHost?.remove();
  footerHost = null;
  footer = null;
  standing = false;
  cleanups.splice(0).forEach(fn => fn());
  root = null;
  frame = null;
  portal = null;
}

/** The element that scrolls the dashboard: the nearest scrolling ancestor, through shadow roots; else the page. */
function scrollBox(node: Node): Element {
  let el: Node | null = node;
  while (el) {
    if (el instanceof Element && /(auto|scroll)/.test(getComputedStyle(el).overflowY)) return el;
    el = el.parentNode ?? (el instanceof ShadowRoot ? el.host : null);
  }
  return document.documentElement;
}

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** Tab stays inside an open dialog. The primitives' own trap compares against
 *  `document.activeElement`, which is the host element here, so it never wraps. */
function keepTabInDialog(e: KeyboardEvent): void {
  if (e.key !== 'Tab' || !portal) return;
  const dialogs = portal.querySelectorAll<HTMLElement>('[role="dialog"], [role="alertdialog"]');
  const dialog = dialogs[dialogs.length - 1];
  if (!dialog) return;
  const stops = Array.from(dialog.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(el => el.getClientRects().length > 0);
  if (!stops.length) return;
  const active = activeElement();
  const first = stops[0];
  const last = stops[stops.length - 1];
  const inside = !!active && dialog.contains(active);
  if (e.shiftKey ? (!inside || active === first) : (!inside || active === last)) {
    e.preventDefault();
    (e.shiftKey ? last : first).focus();
  }
}

/**
 * Makes `node` ready and returns the element React renders into.
 * Standalone that is `node` itself and nothing else happens.
 */
export function prepare(node: Element | DocumentFragment, route?: ShellRoute): Element | DocumentFragment {
  if (!EMBEDDED) return node;
  shellPrefix = (route?.prefix ?? `${SHELL_APP}/dashboard`).replace(/\/+$/, '');
  at = inner(route?.path);
  root = node.getRootNode() as Document | ShadowRoot;
  frame = document.createElement('div');
  frame.setAttribute('data-klar-root', '');
  const app = document.createElement('div');
  app.setAttribute('data-klar-app', '');
  portal = document.createElement('div');
  portal.setAttribute('data-klar-portal', '');
  frame.append(app, portal);
  node.appendChild(frame);

  syncScheme();
  frame.addEventListener('keydown', keepTabInDialog, true);

  // The room the dashboard has is the shell's scrolling content box, not the
  // window: what was `100dvh` minus the header standalone reads `--klar-page-height` here.
  const box = scrollBox(node);
  const measure = () => frame?.style.setProperty('--klar-page-height', `${box.clientHeight}px`);
  measure();
  if (typeof ResizeObserver !== 'undefined') {
    const sized = new ResizeObserver(measure);
    sized.observe(box);
    cleanups.push(() => sized.disconnect());
  }
  frame.addEventListener('click', linkClick, true);
  frame.addEventListener('nav:action-request', innerRequest);
  listen(window, 'hashchange', hashWritten);
  window.setTimeout(hashWritten, 0); // an old address with a hash: after the shell's own start
  const scheme = new MutationObserver(syncScheme);
  scheme.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'style'] });
  cleanups.push(() => scheme.disconnect());
  listen(window.matchMedia('(prefers-color-scheme: dark)'), 'change', syncScheme);
  listen(window, 'focus', syncScheme);

  // Every overlay of the dashboard — the primitives', the widgets', a page's
  // own — is a portal to <body>. Inside the shell <body> is not ours and has
  // none of our styles: the same call lands in the dashboard's own portal node.
  const dom = ReactDOM as unknown as { createPortal: typeof ReactDOM.createPortal };
  const createPortal = dom.createPortal;
  dom.createPortal = ((children, container, key) =>
    createPortal(children, container === document.body && portal ? portal : container, key)) as typeof ReactDOM.createPortal;
  cleanups.push(() => { dom.createPortal = createPortal; });

  standing = true;
  setups.forEach(setup => cleanups.push(setup()));
  return app;
}
