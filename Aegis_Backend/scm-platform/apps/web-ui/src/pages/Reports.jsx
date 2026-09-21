import React, { useEffect, useMemo, useState } from 'react';
import { api } from '../api';
import { BarChart3, Download, Loader2, Plus } from 'lucide-react';
import Layout from '../components/Layout';
import { useAuth } from '../context/AuthContext';

const PENDING_REPORT = new Set(['queued', 'processing', 'pending', 'running']);

export default function Reports() {
  const { hasPermission } = useAuth();
  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [form, setForm] = useState({ type: 'compliance', format: 'csv' });
  const [submitLoading, setSubmitLoading] = useState(false);
  const [downloadLoading, setDownloadLoading] = useState({});
  const [schedules, setSchedules] = useState([]);
  const [scheduleForm, setScheduleForm] = useState({
    report_type: 'compliance',
    format: 'csv',
    cron_expression: '0 * * * *',
    recipients: 'auditor@example.invalid'
  });
  const [scheduleLoading, setScheduleLoading] = useState(false);

  const hasPending = useMemo(
    () => reports.some((r) => PENDING_REPORT.has(r.status)),
    [reports]
  );

  const fetchReports = async (opts = { quiet: false }) => {
    try {
      if (!opts.quiet) setLoading(true);
      const data = await api.get('/reports');
      setReports(data || []);
      setError(null);
    } catch (err) {
      setError(err.message);
    } finally {
      if (!opts.quiet) setLoading(false);
    }
  };

  useEffect(() => {
    fetchReports();
    api.get('/report-schedules').then((data) => setSchedules(data || [])).catch(() => {});
  }, []);

  useEffect(() => {
    if (!hasPending) return undefined;
    const id = setInterval(() => {
      fetchReports({ quiet: true });
    }, 3000);
    return () => clearInterval(id);
  }, [hasPending]);

  const handleCreate = async (e) => {
    e.preventDefault();
    setSubmitLoading(true);
    try {
      await api.post('/reports', {
        type: form.type,
        format: form.format,
        filters: {}
      });
      await fetchReports();
    } catch (err) {
      alert(`Error creating report: ${err.message}`);
    } finally {
      setSubmitLoading(false);
    }
  };

  const handleDownload = async (report) => {
    setDownloadLoading((prev) => ({ ...prev, [report.id]: true }));
    try {
      const ext = report.format || 'csv';
      await api.download(`/reports/${report.id}/download`, `report-${report.id}.${ext}`);
    } catch (err) {
      alert(`Error downloading report: ${err.message}`);
    } finally {
      setDownloadLoading((prev) => ({ ...prev, [report.id]: false }));
    }
  };

  return (
    <Layout>
      <div className="px-4 py-6 sm:px-0">
        <h1 className="text-2xl font-semibold text-slate-100 mb-6 flex items-center gap-2">
          <BarChart3 className="h-6 w-6 text-slate-400" />
          Reports
        </h1>

        {hasPermission('report.generate') && (
          <form onSubmit={handleCreate} className="mb-8 bg-slate-900/40 border border-slate-800 text-slate-200 shadow rounded-lg p-4 sm:p-6">
            <h2 className="text-sm font-medium text-slate-100 mb-4">Generate Report</h2>
            <div className="flex flex-wrap gap-4 items-end">
              <div>
                <label className="block text-sm font-medium text-slate-300">Type</label>
                <select
                  className="mt-1 block border border-slate-700 rounded-md shadow-sm p-2 bg-slate-950 text-slate-200"
                  value={form.type}
                  onChange={(e) => setForm({ ...form, type: e.target.value })}
                >
                  <option value="compliance">Compliance</option>
                  <option value="exception">Exception</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-300">Format</label>
                <select
                  className="mt-1 block border border-slate-700 rounded-md shadow-sm p-2 bg-slate-950 text-slate-200"
                  value={form.format}
                  onChange={(e) => setForm({ ...form, format: e.target.value })}
                >
                  <option value="csv">CSV</option>
                  <option value="pdf">PDF</option>
                </select>
              </div>
              <button
                type="submit"
                disabled={submitLoading}
                className="inline-flex items-center px-4 py-2 border border-transparent shadow-sm text-sm font-medium rounded-md text-white bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50"
              >
                {submitLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <><Plus className="h-4 w-4 mr-1" /> Generate</>}
              </button>
            </div>
          </form>
        )}

        {hasPermission('report.generate') && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setScheduleLoading(true);
              try {
                await api.post('/report-schedules', {
                  report_type: scheduleForm.report_type,
                  format: scheduleForm.format,
                  cron_expression: scheduleForm.cron_expression,
                  recipients: scheduleForm.recipients.split(',').map((s) => s.trim()).filter(Boolean)
                });
                const data = await api.get('/report-schedules');
                setSchedules(data || []);
              } catch (err) {
                alert(`Error creating schedule: ${err.message}`);
              } finally {
                setScheduleLoading(false);
              }
            }}
            className="mb-8 bg-slate-900/40 border border-slate-800 text-slate-200 shadow rounded-lg p-4 sm:p-6 space-y-3"
          >
            <h2 className="text-sm font-medium text-slate-100">Schedule Report Delivery</h2>
            <div className="flex flex-wrap gap-4 items-end">
              <div>
                <label className="block text-sm font-medium text-slate-300">Type</label>
                <select
                  className="mt-1 block border border-slate-700 rounded-md p-2 bg-slate-950 text-slate-200"
                  value={scheduleForm.report_type}
                  onChange={(e) => setScheduleForm({ ...scheduleForm, report_type: e.target.value })}
                >
                  <option value="compliance">Compliance</option>
                  <option value="exception">Exception</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-300">Cron</label>
                <select
                  className="mt-1 block border border-slate-700 rounded-md p-2 bg-slate-950 text-slate-200"
                  value={scheduleForm.cron_expression}
                  onChange={(e) => setScheduleForm({ ...scheduleForm, cron_expression: e.target.value })}
                >
                  <option value="0 * * * *">Hourly</option>
                  <option value="0 2 * * *">Daily 02:00 UTC</option>
                  <option value="0 0 * * 1">Weekly Monday</option>
                </select>
              </div>
              <div className="flex-1 min-w-[12rem]">
                <label className="block text-sm font-medium text-slate-300">Recipients (comma-separated)</label>
                <input
                  className="mt-1 block w-full border border-slate-700 rounded-md p-2 bg-slate-950 text-slate-200"
                  value={scheduleForm.recipients}
                  onChange={(e) => setScheduleForm({ ...scheduleForm, recipients: e.target.value })}
                />
              </div>
              <button
                type="submit"
                disabled={scheduleLoading}
                className="inline-flex items-center px-4 py-2 rounded-md text-white bg-cyan-700 hover:bg-cyan-600 disabled:opacity-50"
              >
                {scheduleLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Create schedule'}
              </button>
            </div>
            {schedules.length > 0 && (
              <ul className="mt-3 text-xs text-slate-400 space-y-1">
                {schedules.map((s) => (
                  <li key={s.id}>{s.report_type} · {s.cron_expression} · next {s.next_run_at || '—'} · {s.enabled ? 'enabled' : 'disabled'}</li>
                ))}
              </ul>
            )}
          </form>
        )}

        {error && (
          <div className="mb-4 bg-rose-950/40 border-l-4 border-rose-500 p-4">
            <p className="text-sm text-rose-300">Error loading reports: {error}</p>
          </div>
        )}

        {loading ? (
          <div className="flex justify-center items-center h-64">
            <Loader2 className="h-8 w-8 animate-spin text-emerald-400" />
          </div>
        ) : (
          <div className="bg-slate-900/40 border border-slate-800 text-slate-200 shadow overflow-hidden sm:rounded-md">
            <ul className="divide-y divide-slate-800">
              {reports.length === 0 ? (
                <li className="px-6 py-4 text-center text-slate-400">No reports yet</li>
              ) : (
                reports.map((report) => (
                  <li key={report.id}>
                    <div className="px-4 py-4 flex items-center justify-between sm:px-6 hover:bg-slate-800/50">
                      <div>
                        <div className="text-sm font-medium text-cyan-400">
                          {report.type} · {report.format}
                        </div>
                        <div className="text-xs text-slate-400 mt-1">
                          {report.status} · {report.created_at ? new Date(report.created_at).toLocaleString() : '—'}
                        </div>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className={`px-2 inline-flex text-xs leading-5 font-semibold rounded-full ${
                          report.status === 'completed'
                            ? 'bg-emerald-900/50 text-emerald-300'
                            : report.status === 'failed'
                            ? 'bg-rose-900/50 text-rose-300'
                            : 'bg-amber-900/50 text-amber-300'
                        }`}>
                          {report.status}
                        </span>
                        {(report.status === 'completed' || report.file_location) && (
                          <button
                            type="button"
                            disabled={downloadLoading[report.id]}
                            onClick={() => handleDownload(report)}
                            className="inline-flex items-center px-3 py-1.5 text-sm font-medium rounded-md text-white bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50"
                          >
                            {downloadLoading[report.id] ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                              <><Download className="h-4 w-4 mr-1" /> Download</>}
                            )}
                          </button>
                        )}
                      </div>
                    </div>
                  </li>
                ))
              )}
            </ul>
          </div>
        )}
      </div>
    </Layout>
  );
}
