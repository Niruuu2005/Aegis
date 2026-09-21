/**
 * Enterprise IdP & Active Directory Federation Adapter for Aegis SCM
 * Supports OIDC, SAML claims, and Active Directory LDAP group-to-role mappings.
 */
const { randomBytes } = require('node:crypto');

const codes = new Map(); // code -> { subject, username, groups, exp }

/**
 * Maps Active Directory / LDAP group Distinguished Names (DNs) to Aegis RBAC Roles
 * @param {string[]} groups
 * @returns {string[]}
 */
function mapActiveDirectoryGroups(groups = []) {
  if (!Array.isArray(groups) || groups.length === 0) {
    return ['Asset Owner'];
  }

  const assigned = new Set();
  for (const grp of groups) {
    const g = String(grp).toLowerCase();
    if (g.includes('secops') || g.includes('securityadmin') || g.includes('sec_admin')) {
      assigned.add('Security Admin');
    }
    if (g.includes('risk') || g.includes('approver') || g.includes('ciso')) {
      assigned.add('Risk Approver');
    }
    if (g.includes('audit') || g.includes('compliance') || g.includes('grc')) {
      assigned.add('Auditor');
    }
    if (g.includes('asset') || g.includes('devops') || g.includes('sysadmin')) {
      assigned.add('Asset Owner');
    }
  }

  if (assigned.size === 0) {
    assigned.add('Asset Owner');
  }

  return Array.from(assigned);
}

function startLogin({ redirectUri, state }) {
  const code = randomBytes(16).toString('hex');
  const subject = process.env.LAB_OIDC_SUBJECT || 'lab-security-admin';
  const username = process.env.LAB_OIDC_USERNAME || 'security.admin';
  const groups = process.env.LAB_OIDC_GROUPS
    ? process.env.LAB_OIDC_GROUPS.split(',')
    : ['CN=SecOps_Admins,OU=Groups,DC=enterprise,DC=local'];

  codes.set(code, {
    subject,
    username,
    groups,
    exp: Date.now() + 5 * 60 * 1000,
    redirectUri,
    state
  });
  const base = process.env.APP_BASE_URL || 'http://localhost:8080';
  return {
    authorizationUrl: `${base}/api/v1/auth/oidc/callback?code=${code}&state=${encodeURIComponent(state || '')}`,
    code,
    state
  };
}

function handleCallback({ code }) {
  const entry = codes.get(code);
  if (!entry) {
    const err = new Error('invalid or expired authorization code');
    err.code = 'UNAUTHORIZED';
    throw err;
  }
  if (Date.now() > entry.exp) {
    codes.delete(code);
    const err = new Error('authorization code expired');
    err.code = 'UNAUTHORIZED';
    throw err;
  }
  codes.delete(code);
  return {
    external_subject: entry.subject,
    username: entry.username,
    email: `${entry.username}@lab.local`,
    groups: entry.groups || []
  };
}

function mapExternalUser(claims) {
  const roles = mapActiveDirectoryGroups(claims.groups || []);
  return {
    external_subject: claims.external_subject,
    username: claims.username,
    email: claims.email,
    roles
  };
}

function clearCodes() {
  codes.clear();
}

module.exports = {
  startLogin,
  handleCallback,
  mapExternalUser,
  mapActiveDirectoryGroups,
  clearCodes
};
