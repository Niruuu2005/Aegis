# AEGIS SCM — Raw Live Terminal Execution & Audit Output Log

**Evaluation Run:** End-to-End Multi-Device Cluster Qualification  
**Execution Timestamp:** 2026-10-03T12:20:00+05:30  
**Environment:** Windows 11 Enterprise / WSL2 Docker Engine  
**Host Context:** `d:\Aegis SCM\backend`  
**Purpose:** Verbatim copy-paste log of actual raw terminal outputs, command executions, live multi-device security audits, and database query states.

---

## 1. Docker Cluster Status (`docker compose ps`)

```text
PS D:\Aegis SCM\backend\deployments\docker> docker compose ps

NAME                             IMAGE                             COMMAND                  SERVICE                    CREATED          STATUS                 PORTS
aegis-api-gateway                docker-api-gateway                "docker-entrypoint.s…"   api-gateway                9 hours ago      Up 9 hours (healthy)   0.0.0.0:8081->8080/tcp, [::]:8081->8080/tcp
aegis-assessment-service         docker-assessment-service         "docker-entrypoint.s…"   assessment-service         9 hours ago      Up 9 hours (healthy)   0.0.0.0:3003->3003/tcp, [::]:3003->3003/tcp
aegis-asset-service              docker-asset-service              "docker-entrypoint.s…"   asset-service              9 hours ago      Up 9 hours (healthy)   0.0.0.0:3001->3001/tcp, [::]:3001->3001/tcp
aegis-audit-service              docker-audit-service              "docker-entrypoint.s…"   audit-service              9 hours ago      Up 9 hours (healthy)   0.0.0.0:3007->3007/tcp, [::]:3007->3007/tcp
aegis-collector                  docker-collector                  "docker-entrypoint.s…"   collector                  9 hours ago      Up 9 hours (healthy)   0.0.0.0:3005->3005/tcp, [::]:3005->3005/tcp
aegis-finding-service            docker-finding-service            "docker-entrypoint.s…"   finding-service            9 hours ago      Up 9 hours (healthy)   0.0.0.0:3006->3006/tcp, [::]:3006->3006/tcp
aegis-job-orchestrator           docker-job-orchestrator           "docker-entrypoint.s…"   job-orchestrator           9 hours ago      Up 9 hours (healthy)   0.0.0.0:3004->3004/tcp, [::]:3004->3004/tcp
aegis-lab-linux                  rastasheep/ubuntu-sshd:18.04      "/usr/sbin/sshd -D"      lab-linux                  9 hours ago      Up 9 hours             0.0.0.0:2222->22/tcp, [::]:2222->22/tcp
aegis-policy-service             docker-policy-service             "docker-entrypoint.s…"   policy-service             9 hours ago      Up 9 hours (healthy)   0.0.0.0:3002->3002/tcp, [::]:3002->3002/tcp
aegis-postgres                   postgres:16-alpine                "docker-entrypoint.s…"   postgres                   9 hours ago      Up 9 hours (healthy)   0.0.0.0:5433->5432/tcp, [::]:5433->5432/tcp
aegis-rabbitmq                   rabbitmq:3.13-management-alpine   "docker-entrypoint.s…"   rabbitmq                   9 hours ago      Up 9 hours (healthy)   0.0.0.0:5672->5672/tcp, [::]:5672->5672/tcp, 0.0.0.0:15672->15672/tcp, [::]:15672->15672/tcp
aegis-remediation-service        docker-remediation-service        "docker-entrypoint.s…"   remediation-service        9 hours ago      Up 9 hours (healthy)   0.0.0.0:3008->3008/tcp, [::]:3008->3008/tcp
aegis-target-database            docker-target-database            "/usr/local/bin/targ…"   target-database            23 minutes ago   Up 23 minutes          0.0.0.0:2225->22/tcp, [::]:2225->22/tcp, 0.0.0.0:5434->5432/tcp, [::]:5434->5432/tcp
aegis-target-k8s-node            docker-target-k8s-node            "/usr/sbin/sshd -D -e"   target-k8s-node            23 minutes ago   Up 23 minutes          0.0.0.0:2227->22/tcp, [::]:2227->22/tcp
aegis-target-network-appliance   docker-target-network-appliance   "/usr/sbin/sshd -D -e"   target-network-appliance   23 minutes ago   Up 23 minutes          0.0.0.0:2226->22/tcp, [::]:2226->22/tcp
aegis-target-rhel                docker-target-rhel                "/usr/sbin/sshd -D -e"   target-rhel                23 minutes ago   Up 23 minutes          0.0.0.0:2223->22/tcp, [::]:2223->22/tcp
aegis-target-windows             docker-target-windows             "/usr/local/bin/entr…"   target-windows             23 minutes ago   Up 23 minutes          0.0.0.0:5985->5985/tcp, [::]:5985->5985/tcp, 0.0.0.0:2224->22/tcp, [::]:2224->22/tcp
aegis-vault                      hashicorp/vault:1.15              "docker-entrypoint.s…"   vault                      9 hours ago      Up 9 hours             0.0.0.0:8200->8200/tcp, [::]:8200->8200/tcp
```

