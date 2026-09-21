/**
 * Live Windows WinRM plugin — allowlisted PowerShell probes over WS-Management HTTP.
 * Inject `transport` for unit tests: { exec(ps) => Promise<{stdout,stderr,code}> }
 *
 * Live path: WinRM SOAP over HTTP/HTTPS (ports 5985/5986).
 * Optional fallback: WINRM_VIA_SSH=true uses OpenSSH + PowerShell.
 */
const http = require('node:http');
const https = require('node:https');
const { randomUUID } = require('node:crypto');

const ALLOWED_RULES = {
  win_rdp_nla: {
    command: "(Get-ItemProperty 'HKLM:\\SYSTEM\\CurrentControlSet\\Control\\Terminal Server\\WinStations\\RDP-Tcp').UserAuthentication",
    parse: (stdout) => ({ UserAuthentication: Number(String(stdout).trim()) || 0 })
  },
  win_firewall_domain: {
    command: "(Get-NetFirewallProfile -Profile Domain).Enabled",
    parse: (stdout) => ({ Enabled: String(stdout).trim().toLowerCase() === 'true' })
  },
  win_smbv1_disabled: {
    command: "(Get-WindowsOptionalFeature -Online -FeatureName SMB1Protocol -ErrorAction SilentlyContinue).State",
    parse: (stdout) => ({ State: String(stdout).trim() || 'Unknown' })
  }
};

function deepEqual(a, b) {
  return JSON.stringify(a) === JSON.stringify(b);
}

