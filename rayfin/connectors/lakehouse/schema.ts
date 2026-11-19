import type { GraphQLBackedConnector } from '@microsoft/rayfin-connector-fabric-graphql';
import type { ConnectorConfig } from '@microsoft/rayfin-connectors';
import { Fulfillment } from './Fulfillment.js';
export { Fulfillment };
export const connectorConfig = {
  connector: 'fabric-sqlanalytics', operations: ['read'], entities: { Fulfillment },
} as const satisfies ConnectorConfig;
export type LakehouseSchema = GraphQLBackedConnector<{ Fulfillment: typeof Fulfillment }, typeof connectorConfig>;