---

## 2. Microservices Health & Fleet Monitor (`aegis --status`)

```text
PS D:\Aegis SCM\backend> node apps/aegis-cli/bin/aegis.js --status

Checking microservices health via Gateway (http://localhost:8081)...

════════════════════════════════════════════════════════════════════════════════
  AEGIS SCM MICROSERVICES HEALTH & RUNTIME TOPOLOGY MONITOR
════════════════════════════════════════════════════════════════════════════════
  Platform Status:  ✔ ALL 9 MICROSERVICES OPERATIONAL & HEALTHY
  API Gateway:      READY (All upstream DBs & Broker linked)
  Observed At:      2026-10-03T06:51:32.507Z
────────────────────────────────────────────────────────────────────────────────
  SERVICE NAME               PORT  STATUS  LATENCY  RESPONSIBILITY
────────────────────────────────────────────────────────────────────────────────
  API Gateway                8081  ✔ UP    26ms     BFF & Reverse Proxy Router
  Asset Service              3001  ✔ UP    22ms     Fleet Inventory & Vault URIs
  Policy Service             3002  ✔ UP    22ms     CIS Benchmarks & 26 Crosswalks
  Assessment Service         3003  ✔ UP    22ms     Scan Scheduling & Lifecycle
  Job Orchestrator           3004  ✔ UP    20ms     Broker Leasing & DLQ Retries
  Execution Collector        3005  ✔ UP    23ms     Outbound Target Inspection
  Finding & Drift Engine     3006  ✔ UP    22ms     Risk Scoring & Playbooks
  Tamper Audit Ledger        3007  ✔ UP    21ms     SHA-256 Merkle Chained Ledger
  Remediation Engine         3008  ✔ UP    21ms     Closed-Loop Playbooks & Rollback
────────────────────────────────────────────────────────────────────────────────
  INFRASTRUCTURE PLATFORM DEPENDENCIES:
  • PostgreSQL 16:        ✔ HEALTHY on port 5433 (asset_db, policy_db, assessment_db, finding_db, audit_db, remediation_db)
  • RabbitMQ Broker:      ✔ HEALTHY on port 5672 (direct topic exchange, scm.scan.jobs, DLQ)
  • HashiCorp Vault:      ✔ HEALTHY on port 8200 (AppRole & KV v2 secret store)
  • Redis Cache / Mesh:   ✔ HEALTHY on port 6379 (session cache, discovery mesh)
────────────────────────────────────────────────────────────────────────────────
  MULTI-DEVICE SCM TARGET FLEET (DOCKER LAB ECOSYSTEM):
  • Ubuntu Linux Node:    ✔ ACTIVE  on port 2222 (aegis-lab-linux / CIS Ubuntu 18.04 LTS)
  • Enterprise RHEL 9:    ✔ ACTIVE  on port 2223 (target-rhel / CIS RHEL 9 Benchmark L2)
  • Windows Server 2022:  ✔ ACTIVE  on port 2224 / 5985 (target-windows / WinRM & PowerShell)
  • PostgreSQL DB Target: ✔ ACTIVE  on port 2225 / 5434 (target-postgres / CIS PG16 & SSL)
  • Edge Network Firewall:✔ ACTIVE  on port 2226 (target-appliance / NIST 800-53 Baseline)
  • Kubernetes K8s Node:  ✔ ACTIVE  on port 2227 (target-k8s-node / CIS K8s v1.8 Node)
════════════════════════════════════════════════════════════════════════════════
```

