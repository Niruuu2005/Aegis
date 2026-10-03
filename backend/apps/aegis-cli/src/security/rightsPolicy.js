import { ProblemDetailsException } from '@aegis/contracts';
import { validatePowerShellCommand, POWERSHELL_PERIMETER_RULES, RIGHTS_DENIED_CATEGORIES } from './powershellPerimeter.js';

export { validatePowerShellCommand, POWERSHELL_PERIMETER_RULES, RIGHTS_DENIED_CATEGORIES };

/**
 * Core SCM Rights Denied Rules
 * 
 * SCM (Security Configuration Management) operates on a fundamental principle of
 * zero-mutation read-only inspection. To prevent configuration corruption, intentional
 * or accidental tampering, malware deployment, or privilege abuse, the following four
 * operational rights are STRICTLY DENIED:
 * 
 * 1. ❌ Writing to files
 * 2. ❌ Modifying permissions
 * 3. ❌ Deleting files
 * 4. ❌ Direct root SSH login & privilege escalation
 */

export const RIGHTS_DENIED_POLICY = Object.freeze([
  {
    category: RIGHTS_DENIED_CATEGORIES.FILE_WRITE,
    label: 'Writing to files',
    icon: '❌',
    summary: 'Denied: Output redirection (> , >>), touch, truncate, cp, mv, text editors (nano, vi), file writing streams.',
    description: 'SCM operates strictly in read-only audit mode. File creation, modification, writing, appending, and in-place replacements are strictly prohibited.',
    patterns: [
      // Output redirection operators
      /(?:>|>>|1>|2>|&>|>\|)/,
      // Piping into write/truncate tools
      /\|\s*(?:tee|dd)\b/,
      // Creation / mutation tools
      /\b(?:touch|truncate|dd)\b/,
      // Copy & Move (destination writes / mutations)
      /\b(?:cp|mv)\b/,
      // Interactive or stream text editors
      /\b(?:nano|vi|vim|emacs|ed|pico|joe)\b/,
      // In-place stream modifications
      /\bsed\s+.*-[a-zA-Z]*i\b/,
      /\bawk\s+.*-[a-zA-Z]*i\b/,
      // Installation tools writing binaries
      /\b(?:install)\s+-[a-zA-Z]*m\b/,
      // Script-based file write invocations
      /open\s*\([^)]*['"][wa\+]/
    ]
  },
  {
    category: RIGHTS_DENIED_CATEGORIES.PERMISSION_MODIFY,
    label: 'Modifying permissions',
    icon: '❌',
    summary: 'Denied: chmod, chown, chgrp, setfacl, chattr, fattr, icacls, cacls, attrib.',
    description: 'SCM inspection cannot alter file system permissions, ownership, or access control lists (ACLs).',
    patterns: [
      /\b(?:chmod|chown|chgrp|setfacl|chattr|fattr)\b/,
      /--(?:chmod|chown)\b/,
      /\b(?:icacls|cacls|attrib)\b/i
    ]
  },
  {
    category: RIGHTS_DENIED_CATEGORIES.FILE_DELETE,
    label: 'Deleting files',
    icon: '❌',
    summary: 'Denied: rm, rmdir, unlink, shred, wipe, srm, del, erase.',
    description: 'SCM inspection cannot remove, destroy, unlink, or wipe files or directories.',
    patterns: [
      /\b(?:rm|rmdir|unlink|shred|wipe|srm)\b/,
      /\b(?:del|erase)\b/i
    ]
  },
  {
    category: RIGHTS_DENIED_CATEGORIES.ROOT_ESCALATION,
    label: 'Direct root SSH login & privilege escalation',
    icon: '❌',
    summary: 'Denied: root SSH credentials, sudo su, su -, su root, sudo -i, sudo bash/sh.',
    description: 'Direct root login is forbidden. SCM operators must authenticate using dedicated least-privilege audit accounts without escalation to root.',
    patterns: [
      /\bsudo\s+(?:su\b|-i\b|-s\b|bash\b|sh\b|zsh\b|csh\b|tcsh\b|\/bin\/bash\b|\/bin\/sh\b)/,
      /\bsu\s+(?:-|root\b|--login\s+root\b)/,
      /^\s*su\s*$/,
      /\bsudo\s+-u\s*root\b/,
      /\bdoas\s+(?:su\b|-s\b|bash\b|sh\b)/
    ]
  }
]);

/**
 * Validates a candidate command string against the 4 denied rights.
 * Handles subshell, compound operators (&&, ||, ;, |), and direct invocations.
 *
 * @param {string} command - Shell command string entered by operator
 * @param {object} [options] - Optional evaluation context (e.g. { isElevated: boolean })
 * @returns {{ allowed: boolean, violation: null | { category: string, label: string, reason: string, matchedPattern: string, command: string } }}
 */
export function validateCommand(command, options = {}) {
  if (!command || typeof command !== 'string') {
    return { allowed: true, violation: null };
  }

  const trimmed = command.trim();
  if (trimmed === '') {
    return { allowed: true, violation: null };
  }

  const isElevated = !!(options && options.isElevated);

  // If evaluating on Windows platform or PowerShell context, execute PowerShell perimeter
  if (options && (options.platform === 'windows' || options.isPowerShell)) {
    const psCheck = validatePowerShellCommand(trimmed, options);
    if (!psCheck.allowed) {
      if (!(isElevated && psCheck.violation?.category === RIGHTS_DENIED_CATEGORIES.ROOT_ESCALATION)) {
        return psCheck;
      }
    }
  }

  // Split compound commands by semicolon or logical operators for granular evaluation
  // while preserving full-line checks (e.g. redirection operators anywhere in line)
  const segments = trimmed.split(/&&|\|\||;/).map(s => s.trim()).filter(Boolean);

  for (const rule of RIGHTS_DENIED_POLICY) {
    // If the operator has already obtained authorized JIT root elevation,
    // skip the ROOT_ESCALATION checks since identity is already root.
    // Zero-mutation rules (FILE_WRITE, PERMISSION_MODIFY, FILE_DELETE) remain strictly active!
    if (isElevated && rule.category === RIGHTS_DENIED_CATEGORIES.ROOT_ESCALATION) {
      continue;
    }

    for (const pattern of rule.patterns) {
      // 1. Check full command string (crucial for redirection like `cat file > /tmp/out`)
      if (pattern.test(trimmed)) {
        return {
          allowed: false,
          violation: {
            category: rule.category,
            label: rule.label,
            reason: rule.category === RIGHTS_DENIED_CATEGORIES.ROOT_ESCALATION
              ? 'Direct unmanaged root escalation is prohibited. Use the microservice-governed \'elevate\' command with business justification for authorized JIT root inspection.'
              : rule.description,
            matchedPattern: pattern.toString(),
            command: trimmed
          }
        };
      }

      // 2. Check individual segments
      for (const segment of segments) {
        if (pattern.test(segment)) {
          return {
            allowed: false,
            violation: {
              category: rule.category,
              label: rule.label,
              reason: rule.category === RIGHTS_DENIED_CATEGORIES.ROOT_ESCALATION
                ? 'Direct unmanaged root escalation is prohibited. Use the microservice-governed \'elevate\' command with business justification for authorized JIT root inspection.'
                : rule.description,
              matchedPattern: pattern.toString(),
              command: segment
            }
          };
        }
      }
    }
  }

  return { allowed: true, violation: null };
}

/**
 * Validates credentials to enforce: Direct root SSH login is denied
 * unless authorized via Phase 1c JIT elevation workflow
 *
 * @param {object} credentials - Ephemeral credentials object
 * @throws {ProblemDetailsException} If username is 'root' without isAuthorizedElevated
 */
export function validateCredentials(credentials) {
  if (!credentials) return true;

  // Phase 1c: Allow root credentials if explicitly authorized via JIT elevation workflow
  if (credentials.isAuthorizedElevated === true) {
    return true;
  }

  const username = (credentials.username || credentials.user || '').trim().toLowerCase();
  if (username === 'root') {
    throw new ProblemDetailsException({
      type: 'https://aegis.local/errors/security-violation',
      title: 'Access Denied: Direct Root SSH Login Prohibited',
      status: 403,
      detail: 'Direct root SSH login is strictly prohibited by Aegis SCM security policy. SCM operators must connect using dedicated least-privilege audit accounts (e.g., aegis-audit).',
      correlationId: `sec-viol-root-${Date.now()}`
    });
  }

  return true;
}

/**
 * Returns formatted text banner of active Rights Denied security policy
 */
export function formatRightsDeniedBanner() {
  const lines = [
    '──────────────────────────────────────────────────────────────────────────',
    '  ACTIVE SCM SECURITY BOUNDARIES — ZERO-MUTATION READ-ONLY ENFORCEMENT   ',
    '──────────────────────────────────────────────────────────────────────────'
  ];

  for (const rule of RIGHTS_DENIED_POLICY) {
    lines.push(`  ${rule.icon} ${rule.label.padEnd(46)}`);
    lines.push(`     ${rule.summary}`);
  }

  lines.push('──────────────────────────────────────────────────────────────────────────');
  return lines.join('\n');
}
