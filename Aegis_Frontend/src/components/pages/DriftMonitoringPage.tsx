import React, { useEffect, useState } from 'react';
import { getSystemDrift, getAssetDrift, bulkRemediateFindings } from '../../services/api';
import { SystemDriftResponse, AssetDriftResponse, DriftedAsset } from '../../types';
import { Badge } from '../common/Badge';
import { Drawer } from '../common/Drawer';
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  Compass,
  FileCode,
  RefreshCw,
  Server,
  ShieldAlert,
  Zap
} from 'lucide-react';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid
} from 'recharts';

export const DriftMonitoringPage: React.FC = () => {
  const [data, setData] = useState<SystemDriftResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedAsset, setSelectedAsset] = useState<DriftedAsset | null>(null);
  const [assetDriftDetail, setAssetDriftDetail] = useState<AssetDriftResponse | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [remediating, setRemediating] = useState(false);
  const [remediationMsg, setRemediationMsg] = useState<string | null>(null);

  useEffect(() => {
    loadDrift();
  }, []);

  const loadDrift = async () => {
    try {
      setLoading(true);
      const res = await getSystemDrift();
      setData(res);
    } catch (err) {
      console.error('Failed to load drift data', err);
    } finally {
      setLoading(false);
    }
  };

  const handleSelectAsset = async (asset: DriftedAsset) => {
    setSelectedAsset(asset);
    setRemediationMsg(null);
    try {
      setLoadingDetail(true);
      const detail = await getAssetDrift(asset.id);
      setAssetDriftDetail(detail);
    } catch (err) {
      console.error('Failed to load asset drift detail', err);
    } finally {
      setLoadingDetail(false);
    }
  };

  const handleRealignAsset = async () => {
    if (!assetDriftDetail) return;
    const findingIds = assetDriftDetail.drifted_controls.map(c => c.finding_id).filter(Boolean);
    if (findingIds.length === 0) return;

    try {
      setRemediating(true);
      const res = await bulkRemediateFindings(findingIds);
      setRemediationMsg(`Successfully dispatched ${res.remediated_count} auto-remediation playbooks. Asset re-aligning to baseline...`);
      // Reload drift data after execution
      setTimeout(() => {
        loadDrift();
        if (selectedAsset) handleSelectAsset(selectedAsset);
      }, 1500);
    } catch (err: any) {
      setRemediationMsg(`Failed: ${err.message}`);
    } finally {
      setRemediating(false);
    }
  };

  const summary = data?.summary;
  const history = data?.drift_history || [];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-line pb-5">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="px-2 py-0.5 rounded text-[10px] font-mono uppercase tracking-wider bg-critical/10 text-critical border border-critical/20 flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-critical animate-pulse" />
              ARCON SCM Real-Time Drift Engine
            </span>
            <span className="text-xs text-muted">Baseline Deviation Tracker</span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-fg">Configuration Drift Monitoring</h1>
          <p className="text-sm text-muted mt-1">
            Active surveillance of unauthorized system drift, configuration entropy, and baseline enforcement.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={loadDrift}
            className="flex items-center gap-2 px-3.5 py-2 rounded-md bg-raised hover:bg-surface border border-line text-xs font-medium text-fg transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-muted ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh Drift State</span>
          </button>
        </div>
      </div>

      {/* Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 rounded-lg bg-surface border border-line">
          <div className="flex items-center justify-between text-muted text-xs font-medium">
            <span>System Drift Rate</span>
            <Activity className="w-4 h-4 text-accent" />
          </div>
          <div className="mt-2 text-2xl font-bold text-fg">
            {summary?.system_drift_percentage ?? 0}%
          </div>
          <div className="mt-1 text-[11px] text-muted flex items-center gap-1">
            <span className="text-emerald-400 font-medium">{summary?.compliance_rate ?? 100}%</span> in approved baseline
          </div>
        </div>

        <div className="p-4 rounded-lg bg-surface border border-line">
          <div className="flex items-center justify-between text-muted text-xs font-medium">
            <span>Drifted Endpoints</span>
            <Server className="w-4 h-4 text-amber-400" />
          </div>
          <div className="mt-2 text-2xl font-bold text-fg">
            {summary?.drifted_assets_count ?? 0}
            <span className="text-xs text-muted font-normal ml-1">
              / {summary?.total_monitored_assets ?? 0} total
            </span>
          </div>
          <div className="mt-1 text-[11px] text-critical flex items-center gap-1">
            {summary?.critical_drift_assets_count ?? 0} endpoints with critical drift
          </div>
        </div>

        <div className="p-4 rounded-lg bg-surface border border-line">
          <div className="flex items-center justify-between text-muted text-xs font-medium">
            <span>Drift Velocity</span>
            <Zap className="w-4 h-4 text-critical" />
          </div>
          <div className="mt-2 text-2xl font-bold text-fg">
            +{summary?.drift_velocity_per_week ?? 0}
            <span className="text-xs text-muted font-normal ml-1">changes/week</span>
          </div>
          <div className="mt-1 text-[11px] text-muted">
            Entropy rate across production zones
          </div>
        </div>

        <div className="p-4 rounded-lg bg-surface border border-line">
          <div className="flex items-center justify-between text-muted text-xs font-medium">
            <span>Top Drift Vector</span>
            <ShieldAlert className="w-4 h-4 text-accent" />
          </div>
          <div className="mt-2 text-base font-bold text-fg truncate">
            {data?.top_drifted_controls[0]?.title || 'SSH Hardening'}
          </div>
          <div className="mt-1 text-[11px] text-muted font-mono">
            {data?.top_drifted_controls[0]?.control_code || 'CIS-LNX-SSH-01'}
          </div>
        </div>
      </div>

      {/* Drift Trend Chart */}
      <div className="bg-surface border border-line rounded-lg p-4">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="text-xs font-semibold text-fg uppercase tracking-wider font-mono">
              7-Day Configuration Drift Velocity
            </h3>
            <p className="text-xs text-muted mt-0.5">Asset drift trajectory vs baseline compliance</p>
          </div>
        </div>

        <div className="h-56 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={history} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
              <defs>
                <linearGradient id="driftGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#f43f5e" stopOpacity={0.3} />
                  <stop offset="95%" stopColor="#f43f5e" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#262626" vertical={false} />
              <XAxis dataKey="date" stroke="#737373" fontSize={11} tickLine={false} />
              <YAxis stroke="#737373" fontSize={11} tickLine={false} />
              <Tooltip
                contentStyle={{ backgroundColor: '#171717', borderColor: '#262626', fontSize: '12px', borderRadius: '4px' }}
                itemStyle={{ color: '#f43f5e' }}
              />
              <Area
                type="monotone"
                dataKey="drift_score"
                name="Drift Score %"
                stroke="#f43f5e"
                strokeWidth={2}
                fillOpacity={1}
                fill="url(#driftGrad)"
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Drifted Assets Table */}
      <div className="bg-surface border border-line rounded-lg overflow-hidden">
        <div className="p-3.5 border-b border-line bg-surface/80 flex items-center justify-between">
          <h3 className="text-xs font-semibold text-fg uppercase tracking-wider font-mono">
            Monitored Infrastructure Endpoints
          </h3>
          <span className="text-xs text-muted">Click asset to inspect baseline deviation</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-raised/50 border-b border-line text-[11px] text-muted font-mono uppercase tracking-wider">
              <tr>
                <th className="py-2.5 px-4">Hostname</th>
                <th className="py-2.5 px-4">Environment</th>
                <th className="py-2.5 px-4">Technology</th>
                <th className="py-2.5 px-4">Criticality</th>
                <th className="py-2.5 px-4">Open Drifts</th>
                <th className="py-2.5 px-4">Drift Posture</th>
                <th className="py-2.5 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {data?.top_drifted_assets.map(asset => (
                <tr
                  key={asset.id}
                  onClick={() => handleSelectAsset(asset)}
                  className="hover:bg-raised/40 transition-colors cursor-pointer"
                >
                  <td className="py-3 px-4 font-mono font-medium text-fg flex items-center gap-2">
                    <Server className="w-3.5 h-3.5 text-muted" />
                    {asset.hostname}
                  </td>
                  <td className="py-3 px-4 uppercase text-[11px] font-mono text-muted">
                    {asset.environment}
                  </td>
                  <td className="py-3 px-4 capitalize text-muted">
                    {asset.technology_type}
                  </td>
                  <td className="py-3 px-4">
                    <Badge variant={asset.criticality as any}>{asset.criticality}</Badge>
                  </td>
                  <td className="py-3 px-4 font-mono">
                    {asset.open_findings_count}
                    {asset.critical_findings_count > 0 && (
                      <span className="text-critical ml-1 font-semibold">({asset.critical_findings_count} crit)</span>
                    )}
                  </td>
                  <td className="py-3 px-4">
                    {asset.drift_status === 'CRITICAL_DRIFT' ? (
                      <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[10px] font-mono uppercase tracking-wider font-semibold bg-critical/10 text-critical border border-critical/20">
                        <AlertTriangle className="w-3 h-3" />
                        Critical Drift
                      </span>
                    ) : asset.drift_status === 'DRIFTED' ? (
                      <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[10px] font-mono uppercase tracking-wider font-semibold bg-amber-500/10 text-amber-400 border border-amber-500/20">
                        <Clock className="w-3 h-3" />
                        Drifted
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[10px] font-mono uppercase tracking-wider font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                        <CheckCircle2 className="w-3 h-3" />
                        In Baseline
                      </span>
                    )}
                  </td>
                  <td className="py-3 px-4 text-right">
                    <button className="px-2.5 py-1 rounded bg-raised hover:bg-surface border border-line text-[11px] font-medium text-fg">
                      Inspect
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Asset Drift Detail Drawer */}
      <Drawer
        isOpen={!!selectedAsset}
        onClose={() => setSelectedAsset(null)}
        title={`Configuration Drift: ${selectedAsset?.hostname || ''}`}
        size="lg"
      >
        {loadingDetail ? (
          <div className="p-8 text-center text-muted text-xs animate-pulse">
            Analyzing baseline deviation diff...
          </div>
        ) : assetDriftDetail ? (
          <div className="space-y-6">
            {/* Posture Bar */}
            <div className="p-4 rounded-lg bg-surface border border-line flex items-center justify-between">
              <div>
                <span className="text-[11px] font-mono uppercase tracking-wider text-muted">Drift Severity Score</span>
                <div className="text-2xl font-bold text-fg mt-0.5">
                  {assetDriftDetail.drift_posture.drift_score} / 100
                </div>
              </div>

              <div className="text-right">
                <span className="text-[11px] font-mono uppercase tracking-wider text-muted">Open Deviations</span>
                <div className="text-2xl font-bold text-critical mt-0.5">
                  {assetDriftDetail.drift_posture.open_drift_count}
                </div>
              </div>

              <div>
                <button
                  disabled={remediating || assetDriftDetail.drifted_controls.length === 0}
                  onClick={handleRealignAsset}
                  className="flex items-center gap-2 px-3.5 py-2 rounded-md bg-accent hover:bg-accent/90 text-accent-fg font-medium text-xs shadow-sm disabled:opacity-50 transition-all"
                >
                  <Zap className="w-3.5 h-3.5" />
                  <span>{remediating ? 'Applying Playbooks...' : 'Re-align to Baseline'}</span>
                </button>
              </div>
            </div>

            {remediationMsg && (
              <div className="p-3 rounded-md bg-accent/10 border border-accent/20 text-xs text-accent">
                {remediationMsg}
              </div>
            )}

            {/* Side by side diff for each drifted control */}
            <div className="space-y-4">
              <h4 className="text-xs font-semibold text-fg uppercase tracking-wider font-mono">
                Active Deviations & Remediations ({assetDriftDetail.drifted_controls.length})
              </h4>

              {assetDriftDetail.drifted_controls.length === 0 ? (
                <div className="p-6 text-center text-muted text-xs bg-surface border border-line rounded-lg">
                  No configuration deviations detected. Endpoint matches approved baseline.
                </div>
              ) : (
                assetDriftDetail.drifted_controls.map(c => (
                  <div key={c.control_code} className="p-4 rounded-lg bg-surface border border-line space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-semibold text-fg">{c.control_code}</span>
                          <Badge variant={c.severity as any}>{c.severity}</Badge>
                        </div>
                        <h5 className="text-xs font-medium text-fg mt-1">{c.title}</h5>
                      </div>
                    </div>

                    {/* Diff View */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs font-mono pt-2">
                      <div className="p-2.5 rounded bg-emerald-950/20 border border-emerald-800/30">
                        <span className="text-[10px] text-emerald-400 font-bold block mb-1">
                          ✓ APPROVED BASELINE (EXPECTED)
                        </span>
                        <pre className="text-fg text-[11px] overflow-x-auto whitespace-pre-wrap">
                          {JSON.stringify(c.expected_value, null, 2)}
                        </pre>
                      </div>

                      <div className="p-2.5 rounded bg-rose-950/20 border border-rose-800/30">
                        <span className="text-[10px] text-rose-400 font-bold block mb-1">
                          ✗ DETECTED DRIFT (ACTUAL)
                        </span>
                        <pre className="text-critical text-[11px] overflow-x-auto whitespace-pre-wrap">
                          {JSON.stringify(c.actual_value || { status: 'violating' }, null, 2)}
                        </pre>
                      </div>
                    </div>

                    {/* Auto-remediation playbook command */}
                    {c.remediation_command && (
                      <div className="p-2.5 rounded bg-raised border border-line text-[11px] font-mono">
                        <span className="text-[10px] text-muted block mb-1 uppercase font-bold flex items-center gap-1">
                          <FileCode className="w-3 h-3 text-accent" />
                          ARCON Playbook Command
                        </span>
                        <code className="text-accent break-all">{c.remediation_command}</code>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        ) : null}
      </Drawer>
    </div>
  );
};
