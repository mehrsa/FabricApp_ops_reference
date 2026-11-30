export function readWorkspaceBindings(
  envPath: string,
  environment?: NodeJS.ProcessEnv
): Promise<Partial<Record<'HUB_WORKSPACE_ID' | 'HUB_WAREHOUSE_ID' | 'HUB_LAKEHOUSE_ENDPOINT_ID' | 'HUB_INVENTORY_ID' | 'HUB_METRICS_ID' | 'HUB_HEALTH_ENDPOINT_ID', string>>>;
