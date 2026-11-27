import { beforeEach, describe, expect, it, vi } from 'vitest';

const { initTelemetry, getRayfinClient, emit, forceFlush } = vi.hoisted(() => ({
  initTelemetry: vi.fn(),
  getRayfinClient: vi.fn(),
  emit: vi.fn(),
  forceFlush: vi.fn(),
}));

vi.mock('@microsoft/rayfin-telemetry/browser', () => ({ initTelemetry }));
vi.mock('@opentelemetry/api-logs', () => ({
  logs: { getLogger: () => ({ emit }) },
  SeverityNumber: { INFO: 9, ERROR: 17 },
}));
vi.mock('./rayfin-client', () => ({ getRayfinClient }));

describe('application telemetry', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
    getRayfinClient.mockResolvedValue({
      runtimeConfig: { workspaceId: 'workspace', itemId: 'app', applicationInsightsConnectionString: 'allocated' },
    });
    initTelemetry.mockResolvedValue({ forceFlush });
  });

  it('initializes once from runtime configuration without browser persistence', async () => {
    const { initializeTelemetry, recordAppSignal } = await import('./telemetry');
    await Promise.all([initializeTelemetry(), initializeTelemetry()]);
    expect(initTelemetry).toHaveBeenCalledTimes(1);
    expect(initTelemetry).toHaveBeenCalledWith(expect.objectContaining({
      runtimeConfig: expect.objectContaining({ applicationInsightsConnectionString: 'allocated' }),
      storage: { enabled: false },
      userContext: { enabled: false },
    }));
    recordAppSignal('warehouse.read', false, 10.5);
    expect(emit).toHaveBeenCalledWith({
      eventName: 'app.health', severityNumber: 17,
      attributes: { 'fabric.workspace.id': 'workspace', 'fabric.item.id': 'app', 'app.operation': 'warehouse.read', 'app.success': false, 'app.duration_ms': 11 },
    });
  });

  it('does not block startup or report ingestion when configuration is absent', async () => {
    initTelemetry.mockResolvedValue(undefined);
    const { initializeTelemetry, recordAppSignal, emitTelemetrySmokeTest } = await import('./telemetry');
    await expect(initializeTelemetry()).resolves.toBeUndefined();
    recordAppSignal('warehouse.read', true);
    expect(emit).not.toHaveBeenCalled();
    await expect(emitTelemetrySmokeTest()).rejects.toThrow('Telemetry is unavailable');
  });

  it('emits the deliberate test only on request and includes the deployment coordinates', async () => {
    const { initializeTelemetry, emitTelemetrySmokeTest } = await import('./telemetry');
    await initializeTelemetry();
    expect(emit).not.toHaveBeenCalled();
    await emitTelemetrySmokeTest();
    expect(emit).toHaveBeenCalledWith(expect.objectContaining({
      eventName: 'observability.smoke_test',
      attributes: { 'test.synthetic': true, 'fabric.workspace.id': 'workspace', 'fabric.item.id': 'app' },
    }));
    expect(forceFlush).toHaveBeenCalledTimes(1);
  });
});
