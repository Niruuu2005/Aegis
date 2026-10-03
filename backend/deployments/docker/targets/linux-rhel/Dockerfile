FROM rockylinux:9-minimal

RUN microdnf update -y && \
    microdnf install -y openssh-server openssh-clients shadow-utils procps-ng sudo passwd iproute && \
    microdnf clean all

# Generate SSH host keys
RUN ssh-keygen -A

# Create audit user and set root password
RUN echo "root:root" | chpasswd && \
    useradd -m -s /bin/bash aegis-audit && \
    echo "aegis-audit:aegis-audit-123" | chpasswd && \
    echo "aegis-audit ALL=(ALL) NOPASSWD: ALL" >> /etc/sudoers

# Configure OpenSSH for CIS/STIG baseline checks
RUN sed -i 's/#PermitRootLogin prohibit-password/PermitRootLogin yes/' /etc/ssh/sshd_config && \
    sed -i 's/#PasswordAuthentication yes/PasswordAuthentication yes/' /etc/ssh/sshd_config && \
    echo "Protocol 2" >> /etc/ssh/sshd_config && \
    echo "ClientAliveInterval 300" >> /etc/ssh/sshd_config && \
    echo "ClientAliveCountMax 0" >> /etc/ssh/sshd_config && \
    echo "Banner /etc/issue.net" >> /etc/ssh/sshd_config

# Seed standard CIS / DISA STIG benchmark configuration files
RUN echo "Authorized access only. All activity is monitored and reported." > /etc/issue.net && \
    echo "PASS_MAX_DAYS   90" >> /etc/login.defs && \
    echo "PASS_MIN_DAYS   7" >> /etc/login.defs && \
    echo "PASS_WARN_AGE   7" >> /etc/login.defs && \
    mkdir -p /etc/security && \
    echo -e "minlen = 14\ndcredit = -1\nucredit = -1\nlcredit = -1\nocredit = -1" > /etc/security/pwquality.conf && \
    mkdir -p /etc/sysctl.d && \
    echo -e "net.ipv4.ip_forward = 0\nnet.ipv4.conf.all.accept_source_route = 0\nnet.ipv4.conf.all.accept_redirects = 0\nnet.ipv4.conf.all.secure_redirects = 0\nnet.ipv4.conf.all.log_martians = 1" > /etc/sysctl.d/99-sysctl.conf

EXPOSE 22

CMD ["/usr/sbin/sshd", "-D", "-e"]