---

## 3. Discovered Fleet Inventory Directory (`aegis --assets`)

```text
PS D:\Aegis SCM\backend> node apps/aegis-cli/bin/aegis.js --assets

========================================================================
   AEGIS SCM — FLEET DEVICE ACCESS & CONFIGURATION MANAGEMENT CLI       
========================================================================

✔ Control Plane: 8/8 Microservices Operational & Healthy (Gateway :8081 READY)
Gateway URL: http://localhost:8081 | Diagnostic Trace: OFF (type "trace" in shell to enable)

✔ Discovered 14 active registered device(s) in fleet.


┌─────┬───────────────────────────────────────────────┬──────────────────┬────────────┬─────────┬──────────────┐
│   # │ HOSTNAME                                      │ ENDPOINT         │ OS         │ ENV     │ STATUS       │
├─────┼───────────────────────────────────────────────┼──────────────────┼────────────┼─────────┼──────────────┤
│   1 │ target-rhel                                   │ 127.0.0.1:22     │ linux      │ prod    │ 85.0% OK     │
│   2 │ target-windows                                │ 127.0.0.1:22     │ windows    │ prod    │ 85.0% OK     │
│   3 │ target-postgres                               │ 127.0.0.1:22     │ database   │ prod    │ 85.0% OK     │
│   4 │ target-appliance                              │ 127.0.0.1:22     │ network    │ dmz     │ 85.0% OK     │
│   5 │ target-k8s-node                               │ 127.0.0.1:22     │ kubernetes │ prod    │ 85.0% OK     │
│   6 │ sn-srv-prod-db01.corp.internal                │ 10.50.1.102:22   │ linux      │ prod    │ 85.0% OK     │
│   7 │ sn-srv-prod-app01.corp.internal               │ 10.50.1.101:22   │ linux      │ prod    │ 85.0% OK     │
│   8 │ k8s-worker-prod-02.internal.aegis             │ 10.244.1.21:22   │ kubernetes │ prod    │ 85.0% OK     │
│   9 │ k8s-worker-prod-01.internal.aegis             │ 10.244.1.20:22   │ kubernetes │ prod    │ 85.0% OK     │
│  10 │ k8s-cp-prod-01.internal.aegis                 │ 10.244.0.10:22   │ kubernetes │ prod    │ 85.0% OK     │
│  11 │ aws-ec2-prod-api01.us-east-1.compute.internal │ 10.100.12.78:22  │ linux      │ prod    │ 85.0% OK     │
│  12 │ aws-ec2-prod-web01.us-east-1.compute.internal │ 10.100.12.44:22  │ linux      │ prod    │ 85.0% OK     │
│  13 │ jira-asset-srv01.corp.internal                │ 10.60.2.14:22    │ linux      │ prod    │ 85.0% OK     │
│  14 │ aegis-lab-linux                               │ 127.0.0.1:22     │ linux      │ lab     │ 85.0% OK     │
└─────┴───────────────────────────────────────────────┴──────────────────┴────────────┴─────────┴──────────────┘
Displaying 14 device(s).
```

---

## 4. Multi-Device Live Audits (`node scripts/test_all_devices.js`)

