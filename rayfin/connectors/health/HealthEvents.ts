import { entity, date, decimal, int, text, role } from '@microsoft/rayfin-core';
import { Source } from '@microsoft/rayfin-connectors';

@role('authenticated', ['read'], { policy: claims => claims.appRole.eq('admin') })
@entity()
export class HealthEvents extends Source({ schema: 'dbo', table: 'HealthEvents', primaryKey: [] }) {
  @text({ optional: true }) id?: string;
  @date({ optional: true }) occurredAt?: Date;
  @text({ optional: true }) signal?: string;
  @text({ optional: true }) operation?: string;
  @text({ optional: true }) outcome?: string;
  @decimal({ optional: true }) durationMs?: number;
  @int({ optional: true }) severity?: number;
}
