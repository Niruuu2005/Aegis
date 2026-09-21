# Operations Runbook

## 1. Environments

| Environment | Purpose |
|---|---|
| Local | Developer testing |
| Dev | Shared development validation |
| QA | Functional and regression testing |
| UAT | Business validation |
| Pre-prod | Production-like validation |
| Production | Live use |
| DR | Disaster recovery standby |

## 2. Deployment prerequisites

- Architecture approved.
- Network connectivity matrix approved.
- DNS records created.
- TLS certificates available.
- Database provisioned.
- Queue provisioned.
- Evidence/report storage provisioned.
- SSO configured.
- SMTP or notification channel configured.
- Scanner zones identified.
- Firewall rules approved.
- Backup plan approved.

## 3. Deployment flow

```text
freeze release build
  -> run CI pipeline
  -> review migration scripts
  -> backup database
  -> deploy to pre-prod
  -> run smoke tests
  -> deploy to production in approved window
  -> run database migrations
  -> start services and workers
  -> verify health checks
  -> run smoke scan
  -> verify dashboard and report generation
  -> monitor logs and metrics
```

## 4. Health checks

| Component | Health endpoint or check |
|---|---|
| API | `/health/live`, `/health/ready` |
| Database | Connection and simple query |
| Queue | Publish/consume or queue depth check |
| Scanner worker | Heartbeat and active job count |
| Report worker | Render test report |
| Integration worker | Queue processing status |

## 5. Metrics

### Application

- API latency.
- API error rate.
- Login failures.
- Active users.
- Background job failures.

### Scan

- Jobs queued.
- Jobs running.
- Scan success rate.
- Average scan duration.
- Asset connection failure rate.
- Plugin error rate.

### Compliance

- Compliance score.
- Critical findings count.
- SLA breaches.
- Exception count.
- Expiring exceptions.

### Infrastructure

- CPU, memory, disk.
- Database connections.
- Queue depth.
- Evidence/report storage usage.

## 6. Alerts

| Alert | Severity |
|---|---|
| API down | Critical |
| Database unavailable | Critical |
| Queue unavailable | Critical |
| Scanner workers offline | High |
| Scan failure rate above threshold | High |
| Report generation failing | Medium |
| Disk usage above 85 percent | High |
| Critical exceptions expiring within 7 days | Medium |
| Backup failed | Critical |

## 7. Backup scope

- Application database.
- Audit logs.
- Evidence store.
- Reports.
- SIEM JSONL (`data/siem` / `SIEM_STORE_PATH`).
- Configuration files.
- Encryption keys or secret references (`JWT_SECRET`, `CREDENTIAL_KEY`, vault lab file).

### Lab backup / restore (Compose)

```powershell
# PowerShell — dumps via docker exec into ./data/backups
pwsh ./scripts/backup-db.ps1 -OutDir ./data/backups
```

```bash
# Bash
./scripts/backup-db.sh ./data/backups
```

Restore (destructive — lab only):

1. Stop API/workers: `docker compose -f deployments/docker/compose.yaml stop api scanner report integration`
2. `docker exec -i <postgres-container> psql -U scm -d scm < data/backups/scm-YYYYMMDD-HHMMSS.sql`
3. Restart services and hit `/health/ready` + `/metrics`.

CI / smoke: backup file must be non-empty (>100 bytes). `APP_ENV=prod` refuses default `JWT_SECRET` / `CREDENTIAL_KEY`.

## 8. Backup schedule

| Data | Frequency |
|---|---|
| Database | Daily full plus hourly incremental where required |
| Evidence store | Daily or object-store replication |
| Reports | Daily or object-store replication |
| Configuration | On every change |

Restore must be tested at least quarterly.

## 9. DR targets

Initial recommended targets:

| Item | Target |
|---|---|
| RTO | 4 hours |
| RPO | 1 hour |
| DR test | Twice yearly |

Final targets must be approved by business, security, compliance, and platform owners.

## 10. Runbook: scanner connection failures

Symptoms:

- High scan failure rate.
- Authentication failed.
- Timeout.
- Host unreachable.

Steps:

1. Check target reachability from scanner node.
2. Verify firewall rules.
3. Verify credential status in vault/PAM.
4. Check account lockout.
5. Check protocol service availability such as SSH, WinRM, API, or database port.
6. Run test scan against known healthy asset.
7. Escalate to network or infrastructure owner if connectivity issue persists.

## 11. Runbook: policy publish mistake

Symptoms:

- Sudden large compliance score drop.
- Many new findings after a policy publish.

Steps:

1. Identify the policy version.
2. Review change summary.
3. Compare previous and current controls.
4. Retire or disable mapping to the new version if needed.
5. Remap affected asset groups to previous published version.
6. Notify affected owners.
7. Record incident and decision in audit notes.

## 12. Runbook: report generation failure

Steps:

1. Check report worker status.
2. Check queue depth.
3. Check report storage permissions.
4. Review template rendering errors.
5. Retry report.
6. Escalate if report data query fails.

## 13. Maintenance calendar

| Frequency | Task |
|---|---|
| Daily | Review failed scans, critical alerts, backup status |
| Weekly | Review critical/high findings and SLA breaches |
| Monthly | Review policies, exception aging, scanner performance |
| Quarterly | Restore test, DR test, access review, plugin review |
| Annually | Compliance framework update and architecture review |
