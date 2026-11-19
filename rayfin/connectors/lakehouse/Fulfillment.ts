import { entity, int, text, role } from '@microsoft/rayfin-core';
import { Source } from '@microsoft/rayfin-connectors';

@entity()
@role('authenticated', 'read')
export class Fulfillment extends Source({ schema: 'dbo', table: 'Fulfillment', primaryKey: [] }) {
  @int({ optional: true }) id?: number;
  @text({ optional: true }) facility?: string;
  @text({ optional: true }) region?: string;
  @int({ optional: true }) onTimePercent?: number;
  @int({ optional: true }) shipments?: number;
  @int({ optional: true }) exceptions?: number;
}
