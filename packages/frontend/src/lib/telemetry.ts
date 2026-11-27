import { initTelemetry } from '@microsoft/rayfin-telemetry/browser';
import { logs, SeverityNumber } from '@opentelemetry/api-logs';
import { getRayfinClient } from './rayfin-client';

let initialization: Promise<void> | undefined;
let telemetry: Awaited<ReturnType<typeof initTelemetry>>;
let coordinates = { 'fabric.workspace.id': '', 'fabric.item.id': '' };

export function initializeTelemetry(): Promise<void> {
  initialization ??= (async () => {
    try {
      const client = await getRayfinClient();
      coordinates = {
        'fabric.workspace.id': client.runtimeConfig?.workspaceId ?? '',
        'fabric.item.id': client.runtimeConfig?.itemId ?? '',
      };
      telemetry = await initTelemetry({
        runtimeConfig: client.runtimeConfig,
        serviceName: 'fabric-operations-hub-frontend',
        samplingPercentage: 100,
        storage: { enabled: false },
        session: { persist: false },
        userContext: { enabled: false },
        pageView: { sanitizeUrl: () => window.location.origin },
      });
      if (telemetry) {
        window.addEventListener('error', () => recordAppSignal('browser.error', false));
        window.addEventListener('unhandledrejection', () => recordAppSignal('browser.unhandled_rejection', false));
      }
    } catch {
      console.warn('Application telemetry could not initialize. Check the deployed telemetry configuration and ingestion access.');
    }
  })();
  return initialization;
}

export function recordAppSignal(operation: string, success: boolean, durationMs?: number): void {
  if (!telemetry) return;
  logs.getLogger('fabric-operations-hub-frontend').emit({
    eventName: 'app.health',
    severityNumber: success ? SeverityNumber.INFO : SeverityNumber.ERROR,
    attributes: {
      ...coordinates,
      'app.operation': operation,
      'app.success': success,
      ...(durationMs !== undefined ? { 'app.duration_ms': Math.round(durationMs) } : {}),
    },
  });
}

export async function emitTelemetrySmokeTest(): Promise<void> {
  await initializeTelemetry();
  if (!telemetry) throw new Error('Telemetry is unavailable. Enable it, deploy, and verify the served runtime configuration.');
  const client = await getRayfinClient();
  logs.getLogger('fabric-operations-hub-frontend').emit({
    eventName: 'observability.smoke_test',
    attributes: {
      'test.synthetic': true,
      'fabric.workspace.id': client.runtimeConfig?.workspaceId ?? '',
      'fabric.item.id': client.runtimeConfig?.itemId ?? '',
    },
  });
  await telemetry.forceFlush();
}
