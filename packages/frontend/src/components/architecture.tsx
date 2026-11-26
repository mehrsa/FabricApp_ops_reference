import { useId } from 'react';
import { ArrowRight, Bot, CloudUpload, Database, Files, KeyRound, Layers, LockKeyhole, Monitor, ShieldCheck, type LucideIcon } from 'lucide-react';
import { Feature, Panel } from './feature';

const paths = [
  {
    id: '01',
    title: 'Operational records',
    icon: Database,
    identity: 'Signed user + appRole',
    steps: [
      ['Order workbench', 'Typed Rayfin Data queries and create, update, delete operations.'],
      ['Data API Builder', 'Server-side policies check the signed subject and appRole on each operation.'],
      ['App-managed Fabric SQL Database', 'WorkOrder records and Memberships entitlements. Separate from the inventory source.'],
    ],
    boundary: 'Operators access their own orders. Admins can read, update, and delete across owners; creation still requires the current user as owner. The seedMyOrders function seeds personal demo orders through the caller-scoped Data client. Memberships have no browser write permission.',
  },
  {
    id: '02',
    title: 'Shared analytics',
    icon: Layers,
    identity: 'Application / delegated',
    steps: [
      ['Operating picture', 'Typed connectors read four independently provisioned demo sources.'],
    ],
    branches: [
      ['warehouse · application auth', 'GraphQL → FabricOpsWarehouse → MonthlySales.'],
      ['lakehouse · application auth', 'GraphQL → Lakehouse SQL analytics endpoint → Fulfillment Delta table.'],
      ['inventory · application auth', 'GraphQL → FabricOpsInventory, a separate Fabric SQL Database → Inventory.'],
      ['metrics · delegated auth', 'Native executeQuery → FabricOpsMetrics Power BI model → governed DAX measures.'],
    ],
    boundary: 'The GraphQL and semantic-model routes are parallel, not a chain. All are read-only here. Lakehouse access is SQL-visible tables only, not its Files area.',
  },
  {
    id: '03',
    title: 'Private documents',
    icon: Files,
    identity: 'Signed user subject',
    steps: [
      ['Document locker', 'Typed Storage client uploads, lists, downloads, and deletes attachments.'],
      ['Rayfin Storage authorization', 'Attachment policy requires the signed subject to match owner_id. Maximum file size: 10 MB.'],
      ['Workload-managed OneLake', 'Durable file content, separate from the analytics Lakehouse and operational order records.'],
    ],
    boundary: 'Files remain owner-only, including for administrators. The assistant does not receive document content.',
  },
  {
    id: '04',
    title: 'Grounded AI assistant',
    icon: Bot,
    identity: 'Caller scope / delegated model access',
    steps: [
      ['Select a provider', 'Foundry answers operational order questions; Fabric IQ answers questions over the verified FabricOpsMetrics Power BI model. Histories and context stay separate.'],
      ['Foundry → askAssistant Function', 'The caller-scoped Data client reads at most 100 WorkOrder records. The configured Azure OpenAI deployment receives that authorized snapshot.'],
      ['Fabric IQ → native connector', 'The authenticated BaaS route invokes the managed Fabric IQ adapter using delegated Power BI access. The selected model ID is an explicit tool argument, not an endpoint.'],
    ],
    boundary: 'Foundry secrets stay server-side; that function has no analytics or file access. Fabric IQ receives no WorkOrder snapshot or private documents. Power BI model permissions are separate from appRole and order ownership. IQ conversations remain in page state, preserve complete tool results, and support progress and cooperative cancellation. Returned queries are displayed as text, never executed.',
  },
];

