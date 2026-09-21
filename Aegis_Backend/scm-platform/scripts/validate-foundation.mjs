import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';

const requiredFiles = [
  'apps/api-server/src/server.js',
  'apps/api-server/src/app.js',
  'apps/web-ui/index.html',
  'apps/web-ui/src/index.css',
  'apps/web-ui/src/main.jsx',
  'docs/api/openapi.yaml',
  'deployments/database/migrations/0001_initial_schema.sql',
  'deployments/database/migrations/0002_seed_reference_data.sql',
  'deployments/docker/compose.yaml'
];

for (const file of requiredFiles) {
  if (!existsSync(file)) {
    throw new Error(`required file missing: ${file}`);
  }
}

const openApi = readFileSync('docs/api/openapi.yaml', 'utf8');
if (!openApi.includes('openapi: 3.1.0') || !openApi.includes('/health/ready:')) {
  throw new Error('OpenAPI baseline is missing expected markers');
}

const schema = readFileSync('deployments/database/migrations/0001_initial_schema.sql', 'utf8');
for (const table of ['app_users', 'assets', 'policies', 'scan_batches', 'findings', 'audit_events']) {
  if (!schema.includes(`CREATE TABLE IF NOT EXISTS ${table}`)) {
    throw new Error(`schema missing table: ${table}`);
  }
}

execFileSync(process.execPath, ['-r', './scripts/load-env.js', '--test', '--test-concurrency=1', 'tests/unit/*.test.js', 'tests/integration/*.test.js'], { stdio: 'inherit', shell: true });
console.log('foundation validation passed');
