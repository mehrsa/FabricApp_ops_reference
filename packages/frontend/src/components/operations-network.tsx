import { useId, useState } from 'react';
import { ArrowRight, Boxes, CirclePause, CirclePlay, Factory, MapPin, PackageCheck, Route, Warehouse } from 'lucide-react';

const stages = [
  {
    id: 'supply', accent: 'teal', label: 'Component supply', icon: Factory,
    title: 'The right component. The right starting point.',
    description: 'Field sensors, control panels, gateways, and power modules support customer work across Contoso. Inventory watch compares available stock with reorder levels; it does not reserve stock or place purchase orders.',
    screen: 'Inventory watch', shortLabel: 'Supply', x: 45, y: 112, width: 172, caption: 'Sensors · panels · gateways',
  },
  {
    id: 'orders', accent: 'blue', label: 'Order coordination', icon: Boxes,
    title: 'Keep customer work moving.',
    description: 'Coordinators create customer orders and save status and notes in Order workbench. Records persist with owner-based permissions; approved administrators can oversee orders across owners.',
    screen: 'Order workbench', shortLabel: 'Orders', x: 295, y: 112, width: 190, caption: 'Customer requests · priorities',
  },
  {
    id: 'depots', accent: 'amber', label: 'Regional depots', icon: Warehouse,
    title: 'A regional view of fulfillment.',
    description: 'Fulfillment pulse reports depot on-time performance and exceptions across North, South, East, and West. These read-only reports use a separate data source; changing an order does not update depot statistics.',
    screen: 'Fulfillment pulse', shortLabel: 'Depots', x: 568, y: 112, width: 164, caption: 'North · South · East · West',
  },
  {
    id: 'customers', accent: 'violet', label: 'Customer delivery', icon: PackageCheck,
    title: 'Clear context for the next handoff.',
    description: 'Use order status and private delivery instructions to prepare customer coordination. Document locker keeps each user’s files private and separate from orders. This workspace does not dispatch shipments or track deliveries.',
    screen: 'Orders + Document locker', shortLabel: 'Customers', x: 805, y: 112, width: 164, caption: 'Status · instructions · handoff',
  },
] as const;

const routes = [
  { accent: 'teal', d: 'M217 158 H295' },
  { accent: 'blue', d: 'M485 158 H568' },
  { accent: 'amber', d: 'M732 158 H805' },
  { accent: 'amber', d: 'M650 112 V56 H887 V112', secondary: true },
  { accent: 'violet', d: 'M887 204 V264 H390 V204', returning: true },
] as const;

