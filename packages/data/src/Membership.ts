import { entity, role, text, uuid } from '@microsoft/rayfin-core';

@entity()
@role('authenticated', 'read', {
  policy: (claims, item) => claims.sub.eq(item.userId),
})
export class Membership {
  @uuid() id!: string;
  @text({ max: 200 }) userId!: string;
  @text({ max: 20 }) appRole!: string;
}
