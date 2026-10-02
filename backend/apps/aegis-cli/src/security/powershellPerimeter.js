/**
 * Core SCM Rights Denied Rules Categories
 */
export const RIGHTS_DENIED_CATEGORIES = Object.freeze({
  FILE_WRITE: 'FILE_WRITE',
  PERMISSION_MODIFY: 'PERMISSION_MODIFY',
  FILE_DELETE: 'FILE_DELETE',
  ROOT_ESCALATION: 'ROOT_ESCALATION'
});

/**
 * PowerShell Lexical & AST Perimeter Engine
 * 
 * SCM zero-mutation enforcement for Windows / PowerShell execution environments.
 * Intercepts cmdlets, aliases, parameters, pipeline operators, and .NET reflection calls
 * that attempt to write to files, modify ACL permissions, delete artifacts, or escalate privileges.
 */


// Lexical pattern definitions for PowerShell mutation categories
export const POWERSHELL_PERIMETER_RULES = Object.freeze([
  {
    category: RIGHTS_DENIED_CATEGORIES.FILE_WRITE,
    label: 'Writing to files (PowerShell)',
    reason: 'PowerShell mutations modifying filesystem state, appending streams, or redirecting pipeline output are strictly prohibited.',
    patterns: [
      // Output redirection operators
      /(?:>|>>|1>|2>|\*>)/,
      // Core mutation cmdlets
      /\b(?:Out-File|Set-Content|Add-Content|Export-Clixml|Export-Csv|Export-PSSession|Tee-Object)\b/i,
      // Creation / modification cmdlets
      /\b(?:Copy-Item|Move-Item|Rename-Item|New-ItemProperty|Set-ItemProperty)\b/i,
      // New-Item targeting files or directories
      /\bNew-Item\b.*?(?:-ItemType|-Type)?\s*['"]?(?:File|Directory|Configuration)['"]?/i,
      // Built-in PowerShell aliases for write cmdlets
      /\b(?:sc|ac|epcsv|cpi|move|mi|ren|rni|tee)\b/i,
      // .NET IO file manipulation invocations
      /\[(?:System\.)?IO\.File\]::(?:WriteAllText|WriteAllBytes|WriteAllLines|AppendAllText|AppendAllLines|Create|CreateText|OpenWrite)\b/i,
      /\[(?:System\.)?IO\.StreamWriter\]/i,
      /\[(?:System\.)?IO\.FileStream\]/i
    ]
  },
  {
    category: RIGHTS_DENIED_CATEGORIES.PERMISSION_MODIFY,
    label: 'Modifying permissions & ACLs (PowerShell)',
    reason: 'Altering Windows Access Control Lists (ACLs), ownership, or security descriptors is forbidden during SCM audit mode.',
    patterns: [
      // Cmdlets
      /\b(?:Set-Acl|Grant-Permission|Revoke-Permission|Enable-Privilege|Disable-Privilege)\b/i,
      // Classic Windows ACL utilities
      /\b(?:icacls|cacls|takeown|attrib|subinacl)\b/i,
      // .NET AccessControl methods
      /\[(?:System\.)?Security\.AccessControl\./i,
      /\.SetAccessRule/i,
      /\.SetOwner/i
    ]
  },
  {
    category: RIGHTS_DENIED_CATEGORIES.FILE_DELETE,
    label: 'Deleting files or properties (PowerShell)',
    reason: 'SCM operates in non-destructive read-only mode. Removing files, registry keys, or properties is prohibited.',
    patterns: [
      // Cmdlets
      /\b(?:Remove-Item|Clear-Content|Remove-ItemProperty|Clear-Item|Clear-ItemProperty)\b/i,
      // Aliases
      /\b(?:rm|del|erase|ri|rd|clc)\b/i,
      // .NET Deletion invocations
      /\[(?:System\.)?IO\.File\]::Delete\b/i,
      /\[(?:System\.)?IO\.Directory\]::Delete\b/i
    ]
  },
  {
    category: RIGHTS_DENIED_CATEGORIES.ROOT_ESCALATION,
    label: 'Unmanaged Administrator privilege escalation (PowerShell)',
    reason: 'Direct backdoor escalation to Administrator or SYSTEM is denied. Privilege elevation must use Phase 1c JIT workflows with auditable justification.',
    patterns: [
      /\bStart-Process\b.*?-Verb\s+RunAs\b/i,
      /\brunas(?:\.exe)?\b/i,
      /\bEnter-PSSession\b.*?-Credential\b/i,
      /\bInvoke-Command\b.*?-Credential\b/i,
      /\bpowershell(?:\.exe)?\b.*?-ExecutionPolicy\s+Bypass\b/i
    ]
  }
]);

/**
 * Validates a candidate PowerShell command against the zero-mutation perimeter.
 *
 * @param {string} command - PowerShell command or pipeline entered by operator
 * @param {object} [options] - Evaluation context
 * @returns {{ allowed: boolean, violation: null | { category: string, label: string, reason: string, matchedPattern: string, command: string } }}
 */
export function validatePowerShellCommand(command, options = {}) {
  if (!command || typeof command !== 'string') {
    return { allowed: true, violation: null };
  }

  const clean = command.trim();
  if (clean.length === 0) {
    return { allowed: true, violation: null };
  }

  // Tokenize compound pipeline statements (|) and sequence operators (;)
  const subCommands = clean.split(/[;|]/).map(c => c.trim()).filter(Boolean);

  for (const sub of subCommands) {
    for (const rule of POWERSHELL_PERIMETER_RULES) {
      for (const pattern of rule.patterns) {
        if (pattern.test(sub) || pattern.test(clean)) {
          return {
            allowed: false,
            violation: {
              category: rule.category,
              label: rule.label,
              reason: rule.reason,
              matchedPattern: pattern.toString(),
              command: clean
            }
          };
        }
      }
    }
  }

  return { allowed: true, violation: null };
}
