import { lazy, Suspense, useCallback, useState } from 'react';
import { Activity, Boxes, ChartNoAxesCombined, ChevronRight, Database, Files as FilesIcon, LogOut, Menu, MessageSquare, Moon, Network, ShieldCheck, Sun, X } from 'lucide-react';
import { getRayfinClient } from '@/lib/rayfin-client';
import { useAuth } from '@/hooks/auth.context';
import { useAppTheme } from '@/hooks/use-theme';
import { useResource } from '@/hooks/use-resource';
import { Overview } from '@/components/overview';
import { Orders } from '@/components/orders';
import { Files } from '@/components/files';
import { Assistant } from '@/components/assistant';
import { Architecture } from '@/components/architecture';
import { Failure, Feature, Loading, Panel } from '@/components/feature';

const Health = lazy(() => import('@/components/health').then(module => ({ default: module.Health })));

const pages = [
  { id: 'overview', label: 'Operating picture', icon: ChartNoAxesCombined, accent: 'teal', section: 'Workspace', description: 'Review Contoso’s regional sales, depot fulfillment, and component stock before planning the day.' },
  { id: 'orders', label: 'Order workbench', icon: Boxes, accent: 'blue', section: 'Workspace', description: 'Coordinate customer orders for industrial components. Save status and notes from intake to dispatch.' },
  { id: 'files', label: 'Document locker', icon: FilesIcon, accent: 'amber', section: 'Workspace', description: 'Keep your delivery instructions and supporting documents in a private locker, separate from orders.' },
  { id: 'assistant', label: 'AI assistant', icon: MessageSquare, accent: 'violet', section: 'Workspace', description: 'Ask about authorized customer orders with Foundry, or shared sales performance with Fabric IQ.' },
  { id: 'features', label: 'Feature map', icon: Database, accent: 'blue', section: 'Reference', description: 'Explore Contoso’s team workflows, connected services, and access policies.' },
  { id: 'architecture', label: 'Architecture', icon: Network, accent: 'violet', section: 'Reference', description: 'Trace Contoso’s workflows from Microsoft sign-in to their data sources and authorization boundaries.' },
];
const features = [
  ['Order workbench', 'Rayfin Data + Fabric SQL Database', 'Order coordinators create customer orders and save status/notes. Operators work on their own records; signed administrators can read, update, and delete across owners.'],
  ['Revenue by region', 'Native semantic-model connector', 'Sales leads compare revenue, order counts, and average order value using governed Power BI measures, not the operational order list.'],
  ['Annual revenue chart', 'Native Warehouse connector', 'Planners review monthly sales across regions. Read-only warehouse rows are grouped by month in the browser.'],
  ['Fulfillment pulse', 'Native Lakehouse connector', 'Dispatch teams inspect depot on-time rates and exceptions from a Delta-backed SQL table. This is a report, not shipment tracking or dispatch automation.'],
  ['Inventory watch', 'Native external SQL Database connector', 'Supply planners compare component availability with reorder levels in a separate inventory database. The app does not reserve stock or place purchase orders.'],
  ['Document locker', 'Rayfin Storage', 'Each coordinator can upload, list, download, and delete private OneLake-backed files. Files are not linked to orders or shared with the assistants; administrators remain owner-only.'],
  ['AI assistant', 'Foundry + native Fabric IQ connector', 'Foundry reviews at most 100 caller-authorized orders; Fabric IQ questions the selected Power BI sales model. Provider context stays separate. Both return read-only answers to review, not actions.'],
  ['Administration', 'Dynamic custom claims', 'An approved SQL operator manages entitlements. A trusted authClaims function signs the Memberships lookup result; the browser cannot promote its own user.'],
  ['Application health', 'Rayfin Observability + Fabric Lakehouse', 'App administrators inspect real collected telemetry through sanitized, scheduled Fabric snapshots. Missing signals are not healthy uptime, and the management probe is not an end-to-end availability test.'],
];

export default function App() {
  const { session } = useAuth();
  return <Hub key={session?.user?.id} />;
}

