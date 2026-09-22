import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import { Loader2, ShieldCheck, AlertTriangle, AlertCircle, Activity, ListChecks } from 'lucide-react';
import Layout from '../components/Layout';

function pct(value) {
  if (value == null || Number.isNaN(Number(value))) return '—';
  return `${Math.round(Number(value) * 100)}%`;
}

export default function Dashboard() {
  const [dashboard, setDashboard] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    const fetchData = async () => {
      try {
        let data = null;
        try {
          data = await api.get('/dashboard');
        } catch {
          const summary = await api.get('/findings/summary').catch(() => null);
          if (summary) {
            data = {
              compliance_score: null,
              open_findings: summary.total_findings ?? summary.open_findings ?? 0,
              critical_findings: summary.critical_findings ?? 0,
              high_findings: summary.high_findings ?? 0,
              scan_coverage: null,
              top_failing_controls: []
            };
          }
        }
        setDashboard(data);
      } catch (err) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, []);

  const cards = dashboard ? [
    { label: 'Compliance Score', value: pct(dashboard.compliance_score), icon: ShieldCheck, color: 'text-green-400', to: '/findings' },
    { label: 'Open Findings', value: dashboard.open_findings ?? 0, icon: AlertCircle, color: 'text-amber-400', to: '/findings?status=open' },
    { label: 'Critical', value: dashboard.critical_findings ?? 0, icon: AlertTriangle, color: 'text-red-500', to: '/findings?severity=critical' },
    { label: 'High', value: dashboard.high_findings ?? 0, icon: AlertTriangle, color: 'text-orange-500', to: '/findings?severity=high' },
    { label: 'Scan Coverage', value: pct(dashboard.scan_coverage), icon: Activity, color: 'text-blue-400', to: '/findings' },
  ] : [];

  return (
    <Layout>
      <div className="px-4 py-6 sm:px-0">
        <h1 className="text-2xl font-semibold text-slate-100 mb-6">Dashboard</h1>

        {error && (
          <div className="mb-4 bg-rose-950/40 border-l-4 border-rose-500 p-4">
            <p className="text-sm text-rose-300">Error loading data: {error}</p>
          </div>
        )}

        {loading ? (
          <div className="flex justify-center items-center h-64">
            <Loader2 className="h-8 w-8 animate-spin text-emerald-400" />
          </div>
        ) : dashboard ? (
          <>
            <div className="mb-8 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-5">
              {cards.map((card) => {
                const Icon = card.icon;
                return (
                  <Link
                    key={card.label}
                    to={card.to}
                    className="bg-slate-900/40 border border-slate-800 text-slate-200 overflow-hidden shadow rounded-lg hover:ring-1 hover:ring-emerald-500/40 transition"
                  >
                    <div className="p-5">
                      <div className="flex items-center">
                        <div className="flex-shrink-0">
                          <Icon className={`h-6 w-6 ${card.color}`} />
                        </div>
                        <div className="ml-5 w-0 flex-1">
                          <dl>
                            <dt className="text-sm font-medium text-slate-400 truncate">{card.label}</dt>
                            <dd className="text-2xl font-semibold text-slate-100">{card.value}</dd>
                          </dl>
                        </div>
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>

            <h2 className="text-lg font-medium text-slate-100 mb-4 flex items-center gap-2">
              <ListChecks className="h-5 w-5 text-slate-400" />
              Top Failing Controls
            </h2>
            <div className="bg-slate-900/40 border border-slate-800 text-slate-200 shadow overflow-hidden sm:rounded-md">
              <ul className="divide-y divide-slate-800">
                {(dashboard.top_failing_controls || []).length === 0 ? (
                  <li className="px-6 py-4 text-center text-slate-400">No failing controls in the recent window</li>
                ) : (
                  dashboard.top_failing_controls.map((row) => (
                    <li key={`${row.control_code}-${row.title}`}>
                      <Link to="/findings" className="px-4 py-4 flex items-center sm:px-6 hover:bg-slate-800/50">
                        <div className="min-w-0 flex-1">
                          <div className="text-sm font-medium text-cyan-400">
                            {row.control_code} — {row.title}
                          </div>
                        </div>
                        <span className="text-sm font-semibold text-rose-400">
                          {row.fail_count} fails
                        </span>
                      </Link>
                    </li>
                  ))
                )}
              </ul>
            </div>
          </>
        ) : (
          <p className="text-slate-400">No dashboard data available.</p>
        )}
      </div>
    </Layout>
  );
}
