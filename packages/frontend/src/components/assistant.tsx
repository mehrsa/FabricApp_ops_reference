import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { AssistantResult } from '@rayfin-app/shared';
import {
  createFabricIqMcpConnectorClient,
  FabricIqMcpHttpError,
  type FabricIqMcpChatMessage,
  type FabricIqMcpTaskProgress,
  type FabricIqMcpToolResult,
} from '@microsoft/rayfin-connector-fabric-iq-mcp';
import { Bot, Send, ShieldCheck, Square } from 'lucide-react';
import { getRayfinClient } from '@/lib/rayfin-client';
import { Failure, Panel } from './feature';

type Provider = 'foundry' | 'fabriciq';

function iqAnswerText(block: unknown): string | undefined {
  if (!block || typeof block !== 'object' || !('type' in block) || block.type !== 'text' || !('text' in block) || typeof block.text !== 'string') return undefined;
  try {
    const value: unknown = JSON.parse(block.text);
    if (value && typeof value === 'object' && 'Answer' in value && typeof value.Answer === 'string') return value.Answer;
    return undefined;
  } catch {
    return block.text;
  }
}

function IqAnswer({ result }: { result: FabricIqMcpToolResult }) {
  const answers = result.content.map(iqAnswerText).filter((text): text is string => Boolean(text));
  return <div className="space-y-300">
    <p className="text-200 font-semibold uppercase tracking-wide">{result.isError ? 'Fabric IQ could not answer this question' : 'AI-generated response · verify before acting'}</p>
    {answers.map((text, index) => <p key={index} className="whitespace-pre-wrap wrap-anywhere text-300 leading-400">{text}</p>)}
    {answers.length === 0 && <p className="text-muted-foreground">Fabric IQ returned no text answer. Review the complete response below.</p>}
    <details className="border-t pt-300">
      <summary className="cursor-pointer text-200">Complete response and references</summary>
      <pre className="mt-300 whitespace-pre-wrap break-all text-200 leading-300">{JSON.stringify(result, null, 2)}</pre>
    </details>
  </div>;
}

