/**
 * ARCON SCM Multi-Framework Compliance Matrix Engine
 * Computes compliance posture against CIS, NIST, PCI-DSS, ISO27001, and HIPAA.
 */

async function calculateComplianceMatrix(db) {
  // Query all framework mappings with control and latest finding state
  const mappingsRes = await db.query(`
    SELECT fm.framework, fm.framework_version, fm.framework_control_id, fm.mapping_strength,
           c.id as control_id, c.control_code, c.title, c.severity,
           p.name as policy_name,
           EXISTS (
             SELECT 1 FROM findings f
             WHERE f.control_id = c.id
               AND f.status IN ('open', 'assigned', 'in_progress', 'reopened')
           ) as has_open_finding
    FROM framework_mappings fm
    JOIN controls c ON fm.control_id = c.id
    JOIN policy_versions pv ON c.policy_version_id = pv.id
    JOIN policies p ON pv.policy_id = p.id
    WHERE c.enabled = true
    ORDER BY fm.framework ASC, fm.framework_control_id ASC
  `);

  const frameworks = {};

  for (const row of mappingsRes.rows) {
    const fwKey = row.framework;
    if (!frameworks[fwKey]) {
      frameworks[fwKey] = {
        name: fwKey,
        version: row.framework_version || 'Latest',
        total_controls: 0,
        passed_controls: 0,
        failed_controls: 0,
        critical_failures: 0,
        high_failures: 0,
        compliance_percentage: null,
        controls: []
      };
    }

    const fw = frameworks[fwKey];
    fw.total_controls += 1;

    const isFailing = row.has_open_finding;
    if (isFailing) {
      fw.failed_controls += 1;
      if (row.severity === 'critical') fw.critical_failures += 1;
      if (row.severity === 'high') fw.high_failures += 1;
    } else {
      fw.passed_controls += 1;
    }

    fw.controls.push({
      control_id: row.control_id,
      framework_control_id: row.framework_control_id,
      mapping_strength: row.mapping_strength,
      control_code: row.control_code,
      title: row.title,
      severity: row.severity,
      policy_name: row.policy_name,
      status: isFailing ? 'non_compliant' : 'compliant'
    });
  }

  // Calculate percentage
  for (const key of Object.keys(frameworks)) {
    const fw = frameworks[key];
    fw.compliance_percentage = fw.total_controls > 0
      ? Math.round((fw.passed_controls / fw.total_controls) * 100)
      : null;
  }

  // Ensure standard frameworks exist even if empty
  const standardFrameworks = ['CIS', 'NIST', 'PCI-DSS', 'ISO27001'];
  for (const s of standardFrameworks) {
    if (!frameworks[s]) {
      frameworks[s] = {
        name: s,
        version: 'Standard',
        total_controls: 0,
        passed_controls: 0,
        failed_controls: 0,
        critical_failures: 0,
        high_failures: 0,
        compliance_percentage: null,
        controls: []
      };
    }
  }

  return {
    timestamp: new Date().toISOString(),
    frameworks: Object.values(frameworks)
  };
}

module.exports = {
  calculateComplianceMatrix
};