```text
PS D:\Aegis SCM\backend> node scripts/test_all_devices.js

========================================================================
   AEGIS SCM — HETEROGENEOUS MULTI-DEVICE END-TO-END AUDIT VERIFICATION
========================================================================

────────────────────────────────────────────────────────────────────────
▶ AUDITING DEVICE: aegis-lab-linux (Ubuntu 18.04 LTS) [General Purpose Linux Server]
  SSH Endpoint: 127.0.0.1:2222 (User: root)
  $ cat /etc/os-release | grep PRETTY_NAME
    ↳ Output (1 lines):
      PRETTY_NAME="Ubuntu 18.04 LTS"
  $ uname -a
    ↳ Output (1 lines):
      Linux 28c72b3a6ef7 6.6.87.2-microsoft-standard-WSL2 #1 SMP PREEMPT_DYNAMIC Thu Jun  5 18:30:46 UTC 2025 x86_64 x86_64 x86_64 GNU/Linux
  $ grep "^PermitRootLogin" /etc/ssh/sshd_config || echo "PermitRootLogin not set"
    ↳ Output (1 lines):
      PermitRootLogin yes
  $ cat /etc/login.defs | grep -E "^PASS_MAX_DAYS|^PASS_MIN_DAYS"
    ↳ Output (2 lines):
      PASS_MAX_DAYS	99999
      PASS_MIN_DAYS	0

────────────────────────────────────────────────────────────────────────
▶ AUDITING DEVICE: target-rhel (Rocky / RHEL 9 Minimal) [Enterprise Linux / DISA STIG Baseline]
  SSH Endpoint: 127.0.0.1:2223 (User: aegis-audit)
  $ cat /etc/redhat-release
    ↳ Output (1 lines):
      Rocky Linux release 9.8 (Blue Onyx)
  $ cat /etc/issue.net
    ↳ Output (1 lines):
      Authorized access only. All activity is monitored and reported.
  $ cat /etc/security/pwquality.conf
    ↳ Output (5 lines):
      minlen = 14
      dcredit = -1
      ucredit = -1
      lcredit = -1
      ocredit = -1
  $ cat /etc/login.defs | grep -E "^PASS_MAX_DAYS|^PASS_MIN_DAYS|^PASS_WARN_AGE"
    ↳ Output (6 lines):
      PASS_MAX_DAYS	99999
      PASS_MIN_DAYS	0
      PASS_WARN_AGE	7
      PASS_MAX_DAYS   90
      PASS_MIN_DAYS   7
      PASS_WARN_AGE   7
  $ cat /etc/sysctl.d/99-sysctl.conf
    ↳ Output (5 lines):
      net.ipv4.ip_forward = 0
      net.ipv4.conf.all.accept_source_route = 0
      net.ipv4.conf.all.accept_redirects = 0
      net.ipv4.conf.all.secure_redirects = 0
      net.ipv4.conf.all.log_martians = 1

────────────────────────────────────────────────────────────────────────
▶ AUDITING DEVICE: target-windows (Windows Server 2022 Datacenter) [Enterprise Identity / Active Directory Host]
  SSH Endpoint: 127.0.0.1:2224 (User: aegis-audit)
  $ $PSVersionTable.PSVersion.ToString()
    ↳ Output (1 lines):
      7.4.7
  $ $env:OS + " on " + $env:COMPUTERNAME + " (" + $env:PROCESSOR_ARCHITECTURE + ")"
    ↳ Output (1 lines):
      Windows_NT on AEGIS-WIN-SRV01 (AMD64)
  $ auditpol /get /category:* | Select-Object -First 12
    ↳ Output (12 lines):
      System audit policy
      Category/Subcategory                      Setting
      System
        Security State Change                   Success and Failure
        Security System Extension               Success and Failure
        System Integrity                        Success and Failure
        IPsec Driver                            Success and Failure
        Other System Events                     Failure
      Logon/Logoff
        Logon                                   Success and Failure
        Logoff                                  Success
        Account Lockout                         Success
  $ Get-ExecutionPolicy
    ↳ Output (1 lines):
      RemoteSigned
  $ Get-MpComputerStatus | Select-Object AntivirusEnabled, RealTimeProtectionEnabled | Format-List
    ↳ Output (2 lines):
      AntivirusEnabled          : True
      RealTimeProtectionEnabled : True
  $ Get-WindowsFeature | Format-Table -AutoSize
    ↳ Output (4 lines):
      Name          Installed
      ----          ---------
      Telnet-Client     False
      SMB1Protocol      False
  Testing WinRM WS-Management HTTP Endpoint on port 5985...
    ↳ HTTP 200 Body:
      <s:Envelope xmlns:s="http://www.w3.org/2003/05/soap-envelope" xmlns:wsmid="http://schemas.dmtf.org/wbem/wsman/1/wsman/identity">
        <s:Header/>
        <s:Body>
          <wsmid:IdentifyResponse>
            <wsmid:ProtocolVersion>http://schemas.dmtf.org/wbem/wsman/1/wsman.xsd</wsmid:ProtocolVersion>
            <wsmid:ProductVendor>Microsoft Corporation</wsmid:ProductVendor>
            <wsmid:ProductVersion>OS: 10.0.20348 SP: 0.0 Stack: 3.0</wsmid:ProductVersion>
            <wsmid:SecurityProfiles>
              <wsmid:SecurityProfileName>HTTP_BASIC</wsmid:SecurityProfileName>
              <wsmid:SecurityProfileName>HTTP_NTLM</wsmid:SecurityProfileName>
              <wsmid:SecurityProfileName>HTTP_KERBEROS</wsmid:SecurityProfileName>
            </wsmid:SecurityProfiles>
          </wsmid:IdentifyResponse>
        </s:Body>
      </s:Envelope>

────────────────────────────────────────────────────────────────────────
▶ AUDITING DEVICE: target-postgres (PostgreSQL 16 Enterprise DB) [Tier-1 Relational Database Server]
  SSH Endpoint: 127.0.0.1:2225 (User: aegis-audit)
  $ cat /etc/issue.net
    ↳ Output (5 lines):
      ========================================================================
      AEGIS SECURE DATABASE SERVER — POSTGRESQL 16 (ENTERPRISE PRODUCTION DB)
      Role: Primary DB Target | Cluster: db-tier-prod | Compliance: CIS PG 16
      Security Profile: SSL Enforced, Strict Auditing & Role Segregation
      ========================================================================
  $ head -n 22 /etc/postgresql/postgresql.conf
    ↳ Output (16 lines):
      # CIS PostgreSQL 16 Hardened Configuration
      listen_addresses = '*'
      port = 5432
      max_connections = 100
      ssl = on
      password_encryption = scram-sha-256
      
      # Auditing & Logging (CIS 3.1 - 3.19)
      log_connections = on
      log_disconnections = on
      log_duration = off
      log_hostname = on
      log_line_prefix = '%m [%p] %q%u@%d '
      log_statement = 'ddl'
      log_min_messages = warning
      log_min_error_statement = error
  $ cat /etc/postgresql/pg_hba.conf
    ↳ Output (6 lines):
      # CIS PostgreSQL 16 Access Control Rules
      # TYPE  DATABASE        USER            ADDRESS                 METHOD
      local   all             all                                     peer
      hostssl all             all             127.0.0.1/32            scram-sha-256
      hostssl all             all             10.0.0.0/8              scram-sha-256
      hostssl all             all             all                     reject
  Testing PostgreSQL Wire Connection on port 5434...
    ↳ Database Engine Query Response:
      {"version":"PostgreSQL 16.15 on x86_64-pc-linux-musl, compiled by gcc (Alpine 15.2.0) 15.2.0, 64-bit","current_user":"aegis-audit","current_database":"enterprise_prod_db"}

────────────────────────────────────────────────────────────────────────
▶ AUDITING DEVICE: target-network-appliance (ASG-9200 Edge Appliance) [Perimeter Security Firewall / Router]
  SSH Endpoint: 127.0.0.1:2226 (User: aegis-audit)
  $ cat /etc/issue.net
    ↳ Output (5 lines):
      ========================================================================
      AEGIS SECURE EDGE APPLIANCE — OS-X 4.2 (NETWORK FIREWALL / ROUTER)
      Hardware: ASG-9200-E | Serial: AEGIS-NET-7890 | Firmware: v4.2.1-p4
      Security Profile: High-Assurance Perimeter Defense
      ========================================================================
  $ cat /etc/sysctl.d/10-router.conf
    ↳ Output (6 lines):
      net.ipv4.ip_forward = 1
      net.ipv4.tcp_syncookies = 1
      net.ipv4.conf.all.rp_filter = 1
      net.ipv4.conf.default.rp_filter = 1
      net.ipv4.conf.all.accept_redirects = 0
      net.ipv4.conf.all.send_redirects = 0
  $ cat /etc/iptables/rules.v4
    ↳ Output (10 lines):
      *filter
      :INPUT DROP [0:0]
      :FORWARD DROP [0:0]
      :OUTPUT ACCEPT [0:0]
      -A INPUT -m conntrack --ctstate RELATED,ESTABLISHED -j ACCEPT
      -A INPUT -i lo -j ACCEPT
      -A INPUT -p tcp -m tcp --dport 22 -j ACCEPT
      -A INPUT -p tcp -m tcp --dport 443 -j ACCEPT
      -A INPUT -p icmp -m icmp --icmp-type 8 -j ACCEPT
      COMMIT
  $ ip route
    ↳ Output (2 lines):
      default via 172.18.0.1 dev eth0 
      172.18.0.0/16 dev eth0 proto kernel scope link src 172.18.0.15

────────────────────────────────────────────────────────────────────────
▶ AUDITING DEVICE: target-k8s-node (K8s Control Plane & Worker Node) [Container Orchestration Cluster Host]
  SSH Endpoint: 127.0.0.1:2227 (User: aegis-audit)
  $ cat /etc/issue.net
    ↳ Output (5 lines):
      ========================================================================
      AEGIS KUBERNETES CLUSTER NODE — v1.28.4 (K8S CONTROL PLANE & WORKER)
      Role: Control-Plane, Worker | CRI: containerd://1.7.11 | CNI: Cilium
      Security Profile: CIS Kubernetes Benchmark v1.8 Qualified
      ========================================================================
  $ cat /etc/kubernetes/manifests/kube-apiserver.yaml | grep -E "anonymous-auth|profiling|tls-cipher-suites" -B 1
    ↳ Output (6 lines):
      - kube-apiserver
          - --anonymous-auth=false
          - --profiling=false
      --
          - --service-account-lookup=true
          - --tls-cipher-suites=TLS_ECDHE_ECDSA_WITH_AES_128_GCM_SHA256,TLS_ECDHE_RSA_WITH_AES_128_GCM_SHA256,TLS_ECDHE_ECDSA_WITH_AES_256_GCM_SHA384
  $ cat /var/lib/kubelet/config.yaml
    ↳ Output (15 lines):
      apiVersion: kubelet.config.k8s.io/v1beta1
      kind: KubeletConfiguration
      authentication:
        anonymous:
          enabled: false
        webhook:
          enabled: true
      authorization:
        mode: Webhook
      readOnlyPort: 0
      protectKernelDefaults: true
      streamingConnectionIdleTimeout: 4h0m0s
      tlsCipherSuites:
        - TLS_ECDHE_ECDSA_WITH_AES_128_GCM_SHA256
        - TLS_ECDHE_RSA_WITH_AES_128_GCM_SHA256
  $ cat /etc/containerd/config.toml
    ↳ Output (6 lines):
      version = 2
      [plugins]
        [plugins."io.containerd.grpc.v1.cri"]
          sandbox_image = "registry.k8s.io/pause:3.9"
          [plugins."io.containerd.grpc.v1.cri".containerd]
            default_runtime_name = "runc"

========================================================================
✔ All 6 Target Devices Successfully Inspected and Audited!
========================================================================
```