function DiagramNode({ x, y, width = 260, height = 104, icon: Icon, title, lines, kind = 'service' }: {
  x: number;
  y: number;
  width?: number;
  height?: number;
  icon: LucideIcon;
  title: string;
  lines: string[];
  kind?: 'service' | 'screen' | 'store' | 'external';
}) {
  return <g transform={`translate(${x} ${y})`}>
    {kind === 'store' ? <>
      <path d={`M0 12 C0 -4 ${width} -4 ${width} 12 V${height - 12} C${width} ${height + 4} 0 ${height + 4} 0 ${height - 12} Z`} className="fill-card stroke-primary/50" />
      <path d={`M0 12 C0 28 ${width} 28 ${width} 12`} className="fill-none stroke-primary/50" />
    </> : <rect width={width} height={height} rx="12" className={kind === 'screen' ? 'fill-card stroke-border' : kind === 'external' ? 'fill-background stroke-foreground/60' : 'fill-card stroke-primary/50'} />}
    <Icon x={18} y={kind === 'store' ? 33 : 19} width={22} height={22} className={kind === 'external' ? 'text-foreground' : 'text-primary'} aria-hidden="true" />
    <text x={50} y={kind === 'store' ? 49 : 35} className="fill-foreground font-heading text-400 font-semibold">{title}</text>
    {lines.map((line, index) => <text key={line} x={18} y={(kind === 'store' ? 74 : 61) + index * 20} className="fill-muted-foreground text-300">{line}</text>)}
  </g>;
}

