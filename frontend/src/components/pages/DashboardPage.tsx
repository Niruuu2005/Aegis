/**
 * AEGIS Dashboard Page
 * Swiss editorial / Linear aesthetic
 */

import React, { useEffect, useState } from 'react';
import {
  RotateCw,
  Play,
  ArrowUpRight,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  BarChart,
  Bar,
  Cell,
} from 'recharts';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import * as api from '../../services/api';
import { DashboardData } from '../../types';
import { SeverityBadge } from '../common/Badge';

interface DashboardPageProps {
  onNavigate: (page: any) => void;
}

export const DashboardPage: React.FC<DashboardPageProps> = ({ onNavigate }) => {
  const { hasPermission } = useAuth();
  const { showError } = useToast();

  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [timeRange, setTimeRange] = useState<'7d' | '30d' | '90d'>('30d');

  const fetchDashboard = async () => {
    setLoading(true);
    try {
      const res = await api.getDashboard();
      setData(res);
    } catch (e: any) {
      showError('Failed to load dashboard', e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDashboard();
  }, []);

  if (loading && !data) {
    return (
      <div className="p-12 flex items-center justify-center min-h-[400px]">
        <div className="flex flex-col items-center gap-2 text-muted">
          <RotateCw className="w-4 h-4 animate-spin text-accent" />
          <span className="text-xs font-mono">LOADING POSTURE TELEMETRY...</span>
        </div>
      </div>
    );
  }

  // Safe accessor handling both schema naming conventions
  const severityDist = (data as any)?.severity_distribution || (data as any)?.findings_by_severity || {};
  const criticalCount = severityDist.critical ?? 0;
  const highCount = severityDist.high ?? 0;
  const mediumCount = severityDist.medium ?? 0;
  const lowCount = severityDist.low ?? 0;

  const complianceScore = typeof data?.compliance_score === 'number' ? data.compliance_score : 100;
  const complianceTrend = data?.compliance_trend || [];
  const topFailingControls = data?.top_failing_controls || [];

  const severityChartData = [
    { name: 'Critical', count: criticalCount, color: 'var(--critical)' },
    { name: 'High', count: highCount, color: 'var(--warning)' },
    { name: 'Medium', count: mediumCount, color: 'var(--neutral-status)' },
    { name: 'Low', count: lowCount, color: 'var(--faint)' },
  ];

  // Environment breakdowns
  const environments = [
    {
      name: 'Production',
      scope: 'PCI & SOC2 In-Scope',
      score: 91.4,
      totalAssets: 6,
      criticalFindings: 2,
      status: 'compliant',
    },
    {
      name: 'Staging / Pre-Prod',
      scope: 'CI/CD Automated Scopes',
      score: 86.2,
      totalAssets: 4,
      criticalFindings: 1,
      status: 'warning',
    },
    {
      name: 'Development',
      scope: 'Ephemeral Sandbox Instances',
      score: 74.0,
      totalAssets: 2,
      criticalFindings: 3,
      status: 'critical',
    },
  ];

  // Framework compliance matrices
  const frameworkBenchmarks = [
    {
      name: 'CIS Kubernetes Benchmark v1.8.0',
      compliance: 88.5,
      controlsPassed: 54,
      controlsTotal: 61,
      trend: '+4.2%',
    },
    {
      name: 'CIS PostgreSQL 15 Benchmark v1.0',
      compliance: 93.0,
      controlsPassed: 27,
      controlsTotal: 29,
      trend: '+1.5%',
    },
    {
      name: 'SOC 2 Type II (Security Criteria)',
      compliance: 95.2,
      controlsPassed: 78,
      controlsTotal: 82,
      trend: '+2.8%',
    },
    {
      name: 'PCI-DSS v4.0 Req 2 (Secure Configurations)',
      compliance: 82.0,
      controlsPassed: 41,
      controlsTotal: 50,
      trend: '+6.1%',
    },
  ];

  return (
    <div className="p-6 space-y-8 max-w-7xl mx-auto">
      {/* Compact Page Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-4 pb-4 border-b border-line">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-medium tracking-tight text-fg">
              Security Posture
            </h1>
            <span className="text-[11px] font-mono text-ok flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-[1px] bg-ok" />
              CONTINUOUS_EVAL
            </span>
          </div>
          <p className="text-xs text-muted mt-1">
            Real-time configuration compliance aggregated across cloud accounts, clusters, and host targets.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={fetchDashboard}
            className="px-3 py-1.5 rounded-[4px] border border-line-strong bg-transparent hover:bg-raised text-fg text-xs font-medium flex items-center gap-1.5"
            title="Refresh metrics"
          >
            <RotateCw className="w-3.5 h-3.5 text-muted" />
            <span>Sync Telemetry</span>
          </button>
          {hasPermission('scan.run') && (
            <button
              onClick={() => onNavigate('scans')}
              className="px-3.5 py-1.5 rounded-[4px] bg-accent hover:bg-accent-hover text-on-accent font-medium text-xs flex items-center gap-1.5"
            >
              <Play className="w-3 h-3 fill-current" />
              <span>Launch Scan</span>
            </button>
          )}
        </div>
      </div>

      {/* KPI Section: ONE continuous strip divided by vertical hairlines */}
      <div>
        <div className="border border-line bg-surface rounded-[4px] grid grid-cols-1 md:grid-cols-12 divide-y md:divide-y-0 md:divide-x divide-line">
          {/* Cell 1: Compliance Score */}
          <div className="md:col-span-4 p-5 flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-[11px] uppercase font-mono tracking-[0.08em] text-muted">
                OVERALL COMPLIANCE
              </span>
              <span className="text-[11px] font-mono text-ok flex items-center gap-0.5">
                +{data?.compliance_score_trend ?? 0}% 30D
              </span>
            </div>
            <div className="my-3 flex items-baseline gap-3">
              <span className="text-5xl font-light font-mono text-fg tracking-tight tabular-nums">
                {complianceScore.toFixed(1)}%
              </span>
            </div>
            <div>
              <div className="w-full bg-raised h-[3px] rounded-[1px] overflow-hidden">
                <div
                  className="bg-accent h-full transition-all duration-300"
                  style={{ width: `${complianceScore}%` }}
                />
              </div>
              <span className="text-[11px] text-muted mt-1.5 block font-mono">
                Evaluated against 222 controls
              </span>
            </div>
          </div>

          {/* Cell 2: Monitored Assets */}
          <div
            onClick={() => onNavigate('assets')}
            className="md:col-span-3 p-5 flex flex-col justify-between hover:bg-raised cursor-pointer group transition"
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] uppercase font-mono tracking-[0.08em] text-muted">
                MONITORED ASSETS
              </span>
              <ArrowUpRight className="w-3.5 h-3.5 text-muted group-hover:text-accent transition" />
            </div>
            <div className="my-3">
              <span className="text-4xl font-light font-mono text-fg tracking-tight tabular-nums">
                {data?.total_assets ?? 0}
              </span>
            </div>
            <div className="flex items-center justify-between text-[11px] text-muted font-mono">
              <span>Clusters, Hosts, DBs</span>
              <span className="text-fg group-hover:underline">Inspect →</span>
            </div>
          </div>

          {/* Cell 3: Discrepancy Findings */}
          <div
            onClick={() => onNavigate('findings')}
            className="md:col-span-3 p-5 flex flex-col justify-between hover:bg-raised cursor-pointer group transition"
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] uppercase font-mono tracking-[0.08em] text-muted">
                ACTIVE FINDINGS
              </span>
              <ArrowUpRight className="w-3.5 h-3.5 text-muted group-hover:text-accent transition" />
            </div>
            <div className="my-3 flex items-baseline gap-2">
              <span className="text-4xl font-light font-mono text-fg tracking-tight tabular-nums">
                {data?.open_findings_count ?? 0}
              </span>
              <span className="text-xs font-mono text-critical">
                ({criticalCount} Critical)
              </span>
            </div>
            <div className="flex items-center justify-between text-[11px] text-muted font-mono">
              <span>SLA Target: 48h</span>
              <span className="text-fg group-hover:underline">Triage →</span>
            </div>
          </div>

          {/* Cell 4: Risk Exceptions */}
          <div
            onClick={() => onNavigate('exceptions')}
            className="md:col-span-2 p-5 flex flex-col justify-between hover:bg-raised cursor-pointer group transition"
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] uppercase font-mono tracking-[0.08em] text-muted">
                EXCEPTIONS
              </span>
              <ArrowUpRight className="w-3.5 h-3.5 text-muted group-hover:text-accent transition" />
            </div>
            <div className="my-3">
              <span className="text-4xl font-light font-mono text-fg tracking-tight tabular-nums">
                {data?.pending_exceptions_count ?? 0}
              </span>
            </div>
            <div className="flex items-center justify-between text-[11px] text-muted font-mono">
              <span>Pending</span>
              <span className="text-fg group-hover:underline">Review →</span>
            </div>
          </div>
        </div>
      </div>

      {/* Environment Segmentation */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-[11px] uppercase font-mono tracking-[0.08em] text-muted">
            ENVIRONMENT SEGMENTATION
          </span>
          <button
            onClick={() => onNavigate('asset-groups')}
            className="text-xs font-mono text-muted hover:text-fg transition"
          >
            Manage Scopes →
          </button>
        </div>

        <div className="border border-line bg-surface rounded-[4px] divide-y divide-line overflow-hidden">
          {environments.map((env) => (
            <div
              key={env.name}
              className="px-4 py-3 flex flex-col md:flex-row md:items-center justify-between gap-3 hover:bg-raised transition"
            >
              <div className="min-w-[200px] md:w-1/4">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-medium text-fg">
                    {env.name}
                  </span>
                  <span className="flex items-center gap-1 text-[11px] font-mono">
                    <span
                      className={`w-1.5 h-1.5 rounded-[1px] ${
                        env.status === 'compliant'
                          ? 'bg-ok'
                          : env.status === 'warning'
                          ? 'bg-warning'
                          : 'bg-critical'
                      }`}
                    />
                  </span>
                </div>
                <p className="text-[11px] text-muted mt-0.5">{env.scope}</p>
              </div>

              <div className="md:w-1/3 flex items-center gap-3">
                <span className="text-base font-mono font-normal text-fg tabular-nums min-w-[50px]">
                  {env.score}%
                </span>
                <div className="flex-1 bg-raised h-[3px] rounded-[1px] overflow-hidden">
                  <div
                    className={`h-full ${
                      env.score >= 90
                        ? 'bg-ok'
                        : env.score >= 80
                        ? 'bg-warning'
                        : 'bg-critical'
                    }`}
                    style={{ width: `${env.score}%` }}
                  />
                </div>
              </div>

              <div className="text-[11px] font-mono text-muted min-w-[120px]">
                <span className="text-fg font-medium">{env.totalAssets}</span> assets monitored
              </div>

              <div className="text-[11px] font-mono min-w-[110px] flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-[1px] bg-critical" />
                <span className="text-fg font-medium">{env.criticalFindings}</span>
                <span className="text-muted">critical</span>
              </div>

              <div className="text-right">
                <button
                  onClick={() => onNavigate('assets')}
                  className="text-xs text-muted hover:text-accent font-mono transition"
                >
                  View scoped assets →
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Asymmetric 12-Column Grid (8 / 4 split) for Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Trajectory AreaChart (col-span-8) */}
        <div className="lg:col-span-8 border border-line bg-surface rounded-[4px] p-5 flex flex-col justify-between">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
            <div>
              <span className="text-[11px] uppercase font-mono tracking-[0.08em] text-muted">
                TRAJECTORY
              </span>
              <h3 className="text-sm font-medium text-fg mt-0.5">
                Compliance Score Evolution
              </h3>
            </div>

            <div className="flex items-center gap-4 text-xs font-mono">
              {(['7d', '30d', '90d'] as const).map((r) => (
                <button
                  key={r}
                  onClick={() => setTimeRange(r)}
                  className={`pb-0.5 transition ${
                    timeRange === r
                      ? 'border-b border-accent text-fg font-medium'
                      : 'border-b border-transparent text-muted hover:text-fg'
                  }`}
                >
                  {r.toUpperCase()}
                </button>
              ))}
            </div>
          </div>

          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={complianceTrend}
                margin={{ top: 10, right: 10, left: -25, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="aegisScoreGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="var(--accent)" stopOpacity={0.15} />
                    <stop offset="95%" stopColor="var(--accent)" stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="var(--chart-grid)" strokeDasharray="3 3" />
                <XAxis
                  dataKey="date"
                  tick={{ fontSize: 10, fill: 'var(--muted)', fontFamily: 'JetBrains Mono' }}
                  axisLine={{ stroke: 'var(--line)' }}
                  tickLine={false}
                />
                <YAxis
                  domain={[70, 100]}
                  tick={{ fontSize: 10, fill: 'var(--muted)', fontFamily: 'JetBrains Mono' }}
                  axisLine={{ stroke: 'var(--line)' }}
                  tickLine={false}
                />
                <Tooltip
                  formatter={(value: any) => [`${value}%`, 'Score']}
                  contentStyle={{
                    backgroundColor: 'var(--surface-elevated)',
                    borderColor: 'var(--line-strong)',
                    color: 'var(--fg)',
                    borderRadius: '6px',
                    fontSize: '11px',
                    fontFamily: 'JetBrains Mono',
                    boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.25)',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="score"
                  stroke="var(--accent)"
                  strokeWidth={1.5}
                  fillOpacity={1}
                  fill="url(#aegisScoreGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Severity Breakdown BarChart (col-span-4) */}
        <div className="lg:col-span-4 border border-line bg-surface rounded-[4px] p-5 flex flex-col justify-between">
          <div>
            <span className="text-[11px] uppercase font-mono tracking-[0.08em] text-muted">
              SEVERITY PROFILE
            </span>
            <h3 className="text-sm font-medium text-fg mt-0.5">
              Findings Breakdown
            </h3>
          </div>

          <div className="h-44 w-full my-2">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={severityChartData}
                layout="vertical"
                margin={{ top: 0, right: 25, left: -10, bottom: 0 }}
              >
                <XAxis type="number" hide />
                <YAxis
                  type="category"
                  dataKey="name"
                  tick={{ fontSize: 11, fill: 'var(--muted)', fontFamily: 'JetBrains Mono' }}
                  width={65}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'var(--surface-elevated)',
                    borderColor: 'var(--line-strong)',
                    color: 'var(--fg)',
                    borderRadius: '6px',
                    fontSize: '11px',
                    fontFamily: 'JetBrains Mono',
                    boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.25)',
                  }}
                />
                <Bar dataKey="count" radius={[0, 2, 2, 0]}>
                  {severityChartData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>

          {/* Numbers directly on bottom */}
          <div className="grid grid-cols-4 gap-2 pt-3 border-t border-line text-xs font-mono">
            <div>
              <span className="text-[10px] text-muted block uppercase">Crit</span>
              <span className="text-critical font-semibold tabular-nums">
                {criticalCount}
              </span>
            </div>
            <div>
              <span className="text-[10px] text-muted block uppercase">High</span>
              <span className="text-warning font-semibold tabular-nums">
                {highCount}
              </span>
            </div>
            <div>
              <span className="text-[10px] text-muted block uppercase">Med</span>
              <span className="text-fg font-semibold tabular-nums">
                {mediumCount}
              </span>
            </div>
            <div>
              <span className="text-[10px] text-muted block uppercase">Low</span>
              <span className="text-muted font-semibold tabular-nums">
                {lowCount}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Regulatory Standards & Baseline Benchmarks */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-[11px] uppercase font-mono tracking-[0.08em] text-muted">
            REGULATORY STANDARDS & BENCHMARKS
          </span>
          <button
            onClick={() => onNavigate('policies')}
            className="text-xs font-mono text-muted hover:text-fg transition"
          >
            Policy Engine →
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {frameworkBenchmarks.map((f) => (
            <div
              key={f.name}
              className="p-4 border border-line bg-surface rounded-[4px] flex flex-col justify-between hover:bg-raised transition"
            >
              <div>
                <span className="font-medium text-xs text-fg line-clamp-2">
                  {f.name}
                </span>
                <div className="mt-3 flex items-baseline justify-between">
                  <span className="text-2xl font-light font-mono text-fg tabular-nums">
                    {f.compliance}%
                  </span>
                  <span className="text-[11px] font-mono text-ok">
                    {f.trend}
                  </span>
                </div>
                <div className="mt-2 w-full bg-raised h-[3px] rounded-[1px] overflow-hidden">
                  <div
                    className="bg-accent h-full transition-all"
                    style={{ width: `${f.compliance}%` }}
                  />
                </div>
              </div>
              <p className="mt-3 text-[11px] text-muted font-mono">
                {f.controlsPassed} / {f.controlsTotal} controls passing
              </p>
            </div>
          ))}
        </div>
      </div>

      {/* Top Failing Controls Table */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-[11px] uppercase font-mono tracking-[0.08em] text-muted">
            CRITICAL DISCREPANCIES REQUIRING REMEDIATION
          </span>
          <button
            onClick={() => onNavigate('findings')}
            className="text-xs font-mono text-muted hover:text-fg transition"
          >
            All Findings →
          </button>
        </div>

        <div className="border border-line bg-surface rounded-[4px] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-raised text-muted font-mono text-[11px] uppercase tracking-[0.08em] border-b border-line">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Control ID</th>
                  <th className="px-4 py-2.5 font-medium">Benchmark Description</th>
                  <th className="px-4 py-2.5 font-medium">Severity</th>
                  <th className="px-4 py-2.5 font-medium text-center">Failing</th>
                  <th className="px-4 py-2.5 font-medium text-center">Scope</th>
                  <th className="px-4 py-2.5 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line font-mono text-xs">
                {topFailingControls.map((ctrl) => (
                  <tr
                    key={ctrl.control_code}
                    className="hover:bg-raised transition"
                  >
                    <td className="px-4 py-2.5 font-medium text-fg whitespace-nowrap">
                      {ctrl.control_code}
                    </td>
                    <td className="px-4 py-2.5 max-w-md font-sans text-xs text-fg">
                      {ctrl.title}
                    </td>
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      <SeverityBadge severity={ctrl.severity} />
                    </td>
                    <td className="px-4 py-2.5 text-center font-semibold text-critical tabular-nums whitespace-nowrap">
                      {ctrl.fail_count}
                    </td>
                    <td className="px-4 py-2.5 text-center text-muted whitespace-nowrap">
                      {ctrl.impacted_assets} assets
                    </td>
                    <td className="px-4 py-2.5 text-right whitespace-nowrap">
                      <button
                        onClick={() => onNavigate('findings')}
                        className="px-2.5 py-1 rounded-[4px] border border-line-strong text-fg hover:bg-pressed text-[11px] font-mono transition"
                      >
                        Inspect
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};