---

## 5. End-to-End Scan Dispatch via API Gateway (`POST /api/v1/scans`)

```bash
curl -X POST http://localhost:8081/api/v1/scans \
  -H "Content-Type: application/json" \
  -d '{
    "assetId": "00000000-0000-0000-0000-000000000002",
    "policyId": "6052d65f-8271-499b-a8f6-20d05d981191",
    "triggeredBy": "SecOps-Admin-MultiDevice-Test"
  }'
```

**Live JSON Response (HTTP 200 OK):**
```json
{
  "success": true,
  "data": {
    "id": "a9716429-5407-411c-b2bb-52b86ef26988",
    "asset_id": "00000000-0000-0000-0000-000000000002",
    "policy_id": "6052d65f-8271-499b-a8f6-20d05d981191",
    "policy_version": "latest",
    "status": "QUEUED",
    "trigger_type": "ad_hoc",
    "correlation_id": "corr-ae6d9304-5b86-4a3f-92cb-e53882649608",
    "created_at": "2026-10-03T06:40:29.028Z",
    "updated_at": "2026-10-03T06:40:29.028Z"
  },
  "meta": {
    "timestamp": "2026-10-03T06:40:29.033Z",
    "message": "Scan assessment job queued for collector dispatch",
    "correlationId": "corr-ae6d9304-5b86-4a3f-92cb-e53882649608"
  }
}
```

