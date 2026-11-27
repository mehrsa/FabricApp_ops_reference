import type { GraphQLBackedConnector } from '@microsoft/rayfin-connector-fabric-graphql';
import type { ConnectorConfig } from '@microsoft/rayfin-connectors';
import type {} from '../../../packages/auth/claims.generated.js';
import { HealthEvents } from './HealthEvents.js';
import { HealthStatus } from './HealthStatus.js';
import { HealthTrend } from './HealthTrend.js';
export { HealthEvents, HealthStatus, HealthTrend };
export const connectorConfig = {
  connector: 'fabric-sqlanalytics', operations: ['read'], entities: { HealthEvents, HealthStatus, HealthTrend },
} as const satisfies ConnectorConfig;
export type HealthSchema = GraphQLBackedConnector<typeof connectorConfig.entities, typeof connectorConfig>;
