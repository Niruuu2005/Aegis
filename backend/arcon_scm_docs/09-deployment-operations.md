# 09 - Deployment and Operations

## 1. Environments

Recommended environments:

| Environment | Purpose |
|---|---|
| Local | Developer testing |
| Dev | Shared development validation |
| QA | Functional and regression testing |
| UAT | Business/user validation |
| Pre-prod | Production-like testing |
| Production | Live use |
| DR | Disaster recovery standby |

## 2. Deployment prerequisites

- Approved architecture
- Network connectivity matrix
- DNS records
- TLS certificates
- Database provisioned
- Queue provisioned
- Storage provisioned
- SSO configured
- SMTP/notification configured
- Scanner zones identified
- Firewall rules approved
- Backup plan approved

## 3. Configuration checklist

### Application

- Base URL
- Session timeout
- Login method
- RBAC roles
- Default timezone
- File upload limits
- Report storage path

### Scanner

- Worker node registration
- Worker zone mapping
- Max concurrent jobs
- Job timeout
- Retry count
- Credential vault integration
- Allowed target CIDRs

### Database

- Backup schedule
- Connection pooling
- Encryption
- Maintenance window
- Index monitoring

### Reports

- Report templates
- Branding
- Output formats
- Scheduled report recipients

## 4. Production deployment flow

```text
1. Freeze release build
2. Run CI pipeline
3. Review migration scripts
4. Backup database
5. Deploy to pre-prod
6. Run smoke tests
7. Deploy to production during approved window
8. Run DB migrations
9. Start services
10. Verify health checks
11. Run smoke scan on test asset
12. Verify dashboard/report generation
13. Monitor logs and metrics
```

## 5. Health checks

Each service should expose health endpoints.

| Component | Health check |
|---|---|
| API | `/health/live`, `/health/ready` |
| DB | Connection and query check |
| Queue | Publish/consume test or depth check |
| Scanner | Worker heartbeat |
| Report worker | Render test report |
| Integration worker | Queue processing status |

## 6. Monitoring metrics

### Application metrics

- API latency
- API error rate
- Login failures
- Active users
- Background job failures

### Scan metrics

- Scan jobs queued
- Scan jobs running
- Scan success rate
- Average scan duration
- Asset connection failure rate
- Plugin error rate

### Compliance metrics

- Compliance score
- Critical findings count
- SLA breaches
- Exception count
- Expiring exceptions

### Infrastructure metrics

- CPU
- Memory
- Disk
- DB connections
- Queue depth
- Storage usage

## 7. Alerting rules

| Alert | Severity |
|---|---|
| API down | Critical |
| Database unavailable | Critical |
| Queue unavailable | Critical |
| Scanner workers offline | High |
| Scan failure rate > threshold | High |
| Report generation failing | Medium |
| Disk usage > 85% | High |
| Critical exceptions expiring in 7 days | Medium |
| Backup failed | Critical |

## 8. Backup and restore

### Backup scope

- Application database
- Audit logs
- Evidence store
- Reports
- Configuration files
- Encryption keys/secret references

### Backup frequency

| Data | Frequency |
|---|---|
| Database | Daily full + hourly incremental where needed |
| Evidence store | Daily |
| Reports | Daily or object-store replication |
| Configuration | On every change |

### Restore test

Restore must be tested at least quarterly. Untested backups are just emotional support files.

## 9. Disaster recovery

Define:

- RTO: Recovery Time Objective
- RPO: Recovery Point Objective
- DR region/site
- Failover procedure
- Failback procedure
- DR test schedule

Example:

| Item | Target |
|---|---|
| RTO | 4 hours |
| RPO | 1 hour |
| DR test | Twice yearly |

## 10. Runbook: scanner connection failures

Symptoms:

- High scan failure rate
- Errors: authentication failed, timeout, host unreachable

Steps:

1. Check target asset reachability from scanner node.
2. Verify firewall rules.
3. Verify credential status in vault.
4. Check account lockout.
5. Check protocol service availability, such as SSH/WinRM/API.
6. Run test scan against known healthy asset.
7. Escalate to network/infra owner if connectivity issue persists.

## 11. Runbook: policy publish mistake

Symptoms:

- Sudden large compliance drop after policy change.
- Many new findings from newly published policy.

Steps:

1. Identify policy version.
2. Review change summary.
3. Compare previous and current controls.
4. Retire or rollback mapping to previous version if change was wrong.
5. Notify affected owners.
6. Document incident in audit notes.

## 12. Runbook: report generation failure

Steps:

1. Check report worker status.
2. Check queue depth.
3. Check storage permissions.
4. Review template rendering errors.
5. Retry report.
6. Escalate if report data query fails.

## 13. Maintenance tasks

| Frequency | Task |
|---|---|
| Daily | Review failed scans, critical alerts, backup status |
| Weekly | Review critical/high findings, SLA breaches |
| Monthly | Review policy updates, exception aging, scanner performance |
| Quarterly | Restore test, DR test, access review, plugin review |
| Annually | Compliance framework update, architecture review |

## 14. Capacity planning

Estimate:

```text
scan_jobs_per_day = assets * policies_per_asset * scan_frequency
storage_per_day = scan_results * average_evidence_size
worker_count = desired_scan_completion_window / average_job_duration
```

Track growth in:

- Asset count
- Control count
- Scan frequency
- Evidence size
- Report volume
- User count

## 15. Upgrade strategy

- Read release notes.
- Test upgrade in pre-prod.
- Backup before upgrade.
- Validate migrations.
- Run smoke tests after upgrade.
- Keep rollback package ready.
- Document compatibility changes.