function ArchitectureDiagram() {
  const id = useId();
  const arrow = `${id}-request`;
  const externalArrow = `${id}-external`;
  const flow = (d: string, label: string, external = false) => <path key={label} d={d} aria-label={label}
    data-flow={label} fill="none" strokeWidth="2" strokeLinejoin="round"
    className={external ? 'stroke-foreground/70' : 'stroke-primary'}
    markerEnd={`url(#${external ? externalArrow : arrow})`} />;

  return <figure className="overflow-hidden rounded-2xl border bg-card" aria-labelledby={`${id}-caption`}>
    <div className="flex flex-wrap items-center justify-between gap-300 border-b px-500 py-400">
      <span className="flex items-center gap-200 text-200 font-medium"><LockKeyhole aria-hidden="true" className="icon-size-200 text-primary" />Authenticated by design</span>
      <div className="flex flex-wrap gap-400 text-200 text-muted-foreground" aria-label="Diagram legend">
        <span className="flex items-center gap-200"><ArrowRight aria-hidden="true" className="icon-size-300 text-primary" />Request / data flow</span>
        <span className="flex items-center gap-200"><span className="w-600 border-t border-dashed border-primary" />Trust boundary</span>
        <span className="flex items-center gap-200"><Database aria-hidden="true" className="icon-size-200 text-primary" />Durable source</span>
      </div>
    </div>
    <div className="overflow-x-auto p-300 md:p-500" tabIndex={0} role="region" aria-label="Architecture diagram; scroll horizontally on smaller screens">
      <svg viewBox="0 0 1160 1312" className="architecture-canvas w-full font-base" role="img" aria-labelledby={`${id}-title ${id}-description`}>
        <title id={`${id}-title`}>Fabric Operations Hub architecture flow</title>
        <desc id={`${id}-description`}>Microsoft Entra ID authenticates the protected React app. A signed Rayfin session includes appRole from Memberships. The app branches into four service paths: order workbench through Data API Builder to an app-managed SQL database; shared analytics through parallel GraphQL and delegated DAX connectors to four independent sources; private documents through owner-scoped Storage to OneLake; and an AI assistant with two selectable routes. Foundry uses a caller-scoped Function and authorized WorkOrder snapshot to an external Azure OpenAI model. Fabric IQ uses the native delegated connector to question the same FabricOpsMetrics Power BI model shown in analytics, without receiving operational orders or files. Arrows show outgoing requests; responses return on the same routes. The dashed Fabric boundary separates the browser from server authorization, and the Foundry model sits outside Fabric.</desc>
        <defs>
          <marker id={arrow} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0 L10 5 L0 10 Z" className="fill-primary" /></marker>
          <marker id={externalArrow} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0 L10 5 L0 10 Z" className="fill-foreground/70" /></marker>
          <pattern id={`${id}-grid`} width="24" height="24" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r="1" className="fill-border" /></pattern>
        </defs>
        <rect width="1160" height="1312" fill={`url(#${id}-grid)`} />
        <text x="48" y="32" className="fill-primary font-monospace text-200 font-semibold">01 / ESTABLISH IDENTITY</text>
        {flow('M308 120 H368', 'Microsoft Entra ID to protected app')}
        {flow('M668 120 H800', 'Protected app to signed Rayfin session')}
        <text x="700" y="106" className="fill-muted-foreground text-200">claims</text>
        <DiagramNode x={48} y={68} icon={KeyRound} title="Microsoft Entra ID" lines={['Fabric SSO or Microsoft sign-in', 'Password authentication disabled']} />
        <DiagramNode x={368} y={68} width={300} icon={Monitor} title="Protected React + Vite app" lines={['Auth bootstrap → provider → AuthGate', 'No app content before sign-in']} />
        <DiagramNode x={800} y={68} width={310} icon={ShieldCheck} title="Signed Rayfin session" lines={['authClaims reads Memberships', 'Subject + appRole: operator / admin']} />

        <path d="M518 172 V220 H20 V1002" className="fill-none stroke-primary/40" strokeWidth="2" />
        <text x="48" y="213" className="fill-muted-foreground text-200">One authenticated app · four independent paths</text>
        <rect x="332" y="250" width="804" height="1046" rx="20" className="fill-primary/5 stroke-primary/50" strokeDasharray="7 5" />
        <text x="358" y="282" className="fill-primary font-monospace text-200 font-semibold">MICROSOFT FABRIC / SERVER AUTHORIZATION</text>
        <text x="48" y="282" className="fill-muted-foreground font-monospace text-200">USER EXPERIENCE</text>
        <text x="368" y="311" className="fill-muted-foreground text-200">Typed Rayfin services</text>
        <text x="800" y="311" className="fill-muted-foreground text-200">Independent durable sources</text>

        {flow('M20 400 H48', 'Authenticated app to order workbench')}
        {flow('M308 400 H368', 'Order workbench to Data API Builder')}
        {flow('M668 400 H800', 'Data API Builder to operational SQL')}
        <text x="685" y="386" className="fill-primary text-200">CRUD</text>
        <DiagramNode x={48} y={348} kind="screen" icon={Database} title="Order workbench" lines={['01 / Operational records', 'Read · create · update · delete']} />
        <DiagramNode x={368} y={348} width={300} icon={ShieldCheck} title="Data API Builder" lines={['Signed subject + appRole policies', 'Operator: own rows · admin: all rows']} />
        <DiagramNode x={800} y={340} width={310} height={120} kind="store" icon={Database} title="App-managed SQL database" lines={['WorkOrder + Memberships', 'Memberships: no browser writes']} />

        {flow('M20 560 H48', 'Authenticated app to operating picture')}
        {flow('M308 560 H368', 'Operating picture to parallel connectors')}
        <DiagramNode x={48} y={508} kind="screen" icon={Layers} title="Operating picture" lines={['02 / Shared analytics', 'Four read-only demo sources']} />
        <DiagramNode x={368} y={508} width={300} height={144} icon={Layers} title="Parallel connectors" lines={['GraphQL: application auth', 'executeQuery: delegated DAX', 'Separate routes, never a chain']} />
        <path d="M668 560 H738 M738 530 V834" className="fill-none stroke-primary" strokeWidth="2" />
        {flow('M738 530 H800', 'GraphQL connector to Warehouse')}
        {flow('M738 630 H800', 'GraphQL connector to Lakehouse SQL endpoint')}
        {flow('M738 732 H800', 'GraphQL connector to inventory SQL database')}
        {flow('M738 834 H800', 'Delegated DAX connector to Power BI model')}
        <DiagramNode x={800} y={494} width={310} height={68} kind="store" icon={Database} title="FabricOpsWarehouse" lines={[]} />
        <text x="818" y="584" className="fill-muted-foreground text-200">MonthlySales · GraphQL / application</text>
        <DiagramNode x={800} y={596} width={310} height={68} kind="store" icon={Database} title="FabricOpsLakehouse" lines={[]} />
        <text x="818" y="686" className="fill-muted-foreground text-200">Fulfillment · SQL endpoint / application</text>
        <DiagramNode x={800} y={698} width={310} height={68} kind="store" icon={Database} title="FabricOpsInventory" lines={[]} />
        <text x="818" y="788" className="fill-muted-foreground text-200">Inventory · separate SQL / application</text>
        <DiagramNode x={800} y={800} width={310} height={68} icon={Layers} title="FabricOpsMetrics" lines={['Power BI model · DAX / delegated']} />

        {flow('M20 860 H48', 'Authenticated app to document locker')}
        {flow('M308 860 H368', 'Document locker to Storage authorization')}
        {flow('M668 860 H744 V919 H800', 'Storage to workload-managed OneLake')}
        <DiagramNode x={48} y={808} kind="screen" icon={Files} title="Document locker" lines={['03 / Private documents', 'Upload · list · download · delete']} />
        <DiagramNode x={368} y={808} width={300} icon={LockKeyhole} title="Storage authorization" lines={['Signed subject must match owner_id', 'Owner-only, even for admins · 10 MB']} />
        <DiagramNode x={800} y={884} width={310} height={88} kind="store" icon={Files} title="Workload-managed OneLake" lines={['Private files · not analytics Lakehouse']} />

        {flow('M20 1002 H48', 'Authenticated app to AI assistant')}
        {flow('M308 1002 H368', 'AI assistant to askAssistant function')}
        <DiagramNode x={48} y={950} kind="screen" icon={Bot} title="AI assistant" lines={['04 / Grounded answers', 'Provider: Foundry / Fabric IQ']} />
        <DiagramNode x={368} y={950} width={300} height={120} icon={Bot} title="askAssistant Function" lines={['Caller-scoped WorkOrder snapshot', 'At most 100 authorized records', 'Read-only · no analytics or files']} />
        <path d="M518 950 V936 H710 V470 H955 V460" className="fill-none stroke-card" strokeWidth="8" />
        {flow('M518 950 V936 H710 V470 H955 V460', 'Caller-scoped Function reads authorized WorkOrders')}
        <text x="530" y="932" className="fill-muted-foreground text-200">Caller-authorized read</text>
        <rect x="770" y="986" width="366" height="130" rx="16" className="fill-background stroke-foreground/60" strokeDasharray="7 5" />
        <text x="800" y="1008" className="fill-muted-foreground font-monospace text-200">EXTERNAL / AZURE</text>
        {flow('M668 1040 H800', 'Function sends question and authorized snapshot to Azure OpenAI', true)}
        <DiagramNode x={800} y={1020} width={310} height={78} kind="external" icon={Bot} title="Azure OpenAI / Foundry" lines={['Model deployment · server-side secrets']} />
        {flow('M308 1002 H338 V1204 H368', 'AI assistant to Fabric IQ connector')}
        <text x="48" y="1128" className="fill-muted-foreground text-200">Separate provider context</text>
        <text x="368" y="1128" className="fill-primary font-monospace text-200 font-semibold">OR / FABRIC IQ · DELEGATED MODEL QUESTIONS</text>
        <DiagramNode x={368} y={1152} width={300} icon={Bot} title="Fabric IQ MCP connector" lines={['App session → managed IQ adapter', 'Progress · cancellation · full history']} />
        {flow('M668 1204 H800', 'Fabric IQ connector queries selected Power BI model')}
        <text x="685" y="1190" className="fill-primary text-200">AskPowerBI</text>
        <DiagramNode x={800} y={1152} width={310} icon={Layers} title="FabricOpsMetrics" lines={['Same Power BI model as analytics', 'Model permissions · no order context']} />
      </svg>
    </div>
    <figcaption id={`${id}-caption`} className="border-t bg-muted/40 px-500 py-400 text-200 leading-300 text-muted-foreground">
      Follow arrows from the browser to the service and source. Responses return along the same route. Analytics branches run in parallel; the assistant selects Foundry or Fabric IQ. Only the configured Foundry request goes to the external Azure OpenAI resource. Scroll the diagram on smaller screens.
    </figcaption>
  </figure>;
}

