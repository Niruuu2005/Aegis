export const config = {
  gatewayUrl: process.env.AEGIS_GATEWAY_URL || 'http://localhost:8081',
  auditActor: process.env.AEGIS_OPERATOR || process.env.USER || 'secops-operator',
  defaultTargetUser: process.env.COLLECTOR_TARGET_USER || 'aegis-audit',
  defaultTargetKey: process.env.COLLECTOR_TARGET_KEY || '',
  logLevel: process.env.LOG_LEVEL || 'info',
  isOfflineMode: process.env.AEGIS_OFFLINE_MODE === 'true',
  isTraceMode: process.env.AEGIS_TRACE === 'true',
  isVerbose: process.env.AEGIS_VERBOSE === 'true'
};