---

## 6. PostgreSQL Scan Job Lifecycle Transition (`assessment_db`)

```text
PS D:\Aegis SCM\backend> docker exec -i aegis-postgres psql -U scm -d assessment_db -c "SELECT id, asset_id, status, trigger_type, created_at FROM scan_jobs ORDER BY created_at DESC LIMIT 5;"

                  id                  |               asset_id               |  status   | trigger_type |          created_at           
--------------------------------------+--------------------------------------+-----------+--------------+-------------------------------
 a9716429-5407-411c-b2bb-52b86ef26988 | 00000000-0000-0000-0000-000000000002 | COMPLETED | ad_hoc       | 2026-10-03 06:40:29.028229+00
 79f6b50a-0b07-410d-96ea-93bd7ad66231 | 00000000-0000-0000-0000-000000000001 | COMPLETED | ad_hoc       | 2026-10-03 06:30:58.019171+00
 f7f01ff4-0c95-42db-80b7-fb513ceec8d8 | 00000000-0000-0000-0000-000000000001 | COMPLETED | ad_hoc       | 2026-10-02 22:15:28.238946+00
 4e7db26f-6bed-4622-abce-bf55d56fa0f7 | 22222222-2222-2222-2222-222222222222 | COMPLETED | scheduled    | 2026-10-02 22:14:57.313879+00
 94c5583c-97a4-40fd-8989-9d1ed3b99339 | 00000000-0000-0000-0000-000000000001 | COMPLETED | ad_hoc       | 2026-10-02 22:14:50.442582+00
(5 rows)
```

