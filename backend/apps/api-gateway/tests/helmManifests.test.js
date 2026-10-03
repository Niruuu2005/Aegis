import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

describe('Domain 10.16: Kubernetes Helm Charts & Kustomize Manifests Validation', () => {
  const helmDir = path.resolve(__dirname, '../../../deployments/helm/aegis-scm');
  const kustomizeDir = path.resolve(__dirname, '../../../deployments/kustomize');

  test('Chart.yaml exists and defines aegis-scm v1.0.0 application', () => {
    const chartPath = path.join(helmDir, 'Chart.yaml');
    assert.ok(fs.existsSync(chartPath), 'Chart.yaml must exist');
    const content = fs.readFileSync(chartPath, 'utf8');
    assert.ok(content.includes('name: aegis-scm'));
    assert.ok(content.includes('version: 1.0.0'));
    assert.ok(content.includes('appVersion: "1.0.0"'));
  });

  test('values.yaml configures non-root securityContext (10001:10001) and all 9 microservices', () => {
    const valuesPath = path.join(helmDir, 'values.yaml');
    assert.ok(fs.existsSync(valuesPath), 'values.yaml must exist');
    const content = fs.readFileSync(valuesPath, 'utf8');

    // Rule 7 non-root validation
    assert.ok(content.includes('runAsUser: 10001'));
    assert.ok(content.includes('runAsGroup: 10001'));
    assert.ok(content.includes('readOnlyRootFilesystem: true'));

    // All 9 services configured
    const requiredServices = [
      'api-gateway',
      'asset-service',
      'policy-service',
      'assessment-service',
      'job-orchestrator',
      'collector',
      'finding-service',
      'audit-service',
      'remediation-service'
    ];
    for (const svc of requiredServices) {
      assert.ok(content.includes(`name: ${svc}`), `values.yaml must configure service ${svc}`);
    }

    // HPA & PDB checks
    assert.ok(content.includes('hpa:'));
    assert.ok(content.includes('pdb:'));
    assert.ok(content.includes('minAvailable:'));
  });

  test('Helm templates directory contains deployments, services, hpa, pdb, and ingress', () => {
    const templatesDir = path.join(helmDir, 'templates');
    assert.ok(fs.existsSync(templatesDir), 'templates directory must exist');
    const files = fs.readdirSync(templatesDir);
    assert.ok(files.includes('_helpers.tpl'));
    assert.ok(files.includes('deployments.yaml'));
    assert.ok(files.includes('services.yaml'));
    assert.ok(files.includes('hpa.yaml'));
    assert.ok(files.includes('pdb.yaml'));
    assert.ok(files.includes('ingress.yaml'));
  });

  test('Kustomize overlays exist for production and staging', () => {
    assert.ok(fs.existsSync(path.join(kustomizeDir, 'base/kustomization.yaml')));
    assert.ok(fs.existsSync(path.join(kustomizeDir, 'overlays/production/kustomization.yaml')));
    assert.ok(fs.existsSync(path.join(kustomizeDir, 'overlays/staging/kustomization.yaml')));
  });
});
