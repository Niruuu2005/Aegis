# ADR-0002: Published Policy Versions Are Immutable

## Status

Accepted

## Context

The requirements state that every policy change must create a version and scan results must reference the exact policy version used.

Auditors need to know what baseline was applied at the time of a scan.

## Decision

Policy versions may be edited only while in draft status. Once published, the version is immutable. Changes require a new draft version and publish workflow.

## Consequences

- Historical scan results remain explainable.
- Rollback is performed by remapping asset groups to a previous published version, not by editing history.
- Schema and service logic must reject updates to published controls or policy versions.

## Migration notes

Future policy format changes should add fields and backfill drafts first. Published versions should not be rewritten unless there is a formally approved audit correction workflow.
