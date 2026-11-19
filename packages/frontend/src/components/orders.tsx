import { useCallback, useState, type FormEvent } from 'react';
import type { WorkOrderRecord } from '@rayfin-app/shared';
import { useAuth } from '@/hooks/auth.context';
import { useResource } from '@/hooks/use-resource';
import { getRayfinClient } from '@/lib/rayfin-client';
import { Failure, Panel } from './feature';

const statuses = ['New', 'Processing', 'On hold', 'Dispatched'];
export function Orders({ admin }: { admin: boolean }) {
  const { session } = useAuth();
  const [cursor, setCursor] = useState<string>();
  const [selected, setSelected] = useState<WorkOrderRecord>();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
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
  return <div className="grid gap-500">
    <Panel title={admin ? 'All operational orders' : 'My operational orders'} feature="Managed SQL · server-enforced row security">
      <p className="mb-500 text-300 text-muted-foreground">{admin ? 'Your signed appRole=admin claim permits cross-owner reads and operations.' : 'The data API checks your session subject against owner_id. A browser filter is not the security boundary.'}</p>
      {resource.error && <Failure message={resource.error} />}
      {error && <Failure message={error} />}
      {message && <p role="status" className="mb-400 text-primary">{message}</p>}
      {!resource.data && !resource.error ? <p role="status">Reading authorized orders...</p> : <>
        <div className="overflow-auto"><table className="data-table"><thead><tr><th>Order</th><th>Customer / product</th><th>Region</th><th>Status</th><th>Value</th><th><span className="sr-only">Actions</span></th></tr></thead>
          <tbody>{resource.data?.items.map(order => <tr key={order.id}>
            <td className="font-monospace">{order.orderNumber}</td><td>{order.customer}<small className="block text-muted-foreground">{order.product}</small></td>
            <td>{order.region}</td><td>{order.status}</td><td>${Number(order.amount).toLocaleString()}</td>
            <td><button className="text-primary" disabled={busy} onClick={() => setSelected({ ...order, createdAt: new Date(order.createdAt) })}>Open</button></td>
          </tr>)}</tbody></table></div>
        {resource.data?.items.length === 0 && <p className="py-500 text-muted-foreground">No authorized orders yet. Create one or seed your demo portfolio.</p>}
        <div className="mt-400 flex flex-wrap gap-300">
          <button className="secondary-button" disabled={busy} onClick={() => void action(async () => {
            const result = await (await getRayfinClient()).functions.seedMyOrders.invoke();
            setMessage(`${result.created} demo orders created.`);
          }, 'Demo portfolio is ready. Existing orders were preserved.')}>Seed my demo orders</button>
          <button className="secondary-button" disabled={!cursor || busy} onClick={() => setCursor(undefined)}>First page</button>
          <button className="secondary-button" disabled={!resource.data?.hasNextPage || busy} onClick={() => setCursor(resource.data?.endCursor)}>Next page</button>
        </div>
      </>}
    </Panel>
    <div className="grid gap-500 lg:grid-cols-2">
      <Panel title="Create an order" feature="Typed data API · persistent create">
        <form onSubmit={create} className="grid gap-400">
          <label>Customer<input name="customer" required maxLength={160} /></label>
          <label>Product<input name="product" required maxLength={100} /></label>
          <div className="grid grid-cols-2 gap-400"><label>Region<select name="region">{['North', 'South', 'East', 'West'].map(region => <option key={region}>{region}</option>)}</select></label>
            <label>Amount (USD)<input name="amount" type="number" min="0.01" max="999999999" step="0.01" required /></label></div>
          <button className="primary-button" disabled={busy}>{busy ? 'Saving...' : 'Create order'}</button>
        </form>
      </Panel>
      <Panel title={selected?.orderNumber || 'Order workbench'} feature="Typed data API · update / delete">
        {!selected ? <p className="text-muted-foreground">Open an order to update its status, save operational notes, or delete it.</p> :
          <form onSubmit={update} key={selected.id} className="grid gap-400">
            <p>{selected.customer} · {selected.product}</p>
            <label>Status<select name="status" defaultValue={selected.status}>{statuses.map(status => <option key={status}>{status}</option>)}</select></label>
            <label>Operational notes<textarea name="notes" maxLength={2000} rows={4} defaultValue={selected.notes} /></label>
            <div className="flex flex-wrap gap-300"><button className="primary-button" disabled={busy}>Save changes</button>
              <button type="button" className="secondary-button text-destructive" disabled={busy} onClick={() => {
                if (window.confirm(`Permanently delete ${selected.orderNumber}?`)) void action(async () => (await getRayfinClient()).data.WorkOrder.delete({ id: selected.id }), 'Order deleted.');
              }}>Delete order</button>
            </div>
          </form>}
      </Panel>
    </div>
  </div>;
}
