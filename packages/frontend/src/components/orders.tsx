import { useCallback, useId, useState, type FormEvent } from 'react';
import type { WorkOrderRecord } from '@rayfin-app/shared';
import { ArrowUpRight, Plus, Save, ShieldCheck, Trash2 } from 'lucide-react';
import { useAuth } from '@/hooks/auth.context';
import { useResource } from '@/hooks/use-resource';
import { getRayfinClient } from '@/lib/rayfin-client';
import { EmptyState, Failure, Loading, Panel } from './feature';

const statuses = ['New', 'Processing', 'On hold', 'Dispatched'];
const statusStyles: Record<string, string> = {
  New: 'bg-muted text-foreground',
  Processing: 'bg-primary/10 text-primary',
  'On hold': 'bg-warning-surface text-warning',
  Dispatched: 'bg-success-surface text-success',
};
export function Orders({ admin }: { admin: boolean }) {
  const { session } = useAuth();
  const productListId = useId();
  const productHelpId = useId();
  const [cursor, setCursor] = useState<string>();
  const [selected, setSelected] = useState<WorkOrderRecord>();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const products = useResource(useCallback(async () => {
    const rows = await (await getRayfinClient()).connectors.inventory.Inventory
      .select(['product']).first(50).execute();
    return [...new Set(rows.map(row => row.product.trim()).filter(Boolean))]
      .sort((left, right) => left.localeCompare(right));
  }, []), 'inventory.read');
  const resource = useResource(useCallback(async () => {
    let query = (await getRayfinClient()).data.WorkOrder.select([
      'id', 'orderNumber', 'customer', 'product', 'region', 'status', 'amount', 'notes', 'createdAt', 'owner_id',
    ]).orderBy({ id: 'asc' }).first(50);
    if (cursor) query = query.after(cursor);
    return query.executePaginated();
  }, [cursor]));
  async function action(run: () => Promise<unknown>, success: string) {
    setBusy(true); setError(''); setMessage('');
    try { await run(); setMessage(success); setSelected(undefined); resource.refresh(); }
    catch (failure) { setError(failure instanceof Error ? failure.message : 'The operation failed.'); }
    finally { setBusy(false); }
  }
  function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    const user = session?.user;
    if (!user) return;
    const amount = Number(values.get('amount'));
    if (!Number.isFinite(amount) || amount <= 0) { setError('Amount must be greater than zero.'); return; }
    void action(async () => {
      await (await getRayfinClient()).data.WorkOrder.create({
        id: crypto.randomUUID(), orderNumber: `OPS-${Date.now().toString().slice(-8)}`,
        customer: String(values.get('customer')).trim(), product: String(values.get('product')).trim(),
        region: String(values.get('region')), amount, status: 'New', notes: '',
        createdAt: new Date(), owner_id: user.id,
      }); form.reset();
    }, 'Order saved to the operational SQL database.');
  }
  function update(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected) return;
    const values = new FormData(event.currentTarget);
    void action(async () => (await getRayfinClient()).data.WorkOrder.update({ id: selected.id }, {
      status: String(values.get('status')), notes: String(values.get('notes')).trim(),
    }), 'Order updated.');
  }
  return <div className="grid gap-600">
    <Panel title={admin ? 'All operational orders' : 'My operational orders'} feature="Managed SQL · server-enforced row security" accent="blue">
      <p className="mb-500 flex items-start gap-200 rounded-lg bg-muted/60 p-300 text-200 leading-300 text-muted-foreground"><ShieldCheck aria-hidden="true" className="icon-size-200 shrink-0 text-primary" />{admin ? 'Your signed appRole=admin claim permits cross-owner reads and operations.' : 'The data API checks your session subject against owner_id. A browser filter is not the security boundary.'}</p>
      {resource.error && <Failure message={resource.error} />}
      {error && <Failure message={error} />}
      {message && <p role="status" className="mb-400 text-primary">{message}</p>}
      {!resource.data && !resource.error ? <Loading>Reading authorized orders...</Loading> : <>
        <div className="overflow-auto"><table className="data-table"><thead><tr><th>Order</th><th>Customer / product</th><th>Region</th><th>Status</th><th>Value</th><th className="relative"><span className="sr-only">Actions</span></th></tr></thead>
          <tbody>{resource.data?.items.map(order => <tr key={order.id}>
            <td className="font-monospace text-200 font-semibold">{order.orderNumber}</td><td className="font-medium">{order.customer}<small className="mt-100 block font-normal text-muted-foreground">{order.product}</small></td>
            <td className="text-muted-foreground">{order.region}</td><td><span className={`whitespace-nowrap rounded-full px-300 py-100 text-200 font-medium ${statusStyles[order.status] || 'bg-muted text-foreground'}`}>{order.status}</span></td><td className="whitespace-nowrap font-numeric tabular-nums">${Number(order.amount).toLocaleString()}</td>
            <td><button className="inline-flex min-h-control items-center gap-100 rounded-lg px-200 font-medium text-primary hover:bg-primary/10" disabled={busy} onClick={() => setSelected({ ...order, createdAt: new Date(order.createdAt) })}>Open<ArrowUpRight aria-hidden="true" className="icon-size-200" /></button></td>
          </tr>)}</tbody></table></div>
        {resource.data?.items.length === 0 && <EmptyState title="No authorized orders yet.">Create an order or initialize your portfolio.</EmptyState>}
        <div className="mt-500 flex flex-wrap gap-300 border-t pt-500">
          <button className="secondary-button" disabled={busy} onClick={() => void action(async () => {
            const result = await (await getRayfinClient()).functions.seedMyOrders.invoke();
            setMessage(`${result.created} starter orders created.`);
          }, 'Your order portfolio is ready. Existing orders were preserved.')}>Initialize my orders</button>
          <button className="secondary-button" disabled={!cursor || busy} onClick={() => setCursor(undefined)}>First page</button>
          <button className="secondary-button" disabled={!resource.data?.hasNextPage || busy} onClick={() => setCursor(resource.data?.endCursor)}>Next page</button>
        </div>
      </>}
    </Panel>
    <div className="grid gap-600 xl:grid-cols-2">
      <Panel title="Create an order" feature="Typed data API · persistent create" accent="blue">
        <form onSubmit={create} className="grid gap-400">
          <label>Customer<input name="customer" placeholder="Customer name" required maxLength={160} /></label>
          <div className="grid gap-200">
            <label>Product<input name="product" list={productListId} aria-describedby={productHelpId} placeholder="Choose or type a product" required maxLength={100} /></label>
            <datalist id={productListId}>{products.data?.map(product => <option key={product} value={product} />)}</datalist>
            <p id={productHelpId} role="status" className="text-200 leading-300 text-muted-foreground">
              {products.loading ? 'Loading product suggestions. You can also type a product name.' :
                products.error ? `Product suggestions unavailable: ${products.error} You can still type a product name.` :
                  products.data?.length ? 'Suggestions come from Inventory watch. Choose one or enter another product name.' :
                    'No product suggestions are available. Enter a product name.'}
            </p>
            {products.error && <button type="button" className="secondary-button justify-self-start text-200" onClick={products.refresh}>Retry suggestions</button>}
          </div>
          <div className="grid grid-cols-2 gap-400"><label>Region<select name="region">{['North', 'South', 'East', 'West'].map(region => <option key={region}>{region}</option>)}</select></label>
            <label>Amount (USD)<input name="amount" type="number" min="0.01" max="999999999" step="0.01" required /></label></div>
          <button className="primary-button mt-200 justify-self-start" disabled={busy}><Plus aria-hidden="true" className="icon-size-200" />{busy ? 'Saving...' : 'Create order'}</button>
        </form>
      </Panel>
      <Panel title={selected?.orderNumber || 'Order workbench'} feature="Typed data API · update / delete">
        {!selected ? <EmptyState title="An order, ready for your next move.">Open an order to update its status, save operational notes, or delete it.</EmptyState> :
          <form onSubmit={update} key={selected.id} className="grid gap-400">
            <p className="rounded-lg bg-muted p-300 font-medium">{selected.customer} · {selected.product}</p>
            <label>Status<select name="status" defaultValue={selected.status}>{statuses.map(status => <option key={status}>{status}</option>)}</select></label>
            <label>Operational notes<textarea name="notes" maxLength={2000} rows={4} defaultValue={selected.notes} /></label>
            <div className="mt-200 flex flex-wrap gap-300"><button className="primary-button" disabled={busy}><Save aria-hidden="true" className="icon-size-200" />Save changes</button>
              <button type="button" className="secondary-button text-destructive" disabled={busy} onClick={() => {
                if (window.confirm(`Permanently delete ${selected.orderNumber}?`)) void action(async () => (await getRayfinClient()).data.WorkOrder.delete({ id: selected.id }), 'Order deleted.');
              }}><Trash2 aria-hidden="true" className="icon-size-200" />Delete order</button>
            </div>
          </form>}
      </Panel>
    </div>
  </div>;
}
