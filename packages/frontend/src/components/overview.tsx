import { useCallback } from 'react';
import { getRayfinClient } from '@/lib/rayfin-client';
import { useResource } from '@/hooks/use-resource';
import query from '@/queries/overview.dax?raw';
import { Failure, Panel } from './feature';

const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });

export function Overview() {
  const semantic = useResource(useCallback(async () => {
    const result = await (await getRayfinClient()).connectors.metrics.executeQuery({ query });
    if (result.status !== 'success') throw new Error(result.error.message);
    return result.table.rows.map(row => ({ region: String(row[0]), revenue: Number(row[1]), orders: Number(row[2]), average: Number(row[3]) }));
  }, []));
  const sales = useResource(useCallback(async () => {
    return (await getRayfinClient()).connectors.warehouse.MonthlySales
      .select(['id', 'month', 'region', 'revenue', 'orders']).first(100).execute();
  }, []));
  const fulfillment = useResource(useCallback(async () => {
    return (await getRayfinClient()).connectors.lakehouse.Fulfillment
      .select(['id', 'facility', 'region', 'onTimePercent', 'shipments', 'exceptions']).first(50).execute();
  }, []));
  const inventory = useResource(useCallback(async () => {
    return (await getRayfinClient()).connectors.inventory.Inventory
      .select(['id', 'sku', 'product', 'region', 'available', 'reorderLevel']).first(50).execute();
  }, []));
  const months = [...new Set(sales.data?.map(row => row.month))].sort().map(month => ({
    month,
    revenue: sales.data?.filter(row => row.month === month).reduce((sum, row) => sum + Number(row.revenue), 0) || 0,
  }));
  const maximum = Math.max(1, ...months.map(row => row.revenue));
  return <div className="grid gap-500">
    <div className="grid gap-500 lg:grid-cols-3">
      <Panel title="Revenue by region" feature="Semantic model · governed DAX">
        {semantic.error ? <Failure message={semantic.error} /> : !semantic.data ? <p role="status">Connecting to the semantic model...</p> :
          <div className="space-y-500">{semantic.data.map(row => <div key={row.region}>
            <div className="mb-200 flex justify-between text-300"><span>{row.region}</span><strong className="font-numeric">{money.format(row.revenue)}</strong></div>
            <meter className="w-full" min={0} max={Math.max(...(semantic.data?.map(value => value.revenue) || []), 1)} value={row.revenue} aria-label={`${row.region} revenue`} />
            <p className="mt-100 text-200 text-muted-foreground">{row.orders.toLocaleString()} orders · {money.format(row.average)} average</p>
          </div>)}{semantic.data.length === 0 && <p>No model rows returned.</p>}</div>}
      </Panel>
      <div className="lg:col-span-2"><Panel title="The annual operating picture" feature="Warehouse connector · read-only">
        {sales.error ? <Failure message={sales.error} /> : !sales.data ? <p role="status">Reading warehouse...</p> :
          <div>
            <div className="revenue-chart" role="img" aria-label="Monthly revenue from the Fabric warehouse">
              {months.map(row => <div key={row.month} className="revenue-column">
                <span className="text-200 font-numeric">{Math.round(row.revenue / 1000)}k</span>
                <div className="revenue-track"><div className="revenue-fill" style={{ height: `${row.revenue / maximum * 100}%` }} /></div>
                <span className="text-200 text-muted-foreground">{new Date(`${row.month}-01T00:00:00Z`).toLocaleString('en-US', { month: 'short', timeZone: 'UTC' })}</span>
              </div>)}
            </div>
            <details className="mt-400 text-200"><summary className="cursor-pointer">Accessible data table</summary>
              <table className="w-full"><thead><tr><th>Month</th><th>Revenue (USD)</th></tr></thead><tbody>{months.map(row => <tr key={row.month}><td>{row.month}</td><td>{money.format(row.revenue)}</td></tr>)}</tbody></table>
            </details>
          </div>}
      </Panel></div>
    </div>
    <div className="grid gap-500 lg:grid-cols-2">
      <Panel title="Fulfillment pulse" feature="Lakehouse SQL endpoint · Delta tables">
        {fulfillment.error ? <Failure message={fulfillment.error} /> : !fulfillment.data ? <p role="status">Reading Lakehouse...</p> :
          <div className="overflow-auto"><table className="data-table"><thead><tr><th>Facility</th><th>Region</th><th>On time</th><th>Exceptions</th></tr></thead>
            <tbody>{fulfillment.data.map(row => <tr key={row.id}><td>{row.facility}</td><td>{row.region}</td><td>{row.onTimePercent}%</td><td>{row.exceptions}</td></tr>)}</tbody></table>
            {!fulfillment.data.length && <p>No fulfillment rows.</p>}
          </div>}
      </Panel>
      <Panel title="Inventory watch" feature="External SQL Database connector">
        {inventory.error ? <Failure message={inventory.error} /> : !inventory.data ? <p role="status">Reading inventory...</p> :
          <div className="overflow-auto"><table className="data-table"><thead><tr><th>Product / SKU</th><th>Region</th><th>Available</th><th>Action</th></tr></thead>
            <tbody>{inventory.data.map(row => <tr key={row.id}><td>{row.product}<small className="block text-muted-foreground">{row.sku}</small></td><td>{row.region}</td><td>{row.available}</td><td><span className={row.available < row.reorderLevel ? 'text-destructive' : 'text-muted-foreground'}>{row.available < row.reorderLevel ? 'Reorder' : 'Healthy'}</span></td></tr>)}</tbody></table>
            {!inventory.data.length && <p>No inventory rows.</p>}
          </div>}
      </Panel>
    </div>
    <p className="text-200 text-muted-foreground">Shared, synthetic analytics are readable by authenticated app users. These are separate from the owner-scoped operational records. Charts show the provisioned demo year, 2026.</p>
  </div>;
}
