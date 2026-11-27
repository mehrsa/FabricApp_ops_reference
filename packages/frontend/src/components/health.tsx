import { useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { KpiCard, VegaVisual, useCssTheme } from '@microsoft/fabric-visuals';
import type { DataTable } from '@microsoft/fabric-visuals-core';
import type { VisualizationSpec } from '@microsoft/fabric-visuals';
import { getRayfinClient } from '@/lib/rayfin-client';
import { useResource } from '@/hooks/use-resource';
import spec from '@/queries/health-trend.json';
import { EmptyState, Failure, Loading, Panel } from './feature';

const healthTrendSpec: VisualizationSpec = spec as VisualizationSpec;

function numeric(value: unknown): number | null {
  if (value === null || value === undefined || value === '' || (typeof value !== 'number' && typeof value !== 'string')) return null;
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 ? number : null;
}

function utc(value: unknown): string | null {
  if (value instanceof Date) return Number.isFinite(value.getTime()) ? value.toISOString() : null;
  if (typeof value !== 'string' || !value) return null;
  const date = new Date(/(?:Z|[+-]\d\d:\d\d)$/i.test(value) ? value : `${value}Z`);
  return Number.isFinite(date.getTime()) ? date.toISOString() : null;
}

function timestamp(value: string | null): string {
  return value ? new Date(value).toLocaleString('en-US', { timeZone: 'UTC', dateStyle: 'medium', timeStyle: 'short' }) + ' UTC' : 'Not recorded';
}

async function loadHealth() {
  const client = await getRayfinClient();
  const statuses = await client.connectors.health.HealthStatus.select([
    'checkedAt', 'windowStart', 'windowEnd', 'lastEventAt', 'eventCount', 'requestCount', 'failedRequests',
    'measuredRequests', 'requestP95Ms', 'browserFailures', 'serverErrorLogs', 'pageViews',
    'probeSuccess', 'probeStatus', 'probeLatencyMs',
  ]).first(1).execute();
  const raw = statuses[0];
  if (!raw) return null;
  const start = utc(raw.windowStart);
  const end = utc(raw.windowEnd);
  if (!start || !end) throw new Error('The stored health snapshot has no valid report window. Run the ingestion notebook and verify its HealthStatus table.');
  const [trend, events] = await Promise.all([
    client.connectors.health.HealthTrend.select(['bucket', 'signal', 'observed', 'failed'])
      .where({ bucket: { gte: new Date(start), lt: new Date(end) }, signal: { eq: 'requests' } })
      .orderBy({ bucket: 'asc' }).first(1000).executePaginated(),
    client.connectors.health.HealthEvents.select(['id', 'occurredAt', 'signal', 'operation', 'outcome', 'durationMs', 'severity'])
      .where({ occurredAt: { gte: new Date(start), lt: new Date(end) } }).orderBy({ occurredAt: 'desc' }).first(25).execute(),
  ]);
  if (trend.hasNextPage) throw new Error('The health trend was truncated. Verify the stored 24-hour summary before using this report.');
  const requests = numeric(raw.requestCount);
  const failed = numeric(raw.failedRequests);
  const browser = numeric(raw.browserFailures);
  const server = numeric(raw.serverErrorLogs);
  const data: DataTable = {
    columns: [
      { name: 'bucket', displayName: 'UTC bucket' },
      { name: 'series', displayName: 'Measure' },
      { name: 'count', displayName: 'Records', format: '#,0' },
    ],
    rows: trend.items.flatMap(row => {
      const bucket = utc(row.bucket);
      if (!bucket) return [];
      return [[bucket, 'Observed requests', numeric(row.observed)], [bucket, 'Failed requests', numeric(row.failed)]];
    }),
  };
  return {
    checkedAt: utc(raw.checkedAt), start, end, lastEventAt: utc(raw.lastEventAt),
    events: events.map(row => ({
      id: row.id, at: utc(row.occurredAt), signal: row.signal, operation: row.operation,
      outcome: row.outcome, duration: numeric(row.durationMs), severity: numeric(row.severity),
    })),
    trend: data, requests,
    failureRate: requests !== null && requests > 0 && failed !== null && failed <= requests ? failed / requests : null,
    p95: numeric(raw.requestP95Ms), measured: numeric(raw.measuredRequests),
    errors: browser !== null && server !== null ? browser + server : null,
    browser, server, pageViews: numeric(raw.pageViews), eventCount: numeric(raw.eventCount),
    probeSuccess: raw.probeSuccess, probeStatus: numeric(raw.probeStatus), probeLatency: numeric(raw.probeLatencyMs),
  };
}

export function Health() {
  const resource = useResource(loadHealth);
  const theme = useCssTheme();
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60000);
    return () => window.clearInterval(timer);
  }, []);
  const health = resource.data;
  const stale = health ? now - Date.parse(health.end) > 30 * 60000 : false;
  return <section aria-label="Application health" className="grid gap-600">
    <div className="flex flex-wrap items-center justify-between gap-300">
      <div><h2 className="font-heading text-600 font-semibold">Application health</h2><p className="mt-200 text-muted-foreground">Real app telemetry · persisted in Fabric · rolling 24-hour snapshot</p></div>
      <button className="secondary-button" onClick={resource.refresh} disabled={resource.loading}><RefreshCw aria-hidden="true" className="icon-size-200" />Refresh health</button>
    </div>
    {resource.loading ? <Loading>Reading the Fabric health snapshot...</Loading> : resource.error ? <Failure message={`Health reports are unavailable. Verify the health connector, administrator claim, and Lakehouse access, then refresh. ${resource.error}`} /> : !health ?
      <EmptyState title="No health snapshot yet.">Run the Fabric telemetry ingestion notebook and verify its schedule. Missing telemetry is not proof of good health.</EmptyState> :
      <>
        <div role="status" className={`rounded-xl border p-400 ${stale ? 'border-warning/30 bg-warning-surface text-warning' : 'bg-muted text-muted-foreground'}`}>
          <p className="font-medium">{stale ? 'Stale telemetry snapshot — check the ingestion schedule.' : 'Stored telemetry snapshot — not an uptime verdict.'}</p>
          <p className="mt-200 text-200">Last successful ingestion: {timestamp(health.checkedAt)}. Telemetry through: {timestamp(health.end)}. Refresh reads stored data; ingestion runs every 15 minutes.</p>
        </div>
        {health.eventCount === 0 && <EmptyState title="No collected telemetry in this window.">Check instrumentation, export, permissions, and ingestion. Zero stored records does not mean the app is healthy.</EmptyState>}
        <div className="grid gap-400 sm:grid-cols-2 xl:grid-cols-4">
          <KpiCard theme={theme} header={{ title: 'Observed requests', subtitle: 'Backend functions · stored records' }} callout={{ metric: { value: health.requests, format: '#,0' } }} />
          <KpiCard theme={theme} header={{ title: 'Observed failure rate', subtitle: 'Explicit failures / observed requests' }} callout={{ metric: { value: health.failureRate, format: '0.0%' } }} />
          <KpiCard theme={theme} header={{ title: 'Request p95', subtitle: `${health.measured ?? 'Unknown'} measured function requests · ms` }} callout={{ metric: { value: health.p95, format: '#,0.0' } }} />
          <KpiCard theme={theme} header={{ title: 'Reported errors', subtitle: 'Browser health failures + error logs' }} callout={{ metric: { value: health.errors, format: '#,0' } }} />
        </div>
        <div className="grid gap-600 xl:grid-cols-3">
          <div className="min-w-0 xl:col-span-2">
            {health.trend.rows.length ? <VegaVisual className="h-chart-mobile md:h-chart" spec={healthTrendSpec} data={health.trend} theme={theme} header={{ title: 'Function request trend', subtitle: '15-minute buckets · missing buckets are not inferred zeros' }} /> :
              <Panel title="Function request trend" feature="Stored observations"><EmptyState title="No function request buckets.">Browser events and logs may still be present. Request instrumentation and ingestion determine coverage.</EmptyState></Panel>}
          </div>
          <Panel title="Collection & reachability" feature="Measured boundaries">
            <dl className="grid gap-200">
              <dt className="text-muted-foreground">Management reachability</dt><dd className="font-medium">{health.probeSuccess === true ? 'Reachable' : health.probeSuccess === false ? 'Probe failed' : 'Not measured'}{health.probeStatus !== null ? ` · HTTP ${health.probeStatus}` : ''}</dd>
              <dt className="mt-300 text-muted-foreground">Management probe latency</dt><dd>{health.probeLatency === null ? 'Not measured' : `${health.probeLatency.toFixed(0)} ms`}</dd>
              <dt className="mt-300 text-muted-foreground">Browser failures / server error logs</dt><dd>{health.browser ?? 'Unknown'} / {health.server ?? 'Unknown'}</dd>
              <dt className="mt-300 text-muted-foreground">Page views</dt><dd>{health.pageViews ?? 'Unknown'}</dd>
              <dt className="mt-300 text-muted-foreground">Latest collected event</dt><dd>{timestamp(health.lastEventAt)}</dd>
            </dl>
            <p className="mt-500 text-200 leading-300 text-muted-foreground">The management probe is not an end-to-end availability or uptime check. Console capture, automatic HTTP instrumentation, and platform-internal logs are not collected. Unknown request outcomes are not successes.</p>
          </Panel>
        </div>
        <Panel title="Recent sanitized telemetry" feature="Latest 25 records · not totals">
          {health.events.length ? <div className="overflow-auto" role="region" aria-label="Recent telemetry table" tabIndex={0}><table className="data-table">
            <thead><tr><th>Time (UTC)</th><th>Signal</th><th>Operation</th><th>Outcome</th><th>Duration (ms)</th><th>Severity</th></tr></thead>
            <tbody>{health.events.map((event, index) => <tr key={event.id ?? index}><td>{timestamp(event.at)}</td><td>{event.signal ?? 'Unknown'}</td><td>{event.operation ?? 'Unknown'}</td><td>{event.outcome ?? 'unknown'}</td><td className="font-numeric tabular-nums">{event.duration === null ? 'Not measured' : event.duration.toFixed(1)}</td><td>{event.severity ?? 'Not recorded'}</td></tr>)}</tbody>
          </table></div> : <EmptyState title="No recent records.">No stored telemetry matched this report window.</EmptyState>}
          <p className="mt-400 text-200 text-muted-foreground">Window: {timestamp(health.start)} – {timestamp(health.end)}. Records are deduplicated and retained for 30 days. Messages, stack traces, identities, URLs, and request payloads are excluded. Counts are collected records, not sampling-adjusted totals.</p>
        </Panel>
      </>}
  </section>;
}
