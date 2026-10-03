FROM postgres:16-alpine

RUN apk add --no-cache openssh-server openssh-client-default bash sudo

# Configure OpenSSH
RUN ssh-keygen -A && \
    echo "root:root" | chpasswd && \
    adduser -D -s /bin/bash aegis-audit && \
    echo "aegis-audit:aegis-audit-123" | chpasswd && \
    echo "aegis-audit ALL=(ALL) NOPASSWD: ALL" >> /etc/sudoers && \
    sed -i 's/#PermitRootLogin prohibit-password/PermitRootLogin yes/' /etc/ssh/sshd_config && \
    sed -i 's/#PasswordAuthentication yes/PasswordAuthentication yes/' /etc/ssh/sshd_config

# Create Database Server MOTD & banner
RUN cat <<'EOF' > /etc/issue.net
========================================================================
AEGIS SECURE DATABASE SERVER — POSTGRESQL 16 (ENTERPRISE PRODUCTION DB)
Role: Primary DB Target | Cluster: db-tier-prod | Compliance: CIS PG 16
Security Profile: SSL Enforced, Strict Auditing & Role Segregation
========================================================================
EOF
RUN echo "Banner /etc/issue.net" >> /etc/ssh/sshd_config

# Seed standard CIS PostgreSQL Benchmark configuration files in /etc/postgresql
RUN mkdir -p /etc/postgresql
RUN cat <<'EOF' > /etc/postgresql/postgresql.conf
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
EOF

RUN cat <<'EOF' > /etc/postgresql/pg_hba.conf
# CIS PostgreSQL 16 Access Control Rules
# TYPE  DATABASE        USER            ADDRESS                 METHOD
local   all             all                                     peer
hostssl all             all             127.0.0.1/32            scram-sha-256
hostssl all             all             10.0.0.0/8              scram-sha-256
hostssl all             all             all                     reject
EOF

COPY entrypoint.sh /usr/local/bin/target-entrypoint.sh
RUN chmod +x /usr/local/bin/target-entrypoint.sh

EXPOSE 22 5432

ENTRYPOINT ["/usr/local/bin/target-entrypoint.sh"]
CMD ["postgres"]
