import { useCallback, useState } from 'react';
import { Download, FileText, FileUp, LockKeyhole, Trash2 } from 'lucide-react';
import { getRayfinClient } from '@/lib/rayfin-client';
import { useResource } from '@/hooks/use-resource';
import { EmptyState, Failure, Loading, Panel } from './feature';

export function Files() {
  const [cursor, setCursor] = useState<string>();
  const resource = useResource(useCallback(async () =>
    (await getRayfinClient()).storage.Attachment.list('', { limit: 50, continuation: cursor }), [cursor]));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  async function run(action: () => Promise<unknown>, success: string) {
    setBusy(true); setError(''); setMessage('');
    try { await action(); setMessage(success); resource.refresh(); }
    catch (failure) { setError(failure instanceof Error ? failure.message : 'Storage request failed.'); }
    finally { setBusy(false); }
  }
  return <Panel title="Private document locker" feature="Rayfin Storage · owner-scoped policy" accent="amber">
    <p className="mb-500 text-muted-foreground">Upload delivery instructions, invoices, or proof-of-delivery documents. Each user can list and download only their own files, including administrators. Maximum file size: 10 MB.</p>
    <div className="mb-600 grid gap-500 rounded-xl border border-dashed border-primary/40 bg-primary/5 p-500 md:grid-cols-2 md:p-600">
      <div className="flex items-start gap-400"><span className="rounded-xl bg-card p-300 text-primary"><FileUp aria-hidden="true" className="icon-size-400" /></span><div>
        <p className="font-heading text-400 font-semibold">Keep the details close.</p>
        <p className="mt-200 text-300 leading-400 text-muted-foreground">Choose a file to store in your private locker.</p>
        <p className="mt-300 flex items-center gap-200 text-200 font-medium text-primary"><LockKeyhole aria-hidden="true" className="icon-size-200" />Only your signed identity has access</p>
      </div></div>
    <label className="self-center text-300">Upload a file<input className="mt-200 bg-card" type="file" disabled={busy} onChange={event => {
      const file = event.target.files?.[0];
      if (!file) return;
      if (file.size > 10 * 1024 * 1024) { setError('Choose a file no larger than 10 MB.'); return; }
      const name = `${crypto.randomUUID()}-${file.name.replace(/[\\/:*?"<>|]/g, '_')}`;
      void run(async () => (await getRayfinClient()).storage.Attachment.upload(name, file, {
        contentDisposition: 'attachment', cacheControl: 'private, no-store',
      }), 'File stored privately.');
      event.target.value = '';
    }} /></label></div>
    {(error || resource.error) && <Failure message={error || resource.error!} />}
    {message && <p role="status" className="my-400 text-primary">{message}</p>}
    {busy && <p role="status" className="mb-400 text-primary">Storage operation in progress...</p>}
    {!resource.data && !resource.error ? <Loading>Reading your file list...</Loading> : <div className="overflow-auto">
      <table className="data-table"><thead><tr><th>File</th><th>Size</th><th>Actions</th></tr></thead><tbody>{resource.data?.items.map(file => <tr key={file.path}>
        <td><span className="flex items-center gap-300 break-all font-medium"><FileText aria-hidden="true" className="icon-size-300 shrink-0 text-primary" />{file.path.replace(/^[a-f\d-]{36}-/i, '')}</span></td><td className="whitespace-nowrap font-numeric tabular-nums text-muted-foreground">{(file.size / 1024).toFixed(1)} KB</td>
        <td><div className="flex gap-300"><button disabled={busy} className="inline-flex min-h-control items-center gap-200 rounded-lg px-200 text-primary hover:bg-primary/10" onClick={() => void run(async () => {
          const result = await (await getRayfinClient()).storage.Attachment.download(file.path);
          const blob = await new Response(result.stream).blob();
          const url = URL.createObjectURL(blob);
          const link = document.createElement('a'); link.href = url; link.download = file.path.replace(/^[a-f\d-]{36}-/i, '');
          document.body.append(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(url), 10000);
        }, 'Download started.')}><Download aria-hidden="true" className="icon-size-200" />Download</button>
          <button disabled={busy} className="inline-flex min-h-control items-center gap-200 rounded-lg px-200 text-destructive hover:bg-destructive/10" onClick={() => {
            if (window.confirm('Permanently delete this file?')) void run(async () => (await getRayfinClient()).storage.Attachment.delete(file.path), 'File deleted.');
          }}><Trash2 aria-hidden="true" className="icon-size-200" />Delete</button></div></td>
      </tr>)}</tbody></table>
      {resource.data?.items.length === 0 && <EmptyState title="No files in your locker yet.">Upload a document to keep invoices, instructions, and delivery details together.</EmptyState>}
      <div className="mt-500 flex gap-300 border-t pt-500"><button className="secondary-button" disabled={!cursor || busy} onClick={() => setCursor(undefined)}>First page</button>
        <button className="secondary-button" disabled={!resource.data?.continuation || busy} onClick={() => setCursor(resource.data?.continuation)}>Next page</button></div>
    </div>}
  </Panel>;
}
