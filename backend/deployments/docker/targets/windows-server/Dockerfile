FROM mcr.microsoft.com/powershell:lts-ubuntu-22.04

# Avoid prompts from apt
ENV DEBIAN_FRONTEND=noninteractive

RUN apt-get update && \
    apt-get install -y openssh-server sudo python3 curl iproute2 && \
    rm -rf /var/lib/apt/lists/*

# Configure SSH directory
RUN mkdir -p /var/run/sshd

# Create audit user and Administrator user with PowerShell as default shell
RUN echo "root:root" | chpasswd && \
    useradd -m -s /usr/bin/pwsh aegis-audit && \
    echo "aegis-audit:aegis-audit-123" | chpasswd && \
    echo "aegis-audit ALL=(ALL) NOPASSWD: ALL" >> /etc/sudoers && \
    useradd -m -s /usr/bin/pwsh Administrator && \
    echo "Administrator:aegis-audit-123" | chpasswd && \
    echo "Administrator ALL=(ALL) NOPASSWD: ALL" >> /etc/sudoers

# Configure OpenSSH
RUN ssh-keygen -A && \
    sed -i 's/#PermitRootLogin prohibit-password/PermitRootLogin yes/' /etc/ssh/sshd_config && \
    sed -i 's/#PasswordAuthentication yes/PasswordAuthentication yes/' /etc/ssh/sshd_config && \
    echo "Subsystem powershell /usr/bin/pwsh -sshs -NoLogo -NoProfile" >> /etc/ssh/sshd_config

# Create Windows Server MOTD and banner
RUN cat <<'EOF' > /etc/issue.net
========================================================================
AEGIS SECURE WINDOWS SERVER 2022 DATACENTER (ENTERPRISE DOMAIN TARGET)
Host: AEGIS-WIN-SRV01 | Domain: CORP.AEGIS.INTERNAL | OS: Win2022 21H2
Security Profile: CIS Microsoft Windows Server 2022 Benchmark Level 1
Management Interfaces: OpenSSH (22), WinRM WS-Management (5985)
========================================================================
EOF
RUN echo "Banner /etc/issue.net" >> /etc/ssh/sshd_config

# Global PowerShell Profile setup
RUN mkdir -p /opt/microsoft/powershell/7 /etc/powershell
COPY profile.ps1 /etc/powershell/Microsoft.PowerShell_profile.ps1
COPY profile.ps1 /opt/microsoft/powershell/7/profile.ps1
RUN mkdir -p /home/aegis-audit/.config/powershell /root/.config/powershell && \
    cp /etc/powershell/Microsoft.PowerShell_profile.ps1 /home/aegis-audit/.config/powershell/Microsoft.PowerShell_profile.ps1 && \
    cp /etc/powershell/Microsoft.PowerShell_profile.ps1 /root/.config/powershell/Microsoft.PowerShell_profile.ps1 && \
    chown -R aegis-audit:aegis-audit /home/aegis-audit/.config

# Mock audit tools for CIS Windows Benchmark checks
COPY auditpol /usr/local/bin/auditpol
RUN chmod +x /usr/local/bin/auditpol && ln -sf /usr/local/bin/auditpol /usr/bin/auditpol

# WinRM Service Mock and Entrypoint
COPY winrm_mock.py /usr/local/bin/winrm_mock.py
COPY entrypoint.sh /usr/local/bin/entrypoint.sh
RUN chmod +x /usr/local/bin/winrm_mock.py /usr/local/bin/entrypoint.sh

# Mock Windows Directory Structure for File Integrity and CIS path checks
RUN mkdir -p /c/Windows/System32 /c/Windows/security /c/ProgramData

EXPOSE 22 5985

ENTRYPOINT ["/usr/local/bin/entrypoint.sh"]
