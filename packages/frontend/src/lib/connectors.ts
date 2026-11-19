import type { ConnectorConfigs, ConnectorsRuntime } from '@microsoft/rayfin-connectors';
import { fabricSemanticModel } from '@microsoft/rayfin-connector-fabric-semanticmodel';
import { connectorConfig as warehouseConfig, type WarehouseSchema } from '../../../../rayfin/connectors/warehouse/schema';
import { connectorConfig as lakehouseConfig, type LakehouseSchema } from '../../../../rayfin/connectors/lakehouse/schema';
import { connectorConfig as inventoryConfig, type InventorySchema } from '../../../../rayfin/connectors/inventory/schema';
import { connectorConfig as metricsConfig, type MetricsSchema } from '../../../../rayfin/connectors/metrics/schema';

export type AppConnectorsSchema = {
  warehouse: WarehouseSchema;
  lakehouse: LakehouseSchema;
  inventory: InventorySchema;
  metrics: MetricsSchema;
};
export const connectorConfigs = {
  warehouse: warehouseConfig, lakehouse: lakehouseConfig, inventory: inventoryConfig, metrics: metricsConfig,
} satisfies ConnectorConfigs<AppConnectorsSchema>;
export const connectorRuntimes: ConnectorsRuntime = { metrics: fabricSemanticModel() };
