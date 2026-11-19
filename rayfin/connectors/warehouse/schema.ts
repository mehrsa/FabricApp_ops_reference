import type { GraphQLBackedConnector } from '@microsoft/rayfin-connector-fabric-graphql';
import type { ConnectorConfig } from '@microsoft/rayfin-connectors';
import { MonthlySales } from './MonthlySales.js';
export { MonthlySales };
export const connectorConfig = {
  connector: 'fabric-warehouse', operations: ['read'], entities: { MonthlySales },
} as const satisfies ConnectorConfig;
export type WarehouseSchema = GraphQLBackedConnector<{ MonthlySales: typeof MonthlySales }, typeof connectorConfig>;