export function Architecture() {
  return <div className="space-y-600">
    <section aria-labelledby="architecture-entry">
      <div className="mb-400 flex flex-wrap items-center justify-between gap-300">
        <h2 id="architecture-entry" className="font-heading text-500 font-semibold">One authenticated entry. Four service paths.</h2>
        <Feature>Architecture reference · not live health</Feature>
      </div>
      <p className="mb-500 leading-400 text-muted-foreground">Read from entry to service to durable source. This map describes the implemented application, not the current availability of a deployment. All business records are synthetic.</p>
      <ArchitectureDiagram />
    </section>

    <section aria-labelledby="architecture-services">
      <div className="mb-500 flex flex-wrap items-center justify-between gap-300">
        <h2 id="architecture-services" className="flex items-center gap-300 font-heading text-500 font-semibold">
          <LockKeyhole aria-hidden="true" className="icon-size-400 shrink-0 text-primary" />
          Rayfin services on Microsoft Fabric
        </h2>
        <span className="text-200 text-muted-foreground">Authorization is enforced on the server, not by navigation.</span>
      </div>
      <div className="divide-y rounded-xl border bg-card">
        {paths.map(path => <details key={path.id} className="group p-500">
          <summary className="flex cursor-pointer items-center gap-300 rounded-lg">
            <span className="rounded-lg bg-primary/10 p-300 text-primary"><path.icon aria-hidden="true" className="icon-size-300" /></span>
            <h3 id={`architecture-path-${path.id}`} className="flex-1 font-heading text-400 font-semibold">{path.title}</h3>
            <span className="hidden text-200 text-muted-foreground md:inline">{path.identity}</span>
            <ArrowRight aria-hidden="true" className="icon-size-200 shrink-0 text-primary transition-transform group-open:rotate-90" />
          </summary>
          <ol className="mt-500 grid gap-400 md:grid-cols-3">
            {path.steps.map(([title, detail], index) => <li key={title}>
              <p className="mb-200 font-monospace text-200 text-primary">0{index + 1}</p>
              <h4 className="font-semibold leading-400">{title}</h4>
              <p className="mt-100 leading-400 text-muted-foreground">{detail}</p>
            </li>)}
          </ol>
          {path.branches && <div className="mt-400">
            <p className="mb-300 text-200 font-medium text-primary">Four parallel, read-only routes</p>
            <ul className="grid gap-300 md:grid-cols-2">
              {path.branches.map(([title, detail]) => <li key={title} className="rounded-lg bg-muted/50 p-300">
                <h4 className="text-200 font-semibold">{title}</h4>
                <p className="mt-100 text-200 leading-300 text-muted-foreground">{detail}</p>
              </li>)}
            </ul>
          </div>}
          <p className="mt-500 border-t pt-400 text-200 leading-300 text-muted-foreground">{path.boundary}</p>
        </details>)}
      </div>
      <p className="mt-500 text-200 leading-300 text-muted-foreground">Responses return through the same typed service clients to their originating screen. The Foundry request crosses to the separately configured Azure OpenAI resource; Fabric IQ uses Fabric-managed routing and delegated model access.</p>
    </section>

    <Panel title="From source code to a running workspace" feature="Provision → validate → deploy → verify">
      <ol className="grid gap-500 md:grid-cols-3">
        <li>
          <CloudUpload aria-hidden="true" className="mb-300 icon-size-400 text-primary" />
          <h3 className="mb-200 font-heading text-400 font-semibold">1. Provision demo sources</h3>
          <p className="leading-400 text-muted-foreground">The provisioning script creates or reuses FabricOpsWarehouse, FabricOpsLakehouse, FabricOpsInventory, and FabricOpsMetrics; seeds synthetic data; and writes source bindings. The model has its own imported demo data, not a live Warehouse connection.</p>
        </li>
        <li>
          <ShieldCheck aria-hidden="true" className="mb-300 icon-size-400 text-primary" />
          <h3 className="mb-200 font-heading text-400 font-semibold">2. Validate and publish</h3>
          <p className="leading-400 text-muted-foreground">The deployment wrapper runs static gates and previews the explicit target. Rayfin deploys the runtime, app database, functions, connectors, storage, and protected frontend. Each required connector outcome is checked.</p>
        </li>
        <li>
          <ArrowRight aria-hidden="true" className="mb-300 icon-size-400 text-primary" />
          <h3 className="mb-200 font-heading text-400 font-semibold">3. Verify and administer</h3>
          <p className="leading-400 text-muted-foreground">Verify live data, browser behavior, record persistence, and private files. A trusted operator bootstraps admin entitlements separately. Sign in again after role changes; existing tokens remain valid until expiry. Configure Foundry secrets separately to enable model answers.</p>
        </li>
      </ol>
      <div className="mt-500 rounded-lg bg-muted p-400 text-200 leading-300 text-muted-foreground">
        <strong className="text-foreground">Lakehouse readiness:</strong> SQL endpoint provisioning and connector attachment can become ready at different times. If source attachment fails, allow more time, retry the Lakehouse connector, then resume the deployment checks. Persistent failures need source and permission investigation.
      </div>
    </Panel>

    <p className="text-200 leading-300 text-muted-foreground">Local development uses CLI-backed sign-in; deployed sign-in and source permissions still need their own verification. No browser database, client-side model credentials, Eventhouse, or Fabric Data Agent is part of this architecture.</p>
  </div>;
}
