# ADR-0001: Modular Monolith First, Service Boundaries Preserved

## Status

Proposed

## Context

The source architecture separates UI, API gateway, identity, assets, policies, scan orchestration, scanner workers, risk/finding, workflow, exceptions, reporting, integrations, queues, and storage.

Immediately deploying all domain services independently would increase operational overhead before the product workflows are validated.

## Decision

Start with a modular monolith for API/domain logic plus separate background worker processes for scanner, reporting, and integrations. Preserve explicit module boundaries so services can be extracted later.

## Consequences

- Faster MVP delivery.
- Simpler local development and migration testing.
- Clearer transaction boundaries during early development.
- Future extraction remains possible because modules, packages, APIs, and queues are already separated.

## Migration notes

Use stable internal contracts and avoid cross-module database shortcuts where practical. If a module is extracted later, expose its operations through APIs or events before moving storage ownership.