function xmlEscape(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function soapRequest({ host, port, username, secret, useHttps, body, timeoutMs, action }) {
  const scheme = useHttps ? 'https' : 'http';
  const path = '/wsman';
  const auth = Buffer.from(`${username}:${secret}`).toString('base64');
  const payload = Buffer.from(body, 'utf8');
  const lib = useHttps ? https : http;

  return new Promise((resolve, reject) => {
    const req = lib.request({
      hostname: host,
      port,
      path,
      method: 'POST',
      headers: {
        'Content-Type': `application/soap+xml;charset=UTF-8${action ? `;action="${action}"` : ''}`,
        'Content-Length': payload.length,
        Authorization: `Basic ${auth}`,
        Accept: '*/*'
      },
      timeout: timeoutMs || 20000,
      rejectUnauthorized: false
    }, (res) => {
      let data = '';
      res.on('data', (c) => { data += c; });
      res.on('end', () => {
        if (res.statusCode >= 400) {
          reject(new Error(`WinRM HTTP ${res.statusCode}: ${data.slice(0, 300)}`));
          return;
        }
        resolve(data);
      });
    });
    req.on('timeout', () => {
      req.destroy();
      reject(new Error('WinRM HTTP timeout'));
    });
    req.on('error', reject);
    req.write(payload);
    req.end();
  });
}

function envelope({ messageId, url, action, bodyInner, timeoutMs }) {
  const to = url;
  return `<?xml version="1.0" encoding="UTF-8"?>
<s:Envelope xmlns:s="http://www.w3.org/2003/05/soap-envelope" xmlns:a="http://schemas.xmlsoap.org/ws/2004/08/addressing" xmlns:w="http://schemas.dmtf.org/wbem/wsman/1/wsman.xsd" xmlns:p="http://schemas.microsoft.com/wbem/wsman/1/wsman.xsd">
  <s:Header>
    <a:To>${xmlEscape(to)}</a:To>
    <a:ReplyTo><a:Address>http://schemas.xmlsoap.org/ws/2004/08/addressing/role/anonymous</a:Address></a:ReplyTo>
    <w:MaxEnvelopeSize>153600</w:MaxEnvelopeSize>
    <a:MessageID>uuid:${messageId}</a:MessageID>
    <w:Locale xml:lang="en-US"/>
    <p:DataLocale xml:lang="en-US"/>
    <w:OperationTimeout>PT${Math.max(1, Math.floor((timeoutMs || 20000) / 1000))}S</w:OperationTimeout>
    <w:ResourceURI s:mustUnderstand="true">http://schemas.microsoft.com/wbem/wsman/1/windows/shell/cmd</w:ResourceURI>
    <a:Action s:mustUnderstand="true">${xmlEscape(action)}</a:Action>
  </s:Header>
  <s:Body>${bodyInner}</s:Body>
</s:Envelope>`;
}

function extractXml(tag, xml) {
  const re = new RegExp(`<(?:[a-zA-Z0-9]+:)?${tag}[^>]*>([\\s\\S]*?)</(?:[a-zA-Z0-9]+:)?${tag}>`, 'i');
  const m = xml.match(re);
  return m ? m[1].replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1') : '';
}

async function winrmHttpExec({ host, port, username, secret, command, timeoutMs, useHttps }) {
  const winrmPort = port || (useHttps ? 5986 : 5985);
  const url = `${useHttps ? 'https' : 'http'}://${host}:${winrmPort}/wsman`;
  const actionCreate = 'http://schemas.xmlsoap.org/ws/2004/09/transfer/Create';
  const createBody = envelope({
    messageId: randomUUID(),
    url,
    action: actionCreate,
    timeoutMs,
    bodyInner: `<Shell xmlns="http://schemas.microsoft.com/wbem/wsman/1/windows/shell">
      <InputStreams>stdin</InputStreams>
      <OutputStreams>stdout stderr</OutputStreams>
    </Shell>`
  });
  const createResp = await soapRequest({
    host, port: winrmPort, username, secret, useHttps, timeoutMs, body: createBody, action: actionCreate
  });
  const shellId = extractXml('ShellId', createResp) || extractXml('Selector', createResp);
  if (!shellId) {
    throw new Error(`WinRM shell create failed: ${createResp.slice(0, 200)}`);
  }

  const encoded = Buffer.from(command, 'utf16le').toString('base64');
  const actionCommand = 'http://schemas.microsoft.com/wbem/wsman/1/windows/shell/Command';
  const cmdBody = envelope({
    messageId: randomUUID(),
    url,
    action: actionCommand,
    timeoutMs,
    bodyInner: `<Shell xmlns="http://schemas.microsoft.com/wbem/wsman/1/windows/shell"><ShellId>${xmlEscape(shellId)}</ShellId>
      <CommandLine><Command>powershell</Command>
        <Arguments>-NoProfile -NonInteractive -EncodedCommand ${encoded}</Arguments>
      </CommandLine>
    </Shell>`
  }).replace(
    '</s:Header>',
    `<w:SelectorSet><w:Selector Name="ShellId">${xmlEscape(shellId)}</w:Selector></w:SelectorSet></s:Header>`
  );

  const cmdResp = await soapRequest({
    host, port: winrmPort, username, secret, useHttps, timeoutMs, body: cmdBody, action: actionCommand
  });
  const commandId = extractXml('CommandId', cmdResp);
  if (!commandId) {
    throw new Error(`WinRM command failed: ${cmdResp.slice(0, 200)}`);
  }

  const actionReceive = 'http://schemas.microsoft.com/wbem/wsman/1/windows/shell/Receive';
  const recvBody = envelope({
    messageId: randomUUID(),
    url,
    action: actionReceive,
    timeoutMs,
    bodyInner: `<Receive xmlns="http://schemas.microsoft.com/wbem/wsman/1/windows/shell" SequenceId="0">
      <DesiredStream CommandId="${xmlEscape(commandId)}">stdout stderr</DesiredStream>
    </Receive>`
  }).replace(
    '</s:Header>',
    `<w:SelectorSet><w:Selector Name="ShellId">${xmlEscape(shellId)}</w:Selector></w:SelectorSet></s:Header>`
  );

  const recvResp = await soapRequest({
    host, port: winrmPort, username, secret, useHttps, timeoutMs, body: recvBody, action: actionReceive
  });

  // Decode base64 Stream nodes
  const streamRe = /<(?:[a-zA-Z0-9]+:)?Stream[^>]*Name="(stdout|stderr)"[^>]*>([\s\S]*?)<\/(?:[a-zA-Z0-9]+:)?Stream>/gi;
  let stdout = '';
  let stderr = '';
  let m;
  while ((m = streamRe.exec(recvResp)) !== null) {
    const decoded = Buffer.from(m[2].trim(), 'base64').toString('utf8');
    if (m[1] === 'stdout') stdout += decoded;
    else stderr += decoded;
  }

  // Best-effort delete shell
  try {
    const actionDelete = 'http://schemas.xmlsoap.org/ws/2004/09/transfer/Delete';
    const delBody = envelope({
      messageId: randomUUID(),
      url,
      action: actionDelete,
      timeoutMs: 5000,
      bodyInner: ''
    }).replace(
      '</s:Header>',
      `<w:SelectorSet><w:Selector Name="ShellId">${xmlEscape(shellId)}</w:Selector></w:SelectorSet></s:Header>`
    );
    await soapRequest({
      host, port: winrmPort, username, secret, useHttps, timeoutMs: 5000, body: delBody, action: actionDelete
    });
  } catch (_) { /* ignore cleanup */ }

  return { stdout, stderr, code: 0 };
}

async function winrmViaSshExec({ host, port, username, secret, command, timeoutMs }) {
  const { Client } = require('ssh2');
  return new Promise((resolve, reject) => {
    const conn = new Client();
    const timer = setTimeout(() => {
      conn.end();
      reject(new Error('winrm-via-ssh timeout'));
    }, timeoutMs || 20000);
    const ps = `powershell -NoProfile -Command "${command.replace(/"/g, '\\"')}"`;
    conn.on('ready', () => {
      conn.exec(ps, (err, stream) => {
        if (err) {
          clearTimeout(timer);
          conn.end();
          reject(err);
          return;
        }
        let stdout = '';
        let stderr = '';
        stream.on('close', (code) => {
          clearTimeout(timer);
          conn.end();
          resolve({ stdout, stderr, code: code ?? 0 });
        }).on('data', (d) => { stdout += d.toString(); })
          .stderr.on('data', (d) => { stderr += d.toString(); });
      });
    }).on('error', (err) => {
      clearTimeout(timer);
      reject(err);
    }).connect({
      host,
      port: port || 22,
      username,
      password: secret,
      readyTimeout: timeoutMs || 20000
    });
  });
}

async function defaultWinrmExec(opts) {
  if (process.env.WINRM_VIA_SSH === 'true') {
    return winrmViaSshExec(opts);
  }
  const useHttps = process.env.WINRM_HTTPS === 'true' || opts.useHttps === true;
  return winrmHttpExec({ ...opts, useHttps });
}

async function connect({ asset, credential }) {
  const host = asset.ip_address || asset.fqdn || asset.hostname;
  const useHttps = process.env.WINRM_HTTPS === 'true' || asset.tags?.winrm_https === 'true';
  const port = Number(asset.tags?.winrm_port)
    || (process.env.WINRM_VIA_SSH === 'true' ? (Number(asset.tags?.ssh_port) || 22) : (useHttps ? 5986 : 5985));
  // Probe: empty whoami via transport path
  await defaultWinrmExec({
    host,
    port,
    username: credential.username,
    secret: credential.secret,
    command: 'Write-Output ok',
    timeoutMs: Number(process.env.SCANNER_CONNECT_TIMEOUT_MS) || 15000,
    useHttps
  });
  return { host, port, useHttps };
}

async function disconnect() {
  return {};
}

async function collect({ asset, control, credential, transport }) {
  const logic = typeof control.check_logic === 'string'
    ? JSON.parse(control.check_logic)
    : (control.check_logic || {});
  const rule = logic.rule;
  const spec = ALLOWED_RULES[rule];
  if (!spec) {
    return {
      result: 'error',
      actual_value: null,
      evidence: { error: `unsupported winrm-windows rule: ${rule}` },
      collection_method: 'winrm'
    };
  }
  if (!credential?.secret && !transport) {
    return {
      result: 'error',
      actual_value: null,
      evidence: { error: 'missing credential for WinRM' },
      collection_method: 'winrm'
    };
  }
  const host = asset.ip_address || asset.fqdn || asset.hostname;
  const useHttps = process.env.WINRM_HTTPS === 'true' || asset.tags?.winrm_https === 'true';
  const port = Number(asset.tags?.winrm_port)
    || (process.env.WINRM_VIA_SSH === 'true' ? (Number(asset.tags?.ssh_port) || 22) : (useHttps ? 5986 : 5985));
  const exec = transport?.exec
    || ((command) => defaultWinrmExec({
      host,
      port,
      username: credential.username,
      secret: credential.secret,
      command,
      useHttps,
      timeoutMs: Number(process.env.SCANNER_JOB_TIMEOUT_SECONDS || 900) * 1000
    }));

  try {
    const { stdout, stderr, code } = await exec(spec.command);
    const actual = spec.parse(stdout);
    const expected = typeof control.expected_value === 'string'
      ? JSON.parse(control.expected_value)
      : (control.expected_value || {});
    return {
      result: deepEqual(actual, expected) ? 'pass' : 'fail',
      actual_value: actual,
      evidence: {
        source: 'winrm-windows',
        host,
        rule,
        command: spec.command,
        stdout: String(stdout).slice(0, 2000),
        stderr: String(stderr).slice(0, 500),
        exit_code: code,
        actual,
        expected
      },
      collection_method: 'winrm'
    };
  } catch (err) {
    return {
      result: 'error',
      actual_value: null,
      evidence: { error: err.message, host, rule },
      collection_method: 'winrm'
    };
  }
}

async function evaluate(opts) {
  return collect(opts);
}

module.exports = {
  name: 'winrm-windows',
  evaluate,
  collect,
  connect,
  disconnect,
  ALLOWED_RULES,
  defaultWinrmExec
};
