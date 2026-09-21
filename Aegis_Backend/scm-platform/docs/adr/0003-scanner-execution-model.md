# ADR-0003: Queue-Backed Stateless Scanner Workers

## Status

Proposed

## Context

The scanner must run against different technologies and network zones. The docs require retry, timeout, throttling, evidence capture, worker heartbeat, and isolated failure handling.

## Decision

Use queue-backed scanner jobs processed by mostly stateless workers. Workers fetch asset metadata, policy controls, and credential references for each job, execute plugin checks, upload results/evidence, and report job status.

## Consequences

- Scanner capacity can scale by adding workers.
- Zone-specific workers can run near restricted assets.
- One failed asset does not fail a batch.
- Credential handling is localized and short-lived.

## Migration notes

Worker payloads should include stable IDs rather than embedded mutable policy data. Workers should resolve current job inputs from the API/database to avoid stale payloads.
