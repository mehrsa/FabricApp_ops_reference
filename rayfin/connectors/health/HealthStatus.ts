import { entity, boolean, date, decimal, int, text, role } from '@microsoft/rayfin-core';
import { Source } from '@microsoft/rayfin-connectors';

@role('authenticated', ['read'], { policy: claims => claims.appRole.eq('admin') })
@entity()
export class HealthStatus extends Source({ schema: 'dbo', table: 'HealthStatus', primaryKey: [] }) {
  @text({ optional: true }) id?: string;
  @date({ optional: true }) checkedAt?: Date;
  @date({ optional: true }) windowStart?: Date;
  @date({ optional: true }) windowEnd?: Date;
  @date({ optional: true }) lastEventAt?: Date;
  @int({ optional: true }) eventCount?: number;
  @int({ optional: true }) requestCount?: number;
  @int({ optional: true }) failedRequests?: number;
  @int({ optional: true }) measuredRequests?: number;
  @decimal({ optional: true }) requestP95Ms?: number;
  @int({ optional: true }) browserFailures?: number;
  @int({ optional: true }) serverErrorLogs?: number;
  @int({ optional: true }) pageViews?: number;
  @boolean({ optional: true }) probeSuccess?: boolean;
  @int({ optional: true }) probeStatus?: number;
  @decimal({ optional: true }) probeLatencyMs?: number;
  @int({ optional: true }) importedRows?: number;
}
