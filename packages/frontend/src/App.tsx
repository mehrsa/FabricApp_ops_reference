import { useCallback, useState } from 'react';
import { Activity, Boxes, ChartNoAxesCombined, Database, Files as FilesIcon, LogOut, MessageSquare, Moon, ShieldCheck, Sun } from 'lucide-react';
import { getRayfinClient } from '@/lib/rayfin-client';
import { useAuth } from '@/hooks/auth.context';
import { useAppTheme } from '@/hooks/use-theme';
import { useResource } from '@/hooks/use-resource';
import { Overview } from '@/components/overview';
import { Orders } from '@/components/orders';
import { Files } from '@/components/files';
import { Assistant } from '@/components/assistant';
import { Failure, Feature, Panel } from '@/components/feature';

const pages = [
  { id: 'overview', label: 'Operating picture', icon: ChartNoAxesCombined },
  { id: 'orders', label: 'Order workbench', icon: Boxes },
  { id: 'files', label: 'Document locker', icon: FilesIcon },
  { id: 'assistant', label: 'AI assistant', icon: MessageSquare },
  { id: 'features', label: 'Feature map', icon: Database },
];
const features = [
  ['Order workbench', 'Rayfin Data + Fabric SQL Database', 'Persistent create, read, update, and delete. Server-side owner_id policies; appRole=admin can access all owners.'],
  ['Revenue by region', 'Native semantic-model connector', 'Delegated DAX queries use the model’s Total Revenue, Total Orders, and Average order value measures.'],
  ['Annual revenue chart', 'Native Warehouse connector', 'Read-only MonthlySales entity; values are grouped by month in the browser.'],
  ['Fulfillment pulse', 'Native Lakehouse connector', 'Reads the Lakehouse SQL analytics endpoint over an ingested Delta table. It does not read Lakehouse files.'],
  ['Inventory watch', 'Native external SQL Database connector', 'Reads the separate Inventory database, not the app-managed operational database.'],
  ['Document locker', 'Rayfin Storage', 'Owner-scoped upload, download, list, and delete; durable OneLake storage.'],
  ['AI assistant', 'Rayfin Functions + Azure OpenAI / Foundry', 'Server-side, read-only grounding in caller-authorized operational records. Model configuration supplied separately.'],
  ['Administration', 'Dynamic custom claims', 'A trusted authClaims function looks up Memberships through parameterized SQL. Memberships have no client write permission.'],
];

export default function App() {
  const { session } = useAuth();
  return <Hub key={session?.user?.id} />;
}

