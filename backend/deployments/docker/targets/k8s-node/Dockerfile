FROM alpine:3.19

RUN apk add --no-cache openssh-server openssh-client-default bash sudo curl jq

# Configure OpenSSH
RUN ssh-keygen -A && \
    echo "root:root" | chpasswd && \
    adduser -D -s /bin/bash aegis-audit && \
    echo "aegis-audit:aegis-audit-123" | chpasswd && \
    echo "aegis-audit ALL=(ALL) NOPASSWD: ALL" >> /etc/sudoers && \
    sed -i 's/#PermitRootLogin prohibit-password/PermitRootLogin yes/' /etc/ssh/sshd_config && \
    sed -i 's/#PasswordAuthentication yes/PasswordAuthentication yes/' /etc/ssh/sshd_config

# Create Kubernetes Node MOTD & banner
RUN cat <<'EOF' > /etc/issue.net
========================================================================
AEGIS KUBERNETES CLUSTER NODE — v1.28.4 (K8S CONTROL PLANE & WORKER)
Role: Control-Plane, Worker | CRI: containerd://1.7.11 | CNI: Cilium
Security Profile: CIS Kubernetes Benchmark v1.8 Qualified
========================================================================
EOF
RUN echo "Banner /etc/issue.net" >> /etc/ssh/sshd_config

# Seed standard CIS Kubernetes Benchmark v1.8 configuration manifests
RUN mkdir -p /etc/kubernetes/manifests /var/lib/kubelet /etc/containerd

# 1. API Server Manifest (CIS 1.2.*)
RUN cat <<'EOF' > /etc/kubernetes/manifests/kube-apiserver.yaml
apiVersion: v1
kind: Pod
metadata:
  name: kube-apiserver
  namespace: kube-system
spec:
  containers:
  - command:
    - kube-apiserver
    - --anonymous-auth=false
    - --profiling=false
    - --audit-log-path=/var/log/apiserver/audit.log
    - --audit-log-maxage=30
    - --audit-log-maxbackup=10
    - --audit-log-maxsize=100
    - --service-account-lookup=true
    - --tls-cipher-suites=TLS_ECDHE_ECDSA_WITH_AES_128_GCM_SHA256,TLS_ECDHE_RSA_WITH_AES_128_GCM_SHA256,TLS_ECDHE_ECDSA_WITH_AES_256_GCM_SHA384
    - --authorization-mode=Node,RBAC
    - --enable-admission-plugins=NodeRestriction,PodSecurity
    image: registry.k8s.io/kube-apiserver:v1.28.4
EOF

# 2. Controller Manager Manifest (CIS 1.3.*)
RUN cat <<'EOF' > /etc/kubernetes/manifests/kube-controller-manager.yaml
apiVersion: v1
kind: Pod
metadata:
  name: kube-controller-manager
  namespace: kube-system
spec:
  containers:
  - command:
    - kube-controller-manager
    - --profiling=false
    - --terminated-pod-gc-threshold=12500
    - --use-service-account-credentials=true
    image: registry.k8s.io/kube-controller-manager:v1.28.4
EOF

# 3. Kubelet Configuration (CIS 4.2.*)
RUN cat <<'EOF' > /var/lib/kubelet/config.yaml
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
EOF

# 4. Containerd runtime config
RUN cat <<'EOF' > /etc/containerd/config.toml
version = 2
[plugins]
  [plugins."io.containerd.grpc.v1.cri"]
    sandbox_image = "registry.k8s.io/pause:3.9"
    [plugins."io.containerd.grpc.v1.cri".containerd]
      default_runtime_name = "runc"
EOF

EXPOSE 22

CMD ["/usr/sbin/sshd", "-D", "-e"]
