import { date, decimal, entity, role, text, uuid } from '@microsoft/rayfin-core';

@entity()
@role('authenticated', 'create', {
  policy: (claims, item) => claims.sub.eq(item.owner_id),
})
@role('authenticated', ['read', 'update', 'delete'], {
  policy: (claims, item) => claims.appRole.eq('admin').or(claims.sub.eq(item.owner_id)),
})
export class WorkOrder {
  @uuid() id!: string;
  @text({ max: 30 }) orderNumber!: string;
  @text({ max: 160 }) customer!: string;
  @text({ max: 100 }) product!: string;
  @text({ max: 20 }) region!: string;
  @text({ max: 30 }) status!: string;
  @decimal() amount!: number;
  @text({ max: 2000 }) notes!: string;
  @date() createdAt!: Date;
  @text({ max: 200 }) owner_id!: string;
}
