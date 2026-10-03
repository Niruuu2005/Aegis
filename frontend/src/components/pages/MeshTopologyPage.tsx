import React, { useState, useEffect } from 'react';
import { getMeshTopology } from '../../services/api';
import { MeshTopologyResponse, MeshNode, MeshLink } from '../../types';
import { useToast } from '../../context/ToastContext';
import { 
  Network, 
  ShieldCheck, 
  Lock, 
  Key, 
  Cpu, 
  Activity, 
  Radio, 
  CheckCircle2, 
  AlertOctagon, 
  Zap,
  ArrowRight,
  RefreshCw,
  Server
} from 'lucide-react';

export const MeshTopologyPage: React.FC = () => {
  const { addToast } = useToast();
  const [topology, setTopology] = useState<MeshTopologyResponse | null>(null);
  const [selectedNode, setSelectedNode] = useState<MeshNode | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchTopology = async () => {
    setLoading(true);
    try {
      const data = await getMeshTopology();
      setTopology(data);
      if (data.nodes.length > 0 && !selectedNode) {
        setSelectedNode(data.nodes[0]);
      }
    } catch (err: any) {
      addToast('Failed to load service mesh topology: ' + err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTopology();
  }, []);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-border/40 pb-5">
        <div>
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-cyan-500/10 text-cyan-400 border border-cyan-500/20">
              <Network className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-xl font-semibold tracking-tight text-foreground flex items-center gap-2">
                Zero Trust Service Mesh & mTLS Topology
                <span className="text-xs px-2 py-0.5 rounded bg-muted font-mono font-normal text-muted-foreground">Domain 4</span>
              </h1>
              <p className="text-sm text-muted-foreground">
                Cryptographic service identity (SPIFFE/SPIRE), mutual TLS 1.3 enforcement & Envoy sidecar telemetry
              </p>
            </div>
          </div>
        </div>

        <button
          onClick={fetchTopology}
          className="inline-flex items-center gap-2 px-3 py-2 text-xs font-medium rounded-md bg-surface border border-border text-foreground hover:bg-muted transition-colors self-start md:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh Topology
        </button>
      </div>

      {/* Root CA & Trust Domain Banner */}
      {topology?.caRoot && (
        <div className="rounded-lg bg-card border border-border p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <div className="text-xs font-mono uppercase text-muted-foreground">Root Certification Authority</div>
              <div className="text-sm font-medium text-foreground">{topology.caRoot.issuer}</div>
            </div>
          </div>

          <div className="flex items-center gap-6 text-xs font-mono text-muted-foreground">
            <div>
              <span className="block text-[10px] text-muted-foreground uppercase">Key Algorithm</span>
              <span className="text-foreground">{topology.caRoot.keyAlgorithm}</span>
            </div>
            <div>
              <span className="block text-[10px] text-muted-foreground uppercase">Certificate Expiry</span>
              <span className="text-foreground">{new Date(topology.caRoot.validUntil).toLocaleDateString()}</span>
            </div>
            <div className="flex items-center gap-1.5 text-emerald-400 font-semibold bg-emerald-500/10 px-2.5 py-1 rounded">
              <Lock className="w-3 h-3" />
              STRICT mTLS
            </div>
          </div>
        </div>
      )}

      {/* Grid of Microservice Mesh Nodes */}
      <div className="space-y-3">
        <div className="text-xs font-mono uppercase tracking-wider text-muted-foreground flex items-center justify-between px-1">
          <span>Active Microservices in Mesh ({topology?.nodes.length || 0})</span>
          <span className="text-[10px] text-muted-foreground">ENVOY ENFORCED</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {topology?.nodes.map((node) => {
            const isSelected = selectedNode?.id === node.id;
            return (
              <div
                key={node.id}
                onClick={() => setSelectedNode(node)}
                className={`p-4 rounded-lg border transition-all cursor-pointer ${
                  isSelected
                    ? 'bg-card border-cyan-500/50 shadow-md shadow-cyan-500/5'
                    : 'bg-surface border-border hover:border-muted-foreground/30'
                }`}
              >
                <div className="flex items-start justify-between gap-2 mb-3">
                  <div className="flex items-center gap-2">
                    <Server className="w-4 h-4 text-cyan-400" />
                    <span className="text-sm font-semibold text-foreground">{node.service}</span>
                  </div>
                  <span className="inline-flex items-center gap-1 text-[11px] font-mono px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                    <CheckCircle2 className="w-3 h-3" /> {node.tlsMode}
                  </span>
                </div>

                <div className="space-y-1.5 text-xs font-mono">
                  <div className="text-[11px] text-muted-foreground truncate" title={node.spiffeId}>
                    SPIFFE: <span className="text-cyan-300">{node.spiffeId}</span>
                  </div>
                  <div className="text-[11px] text-muted-foreground">
                    Cipher: <span className="text-foreground">{node.cipherSuite}</span>
                  </div>
                </div>

                <div className="flex items-center justify-between text-xs font-mono text-muted-foreground pt-3 mt-3 border-t border-border/40">
                  <span className="flex items-center gap-1 text-emerald-400">
                    <Activity className="w-3 h-3" /> {node.activeConnections} conns
                  </span>
                  <span className="text-[11px] text-muted-foreground">
                    Breaker: {node.circuitBreakerTripped ? <span className="text-rose-400">TRIPPED</span> : <span className="text-emerald-400">NORMAL</span>}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Mesh Interconnect Channels & Telemetry */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Inter-Service Wire Channels */}
        <div className="lg:col-span-7 bg-surface rounded-lg border border-border p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-border/40 pb-3">
            <h3 className="text-sm font-semibold text-foreground flex items-center gap-2">
              <Zap className="w-4 h-4 text-cyan-400" />
              Inter-Service Secure Channels ({topology?.links.length || 0})
            </h3>
            <span className="text-xs font-mono text-muted-foreground">TLS 1.3 MUTUAL AUTH</span>
          </div>

          <div className="space-y-2.5 max-h-[360px] overflow-y-auto pr-1">
            {topology?.links.map((link, idx) => (
              <div
                key={idx}
                className="flex items-center justify-between p-3 rounded-md bg-card border border-border/60 text-xs font-mono"
              >
                <div className="flex items-center gap-2 text-foreground font-medium">
                  <span className="px-2 py-0.5 rounded bg-muted/60 text-cyan-300">{link.source}</span>
                  <ArrowRight className="w-3.5 h-3.5 text-muted-foreground" />
                  <span className="px-2 py-0.5 rounded bg-muted/60 text-cyan-300">{link.target}</span>
                </div>

                <div className="flex items-center gap-4 text-muted-foreground">
                  <span className="px-1.5 py-0.5 rounded bg-blue-500/10 text-blue-400 text-[10px]">
                    {link.protocol}
                  </span>
                  <span className="flex items-center gap-1 text-emerald-400">
                    <Lock className="w-3 h-3" /> mTLS
                  </span>
                  <span className="text-muted-foreground">
                    {link.latencyMs}ms
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Selected Node Details Drawer */}
        <div className="lg:col-span-5 bg-surface rounded-lg border border-border p-5 space-y-4">
          <div className="border-b border-border/40 pb-3">
            <h3 className="text-sm font-semibold text-foreground flex items-center gap-2">
              <Radio className="w-4 h-4 text-indigo-400" />
              Envoy Sidecar Telemetry
            </h3>
            <p className="text-xs text-muted-foreground mt-0.5">Real-time attestation and zero-trust proxy status</p>
          </div>

          {selectedNode ? (
            <div className="space-y-3.5 text-xs font-mono">
              <div className="bg-card p-3 rounded border border-border/60 space-y-1.5">
                <span className="text-[10px] text-muted-foreground uppercase block">SPIFFE Workload ID</span>
                <span className="text-cyan-300 break-all">{selectedNode.spiffeId}</span>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="bg-card p-3 rounded border border-border/60">
                  <span className="text-[10px] text-muted-foreground uppercase block">TLS Encryption</span>
                  <span className="text-emerald-400 font-semibold">{selectedNode.tlsMode}</span>
                </div>
                <div className="bg-card p-3 rounded border border-border/60">
                  <span className="text-[10px] text-muted-foreground uppercase block">Status</span>
                  <span className="text-emerald-400 font-semibold">{selectedNode.status}</span>
                </div>
              </div>

              <div className="bg-card p-3 rounded border border-border/60 space-y-1">
                <span className="text-[10px] text-muted-foreground uppercase block">Negotiated Cipher Suite</span>
                <span className="text-foreground">{selectedNode.cipherSuite}</span>
              </div>

              <div className="bg-card p-3 rounded border border-border/60 space-y-1">
                <span className="text-[10px] text-muted-foreground uppercase block">Cert Expiry</span>
                <span className="text-foreground">{new Date(selectedNode.certExpiry).toUTCString()}</span>
              </div>
            </div>
          ) : (
            <div className="text-xs text-muted-foreground text-center py-10">
              Select a service node above to inspect Envoy proxy telemetry.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
