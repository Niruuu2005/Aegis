export const config = {
  port: parseInt(process.env.PORT || '3008', 10),
  nodeEnv: process.env.NODE_ENV || 'development',
  databaseUrl: process.env.DATABASE_URL || 'postgres://scm:scm@localhost:5433/remediation_db',
  rabbitmqUrl: process.env.RABBITMQ_URL || 'amqp://guest:guest@localhost:5672',
  vaultUrl: process.env.VAULT_ADDR || 'http://127.0.0.1:8200',
  assetServiceUrl: process.env.ASSET_SERVICE_URL || 'http://localhost:3001',
  policyServiceUrl: process.env.POLICY_SERVICE_URL || 'http://localhost:3002',
  assessmentServiceUrl: process.env.ASSESSMENT_SERVICE_URL || 'http://localhost:3003',
  findingServiceUrl: process.env.FINDING_SERVICE_URL || 'http://localhost:3006',
  auditServiceUrl: process.env.AUDIT_SERVICE_URL || 'http://localhost:3007',
  logLevel: process.env.LOG_LEVEL || 'info'
};