---

## 7. Cryptographically Chained SHA-256 Merkle Ledger (`audit_db`)

```text
PS D:\Aegis SCM\backend> docker exec -i aegis-postgres psql -U scm -d audit_db -c "SELECT sequence_number, event_type, actor_id, prev_hash, record_hash FROM audit_events ORDER BY sequence_number DESC LIMIT 5;"

 sequence_number |           event_type            |    actor_id     |                            prev_hash                             |                           record_hash                            
-----------------+---------------------------------+-----------------+------------------------------------------------------------------+------------------------------------------------------------------
             562 | SCM_OPERATOR_SESSION_TERMINATED | secops-operator | 64c6147250b70422eea54b72925d10e101198b2198ae2e66ccf29c2e0c2861db | 8a5cdcf145c4296eb65e7fe02e631119fa0d5d6bda70fb54b9e07e41add74517
             561 | SCM_ROOT_PRIVILEGE_DROPPED      | secops-operator | f36e75299ce54fd4e3e8624570331556589061f77a2e08a12dc1e9086c9a8f21 | 64c6147250b70422eea54b72925d10e101198b2198ae2e66ccf29c2e0c2861db
             560 | SCM_ROOT_PRIVILEGE_ELEVATED     | secops-operator | 2c4e6f95b19992e92e7f92dde03605c757ac1fad0d2e425f5b0d85bfa805a1fb | f36e75299ce54fd4e3e8624570331556589061f77a2e08a12dc1e9086c9a8f21
             559 | SCM_OPERATOR_SESSION_STARTED    | secops-operator | 1c67c5d8c806f81a50a6efcf8ed114fc578c1e83e1d4c71022f64e9777648ab9 | 2c4e6f95b19992e92e7f92dde03605c757ac1fad0d2e425f5b0d85bfa805a1fb
             558 | SCM_OPERATOR_SESSION_TERMINATED | secops-operator | e4c32bdba99d1f2ec51367ae98324ea91c8e5231fc80c508666f5b8a0f97ed65 | 1c67c5d8c806f81a50a6efcf8ed114fc578c1e83e1d4c71022f64e9777648ab9
(5 rows)
```

