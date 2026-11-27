import { entity, date, int, text, role } from '@microsoft/rayfin-core';
import { Source } from '@microsoft/rayfin-connectors';

@role('authenticated', ['read'], { policy: claims => claims.appRole.eq('admin') })
@entity()
export class HealthTrend extends Source({ schema: 'dbo', table: 'HealthTrend', primaryKey: [] }) {
  @date({ optional: true }) bucket?: Date;
  @text({ optional: true }) signal?: string;
  @int({ optional: true }) observed?: number;
  @int({ optional: true }) failed?: number;
}
