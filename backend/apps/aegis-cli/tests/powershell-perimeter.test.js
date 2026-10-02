import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { validatePowerShellCommand, POWERSHELL_PERIMETER_RULES } from '../src/security/powershellPerimeter.js';
import { validateCommand, RIGHTS_DENIED_CATEGORIES } from '../src/security/rightsPolicy.js';

describe('Domain 2.18: PowerShell Lexical & AST Perimeter Engine', () => {
  test('POWERSHELL_PERIMETER_RULES contains all 4 SCM zero-mutation categories', () => {
    const categories = POWERSHELL_PERIMETER_RULES.map(r => r.category);
    assert.ok(categories.includes(RIGHTS_DENIED_CATEGORIES.FILE_WRITE));
    assert.ok(categories.includes(RIGHTS_DENIED_CATEGORIES.PERMISSION_MODIFY));
    assert.ok(categories.includes(RIGHTS_DENIED_CATEGORIES.FILE_DELETE));
    assert.ok(categories.includes(RIGHTS_DENIED_CATEGORIES.ROOT_ESCALATION));
  });

  describe('Category 1: FILE_WRITE Blocking', () => {
    const forbiddenWriteCommands = [
      'Get-Process | Out-File C:\\temp\\proc.txt',
      'Set-Content -Path C:\\flag.txt -Value "pwned"',
      'Add-Content -Path C:\\log.txt -Value "append"',
      'sc C:\\test.txt -Value "alias test"',
      'ac C:\\test.txt -Value "alias append"',
      'Export-Csv -Path C:\\users.csv',
      'Export-Clixml -Path C:\\obj.xml',
      'Get-Service | Tee-Object -FilePath C:\\services.txt',
      'Copy-Item C:\\source.txt C:\\dest.txt',
      'cpi C:\\source.txt C:\\dest.txt',
      'Move-Item C:\\a.txt C:\\b.txt',
      'New-Item -ItemType File -Path C:\\newfile.txt',
      'New-Item -Type File C:\\test.txt',
      '[System.IO.File]::WriteAllText("C:\\evil.txt", "payload")',
      '[IO.File]::AppendAllText("C:\\evil.txt", "payload")',
      '[System.IO.File]::Create("C:\\new.txt")',
      '[System.IO.StreamWriter]::new("C:\\file.txt")',
      'Get-Service > C:\\services.txt',
      'Get-Process >> C:\\processes.txt',
      '1> C:\\out.txt'
    ];

    for (const cmd of forbiddenWriteCommands) {
      test(`blocks mutation: ${cmd}`, () => {
        const res = validatePowerShellCommand(cmd);
        assert.equal(res.allowed, false, `Expected '${cmd}' to be blocked`);
        assert.equal(res.violation.category, RIGHTS_DENIED_CATEGORIES.FILE_WRITE);
      });
    }
  });

  describe('Category 2: PERMISSION_MODIFY Blocking', () => {
    const forbiddenPermCommands = [
      'Set-Acl -Path C:\\test.txt -AclObject $acl',
      'icacls C:\\Windows\\System32 /grant Everyone:F',
      'cacls C:\\file.txt /G Everyone:F',
      'takeown /F C:\\Windows\\System32\\cmd.exe',
      'attrib -r C:\\protected.txt',
      '[System.Security.AccessControl.FileSecurity]::new()',
      '$acl.SetAccessRule($rule)',
      '$acl.SetOwner($identity)'
    ];

    for (const cmd of forbiddenPermCommands) {
      test(`blocks permission modification: ${cmd}`, () => {
        const res = validatePowerShellCommand(cmd);
        assert.equal(res.allowed, false, `Expected '${cmd}' to be blocked`);
        assert.equal(res.violation.category, RIGHTS_DENIED_CATEGORIES.PERMISSION_MODIFY);
      });
    }
  });

  describe('Category 3: FILE_DELETE Blocking', () => {
    const forbiddenDeleteCommands = [
      'Remove-Item -Path C:\\file.txt',
      'Remove-Item C:\\Windows\\System32\\driver.sys -Force',
      'rm C:\\file.txt',
      'del C:\\file.txt',
      'erase C:\\file.txt',
      'ri C:\\temp\\*',
      'rd C:\\olddir',
      'Clear-Content C:\\log.txt',
      'clc C:\\log.txt',
      'Remove-ItemProperty -Path "HKLM:\\Software\\Test" -Name "Setting"',
      '[System.IO.File]::Delete("C:\\secret.txt")',
      '[IO.Directory]::Delete("C:\\target")'
    ];

    for (const cmd of forbiddenDeleteCommands) {
      test(`blocks deletion: ${cmd}`, () => {
        const res = validatePowerShellCommand(cmd);
        assert.equal(res.allowed, false, `Expected '${cmd}' to be blocked`);
        assert.equal(res.violation.category, RIGHTS_DENIED_CATEGORIES.FILE_DELETE);
      });
    }
  });

  describe('Category 4: ROOT_ESCALATION Blocking', () => {
    const forbiddenEscalationCommands = [
      'Start-Process powershell -Verb RunAs',
      'runas /user:Administrator cmd.exe',
      'runas.exe /user:Administrator powershell.exe',
      'Enter-PSSession -ComputerName win-srv -Credential $cred',
      'Invoke-Command -ComputerName win-srv -Credential $cred -ScriptBlock { whoami }',
      'powershell.exe -ExecutionPolicy Bypass'
    ];

    for (const cmd of forbiddenEscalationCommands) {
      test(`blocks unmanaged privilege escalation: ${cmd}`, () => {
        const res = validatePowerShellCommand(cmd);
        assert.equal(res.allowed, false, `Expected '${cmd}' to be blocked`);
        assert.equal(res.violation.category, RIGHTS_DENIED_CATEGORIES.ROOT_ESCALATION);
      });
    }
  });

  describe('Safe Read-Only PowerShell Commands Allowed', () => {
    const allowedCommands = [
      'Get-Process',
      'Get-Service | Where-Object { $_.Status -eq "Running" }',
      'Get-ItemProperty -Path "HKLM:\\SOFTWARE\\Policies\\Microsoft\\Windows\\System"',
      'Get-CimInstance Win32_OperatingSystem',
      'whoami',
      'hostname',
      'Get-ExecutionPolicy',
      'auditpol /get /category:*',
      'Get-Acl "C:\\Windows\\System32\\config\\SAM"',
      'Select-String -Path C:\\logs\\app.log -Pattern "Error"',
      'Get-HotFix',
      'Get-EventLog -LogName System -Newest 10'
    ];

    for (const cmd of allowedCommands) {
      test(`allows read-only inspection: ${cmd}`, () => {
        const res = validatePowerShellCommand(cmd);
        assert.equal(res.allowed, true, `Expected '${cmd}' to be allowed but was blocked`);
        assert.equal(res.violation, null);
      });
    }
  });

  describe('Integration with validateCommand({ platform: "windows" })', () => {
    test('routes Windows platform to PowerShell perimeter', () => {
      const res = validateCommand('Remove-Item C:\\test.txt', { platform: 'windows' });
      assert.equal(res.allowed, false);
      assert.equal(res.violation.category, RIGHTS_DENIED_CATEGORIES.FILE_DELETE);
    });

    test('allows root escalation patterns if isElevated is true', () => {
      const res = validateCommand('Start-Process powershell -Verb RunAs', { platform: 'windows', isElevated: true });
      assert.equal(res.allowed, true);
    });

    test('still denies file writes even when isElevated is true', () => {
      const res = validateCommand('Set-Content C:\\file.txt -Value "test"', { platform: 'windows', isElevated: true });
      assert.equal(res.allowed, false);
      assert.equal(res.violation.category, RIGHTS_DENIED_CATEGORIES.FILE_WRITE);
    });
  });
});
