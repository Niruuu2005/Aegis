FROM alpine:3.19

RUN apk add --no-cache openssh-server openssh-client-default iptables iproute2 bash sudo curl

# Configure OpenSSH
RUN ssh-keygen -A && \
    echo "root:root" | chpasswd && \
    adduser -D -s /bin/bash aegis-audit && \
    echo "aegis-audit:aegis-audit-123" | chpasswd && \
    echo "aegis-audit ALL=(ALL) NOPASSWD: ALL" >> /etc/sudoers && \
    sed -i 's/#PermitRootLogin prohibit-password/PermitRootLogin yes/' /etc/ssh/sshd_config && \
    sed -i 's/#PasswordAuthentication yes/PasswordAuthentication yes/' /etc/ssh/sshd_config

# Create Network Appliance MOTD and banner
RUN mkdir -p /etc/iptables /etc/network /etc/sysctl.d && \
    cat <<'EOF' > /etc/motd
========================================================================
AEGIS SECURE EDGE APPLIANCE — OS-X 4.2 (NETWORK FIREWALL / ROUTER)
Hardware: ASG-9200-E | Serial: AEGIS-NET-7890 | Firmware: v4.2.1-p4
Security Profile: High-Assurance Perimeter Defense
========================================================================
EOF
RUN cp /etc/motd /etc/issue.net && \
    echo "Banner /etc/issue.net" >> /etc/ssh/sshd_config

# Configure baseline network security parameters
RUN cat <<'EOF' > /etc/sysctl.d/10-router.conf
net.ipv4.ip_forward = 1
net.ipv4.tcp_syncookies = 1
net.ipv4.conf.all.rp_filter = 1
net.ipv4.conf.default.rp_filter = 1
net.ipv4.conf.all.accept_redirects = 0
net.ipv4.conf.all.send_redirects = 0
EOF

# Pre-seed sample firewall rules for CIS / NIST network device inspection
RUN cat <<'EOF' > /etc/iptables/rules.v4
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
EOF

EXPOSE 22

CMD ["/usr/sbin/sshd", "-D", "-e"]
