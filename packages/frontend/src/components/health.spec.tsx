import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ status: vi.fn(), trend: vi.fn(), events: vi.fn() }));
vi.mock('@/lib/rayfin-client', () => ({
  getRayfinClient: async () => {
    const chain = (execute: typeof mocks.status) => {
      const value = { select: () => value, where: () => value, orderBy: () => value, first: () => value, execute, executePaginated: execute };
      return value;
    };
    return { connectors: { health: { HealthStatus: chain(mocks.status), HealthTrend: chain(mocks.trend), HealthEvents: chain(mocks.events) } } };
  },
}));
vi.mock('@microsoft/fabric-visuals', () => ({
  useCssTheme: () => ({}),
  KpiCard: ({ header, callout }: { header: { title: string }; callout: { metric: { value: number | null } } }) =>
    <div aria-label={header.title}>{callout.metric.value === null ? 'Missing metric' : callout.metric.value}</div>,
  VegaVisual: () => <div aria-label="Request trend chart" />,
}));

import { Health } from './health';

function snapshot(requestCount: unknown = '7', failedRequests: unknown = '0') {
  const end = new Date().toISOString();
  return {
    checkedAt: end, windowEnd: end, windowStart: new Date(Date.now() - 86400000).toISOString(),
    requestCount, failedRequests, requestP95Ms: 1827.4267, measuredRequests: '7',
    eventCount: '150', browserFailures: '0', serverErrorLogs: '0', pageViews: '0',
    probeSuccess: true, probeStatus: 200, probeLatencyMs: 345.278,
  };
}

describe('stored application health', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.status.mockResolvedValue([snapshot()]);
    mocks.trend.mockResolvedValue({ items: [{ bucket: new Date(), observed: '7', failed: '0' }], hasNextPage: false });
    mocks.events.mockResolvedValue([{ id: 'source-record', occurredAt: new Date(), signal: 'requests', operation: 'rayfin_auth_claims', outcome: 'success', durationMs: 96.6371, severity: null }]);
  });

  it('renders verified bigint strings, millisecond p95, and zero failures without treating the probe as uptime', async () => {
    render(<Health />);
    expect(await screen.findByLabelText('Observed requests')).toHaveTextContent('7');
    expect(screen.getByLabelText('Observed failure rate')).toHaveTextContent('0');
    expect(screen.getByLabelText('Request p95')).toHaveTextContent('1827.4267');
    expect(screen.getByText('Reachable · HTTP 200')).toBeVisible();
    expect(screen.getByText('96.6')).toBeVisible();
    expect(screen.getByText(/not an end-to-end availability or uptime check/)).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Refresh health' }));
    await screen.findByLabelText('Observed requests');
    expect(mocks.status).toHaveBeenCalledTimes(2);
  });

  it('keeps missing metrics missing and does not divide by zero', async () => {
    mocks.status.mockResolvedValue([snapshot('0', null)]);
    render(<Health />);
    expect(await screen.findByLabelText('Observed requests')).toHaveTextContent('0');
    expect(screen.getByLabelText('Observed failure rate')).toHaveTextContent('Missing metric');
  });

  it('warns on a stale collection window even when the ingestion completion is recent', async () => {
    mocks.status.mockResolvedValue([{ ...snapshot(), windowEnd: new Date(Date.now() - 3600000).toISOString() }]);
    render(<Health />);
    expect(await screen.findByText(/Stale telemetry snapshot/)).toBeVisible();
  });

  it('shows an empty snapshot without falsely reporting health', async () => {
    mocks.status.mockResolvedValue([]);
    render(<Health />);
    expect(await screen.findByText('No health snapshot yet.')).toBeVisible();
    expect(screen.queryByLabelText('Observed requests')).toBeNull();
    expect(mocks.trend).not.toHaveBeenCalled();
  });

  it('surfaces a permission failure and a truncated chart instead of loading forever', async () => {
    mocks.status.mockRejectedValueOnce(new Error('Access denied'));
    render(<Health />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Access denied');
    mocks.trend.mockResolvedValueOnce({ items: [], hasNextPage: true });
    fireEvent.click(screen.getByRole('button', { name: 'Refresh health' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('health trend was truncated');
    expect(screen.queryByLabelText('Request trend chart')).toBeNull();
  });
});