export function OperationsNetwork() {
  const id = useId();
  const [selected, setSelected] = useState<(typeof stages)[number]['id']>('orders');
  const [paused, setPaused] = useState(false);
  const current = stages.find(stage => stage.id === selected)!;
  const detailId = `${id}-detail`;

  return <section aria-labelledby={`${id}-heading`} className="operations-network overflow-hidden rounded-2xl border shadow-panel" data-paused={paused}>
    <div className="flex flex-wrap items-start justify-between gap-400 px-500 pt-500 md:px-600 md:pt-600">
      <div>
        <p className="mb-200 flex items-center gap-200 font-monospace text-200 uppercase tracking-widest text-coordination"><Route aria-hidden="true" className="icon-size-200" />The Contoso network</p>
        <h2 id={`${id}-heading`} className="font-heading text-600 font-semibold tracking-tight md:text-hero-800">From component to customer.</h2>
        <p className="mt-200 max-w-2xl text-300 leading-400 text-muted-foreground">One connected perspective on supply, customer work, and regional coordination.</p>
      </div>
      <button type="button" className="network-motion-control secondary-button text-200" aria-pressed={paused} onClick={() => setPaused(value => !value)}>
        {paused ? <CirclePlay aria-hidden="true" className="icon-size-200" /> : <CirclePause aria-hidden="true" className="icon-size-200" />}
        {paused ? 'Resume animation' : 'Pause animation'}
      </button>
      <span className="network-motion-note text-200 text-muted-foreground">Reduced motion enabled</span>
    </div>

    <figure className="m-400 min-w-0 md:mx-600">
      <svg viewBox="0 0 1014 316" role="img" aria-labelledby={`${id}-title ${id}-description`} className="network-scene w-full rounded-xl font-base">
        <title id={`${id}-title`}>Contoso operations network</title>
        <desc id={`${id}-description`}>An illustrative flow from component supply through order coordination and regional depots to customer delivery, with a returning coordination route. Moving markers illustrate connections, not live shipments. Select a stage below for its workflow and limitations.</desc>
        {routes.map((route, index) => <g key={route.d} className="accent-scope" data-accent={route.accent}>
          <path d={route.d} className="network-route" />
          <path d={route.d} pathLength="100" className={`network-packet ${'returning' in route ? 'network-return' : ''} ${'secondary' in route ? 'network-secondary' : ''}`} aria-hidden="true" />
          {index < 3 && <ArrowRight x={[242, 514, 760][index]} y={148} width={20} height={20} className="text-muted-foreground" aria-hidden="true" />}
        </g>)}
        <text x="768" y="39" textAnchor="middle" className="network-stage-caption font-monospace">REGIONAL DISTRIBUTION</text>
        <text x="640" y="289" textAnchor="middle" className="network-stage-caption font-monospace">COORDINATION &amp; CUSTOMER CONTEXT</text>
        {stages.map(stage => <g key={stage.id} className="network-stage accent-scope" data-accent={stage.accent} data-selected={selected === stage.id}>
          <rect x={stage.x - 8} y={stage.y - 8} width={stage.width + 16} height={108} rx={24} className="network-halo" />
          <rect x={stage.x} y={stage.y} width={stage.width} height={92} rx={18} className="network-node" />
          <stage.icon x={stage.x + stage.width / 2 - 16} y={stage.y + 16} width={32} height={32} className="network-stage-icon" aria-hidden="true" />
          <text x={stage.x + stage.width / 2} y={stage.y + 73} textAnchor="middle" className="network-stage-label">{stage.label}</text>
          <text x={stage.x + stage.width / 2} y={stage.y + 120} textAnchor="middle" className="network-stage-caption">{stage.caption}</text>
        </g>)}
        <g aria-hidden="true" className="text-muted-foreground">
          <MapPin x={628} y={35} width={16} height={16} />
          <MapPin x={878} y={246} width={16} height={16} />
        </g>
      </svg>
      <svg viewBox="0 0 320 132" role="img" aria-labelledby={`${id}-mobile-title`} className="network-mobile-scene w-full rounded-xl font-base">
        <title id={`${id}-mobile-title`}>Contoso workflow: supply, orders, depots, and customers. Select a stage below for details.</title>
        <g className="accent-scope" data-accent="violet">
          <path d="M285 84 V110 H117 V84" className="network-route" />
          <path d="M285 84 V110 H117 V84" pathLength="100" className="network-packet network-return" aria-hidden="true" />
        </g>
        {stages.map((stage, index) => <g key={stage.id} className="network-stage accent-scope" data-accent={stage.accent} data-selected={selected === stage.id}>
          {index < 3 && <>
            <path d={`M${index * 84 + 66} 54 h18`} className="network-route" />
            <path d={`M${index * 84 + 66} 54 h18`} pathLength="100" className="network-packet" aria-hidden="true" />
          </>}
          <rect x={index * 84 + 1} y={24} width={64} height={60} rx={12} className="network-node" />
          <stage.icon x={index * 84 + 21} y={34} width={24} height={24} className="network-stage-icon" aria-hidden="true" />
          <text x={index * 84 + 33} y={74} textAnchor="middle" className="network-mobile-label">{stage.shortLabel}</text>
        </g>)}
      </svg>
      <figcaption className="mt-200 flex flex-wrap items-center justify-between gap-200 text-200 leading-300 text-muted-foreground">
        <span>Illustrative workflow · not live shipment tracking</span>
        <span>Select a stage to explore its role</span>
      </figcaption>
    </figure>

    <div className="grid grid-cols-2 gap-200 px-500 md:grid-cols-4 md:px-600" role="group" aria-label="Operations stages">
      {stages.map((stage, index) => <button key={stage.id} type="button" aria-pressed={selected === stage.id} aria-controls={detailId}
        className="network-stage-button accent-scope flex min-h-control items-center gap-200 rounded-xl border bg-card/70 p-300 text-left text-200 font-medium md:text-300"
        data-accent={stage.accent} onClick={() => setSelected(stage.id)}>
        <span aria-hidden="true" className="network-stage-number accent-icon flex shrink-0 items-center justify-center rounded-lg bg-muted p-200 font-monospace text-200">{String(index + 1).padStart(2, '0')}</span>
        <span>{stage.label}</span>
      </button>)}
    </div>
    <div className="p-500 md:p-600" id={detailId} role="region" aria-label="Selected operations stage" aria-live="polite" aria-atomic="true">
      <div className="network-detail accent-scope rounded-r-xl p-400 md:p-500" data-accent={current.accent}>
        <div className="flex flex-wrap items-center justify-between gap-200">
          <h3 className="font-heading text-400 font-semibold">{current.title}</h3>
          <span className="accent-icon text-200 font-medium">{current.screen}</span>
        </div>
        <p className="mt-200 max-w-4xl text-300 leading-400 text-muted-foreground">{current.description}</p>
      </div>
    </div>
  </section>;
}