---

## 8. Monorepo Automated Test Suite Passes

### A. HashiCorp Vault Client (`packages/vault-client`)
```text
PS D:\Aegis SCM\backend\packages\vault-client> npm test

> @aegis/vault-client@1.0.0 test
> node --test tests/**/*.test.js

▶ VaultClient Unit Tests
  ✔ authenticates via AppRole in fallback mode when live Vault is offline (22.9849ms)
  ✔ resolves known Linux and Windows secrets with correct properties (0.5327ms)
  ✔ rejects invalid or non-vault URI schemes (0.5645ms)
  ✔ leases privileged JIT root credential with justification and expiration TTL (0.6052ms)
  ✔ withEphemeralCredentials enforces Rule 5 memory zeroing upon completion (0.2194ms)
  ✔ authenticates against live HashiCorp Vault when available (24.7628ms)
✔ VaultClient Unit Tests (50.9041ms)
ℹ tests 6
ℹ suites 1
ℹ pass 6
ℹ fail 0
```

### B. Outbound Target Collector (`apps/collector`)
```text
PS D:\Aegis SCM\backend\apps\collector> npm test

> @aegis/collector@1.0.0 test
> node --test tests/**/*.test.js

▶ Collector HTTP & Execution Plane Unit Tests
  ✔ GET /health/live returns 200 OK with process uptime (27.6591ms)
  ✔ GET /health/ready returns 200 READY (5.5111ms)
  ✔ GET /health/metrics returns Prometheus text format (2.6918ms)
  ✔ VaultResolver resolves vault:// URI and wipes credentials from memory after execution (1.0164ms)
  ✔ VaultResolver rejects invalid non-vault URIs with 400 (0.779ms)
  ✔ CollectorService produces Structured Evidence with SHA-256 output integrity hash (1.5269ms)
  ✔ CollectorService handles full scan job and publishes results to broker (190.8225ms)
  ✔ CollectorService executes Windows control inspection via WinrmAdapter with SHA-256 evidence integrity (9.5104ms)
  ✔ Requests propagate and return X-Correlation-ID header (3.3476ms)
✔ Collector HTTP & Execution Plane Unit Tests (255.9193ms)
ℹ tests 9
ℹ suites 1
ℹ pass 9
ℹ fail 0
```

### C. SecOps CLI Workbench (`apps/aegis-cli`)
```text
PS D:\Aegis SCM\backend\apps\aegis-cli> npm test

> @aegis/cli@1.0.0 test
> node --test tests/**/*.test.js

✔ Domain 2.18: PowerShell Lexical & AST Perimeter Engine (14.0843ms)
✔ Domain 4 CLI Workbench Parity: Scheduling, Mesh Clustering & Throttling (191.2562ms)
✔ Domain 2.17: WinRM / WS-Management Protocol Adapter (11.0468ms)
ℹ tests 106
ℹ suites 15
ℹ pass 106
ℹ fail 0
```
