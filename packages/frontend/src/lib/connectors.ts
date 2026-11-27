import type { ConnectorConfigs, ConnectorsRuntime } from '@microsoft/rayfin-connectors';
import { fabricSemanticModel } from '@microsoft/rayfin-connector-fabric-semanticmodel';
import { fabricIqMcp } from '@microsoft/rayfin-connector-fabric-iq-mcp';
import { connectorConfig as warehouseConfig, type WarehouseSchema } from '../../../../rayfin/connectors/warehouse/schema';
import { connectorConfig as lakehouseConfig, type LakehouseSchema } from '../../../../rayfin/connectors/lakehouse/schema';
import { connectorConfig as inventoryConfig, type InventorySchema } from '../../../../rayfin/connectors/inventory/schema';
import { connectorConfig as metricsConfig, type MetricsSchema } from '../../../../rayfin/connectors/metrics/schema';
import { connectorConfig as fabriciqConfig, type FabriciqSchema } from '../../../../rayfin/connectors/fabriciq/schema';
import { connectorConfig as healthConfig, type HealthSchema } from '../../../../rayfin/connectors/health/schema';

export type AppConnectorsSchema = {
  warehouse: WarehouseSchema;
  lakehouse: LakehouseSchema;
  inventory: InventorySchema;
  metrics: MetricsSchema;
  fabriciq: FabriciqSchema;
  health: HealthSchema;
};
export const connectorConfigs = {
  warehouse: warehouseConfig, lakehouse: lakehouseConfig, inventory: inventoryConfig, metrics: metricsConfig, fabriciq: fabriciqConfig, health: healthConfig,
} satisfies ConnectorConfigs<AppConnectorsSchema>;
export const connectorRuntimes: ConnectorsRuntime = { metrics: fabricSemanticModel(), fabriciq: fabricIqMcp() };
