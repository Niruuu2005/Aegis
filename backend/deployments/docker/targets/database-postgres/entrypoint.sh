#!/bin/bash
set -e

# Ensure SSH host keys are generated
ssh-keygen -A 2>/dev/null || true

# Start OpenSSH server in background for SSH auditing
/usr/sbin/sshd

# Hand over to official PostgreSQL entrypoint
exec docker-entrypoint.sh "$@"
