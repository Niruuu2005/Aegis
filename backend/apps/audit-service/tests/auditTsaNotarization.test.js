import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { app } from '../src/app.js';
import { tsaNotarizationService } from '../src/services/tsaNotarizationService.js';
import { recordEvent, verifyLedgerIntegrity } from '../src/services/auditLedgerService.js';

let server;
let baseUrl;

before(async () => {
  await new Promise((resolve) => {
    server = http.createServer(app);
    server.listen(0, '127.0.0.1', () => {
      const port = server.address().port;
      baseUrl = `http://127.0.0.1:${port}`;
      resolve();
    });
  });
});

after(async () => {
  await new Promise((resolve) => server.close(resolve));
});

describe('Domain 7.12: RFC 3161 Trusted Timestamping & Blockchain Attestation', () => {
  let sampleHeadHash;

  before(async () => {
    // Seed at least one event in the ledger
    await recordEvent({
      eventType: 'SCM_POLICY_EVALUATED',
      actorId: 'SecOps-Auditor-Test',
      actorRole: 'AUDITOR',
      correlationId: `corr-tsa-test-${Date.now()}`,
      payload: { policy: 'CIS-Ubuntu-22.04', status: 'COMPLIANT' }
    });
    const integrity = await verifyLedgerIntegrity();
    sampleHeadHash = integrity.headHash;
  });

  test('Notarizes audit ledger with RFC 3161 TSA token and Blockchain anchor', async () => {
    const receipt = await tsaNotarizationService.notarizeLedger({
      auditor: 'Chief-Compliance-Officer',
      blockchainNetwork: 'ethereum-mainnet'
    });

    assert.ok(receipt.notarizationId);
    assert.equal(receipt.headHash, sampleHeadHash);
    assert.ok(receipt.tsa.rfc3161TokenDerB64);
    assert.equal(receipt.tsa.policyOid, '2.16.840.1.113733.1.7.23.1');
    assert.ok(receipt.tsa.serialNumber);
    assert.ok(receipt.tsa.generalizedTime.endsWith('Z'));
    assert.ok(receipt.tsa.signatureHex);

    // Blockchain anchor validation
    assert.equal(receipt.blockchainAnchor.network, 'ethereum-mainnet');
    assert.ok(receipt.blockchainAnchor.txHash.startsWith('0x'));
    assert.ok(receipt.blockchainAnchor.merkleRoot.startsWith('0x'));
    assert.ok(BigInt(receipt.blockchainAnchor.blockHeight) > 0n);
  });

  test('Cryptographically verifies valid RFC 3161 Timestamp Token against head hash', async () => {
    const receipt = await tsaNotarizationService.notarizeLedger({
      auditor: 'Forensic-Examiner',
      blockchainNetwork: 'polygon-pos'
    });

    const verification = await tsaNotarizationService.verifyNotarizationToken({
      tokenDerB64: receipt.tsa.rfc3161TokenDerB64,
      expectedHeadHash: receipt.headHash
    });

    assert.equal(verification.valid, true);
    assert.equal(verification.notarizedHash, receipt.headHash);
    assert.equal(verification.signatureAlgorithm, 'RSA-SHA256');
    assert.ok(verification.genTime);
  });

  test('Rejects verification when expected head hash does not match token message imprint', async () => {
    const receipt = await tsaNotarizationService.notarizeLedger({
      auditor: 'Auditor-Mismatch-Test'
    });

    const verification = await tsaNotarizationService.verifyNotarizationToken({
      tokenDerB64: receipt.tsa.rfc3161TokenDerB64,
      expectedHeadHash: '1111111111111111111111111111111111111111111111111111111111111111'
    });

    assert.equal(verification.valid, false);
    assert.equal(verification.reason, 'HASH_MISMATCH');
  });

  test('Rejects verification on tampered Base64 DER token payload', async () => {
    const receipt = await tsaNotarizationService.notarizeLedger();
    const rawJson = Buffer.from(receipt.tsa.rfc3161TokenDerB64, 'base64').toString('utf8');
    const tamperedObj = JSON.parse(rawJson);
    // Tamper the serial number without updating the digital signature
    tamperedObj.timeStampToken.content.tstInfo.serialNumber = '999999999999999999';
    const tamperedTokenB64 = Buffer.from(JSON.stringify(tamperedObj)).toString('base64');

    const verification = await tsaNotarizationService.verifyNotarizationToken({
      tokenDerB64: tamperedTokenB64,
      expectedHeadHash: receipt.headHash
    });

    assert.equal(verification.valid, false);
    assert.equal(verification.reason, 'CRYPTOGRAPHIC_SIGNATURE_INVALID');
  });

  describe('HTTP Contract Tests: /api/v1/audit/notarize', () => {
    let generatedTokenB64;
    let expectedHash;

    test('POST /api/v1/audit/notarize/rfc3161 creates notarization receipt (201)', async () => {
      const res = await fetch(`${baseUrl}/api/v1/audit/notarize/rfc3161`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          auditor: 'HTTP-Auditor-Agent',
          blockchain_network: 'ethereum-mainnet'
        })
      });

      assert.equal(res.status, 201);
      const body = await res.json();
      assert.ok(body.data.notarizationId);
      assert.ok(body.data.tsa.rfc3161TokenDerB64);
      assert.ok(body.data.blockchainAnchor.txHash);

      generatedTokenB64 = body.data.tsa.rfc3161TokenDerB64;
      expectedHash = body.data.headHash;
    });

    test('POST /api/v1/audit/notarize/verify verifies token via REST (200)', async () => {
      const res = await fetch(`${baseUrl}/api/v1/audit/notarize/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token_der_b64: generatedTokenB64,
          expected_head_hash: expectedHash
        })
      });

      assert.equal(res.status, 200);
      const body = await res.json();
      assert.equal(body.data.valid, true);
      assert.equal(body.data.notarizedHash, expectedHash);
    });

    test('GET /api/v1/audit/notarize lists historical notarizations (200)', async () => {
      const res = await fetch(`${baseUrl}/api/v1/audit/notarize?limit=5`);
      assert.equal(res.status, 200);
      const body = await res.json();
      assert.ok(Array.isArray(body.data));
      assert.ok(body.data.length >= 1);
    });
  });
});
