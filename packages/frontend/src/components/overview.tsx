import { useCallback } from 'react';
import { getRayfinClient } from '@/lib/rayfin-client';
import { useResource } from '@/hooks/use-resource';
import query from '@/queries/overview.dax?raw';
import { EmptyState, Failure, Loading, Panel } from './feature';

const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });

export function Overview() {
  const semantic = useResource(useCallback(async () => {
    const result = await (await getRayfinClient()).connectors.metrics.executeQuery({ query });
    if (result.status !== 'success') throw new Error(result.error.message);
    return result.table.rows.map(row => ({ region: String(row[0]), revenue: Number(row[1]), orders: Number(row[2]), average: Number(row[3]) }));
  }, []), 'metrics.read');
  const sales = useResource(useCallback(async () => {
    return (await getRayfinClient()).connectors.warehouse.MonthlySales
      .select(['id', 'month', 'region', 'revenue', 'orders']).first(100).execute();
  }, []), 'warehouse.read');
  const fulfillment = useResource(useCallback(async () => {
    return (await getRayfinClient()).connectors.lakehouse.Fulfillment
      .select(['id', 'facility', 'region', 'onTimePercent', 'shipments', 'exceptions']).first(50).execute();
  }, []), 'lakehouse.read');
  const inventory = useResource(useCallback(async () => {
    return (await getRayfinClient()).connectors.inventory.Inventory
      .select(['id', 'sku', 'product', 'region', 'available', 'reorderLevel']).first(50).execute();
  }, []), 'inventory.read');
  const months = [...new Set(sales.data?.map(row => row.month))].sort().map(month => ({
    month,
    revenue: sales.data?.filter(row => row.month === month).reduce((sum, row) => sum + Number(row.revenue), 0) || 0,
  }));
  const maximum = Math.max(1, ...months.map(row => row.revenue));
  return <div className="grid min-w-0 grid-cols-1 gap-600">
    <Panel title="Contoso at a glance" feature="Industrial components and distribution">
      <p className="leading-400 text-muted-foreground">Contoso supplies field sensors, control panels, gateways, and power modules to industrial customers across four regions. Use these shared reports to review sales, depot performance, and stock; use Order workbench to coordinate your own customer orders.</p>
      <p className="mt-300 text-200 text-muted-foreground">Orders, analytics, and inventory use separate data sources. Editing an order does not update these reports or reserve inventory.</p>
    </Panel>
    <div className="grid grid-cols-1 gap-600 xl:grid-cols-3">
      <div className="order-2"><Panel title="Revenue by region" feature="Semantic model · governed DAX">
        {semantic.error ? <Failure message={semantic.error} /> : !semantic.data ? <Loading>Connecting to the semantic model...</Loading> :
          <div className="space-y-600">{semantic.data.map(row => <div key={row.region}>
            <div className="mb-200 flex flex-wrap items-baseline justify-between gap-200 text-300"><span className="font-medium">{row.region}</span><strong className="font-numeric text-500 tabular-nums tracking-tight">{money.format(row.revenue)}</strong></div>
            <meter className="w-full" min={0} max={Math.max(...(semantic.data?.map(value => value.revenue) || []), 1)} value={row.revenue} aria-label={`${row.region} revenue`} />
            <p className="mt-200 text-200 leading-300 text-muted-foreground">{row.orders.toLocaleString()} orders · {money.format(row.average)} average</p>
          </div>)}{semantic.data.length === 0 && <EmptyState title="No model rows returned.">Regional revenue will appear when the model returns data.</EmptyState>}</div>}
      </Panel></div>
      <div className="order-1 xl:col-span-2"><Panel title="The annual operating picture" feature="Warehouse connector · read-only">
        {sales.error ? <Failure message={sales.error} /> : !sales.data ? <Loading>Reading warehouse...</Loading> : !months.length ? <EmptyState title="No warehouse rows returned.">Monthly revenue will appear when the warehouse returns data.</EmptyState> :
          <div>
            <div className="mb-600 flex flex-wrap items-end justify-between gap-300">
              <div><p className="mb-100 text-200 text-muted-foreground">Revenue across returned months</p><p className="font-numeric text-hero-800 leading-hero-800 font-semibold tabular-nums tracking-tight">{money.format(months.reduce((sum, row) => sum + row.revenue, 0))}</p></div>
              <span className="rounded-lg bg-muted px-300 py-200 font-monospace text-200 text-muted-foreground">REPORTING YEAR / 2026</span>
            </div>
            <div className="revenue-chart" role="img" aria-label="Monthly revenue from the Fabric warehouse">
              {months.map(row => <div key={row.month} className="revenue-column">
                <span className="text-200 font-numeric tabular-nums text-muted-foreground">{Math.round(row.revenue / 1000)}k</span>
                <div className="revenue-track"><div className="revenue-fill" style={{ height: `${row.revenue / maximum * 100}%` }} /></div>
                <span className="text-200 text-muted-foreground">{new Date(`${row.month}-01T00:00:00Z`).toLocaleString('en-US', { month: 'short', timeZone: 'UTC' })}</span>
              </div>)}
            </div>
            <details className="mt-500 border-t pt-400 text-200"><summary className="cursor-pointer font-medium text-primary">Accessible data table</summary>
              <div className="mt-300 overflow-auto"><table className="data-table"><thead><tr><th>Month</th><th>Revenue (USD)</th></tr></thead><tbody>{months.map(row => <tr key={row.month}><td>{row.month}</td><td>{money.format(row.revenue)}</td></tr>)}</tbody></table></div>
            </details>
          </div>}
      </Panel></div>
    </div>
    <div className="grid grid-cols-1 gap-600 xl:grid-cols-2">
      <Panel title="Fulfillment pulse" feature="Lakehouse SQL endpoint · Delta tables">
        {fulfillment.error ? <Failure message={fulfillment.error} /> : !fulfillment.data ? <Loading>Reading Lakehouse...</Loading> :
          <div className="overflow-auto"><table className="data-table"><thead><tr><th>Facility</th><th>Region</th><th>On time</th><th>Exceptions</th></tr></thead>
            <tbody>{fulfillment.data.map(row => <tr key={row.id}><td className="font-medium">{row.facility}</td><td className="text-muted-foreground">{row.region}</td><td className="font-numeric tabular-nums">{row.onTimePercent}%</td><td className="font-numeric tabular-nums">{row.exceptions}</td></tr>)}</tbody></table>
            {!fulfillment.data.length && <EmptyState title="No fulfillment rows.">Facility performance will appear here when data is available.</EmptyState>}
          </div>}
      </Panel>
      <Panel title="Inventory watch" feature="External SQL Database connector">
        {inventory.error ? <Failure message={inventory.error} /> : !inventory.data ? <Loading>Reading inventory...</Loading> :
          <div className="overflow-auto"><table className="data-table"><thead><tr><th>Product / SKU</th><th>Region</th><th>Available</th><th>Action</th></tr></thead>
            <tbody>{inventory.data.map(row => <tr key={row.id}><td className="font-medium">{row.product}<small className="mt-100 block font-monospace font-normal text-muted-foreground">{row.sku}</small></td><td className="text-muted-foreground">{row.region}</td><td className="font-numeric tabular-nums">{row.available}</td><td><span className={`inline-flex rounded-full px-300 py-100 text-200 font-medium ${row.available < row.reorderLevel ? 'bg-warning-surface text-warning' : 'bg-success-surface text-success'}`}>{row.available < row.reorderLevel ? 'Reorder' : 'Healthy'}</span></td></tr>)}</tbody></table>
            {!inventory.data.length && <EmptyState title="No inventory rows.">Products and reorder signals will appear here when data is available.</EmptyState>}
          </div>}
      </Panel>
    </div>
    <p className="text-200 text-muted-foreground">Shared analytics are available to authenticated app users and remain separate from owner-scoped operational records. Reporting period: 2026.</p>
  </div>;
}
