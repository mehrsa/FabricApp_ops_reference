import { useState, type FormEvent } from 'react';
import type { AssistantResult } from '@rayfin-app/shared';
import { getRayfinClient } from '@/lib/rayfin-client';
import { Failure, Panel } from './feature';

export function Assistant() {
  const [question, setQuestion] = useState('Which orders need attention, and why?');
  const [result, setResult] = useState<AssistantResult>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function ask(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError(''); setResult(undefined);
    try { setResult(await (await getRayfinClient()).functions.askAssistant.invoke({ question })); }
    catch { setError('The assistant function could not be invoked. Check app access and function deployment.'); }
    finally { setBusy(false); }
  }
  return <div className="grid gap-500 lg:grid-cols-3">
    <div className="lg:col-span-2"><Panel title="Ask the operations desk" feature="Foundry · trusted server-side function">
      <p className="mb-500 text-muted-foreground">Grounded in the operational orders your current identity can read. The function retrieves data server-side; your browser cannot supply another user's context. Foundry is the only provider for both roles.</p>
      <form onSubmit={ask} className="grid gap-400"><label>Your question<textarea value={question} onChange={event => setQuestion(event.target.value)} maxLength={2000} rows={4} required /></label>
        <button className="primary-button justify-self-start" disabled={busy || !question.trim()}>{busy ? 'Asking Foundry...' : 'Ask assistant'}</button>
      </form>
      {error && <div className="mt-500"><Failure message={error} /></div>}
      {result && <div className="mt-600 rounded-xl border bg-muted/40 p-500" role={result.status === 'error' ? 'alert' : 'status'}>
        <p className="mb-300 text-200 font-semibold uppercase tracking-wide">{result.status === 'success' ? 'AI-generated response · verify before acting' : result.status === 'not-configured' ? 'Configuration needed' : 'Request failed'}</p>
        <p className="whitespace-pre-wrap text-300 leading-400">{result.answer}</p>
        {result.sources.length > 0 && <details className="mt-500"><summary className="cursor-pointer text-200">Authorized context supplied ({result.sources.length} orders)</summary>
          <p className="mt-200 text-200">{result.sources.map(source => source.label).join(', ')}</p></details>}
        {result.truncated && <p className="mt-300 text-200">Context is limited to the first 100 authorized orders. This is not a full-portfolio analysis.</p>}
      </div>}
    </Panel></div>
    <Panel title="A clear trust boundary" feature="RLS + secrets">
      <ol className="space-y-500 text-300"><li><strong>1. Your identity</strong><p className="mt-200 text-muted-foreground">Fabric signs you in. Server-issued custom claims determine your app role.</p></li>
        <li><strong>2. Authorized context</strong><p className="mt-200 text-muted-foreground">The function uses your Rayfin token. Row policies run before records reach the model.</p></li>
        <li><strong>3. Azure OpenAI</strong><p className="mt-200 text-muted-foreground">Endpoint, deployment name, and API key stay in server-side Rayfin secrets.</p></li>
        <li><strong>4. Human action</strong><p className="mt-200 text-muted-foreground">The assistant is read-only. You review the answer and make changes in Orders.</p></li></ol>
    </Panel>
  </div>;
}
