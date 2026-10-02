import React, { useState, useEffect } from 'react';
import { getDistributedTraces, getTraceDAG, getEcosystemIntegrations } from '../../services/api';
import { TraceSummary, TraceSpan, EcosystemIntegrationStatus } from '../../types';
import { useToast } from '../../context/ToastContext';
import { 
  GitCommit, 
  Layers, 
  ExternalLink, 
  CheckCircle2, 
  AlertTriangle, 
  Clock, 
  RefreshCw, 
  Activity, 
  Share2, 
  Shield, 
  Briefcase,
  BellRing,
  Users2
} from 'lucide-react';

export const TracingPage: React.FC = () => {
  const { addToast } = useToast();
  const [traces, setTraces] = useState<TraceSummary[]>([]);
  const [selectedTraceId, setSelectedTraceId] = useState<string | null>(null);
  const [spans, setSpans] = useState<TraceSpan[]>([]);
  const [integrations, setIntegrations] = useState<EcosystemIntegrationStatus | null>(null);
  const [selectedSpan, setSelectedSpan] = useState<TraceSpan | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchData = async () => {
    setLoading(true);
    try {
      const [tracesData, integrationsData] = await Promise.all([
        getDistributedTraces(),
        getEcosystemIntegrations()
      ]);
      setTraces(tracesData);
      setIntegrations(integrationsData);
      if (tracesData.length > 0 && !selectedTraceId) {
        setSelectedTraceId(tracesData[0].traceId);
        loadTraceSpans(tracesData[0].traceId);
      }
    } catch (err: any) {
      addToast('Failed to load telemetry traces: ' + err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  const loadTraceSpans = async (traceId: string) => {
    try {
      const spansData = await getTraceDAG(traceId);
      setSpans(spansData);
      if (spansData.length > 0) {
        setSelectedSpan(spansData[0]);
      }
    } catch (err: any) {
      addToast('Failed to load trace spans: ' + err.message, 'error');
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const handleSelectTrace = (traceId: string) => {
    setSelectedTraceId(traceId);
    loadTraceSpans(traceId);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-border/40 pb-5">
        <div>
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-violet-500/10 text-violet-400 border border-violet-500/20">
              <Layers className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-xl font-semibold tracking-tight text-foreground flex items-center gap-2">
                Distributed Tracing & Enterprise Integrations
                <span className="text-xs px-2 py-0.5 rounded bg-muted font-mono font-normal text-muted-foreground">Domain 8 & 9</span>
              </h1>
              <p className="text-sm text-muted-foreground">
                W3C OpenTelemetry distributed call graphs, Jira/ServiceNow bi-directional sync & PagerDuty escalation
              </p>
            </div>
          </div>
        </div>

        <button
          onClick={fetchData}
          className="inline-flex items-center gap-2 px-3 py-2 text-xs font-medium rounded-md bg-surface border border-border text-foreground hover:bg-muted transition-colors self-start md:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh Traces
        </button>
      </div>

      {/* Ecosystem Integration Cards */}
      {integrations && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-surface rounded-lg border border-border p-4 space-y-2">
            <div className="flex items-center justify-between text-xs font-mono text-muted-foreground">
              <span className="flex items-center gap-2 text-foreground font-medium">
                <Briefcase className="w-4 h-4 text-blue-400" />
                Jira Service Mgmt
              </span>
              <span className="px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-400 text-[10px]">CONNECTED</span>
            </div>
            <div className="text-lg font-bold text-foreground font-mono">
              {integrations.jira.syncedTicketsCount} <span className="text-xs font-normal text-muted-foreground">tickets synced</span>
            </div>
            <p className="text-[11px] text-muted-foreground">{integrations.jira.pendingSlaCount} SLA deadlines pending</p>
          </div>

          <div className="bg-surface rounded-lg border border-border p-4 space-y-2">
            <div className="flex items-center justify-between text-xs font-mono text-muted-foreground">
              <span className="flex items-center gap-2 text-foreground font-medium">
                <Share2 className="w-4 h-4 text-emerald-400" />
                ServiceNow CMDB
              </span>
              <span className="px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-400 text-[10px]">CONNECTED</span>
            </div>
            <div className="text-lg font-bold text-foreground font-mono">
              {integrations.servicenow.activeChgRequests} <span className="text-xs font-normal text-muted-foreground">change requests</span>
            </div>
            <p className="text-[11px] text-muted-foreground">Auto-closing tickets on verified remediation</p>
          </div>

          <div className="bg-surface rounded-lg border border-border p-4 space-y-2">
            <div className="flex items-center justify-between text-xs font-mono text-muted-foreground">
              <span className="flex items-center gap-2 text-foreground font-medium">
                <BellRing className="w-4 h-4 text-rose-400" />
                PagerDuty Incident
              </span>
              <span className="px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-400 text-[10px]">ONLINE</span>
            </div>
            <div className="text-lg font-bold text-foreground font-mono">
              {integrations.pagerduty.activeIncidents} <span className="text-xs font-normal text-muted-foreground">active incidents</span>
            </div>
            <p className="text-[11px] text-muted-foreground">v2 Events API deduplication enabled</p>
          </div>

          <div className="bg-surface rounded-lg border border-border p-4 space-y-2">
            <div className="flex items-center justify-between text-xs font-mono text-muted-foreground">
              <span className="flex items-center gap-2 text-foreground font-medium">
                <Users2 className="w-4 h-4 text-purple-400" />
                SCIM 2.0 Directory
              </span>
              <span className="px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-400 text-[10px]">ACTIVE</span>
            </div>
            <div className="text-lg font-bold text-foreground font-mono">
              {integrations.scim.provisionedUsersCount} <span className="text-xs font-normal text-muted-foreground">users synced</span>
            </div>
            <p className="text-[11px] text-muted-foreground">Okta / Entra ID automated de-provisioning</p>
          </div>
        </div>
      )}

      {/* Main Tracing Section: Trace List + Waterfall Timeline */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Active Distributed Traces */}
        <div className="lg:col-span-4 space-y-3">
          <div className="text-xs font-mono uppercase tracking-wider text-muted-foreground flex items-center justify-between px-1">
            <span>Recent Distributed Traces ({traces.length})</span>
            <span className="text-[10px] text-muted-foreground">OTLP 1.0</span>
          </div>

          <div className="space-y-2.5">
            {traces.map((trace) => {
              const isSelected = selectedTraceId === trace.traceId;
              return (
                <div
                  key={trace.traceId}
                  onClick={() => handleSelectTrace(trace.traceId)}
                  className={`p-3.5 rounded-lg border transition-all cursor-pointer ${
                    isSelected
                      ? 'bg-card border-violet-500/50 shadow-md shadow-violet-500/5'
                      : 'bg-surface border-border hover:border-muted-foreground/30'
                  }`}
                >
                  <div className="flex items-center justify-between text-xs font-mono mb-1.5">
                    <span className="font-semibold text-violet-400 truncate max-w-[180px]">{trace.operation}</span>
                    <span className="text-foreground">{trace.totalDurationMs}ms</span>
                  </div>
                  <div className="flex items-center justify-between text-[11px] font-mono text-muted-foreground">
                    <span className="truncate max-w-[160px] text-muted-foreground">{trace.traceId}</span>
                    <span>{trace.spansCount} spans</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right: Trace Waterfall & Span Attributes Drawer */}
        <div className="lg:col-span-8 bg-surface rounded-lg border border-border p-5 space-y-6">
          <div className="border-b border-border/40 pb-3 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-foreground flex items-center gap-2">
                <GitCommit className="w-4 h-4 text-violet-400" />
                Trace Call Graph (DAG): <span className="font-mono text-violet-300">{selectedTraceId}</span>
              </h2>
              <p className="text-xs text-muted-foreground mt-0.5">End-to-end distributed execution waterfall</p>
            </div>
          </div>

          {/* Waterfall Timeline */}
          <div className="space-y-3">
            {spans.map((span, idx) => {
              const isSelected = selectedSpan?.spanId === span.spanId;
              return (
                <div
                  key={span.spanId}
                  onClick={() => setSelectedSpan(span)}
                  className={`p-3 rounded-lg border transition-all cursor-pointer text-xs font-mono ${
                    isSelected ? 'bg-card border-violet-500/60' : 'bg-card/40 border-border/60 hover:bg-card'
                  }`}
                  style={{ marginLeft: `${idx * 16}px` }}
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded bg-muted/80 text-foreground font-semibold text-[11px]">
                        {span.serviceName}
                      </span>
                      <span className="text-violet-300">{span.name}</span>
                    </div>

                    <div className="flex items-center gap-3">
                      <span className="text-muted-foreground">{span.durationMs}ms</span>
                      <span className="px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-400 text-[10px]">
                        {span.statusCode}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Selected Span Attributes */}
          {selectedSpan && (
            <div className="bg-card p-4 rounded-lg border border-border/60 space-y-3">
              <h3 className="text-xs font-mono uppercase tracking-wider text-muted-foreground flex items-center gap-2">
                <Activity className="w-3.5 h-3.5 text-violet-400" />
                Span Attributes & OTLP Context
              </h3>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs font-mono">
                <div>
                  <span className="text-[10px] text-muted-foreground uppercase block">Span ID</span>
                  <span className="text-foreground">{selectedSpan.spanId}</span>
                </div>
                <div>
                  <span className="text-[10px] text-muted-foreground uppercase block">Parent Span</span>
                  <span className="text-muted-foreground">{selectedSpan.parentSpanId || 'ROOT'}</span>
                </div>
                <div>
                  <span className="text-[10px] text-muted-foreground uppercase block">Duration</span>
                  <span className="text-foreground">{selectedSpan.durationMs}ms</span>
                </div>
              </div>

              <div>
                <span className="text-[10px] text-muted-foreground uppercase block mb-1 font-mono">Tags / Metadata</span>
                <div className="bg-slate-950 p-2.5 rounded border border-slate-800 text-slate-300 font-mono text-[11px] overflow-x-auto">
                  <pre>{JSON.stringify(selectedSpan.attributes, null, 2)}</pre>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