export function Assistant() {
  const [provider, setProvider] = useState<Provider>('foundry');
  const [questions, setQuestions] = useState({
    foundry: 'Which orders need attention, and why?',
    fabriciq: 'What is total revenue by region?',
  });
  const [result, setResult] = useState<AssistantResult>();
  const [messages, setMessages] = useState<readonly FabricIqMcpChatMessage[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [progress, setProgress] = useState<FabricIqMcpTaskProgress>();
  const activeRequest = useRef<{ controller: AbortController } | undefined>(undefined);
  const isIq = provider === 'fabriciq';
  const question = questions[provider];

  useEffect(() => () => {
    activeRequest.current?.controller.abort();
    activeRequest.current = undefined;
  }, []);

  function stopRequest() {
    if (!activeRequest.current) return;
    activeRequest.current.controller.abort();
    activeRequest.current = undefined;
    setBusy(false);
    setProgress(undefined);
    setNotice(provider === 'fabriciq'
      ? 'Response dismissed. Cancellation requested; the read-only service may still finish.'
      : 'Response dismissed. The server-side function may still finish.');
  }

  function switchProvider(next: Provider) {
    stopRequest();
    setProvider(next);
    setError('');
  }

  async function ask(event: FormEvent) {
    event.preventDefault();
    if (activeRequest.current || !question.trim()) return;
    const request = { controller: new AbortController() };
    activeRequest.current = request;
    const isCurrent = () => activeRequest.current === request && !request.controller.signal.aborted;
    setBusy(true);
    setError('');
    setNotice('');
    setProgress(undefined);
    if (!isIq) setResult(undefined);
    let iqClient: ReturnType<typeof createFabricIqMcpConnectorClient> | undefined;
    try {
      const client = await getRayfinClient();
      if (!isCurrent()) return;
      if (isIq) {
        const metricsArtifactId = import.meta.env.VITE_HUB_METRICS_ID;
        const sourceWorkspaceId = import.meta.env.VITE_HUB_WORKSPACE_ID;
        if (!/^[a-f\d]{8}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{12}$/i.test(metricsArtifactId || '') || !sourceWorkspaceId || sourceWorkspaceId.toLowerCase() !== client.runtimeConfig?.workspaceId?.toLowerCase()) {
          setError('Fabric IQ has no model binding for this workspace. Run the deployment setup for this workspace and rebuild the app; no other workspace model will be used.');
          return;
        }
        iqClient = createFabricIqMcpConnectorClient(client.connectors.fabriciq);
        const response = await iqClient.ask(metricsArtifactId, [
          ...messages,
          { role: 'user', content: question.trim() },
        ], {
          signal: request.controller.signal,
          onTaskUpdate: update => { if (isCurrent()) setProgress(update); },
          onTaskProgress: update => { if (isCurrent()) setProgress(update); },
        });
        if (isCurrent()) setMessages(response.messages);
      } else {
        const response = await client.functions.askAssistant.invoke({ question });
        if (isCurrent()) setResult(response);
      }
    } catch (cause) {
      if (isCurrent()) {
        setError(isIq
          ? cause instanceof FabricIqMcpHttpError
            ? `Fabric IQ returned HTTP ${cause.status}. Check Microsoft sign-in and your access to FabricOpsMetrics before asking again.`
            : 'Fabric IQ could not complete this request. Check Microsoft sign-in, model permissions, and connector availability. If the conversation is too large, start a new conversation. Requests are not retried automatically.'
          : 'The assistant function could not be invoked. Check app access and function deployment.');
      }
    } finally {
      try { await iqClient?.close(); }
      catch {
        if (isCurrent()) setError('Fabric IQ cleanup could not be confirmed. The read-only service may still finish.');
      }
      if (isCurrent()) {
        activeRequest.current = undefined;
        setBusy(false);
        setProgress(undefined);
      }
    }
  }

  return <div className="grid min-w-0 items-start gap-600 xl:grid-cols-3">
    <div className="min-w-0 xl:col-span-2"><Panel title={isIq ? 'Ask your governed data' : 'Ask the operations desk'} feature={isIq ? 'Fabric IQ · delegated Power BI access' : 'Foundry · trusted server-side function'} accent="violet">
      <div className="mb-500 flex flex-wrap items-end justify-between gap-400">
        <label className="w-full min-w-0 sm:w-auto sm:flex-1">Assistant provider
          <select value={provider} onChange={event => switchProvider(event.target.value as Provider)}>
            <option value="foundry">Foundry · operational orders</option>
            <option value="fabriciq">Fabric IQ · Power BI model</option>
          </select>
        </label>
        {isIq && <button className="secondary-button" disabled={busy || messages.length === 0} onClick={() => { setMessages([]); setError(''); setNotice('A new Fabric IQ conversation is ready.'); }}>New conversation</button>}
      </div>
      <p className="mb-500 leading-400 text-muted-foreground">{isIq
        ? 'Ask about regional revenue and sales performance using your delegated Power BI access. Model permissions are separate from operational order ownership; no order or document context is sent to Fabric IQ.'
        : 'Grounded in the operational orders your current identity can read. The function retrieves data server-side; your browser cannot supply another user\'s context. Fabric IQ model conversations are kept separate.'}</p>
      <form onSubmit={ask} className="grid gap-400"><label>Your question<textarea className="leading-500" value={question} onChange={event => setQuestions(current => ({ ...current, [provider]: event.target.value }))} maxLength={isIq ? 20000 : 2000} rows={5} required disabled={busy} /></label>
        <div className="flex flex-wrap items-center justify-between gap-300"><span className="flex items-center gap-200 text-200 text-muted-foreground"><ShieldCheck aria-hidden="true" className="icon-size-200 text-primary" />{isIq ? 'Read-only · FabricOpsMetrics model' : 'Read-only · authorized orders only'}</span>
          <div className="flex flex-wrap gap-200">
            {busy && <button type="button" className="secondary-button" onClick={stopRequest}><Square aria-hidden="true" className="icon-size-200" />{isIq ? 'Stop response' : 'Dismiss response'}</button>}
            <button className="primary-button" disabled={busy || !question.trim()}><Send aria-hidden="true" className="icon-size-200" />{busy ? isIq ? 'Asking Fabric IQ...' : 'Asking Foundry...' : 'Ask assistant'}</button>
          </div>
        </div>
      </form>
      {error && <div className="mt-500"><Failure message={error} /></div>}
      {notice && <p role="status" className="mt-400 text-200 leading-300 text-muted-foreground">{notice}</p>}
      {(busy || (!error && (isIq ? messages.length === 0 : !result))) && <div className="mt-600 flex items-start gap-400 rounded-xl border border-dashed bg-background/60 p-500" role={busy ? 'status' : undefined}>
        <Bot aria-hidden="true" className="icon-size-400 shrink-0 text-primary" />
        <div className="min-w-0"><p className="font-heading text-400 font-medium">{busy ? isIq ? 'A closer look at your governed model…' : 'A closer look at your authorized orders…' : 'A useful second perspective.'}</p>
          <p className="mt-200 whitespace-pre-wrap break-words text-300 leading-400 text-muted-foreground">{busy
            ? isIq ? 'Fabric IQ is connecting or analyzing. Each service invocation can take up to five minutes; longer tasks report progress when available. You can stop waiting at any time.' : 'Waiting for the server-side assistant response.'
            : isIq ? 'Ask about revenue, trends, or a breakdown. Follow-up questions use the complete Fabric IQ conversation while this page stays open.' : 'Ask about priorities, exceptions, or the next action. The answer and its order references will appear here.'}</p>
          {busy && progress && <div className="mt-300 space-y-200">
            <p className="whitespace-pre-wrap break-words text-200">{progress.statusMessage || progress.message || progress.status}</p>
            <details><summary className="cursor-pointer text-200">Service progress details</summary><pre className="mt-200 whitespace-pre-wrap break-all text-200">{JSON.stringify(progress, null, 2)}</pre></details>
          </div>}
        </div>
      </div>}
      {isIq && messages.length > 0 && <section aria-label="Fabric IQ conversation" className="mt-600 space-y-400" aria-live="polite">
        {messages.map((message, index) => <article key={index} className={`min-w-0 rounded-xl border p-500 ${message.role === 'user' ? 'bg-background/60' : 'border-primary/20 bg-primary/5'}`}>
          <p className="mb-300 font-monospace text-200 text-primary">{message.role === 'user' ? 'YOU' : 'FABRIC IQ'}</p>
          {typeof message.content === 'string'
            ? <p className="whitespace-pre-wrap wrap-anywhere leading-400">{message.content}</p>
            : <IqAnswer result={message.content} />}
        </article>)}
      </section>}
      {!isIq && result && <div className="mt-600 rounded-xl border border-primary/20 bg-primary/5 p-500 md:p-600" role={result.status === 'error' ? 'alert' : 'status'}>
        <p className="mb-300 text-200 font-semibold uppercase tracking-wide">{result.status === 'success' ? 'AI-generated response · verify before acting' : result.status === 'not-configured' ? 'Configuration needed' : 'Request failed'}</p>
        <p className="whitespace-pre-wrap text-300 leading-400">{result.answer}</p>
        {result.sources.length > 0 && <details className="mt-500"><summary className="cursor-pointer text-200">Authorized context supplied ({result.sources.length} orders)</summary>
          <p className="mt-200 text-200">{result.sources.map(source => source.label).join(', ')}</p></details>}
        {result.truncated && <p className="mt-300 text-200">Context is limited to the first 100 authorized orders. This is not a full-portfolio analysis.</p>}
      </div>}
    </Panel></div>
    <Panel title="A clear trust boundary" feature={isIq ? 'Delegated model permissions' : 'RLS + secrets'} accent="violet">
      <ol className="space-y-500 border-l border-primary/25 pl-500 text-300"><li><p className="mb-200 font-monospace text-200 text-primary">01 / IDENTITY</p><strong>Your identity</strong><p className="mt-200 leading-400 text-muted-foreground">Fabric signs you in. Server-issued custom claims determine your app role.</p></li>
        <li><p className="mb-200 font-monospace text-200 text-primary">02 / CONTEXT</p><strong>{isIq ? 'Governed Power BI model' : 'Authorized context'}</strong><p className="mt-200 leading-400 text-muted-foreground">{isIq ? 'FabricOpsMetrics access follows your Power BI permissions, not the appRole claim or order ownership. Provider histories never mix.' : 'The function uses your Rayfin token. Row policies run before records reach the model.'}</p></li>
        <li><p className="mb-200 font-monospace text-200 text-primary">03 / MODEL</p><strong>{isIq ? 'Managed Fabric IQ' : 'Azure OpenAI'}</strong><p className="mt-200 leading-400 text-muted-foreground">{isIq ? 'The native connector uses your authenticated app session. Fabric resolves the upstream service; no direct endpoint or model credentials are configured in the browser.' : 'Endpoint, deployment name, and API key stay in server-side Rayfin secrets.'}</p></li>
        <li><p className="mb-200 font-monospace text-200 text-primary">04 / REVIEW</p><strong>Human action</strong><p className="mt-200 leading-400 text-muted-foreground">{isIq ? 'Answers, references, and progress are untrusted text. Returned queries are never executed by the app. Conversations are not saved after leaving this page.' : 'The assistant is read-only. You review the answer and make changes in Orders.'}</p></li></ol>
    </Panel>
  </div>;
}