function Hub() {
  const { session } = useAuth();
  const [page, setPage] = useState('overview');
  const [navigationOpen, setNavigationOpen] = useState(false);
  const { isDark, toggleTheme } = useAppTheme();
  const claims = useResource(useCallback(async () => {
    const value = await (await getRayfinClient()).auth.getClaims();
    if (value.appRole !== 'admin' && value.appRole !== 'operator') {
      throw new Error('The signed appRole claim is missing. Enable dynamic claims and deploy the claims provider in a supported Fabric region, then sign in again.');
    }
    return value;
  }, []));
  const admin = claims.data?.appRole === 'admin';
  const activePage = pages.find(item => item.id === page);
  function navigate(nextPage: string) {
    setPage(nextPage);
    setNavigationOpen(false);
    if (navigationOpen) document.getElementById('main-content')?.focus({ preventScroll: true });
  }
  return <div className="min-h-full bg-background font-base text-300">
    <a href="#main-content" className="sr-only focus:not-sr-only focus:fixed focus:left-400 focus:top-400 focus:z-50 focus:rounded-lg focus:bg-card focus:p-400">Skip to content</a>
    <div className="hub-layout mx-auto grid min-h-screen max-w-hub">
      <aside className="hub-rail flex flex-col bg-rail text-rail-foreground lg:sticky lg:top-0 lg:h-screen">
        <div className="flex items-center gap-300 px-500 py-500 lg:px-600 lg:py-800">
          <span className="rounded-xl border border-rail-muted/30 bg-rail-active/10 p-300 text-rail-active"><Activity aria-hidden="true" className="icon-size-400" /></span>
          <div className="min-w-0 flex-1"><p className="font-heading text-400 font-semibold tracking-tight">Contoso Operations</p><p className="mt-100 text-200 text-rail-muted">Components. Customers. Coordination.</p></div>
          <button aria-label="Toggle navigation" aria-expanded={navigationOpen} aria-controls="primary-navigation" className="flex min-h-control items-center justify-center rounded-lg border border-rail-muted/30 p-300 text-rail-foreground hover:bg-rail-foreground/10 lg:hidden" onClick={() => setNavigationOpen(open => !open)}>{navigationOpen ? <X aria-hidden="true" className="icon-size-300" /> : <Menu aria-hidden="true" className="icon-size-300" />}</button>
        </div>
        <nav id="primary-navigation" aria-label="Main navigation" className={`${navigationOpen ? 'flex' : 'hidden'} flex-wrap gap-200 px-300 pb-400 lg:flex lg:flex-col lg:gap-500 lg:px-400`}>
          {['Workspace', 'Reference'].map(section => <div key={section} className="contents lg:block">
            <p className="mb-300 hidden px-300 font-monospace text-200 uppercase tracking-widest text-rail-muted lg:block">{section}</p>
            <div className="contents lg:grid lg:gap-100">{pages.filter(item => item.section === section).map(item => <button key={item.id} aria-current={page === item.id ? 'page' : undefined}
              className={`flex min-h-control items-center gap-300 rounded-xl px-300 py-300 text-left font-medium transition-colors ${page === item.id ? 'bg-rail-active text-rail-active-foreground' : 'text-rail-muted hover:bg-rail-foreground/10 hover:text-rail-foreground'}`}
              onClick={() => navigate(item.id)}><item.icon aria-hidden="true" data-accent={item.accent} className="nav-accent accent-scope icon-size-300 shrink-0" /><span className="flex-1">{item.label}</span>{page === item.id && <ChevronRight aria-hidden="true" className="hidden icon-size-200 lg:block" />}</button>)}</div>
          </div>)}
          {admin && <button aria-current={page === 'admin' ? 'page' : undefined} className={`flex min-h-control items-center gap-300 rounded-xl px-300 py-300 text-left font-medium ${page === 'admin' ? 'bg-rail-active text-rail-active-foreground' : 'text-rail-muted hover:bg-rail-foreground/10'}`} onClick={() => navigate('admin')}><ShieldCheck aria-hidden="true" className="icon-size-300" />Administration</button>}
        </nav>
        <div className="mt-auto hidden p-400 lg:block">
          <div className="rounded-xl border border-rail-muted/20 bg-rail-foreground/5 p-400">
            <ShieldCheck aria-hidden="true" className="mb-300 icon-size-300 text-rail-active" />
            <p className="text-300 font-medium">From component to customer.</p>
            <p className="mt-200 text-200 leading-300 text-rail-muted">Customer orders, regional insights, and delivery coordination. One workspace, clear permissions.</p>
            <p className="mt-400 border-t border-rail-muted/20 pt-300 font-monospace text-200 text-rail-muted">Rayfin × Microsoft Fabric</p>
          </div>
        </div>
      </aside>
      <div className="min-w-0">
        <header className="flex min-h-header flex-wrap items-center justify-between gap-300 border-b bg-card/80 px-500 py-400 md:px-800">
          <p className="flex items-center gap-200 text-200 text-muted-foreground"><span>Contoso</span><ChevronRight aria-hidden="true" className="icon-size-200" /><span className="font-medium text-foreground">{activePage?.section || 'Administration'}</span></p>
          <div className="flex flex-wrap items-center gap-200">
            <Feature>{claims.loading ? 'Checking claims' : claims.error ? 'Claims unavailable' : admin ? 'Administrator' : 'Operator'}</Feature>
            <span aria-hidden="true" className="mx-200 hidden h-500 border-l sm:block" />
            <button className="secondary-button" aria-label="Toggle color theme" onClick={toggleTheme}>{isDark ? <Sun aria-hidden="true" className="icon-size-200" /> : <Moon aria-hidden="true" className="icon-size-200" />}</button>
            <button className="secondary-button" onClick={() => void getRayfinClient().then(client => client.auth.signOut())}><LogOut aria-hidden="true" className="icon-size-200" />Sign out</button>
          </div>
        </header>
      <main id="main-content" tabIndex={-1} data-accent={activePage?.accent ?? 'teal'} className="accent-scope min-w-0 px-400 py-600 md:px-800 md:py-800 xl:px-1000">
        <div className="mb-800 flex flex-wrap items-end justify-between gap-500">
          <div>
            <p className="accent-icon mb-300 flex items-center gap-300 font-monospace text-200 uppercase tracking-widest"><span aria-hidden="true" className="accent-dot h-100 w-600" />{activePage?.section || 'Administration'} / {String(pages.findIndex(item => item.id === page) + 1 || 7).padStart(2, '0')}</p>
            <h1 className="font-heading text-hero-800 leading-hero-800 font-semibold tracking-tight md:text-hero-900 md:leading-hero-900">{page === 'admin' ? 'Health you can inspect.' : activePage?.label}</h1>
            <p className="mt-300 max-w-2xl text-400 leading-500 text-muted-foreground">{page === 'admin' ? 'Inspect the health of Contoso’s application, not its depots or orders, and review your signed administrator permissions.' : activePage?.description}</p>
          </div>
          <span className="inline-flex items-center gap-200 rounded-full bg-muted px-300 py-200 text-200 font-medium text-muted-foreground">{page === 'admin' ? 'Application telemetry' : 'Contoso operations'}</span>
        </div>
        {claims.error && <Failure message={`Cannot validate custom claims: ${claims.error}`} />}
        {page === 'overview' && <Overview />}
        {page === 'orders' && <Orders admin={admin} />}
        {page === 'files' && <Files />}
        {page === 'assistant' && <Assistant />}
        {page === 'architecture' && <Architecture />}
        {page === 'features' && <Panel title="How Contoso uses this app" feature="Workflows and capabilities">
          <p className="mb-500 leading-400 text-muted-foreground">Contoso’s operations span field sensors, control panels, gateways, and power modules across North, South, East, and West regions. Order coordinators manage customer work, sales leads review regional performance, and supply and dispatch teams inspect stock and depot reports.</p>
          <div className="grid gap-500 md:grid-cols-2">{features.map(([name, feature, description], index) => <article key={name} data-accent={['blue', 'violet', 'teal', 'amber'][index % 4]} className="accent-scope accent-panel rounded-xl border bg-background/50 p-500">
            <div className="mb-400 flex items-center justify-between"><span className="accent-icon font-monospace text-200">{String(index + 1).padStart(2, '0')}</span><Database aria-hidden="true" className="accent-icon icon-size-300" /></div>
            <h3 className="mb-300 font-heading text-400 font-semibold">{name}</h3><Feature>{feature}</Feature><p className="mt-400 leading-400 text-muted-foreground">{description}</p>
          </article>)}</div><p className="mt-500 text-200 text-muted-foreground">Operational edits do not update the separate analytics datasets; documents are not order attachments; AI does not execute actions. Eventhouse and Fabric Data Agent are not included. Fabric IQ is a separate managed connector. Repo access does not grant cloud permissions.</p>
          <p className="mt-400 break-all text-200 text-muted-foreground">Your Rayfin subject for trusted role administration: <code>{session?.user?.id}</code></p>
        </Panel>}
        {page === 'admin' && admin && <div className="grid gap-600"><Suspense fallback={<Loading>Opening health reports...</Loading>}><Health /></Suspense><Panel title="Verified administrator context" feature="Signed appRole claim">
          <p className="mb-500 leading-400">This view is enabled by a signed custom claim, not a local role toggle. The operational SQL API independently enforces the same claim. Analytics are shared aggregates; private documents remain owner-only even for admins.</p>
          <dl className="grid gap-300"><dt className="text-muted-foreground">App role</dt><dd className="font-monospace">{claims.data?.appRole}</dd><dt className="text-muted-foreground">Entitlement authority</dt><dd>Memberships table · server-side lookup · no browser write permissions</dd></dl>
          <p className="mt-500 text-muted-foreground">Use the repository's administration script to change entitlements, then sign out and back in. Never grant every app user workspace Admin access just to open this view.</p>
        </Panel></div>}
        <footer className="mt-800 flex flex-wrap justify-between gap-200 border-t pt-500 font-monospace text-200 text-muted-foreground"><span>Contoso Operations</span><span>{page === 'admin' ? 'Application telemetry' : 'Sample business data'}</span></footer>
      </main>
      </div>
    </div>
  </div>;
}
