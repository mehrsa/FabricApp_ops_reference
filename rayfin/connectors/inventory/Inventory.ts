import { entity, int, text, role } from '@microsoft/rayfin-core';
import { Source } from '@microsoft/rayfin-connectors';

@entity()
@role('authenticated', 'read')
export class Inventory extends Source({ schema: 'dbo', table: 'Inventory', primaryKey: ['id'] }) {
  @int() id!: number;
  @text({ max: 40 }) sku!: string;
  @text({ max: 100 }) product!: string;
  @text({ max: 20 }) region!: string;
  @int() available!: number;
  @int() reorderLevel!: number;
}
