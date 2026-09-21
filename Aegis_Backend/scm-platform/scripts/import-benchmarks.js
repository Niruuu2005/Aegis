/**
 * Aegis Benchmark CLI Importer
 * Usage: node scripts/import-benchmarks.js [profile-name.json]
 */
const { Pool } = require('pg');
const path = require('node:path');
const { loadProfile, listAvailableProfiles } = require('../packages/benchmark-engine');

const pool = new Pool({
  connectionString: process.env.DATABASE_URL ||
    `postgres://${process.env.DB_USER || 'scm'}:${process.env.DB_PASSWORD || 'scm'}@${process.env.DB_HOST || 'localhost'}:${process.env.DB_PORT || 5432}/${process.env.DB_NAME || 'scm'}`
});

async function run() {
  const targetFile = process.argv[2] || 'cis-linux-l1.json';
  console.log(`[Aegis Benchmark Importer] Loading profile: ${targetFile}`);

  const profile = loadProfile(targetFile);
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    // 1. Get an admin user ID for ownership
    const userRes = await client.query(`SELECT id FROM app_users WHERE username = 'security.admin' LIMIT 1`);
    const adminId = userRes.rows[0]?.id;
    if (!adminId) throw new Error('security.admin user not found in database');

    // 2. Upsert Policy
    const policyRes = await client.query(`
      INSERT INTO policies (name, technology_type, owner_user_id, status, description)
      VALUES ($1, $2, $3, 'active', $4)
      ON CONFLICT (name) DO UPDATE SET
        description = EXCLUDED.description,
        status = 'active',
        updated_at = now()
      RETURNING id
    `, [profile.name, profile.technology_type, adminId, profile.description]);
    const policyId = policyRes.rows[0].id;
    console.log(`[+] Policy upserted: "${profile.name}" (ID: ${policyId})`);

    // 3. Upsert Published Policy Version
    const versionRes = await client.query(`
      INSERT INTO policy_versions (policy_id, version_number, status, change_summary, published_by, published_at, effective_from)
      VALUES ($1, 1, 'published', 'Turnkey CIS Level 1 Benchmark Profile', $2, now(), now())
      ON CONFLICT (policy_id, version_number) DO UPDATE SET
        status = 'published',
        change_summary = EXCLUDED.change_summary,
        updated_at = now()
      RETURNING id
    `, [policyId, adminId]);
    const versionId = versionRes.rows[0].id;
    console.log(`[+] Policy Version 1 (published) ID: ${versionId}`);

    // 4. Upsert Controls & Framework Mappings
    let controlCount = 0;
    let mappingCount = 0;

    for (const ctrl of profile.controls) {
      const ctrlRes = await client.query(`
        INSERT INTO controls (
          policy_version_id, control_code, title, description, severity,
          expected_value, check_logic, remediation, rollback, enabled
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, true)
        ON CONFLICT (policy_version_id, control_code) DO UPDATE SET
          title = EXCLUDED.title,
          description = EXCLUDED.description,
          severity = EXCLUDED.severity,
          expected_value = EXCLUDED.expected_value,
          check_logic = EXCLUDED.check_logic,
          remediation = EXCLUDED.remediation,
          rollback = EXCLUDED.rollback,
          enabled = true,
          updated_at = now()
        RETURNING id
      `, [
        versionId,
        ctrl.control_code,
        ctrl.title,
        ctrl.description,
        ctrl.severity,
        JSON.stringify(ctrl.expected_value),
        JSON.stringify(ctrl.check_logic),
        ctrl.remediation || null,
        ctrl.rollback || null
      ]);
      const controlId = ctrlRes.rows[0].id;
      controlCount++;

      // Insert mappings if present
      if (Array.isArray(ctrl.mappings)) {
        for (const map of ctrl.mappings) {
          await client.query(`
            INSERT INTO framework_mappings (control_id, framework, framework_version, framework_control_id, mapping_strength)
            VALUES ($1, $2, $3, $4, $5)
            ON CONFLICT (control_id, framework, framework_version, framework_control_id) DO UPDATE SET
              mapping_strength = EXCLUDED.mapping_strength
          `, [controlId, map.framework, map.framework_version, map.framework_control_id, map.mapping_strength || 'direct']);
          mappingCount++;
        }
      }
    }

    await client.query('COMMIT');
    console.log(`[SUCCESS] Imported ${controlCount} CIS controls and ${mappingCount} compliance framework mappings.`);
  } catch (err) {
    await client.query('ROLLBACK');
    console.error(`[ERROR] Benchmark import failed:`, err.message);
    process.exit(1);
  } finally {
    client.release();
    await pool.end();
  }
}

if (require.main === module) {
  run();
}

module.exports = { run };
