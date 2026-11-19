import { entity, decimal, int, text, role } from '@microsoft/rayfin-core';
import { Source } from '@microsoft/rayfin-connectors';

@entity()
@role('authenticated', 'read')
export class MonthlySales extends Source({ schema: 'dbo', table: 'MonthlySales', primaryKey: [] }) {
  @int() id!: number;
  @text({ max: 7 }) month!: string;
  @text({ max: 20 }) region!: string;
  @decimal({ precision: 18, scale: 2 }) revenue!: number;
  @int() orders!: number;
}
