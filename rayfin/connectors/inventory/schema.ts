import type { GraphQLBackedConnector } from '@microsoft/rayfin-connector-fabric-graphql';
import type { ConnectorConfig } from '@microsoft/rayfin-connectors';
import { Inventory } from './Inventory.js';
export { Inventory };
export const connectorConfig = {
  connector: 'fabric-sqldatabase', operations: ['read'], entities: { Inventory },
} as const satisfies ConnectorConfig;
export type InventorySchema = GraphQLBackedConnector<{ Inventory: typeof Inventory }, typeof connectorConfig>;
