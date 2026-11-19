import { useCallback, useState } from 'react';
import { getRayfinClient } from '@/lib/rayfin-client';
import { useResource } from '@/hooks/use-resource';
import { Failure, Panel } from './feature';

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
  return <Panel title="Private document locker" feature="Rayfin Storage · owner-scoped policy">
    <p className="mb-500 text-muted-foreground">Upload delivery instructions, invoices, or proof-of-delivery documents. Each user can list and download only their own files, including administrators. Maximum file size: 10 MB.</p>
    <label className="mb-500 block">Upload a file<input type="file" disabled={busy} onChange={event => {
      const file = event.target.files?.[0];
      if (!file) return;
      if (file.size > 10 * 1024 * 1024) { setError('Choose a file no larger than 10 MB.'); return; }
      const name = `${crypto.randomUUID()}-${file.name.replace(/[\\/:*?"<>|]/g, '_')}`;
      void run(async () => (await getRayfinClient()).storage.Attachment.upload(name, file, {
        contentDisposition: 'attachment', cacheControl: 'private, no-store',
      }), 'File stored privately.');
      event.target.value = '';
    }} /></label>
    {(error || resource.error) && <Failure message={error || resource.error!} />}
    {message && <p role="status" className="my-400 text-primary">{message}</p>}
    {busy && <p role="status">Storage operation in progress...</p>}
    {!resource.data && !resource.error ? <p role="status">Reading your file list...</p> : <div className="overflow-auto">
      <table className="data-table"><thead><tr><th>File</th><th>Size</th><th>Actions</th></tr></thead><tbody>{resource.data?.items.map(file => <tr key={file.path}>
        <td className="break-all">{file.path.replace(/^[a-f\d-]{36}-/i, '')}</td><td>{(file.size / 1024).toFixed(1)} KB</td>
        <td><div className="flex gap-400"><button disabled={busy} className="text-primary" onClick={() => void run(async () => {
          const result = await (await getRayfinClient()).storage.Attachment.download(file.path);
          const blob = await new Response(result.stream).blob();
          const url = URL.createObjectURL(blob);
          const link = document.createElement('a'); link.href = url; link.download = file.path.replace(/^[a-f\d-]{36}-/i, '');
          document.body.append(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(url), 10000);
        }, 'Download started.')}>Download</button>
          <button disabled={busy} className="text-destructive" onClick={() => {
            if (window.confirm('Permanently delete this file?')) void run(async () => (await getRayfinClient()).storage.Attachment.delete(file.path), 'File deleted.');
          }}>Delete</button></div></td>
      </tr>)}</tbody></table>
      {resource.data?.items.length === 0 && <p className="py-500 text-muted-foreground">No files in your locker yet.</p>}
      <div className="mt-400 flex gap-300"><button className="secondary-button" disabled={!cursor || busy} onClick={() => setCursor(undefined)}>First page</button>
        <button className="secondary-button" disabled={!resource.data?.continuation || busy} onClick={() => setCursor(resource.data?.continuation)}>Next page</button></div>
    </div>}
  </Panel>;
}
