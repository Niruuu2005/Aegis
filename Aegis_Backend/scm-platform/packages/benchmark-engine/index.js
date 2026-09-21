/**
 * Aegis Benchmark Ingestion Engine
 * Loads, validates, and prepares benchmark profiles for database ingestion.
 */
const fs = require('node:fs');
const path = require('node:path');

function loadProfile(filenameOrPath) {
  const resolved = path.isAbsolute(filenameOrPath)
    ? filenameOrPath
    : path.resolve(__dirname, 'profiles', filenameOrPath);

  if (!fs.existsSync(resolved)) {
    throw new Error(`Benchmark profile not found: ${resolved}`);
  }

  const raw = fs.readFileSync(resolved, 'utf8');
  const profile = JSON.parse(raw);

  if (!profile.name || !profile.controls || !Array.isArray(profile.controls)) {
    throw new Error(`Invalid benchmark profile format: missing name or controls array`);
  }

  for (const ctrl of profile.controls) {
    if (!ctrl.control_code || !ctrl.title || !ctrl.expected_value) {
      throw new Error(`Invalid control in benchmark profile: ${JSON.stringify(ctrl)}`);
    }
  }

  return profile;
}

function listAvailableProfiles() {
  const profilesDir = path.resolve(__dirname, 'profiles');
  if (!fs.existsSync(profilesDir)) return [];
  return fs.readdirSync(profilesDir).filter(f => f.endsWith('.json') || f.endsWith('.yaml'));
}

module.exports = {
  loadProfile,
  listAvailableProfiles
};
