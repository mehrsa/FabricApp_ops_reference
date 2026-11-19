export async function waitForLakehouseSqlEndpoint(readLakehouse, {
  wait = ms => new Promise(resolve => setTimeout(resolve, ms)),
  maxAttempts = 60,
  log = console.log,
} = {}) {
  let lastStatus;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const lakehouse = await readLakehouse();
    const endpoint = lakehouse.properties?.sqlEndpointProperties;
    lastStatus = endpoint?.provisioningStatus;
    if (lastStatus === 'Failed') {
      throw new Error('FabricOpsLakehouse SQL endpoint provisioning failed. Check its SQL analytics endpoint in Fabric, resolve the failure, then rerun the same deployment with the saved .provisioning state.');
    }
    if (lastStatus && !['InProgress', 'Success'].includes(lastStatus)) {
      throw new Error(`FabricOpsLakehouse SQL endpoint reported unexpected provisioning status "${lastStatus}". Check its SQL analytics endpoint in Fabric before retrying.`);
    }
    if (lastStatus === 'Success' && endpoint.id) return endpoint.id;
    if (attempt === 0) log('Waiting for FabricOpsLakehouse SQL endpoint provisioning...');
    if (attempt + 1 < maxAttempts) await wait(10000);
  }
  throw new Error(`FabricOpsLakehouse SQL endpoint was not ready after ${maxAttempts} checks (last status: ${lastStatus || 'not reported'}). Check its SQL analytics endpoint in Fabric, then rerun the same deployment with the saved .provisioning state; existing workloads and completed seeds will be reused.`);
}
