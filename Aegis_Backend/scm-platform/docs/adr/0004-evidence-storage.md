# ADR-0004: Separate Evidence Metadata From Evidence Payloads

## Status

Proposed

## Context

Scan evidence can be large, sensitive, and retained for years. Reports and audit reviews need stable metadata and integrity verification.

## Decision

Store evidence metadata in the relational database and store large or sensitive payloads in an evidence store. Every scan result stores an evidence hash, collection timestamp, collection method, scanner identity, and optional payload reference.

## Consequences

- Transactional queries remain smaller.
- Evidence retention, encryption, compression, and archiving can evolve independently.
- Auditors can verify evidence integrity through hashes.

## Migration notes

Evidence store migration must verify hash parity before switching references. Old stores should remain read-only until the retention window or migration acceptance is complete.
