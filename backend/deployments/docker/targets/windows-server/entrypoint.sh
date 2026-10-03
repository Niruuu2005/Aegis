#!/bin/bash
set -e

# Generate SSH host keys if missing
ssh-keygen -A 2>/dev/null || true

# Start WinRM mock service in background
python3 /usr/local/bin/winrm_mock.py 5985 &

echo "[*] Aegis Windows Server Target ready (SSH on 22, WinRM on 5985)."

# Start SSH daemon in foreground
exec /usr/sbin/sshd -D -e
