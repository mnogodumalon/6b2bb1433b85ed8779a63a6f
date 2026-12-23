import { useParams } from 'react-router-dom';
import { EMBEDDED } from '@/lib/host';

/**
 * Workbench section pages (PLAN C2): `#/werkzeuge`, `#/dateien`. The SPA is
 * a host like the platform shell: it places the ReWe page widget next to the
 * dock column (`la-dock`, closed until an element sends `dock:open`), nothing
 * else. The widgets mount the Klar elements themselves (tools table, files) —
 * those come from the embed scripts in index.html, never from this bundle.
 *
 * Same layout as the shell's `createSectionPage` (react-webcomponents,
 * content-widget/src/sectionPage.ts): the dock is a full-height column flush
 * with the header bar and the right edge. Negative margins cancel the page
 * padding of <main> (`--la-page-vpadding`, `--la-page-hpadding`) above, right
 * and below; it sticks at the top of the center column (the scroll container),
 * and its height is the viewport minus the header bar (`--la-header-bar-height`,
 * published by la-header-bar-widget) — inside the app shell the height of the
 * shell's content box (`--klar-page-height`, lib/host.ts).
 */
const APPGROUP_ID = '6b2bb1433b85ed8779a63a6f';

function SectionLayout({ children }: { children: React.ReactNode }) {
  return (
    <div data-la-section-layout="" className="flex items-stretch gap-6 min-h-full">
      {children}
      {/* inside the app shell the shell's own dock takes `dock:open` (the event is composed and
          reaches both): a second column here drew every detail twice (Ci04, 22.12.2026) */}
      {!EMBEDDED && <la-dock
        className="sticky self-start shrink-0"
        style={{
          top: 0,
          margin: 'calc(-1 * var(--la-page-vpadding, 1.5rem)) calc(-1 * var(--la-page-hpadding, 1.5rem)) calc(-1 * var(--la-page-vpadding, 1.5rem)) 0',
          height: 'var(--klar-page-height, calc(100dvh - var(--la-header-bar-height, 0px)))',
        }}
      />}
    </div>
  );
}

const PAGE_CLASS = 'block flex-1 min-w-0';

/** `#/werkzeuge`, `#/werkzeuge/:appId/:identifier[/:tab]` (B6): with an identifier the widget shows the tool detail. */
export function ToolsPage() {
  const { appId, identifier, tab } = useParams();
  return (
    <SectionLayout>
      <la-tools-page-widget
        className={PAGE_CLASS}
        appgroup-id={APPGROUP_ID}
        app-id={appId}
        identifier={identifier}
        tab={tab}
      />
    </SectionLayout>
  );
}

/** `#/dateien`, `#/dateien/:appId/:identifier` (V2): the deep link opens that file's detail (file id `<appId>:<identifier>`). */
export function FilesPage() {
  const { appId, identifier } = useParams();
  return (
    <SectionLayout>
      <la-files-page-widget
        className={PAGE_CLASS}
        appgroup-id={APPGROUP_ID}
        app-id={appId}
        file-id={appId && identifier ? `${appId}:${identifier}` : undefined}
      />
    </SectionLayout>
  );
}

/**
 * `#/oeffentliche-seiten`, `#/oeffentliche-seiten/:appId/:slug[/:tab]` (0.0.690): the cards of
 * `la-klar-public-pages-page` next to the dock; a slug opens that page's detail in the dock.
 * The address has the tools' shape (the page's main app first). Mounted directly, not through
 * ReWe's public pages frame: it still mounts the older list and knows no
 * `identifier`/`tab` yet. The old admin page `#/verwaltung/oeffentliche-seiten` stays.
 */
export function PublicPagesPage() {
  const { slug, tab } = useParams();
  return (
    <SectionLayout>
      <la-klar-public-pages-page className={PAGE_CLASS} appgroup-id={APPGROUP_ID} page={slug} tab={tab} />
    </SectionLayout>
  );
}

/**
 * `#/ablaeufe`, `#/ablaeufe/:slug[/:tab]` (0.0.691): the cards of `la-klar-flows-page` next to the
 * dock; a slug opens that flow's detail (tabs Übersicht, Felder). It replaces „Abläufe verwalten“
 * (`#/verwaltung/ablaeufe` redirects here). Mounted directly — the platform shell has no flows
 * section yet. The flows themselves stay this dashboard's React pages (`#/intents/…`).
 */
export function FlowsPage() {
  const { slug, tab } = useParams();
  return (
    <SectionLayout>
      <la-klar-flows-page className={PAGE_CLASS} appgroup-id={APPGROUP_ID} flow={slug} tab={tab} />
    </SectionLayout>
  );
}