function Hub() {
  const { session } = useAuth();
  const [page, setPage] = useState('overview');
  const { isDark, toggleTheme } = useAppTheme();
  const claims = useResource(useCallback(async () => {
    const value = await (await getRayfinClient()).auth.getClaims();
    if (value.appRole !== 'admin' && value.appRole !== 'operator') {
      throw new Error('The signed appRole claim is missing. Enable dynamic claims and deploy the claims provider in a supported Fabric region, then sign in again.');
    }
    return value;
  }, []));
  const admin = claims.data?.appRole === 'admin';
  return <div className="min-h-full bg-background font-base text-300">
    <header className="border-b bg-card">
      <div className="mx-auto flex max-w-screen-2xl flex-wrap items-center justify-between gap-400 px-600 py-500">
        <div className="flex items-center gap-400"><span className="rounded-xl bg-primary p-300 text-primary-foreground"><Activity className="icon-size-400" /></span>
          <div><p className="font-heading text-500 font-semibold">Fabric Operations Hub</p><p className="text-200 text-muted-foreground">Operational intelligence, connected.</p></div></div>
        <div className="flex items-center gap-400"><Feature>{claims.loading ? 'Checking claims' : claims.error ? 'Claims unavailable' : admin ? 'Administrator' : 'Operator'}</Feature>
          <button className="secondary-button" aria-label="Toggle color theme" onClick={toggleTheme}>{isDark ? <Sun className="icon-size-200" /> : <Moon className="icon-size-200" />}</button>
          <button className="secondary-button" onClick={() => void getRayfinClient().then(client => client.auth.signOut())}><LogOut className="icon-size-200" />Sign out</button>
        </div>
      </div>
    </header>
    <div className="hub-layout mx-auto grid max-w-screen-2xl gap-600 px-600 py-600">
      <aside><nav aria-label="Main navigation" className="flex flex-wrap gap-200 lg:flex-col">{pages.map(item => <button key={item.id} aria-current={page === item.id ? 'page' : undefined}
        className={`flex items-center gap-300 rounded-lg px-400 py-300 text-left transition-colors ${page === item.id ? 'bg-primary text-primary-foreground' : 'hover:bg-muted'}`}
        onClick={() => setPage(item.id)}><item.icon className="icon-size-300" />{item.label}</button>)}
        {admin && <button aria-current={page === 'admin' ? 'page' : undefined} className="secondary-button mt-500" onClick={() => setPage('admin')}><ShieldCheck className="icon-size-300" />Administration</button>}
      </nav><div className="mt-800 rounded-xl border p-400 text-200 text-muted-foreground"><p className="mb-200 font-semibold text-foreground">A working feature showcase</p>Every badge names the feature behind the screen. All business data is synthetic.</div></aside>
      <main className="min-w-0">
        <div className="mb-600 flex flex-wrap items-end justify-between gap-400"><div>
          <p className="mb-200 text-200 font-medium uppercase tracking-widest text-primary">Rayfin × Microsoft Fabric</p>
          <h1 className="font-heading text-hero-800 font-semibold">{page === 'admin' ? 'Access you can explain.' : pages.find(item => item.id === page)?.label}</h1>
          <p className="mt-200 text-muted-foreground">{page === 'overview' ? 'From the analytics estate to the next operational action.' : 'Real services. Explicit permissions. No simulated success.'}</p>
        </div><span className="text-200 text-muted-foreground">Synthetic demo environment</span></div>
        {claims.error && <Failure message={`Cannot validate custom claims: ${claims.error}`} />}
        {page === 'overview' && <Overview />}
        {page === 'orders' && <Orders admin={admin} />}
        {page === 'files' && <Files />}
        {page === 'assistant' && <Assistant />}
        {page === 'features' && <Panel title="What powers each experience" feature="Feature transparency">
          <div className="grid gap-500 md:grid-cols-2">{features.map(([name, feature, description]) => <article key={name} className="rounded-xl border p-500">
            <h2 className="mb-300 font-heading text-400 font-semibold">{name}</h2><Feature>{feature}</Feature><p className="mt-300 leading-400 text-muted-foreground">{description}</p>
          </article>)}</div><p className="mt-500 text-200 text-muted-foreground">Eventhouse and Data Agent were explicitly excluded. Both roles use Foundry only. Repo access does not grant cloud permissions: each deployer needs the documented Fabric capacity, workspace access, and package access.</p>
          <p className="mt-400 break-all text-200 text-muted-foreground">Your Rayfin subject for trusted role administration: <code>{session?.user?.id}</code></p>
        </Panel>}
        {page === 'admin' && admin && <Panel title="Verified administrator context" feature="Signed appRole claim">
          <p className="mb-500 leading-400">This view is enabled by a signed custom claim, not a local role toggle. The operational SQL API independently enforces the same claim. Analytics are shared demonstration aggregates; private documents remain owner-only even for admins.</p>
          <dl className="grid gap-300"><dt className="text-muted-foreground">App role</dt><dd className="font-monospace">{claims.data?.appRole}</dd><dt className="text-muted-foreground">Entitlement authority</dt><dd>Memberships table · server-side lookup · no browser write permissions</dd></dl>
          <p className="mt-500 text-muted-foreground">Use the repository's administration script to change entitlements, then sign out and back in. Never grant every app user workspace Admin access just to open this view.</p>
        </Panel>}
      </main>
    </div>
  </div>;
}
