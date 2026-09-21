import React, { useEffect, useMemo, useState } from 'react';
import { api } from '../api';
import { Activity, Loader2, Play, X, ChevronDown, ChevronUp, Ban, Clock } from 'lucide-react';
import Layout from '../components/Layout';
import { useAuth } from '../context/AuthContext';

const CANCELABLE = new Set(['queued', 'running']);
const PENDING_SCAN = new Set(['queued', 'running', 'pending', 'in_progress']);

const CRON_PRESETS = [
  { label: 'Daily 02:00 UTC', value: '0 2 * * *' },
  { label: 'Hourly', value: '0 * * * *' },
  { label: 'Weekly Monday', value: '0 0 * * 1' },
];

function collectPublishedVersions(policies) {
  const options = [];
  for (const policy of policies || []) {
    const published = (policy.versions || []).filter((v) => v.status === 'published');
    if (published.length) {
      for (const version of published) {
        options.push({
          id: version.id,
          label: `${policy.name} (v${version.version_number})`,
        });
      }
    } else if (policy.latest_version?.status === 'published') {
      options.push({
        id: policy.latest_version.id,
        label: `${policy.name} (v${policy.latest_version.version_number})`,
      });
    }
  }
  return options;
}

export default function Scans() {
  const { hasPermission } = useAuth();
  const [scans, setScans] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [showModal, setShowModal] = useState(false);
  const [policies, setPolicies] = useState([]);
  const [assets, setAssets] = useState([]);
  const [groups, setGroups] = useState([]);
  
  const [expandedScan, setExpandedScan] = useState(null);
  const [scanDetails, setScanDetails] = useState({});
  const [jobResults, setJobResults] = useState({});
  const [resultsLoading, setResultsLoading] = useState({});
  const [cancelLoading, setCancelLoading] = useState({});

  const [newScan, setNewScan] = useState({ policy_version_id: '', target_type: 'asset', target_id: '' });
  const [submitLoading, setSubmitLoading] = useState(false);

  const [schedules, setSchedules] = useState([]);
  const [scheduleForm, setScheduleForm] = useState({
    name: '',
    policy_version_id: '',
    target_type: 'asset',
    target_id: '',
    cron_expression: CRON_PRESETS[0].value,
  });
  const [scheduleLoading, setScheduleLoading] = useState(false);

  const publishedVersions = useMemo(() => collectPublishedVersions(policies), [policies]);
  const hasPending = useMemo(
    () => scans.some((s) => PENDING_SCAN.has(s.status)),
    [scans]
  );

  const fetchScans = async (opts = { quiet: false }) => {
    try {
      if (!opts.quiet) setLoading(true);
      const data = await api.get('/scans');
      setScans(data || []);
      setError(null);
    } catch (err) {
      setError(err.message);
    } finally {
      if (!opts.quiet) setLoading(false);
    }
  };

  const fetchSchedules = async () => {
    try {
      const data = await api.get('/scan-schedules');
      setSchedules(data || []);
    } catch (err) {
      console.error('Failed to load schedules', err);
    }
  };

  const loadDropdownData = async () => {
    try {
      const [policiesData, assetsData, groupsData] = await Promise.all([
        api.get('/policies'),
        api.get('/assets'),
        api.get('/asset-groups')
      ]);
      setPolicies(policiesData || []);
      setAssets(assetsData || []);
      setGroups(groupsData || []);
      const versions = collectPublishedVersions(policiesData || []);
      setScheduleForm((prev) => ({
        ...prev,
        policy_version_id: prev.policy_version_id || versions[0]?.id || '',
        target_id: prev.target_id || (assetsData || [])[0]?.id || '',
      }));
      return { policiesData, assetsData, groupsData, versions };
    } catch (err) {
      console.error('Failed to load dropdown data', err);
      return null;
    }
  };

  useEffect(() => {
    fetchScans();
    fetchSchedules();
    loadDropdownData();
  }, []);

  useEffect(() => {
    if (!hasPending) return undefined;
    const id = setInterval(() => {
      fetchScans({ quiet: true });
    }, 3000);
    return () => clearInterval(id);
  }, [hasPending]);

  const handleExpandScan = async (id) => {
    if (expandedScan === id) {
      setExpandedScan(null);
      return;
    }
    setExpandedScan(id);
    if (!scanDetails[id]) {
      try {
        let details = await api.get(`/scans/${id}`);
        if (!details?.jobs) {
          const jobs = await api.get(`/scans/${id}/jobs`);
          details = { ...details, jobs: jobs || [] };
        }
        setScanDetails((prev) => ({ ...prev, [id]: details }));
      } catch (err) {
        console.error('Failed to load scan details', err);
        try {
          const jobs = await api.get(`/scans/${id}/jobs`);
          setScanDetails((prev) => ({ ...prev, [id]: { id, jobs: jobs || [] } }));
        } catch (jobsErr) {
          console.error('Failed to load scan jobs', jobsErr);
        }
      }
    }
  };

  const handleLoadResults = async (jobId) => {
    if (jobResults[jobId]) {
      setJobResults((prev) => {
        const next = { ...prev };
        delete next[jobId];
        return next;
      });
      return;
    }
    setResultsLoading((prev) => ({ ...prev, [jobId]: true }));
    try {
      const results = await api.get(`/scan-jobs/${jobId}/results`);
      setJobResults((prev) => ({ ...prev, [jobId]: results || [] }));
    } catch (err) {
      alert(`Error loading results: ${err.message}`);
    } finally {
      setResultsLoading((prev) => ({ ...prev, [jobId]: false }));
    }
  };

  const handleCancel = async (scanId, e) => {
    e.stopPropagation();
    if (!window.confirm('Cancel this scan batch?')) return;
    setCancelLoading((prev) => ({ ...prev, [scanId]: true }));
    try {
      await api.post(`/scans/${scanId}/cancel`, {});
      await fetchScans({ quiet: true });
      if (scanDetails[scanId]) {
        const details = await api.get(`/scans/${scanId}`);
        setScanDetails((prev) => ({ ...prev, [scanId]: details }));
      }
    } catch (err) {
      alert(`Error cancelling scan: ${err.message}`);
    } finally {
      setCancelLoading((prev) => ({ ...prev, [scanId]: false }));
    }
  };

  const handleOpenModal = async () => {
    setShowModal(true);
    const loaded = await loadDropdownData();
    if (loaded) {
      setNewScan((prev) => ({
        ...prev,
        policy_version_id: loaded.versions[0]?.id || '',
        target_type: 'asset',
        target_id: loaded.assetsData?.[0]?.id || ''
      }));
    }
  };

  const handleTrigger = async (e) => {
    e.preventDefault();
    if (!newScan.policy_version_id) {
      alert('No published policy version available.');
      return;
    }
    setSubmitLoading(true);
    try {
      let assetIds = [];
      if (newScan.target_type === 'asset') {
        assetIds = [newScan.target_id];
      } else {
        const group = await api.get(`/asset-groups/${newScan.target_id}`);
        assetIds = group.members?.map((m) => m.id) || [];
        if (assetIds.length === 0) {
          throw new Error('Selected asset group has no members.');
        }
      }

      await api.post('/scans', {
        policy_version_id: newScan.policy_version_id,
        asset_ids: assetIds,
        trigger_type: 'manual'
      });
      setShowModal(false);
      fetchScans();
    } catch (err) {
      alert(`Error triggering scan: ${err.message}`);
    } finally {
      setSubmitLoading(false);
    }
  };

  const handleCreateSchedule = async (e) => {
    e.preventDefault();
    if (!scheduleForm.policy_version_id || !scheduleForm.cron_expression || !scheduleForm.target_id) {
      alert('Policy version, target, and cron preset are required.');
      return;
    }
    setScheduleLoading(true);
    try {
      const payload = {
        name: scheduleForm.name,
        policy_version_id: scheduleForm.policy_version_id,
        cron_expression: scheduleForm.cron_expression,
      };
      if (scheduleForm.target_type === 'group') {
        payload.asset_group_id = scheduleForm.target_id;
      } else {
        payload.asset_ids = [scheduleForm.target_id];
      }
      await api.post('/scan-schedules', payload);
      setScheduleForm({
        name: '',
        policy_version_id: publishedVersions[0]?.id || '',
        target_type: 'asset',
        target_id: assets[0]?.id || '',
        cron_expression: CRON_PRESETS[0].value,
      });
      await fetchSchedules();
    } catch (err) {
      alert(`Error creating schedule: ${err.message}`);
    } finally {
      setScheduleLoading(false);
    }
  };

  return (
    <Layout>
      <div className="px-4 py-6 sm:px-0 relative">
        <div className="flex justify-between items-center mb-6">
          <h1 className="text-2xl font-semibold text-slate-100">Scan History</h1>
          {hasPermission('scan.run') && (
            <button
              onClick={handleOpenModal}
              className="inline-flex items-center px-4 py-2 border border-transparent shadow-sm text-sm font-medium rounded-md text-white bg-emerald-600 hover:bg-emerald-500"
            >
              <Play className="-ml-1 mr-2 h-4 w-4" />
              New Scan
            </button>
          )}
        </div>
        
        {error && (
          <div className="mb-4 bg-rose-950/40 border-l-4 border-rose-500 p-4">
            <p className="text-sm text-rose-300">Error loading scans: {error}</p>
          </div>
        )}

        {loading ? (
          <div className="flex justify-center items-center h-64">
            <Loader2 className="h-8 w-8 animate-spin text-emerald-400" />
          </div>
        ) : (
          <div className="bg-slate-900/40 border border-slate-800 text-slate-200 shadow overflow-hidden sm:rounded-md">
            <ul className="divide-y divide-slate-800">
              {scans.length === 0 ? (
                <li className="px-6 py-4 text-center text-slate-400">No scans found</li>
              ) : (
                scans.map((scan) => (
                  <li key={scan.id}>
                    <div className="px-4 py-4 sm:px-6 hover:bg-slate-800/50">
                      <div className="flex items-center justify-between cursor-pointer" onClick={() => handleExpandScan(scan.id)}>
                        <div className="flex items-center">
                          <div className="flex-shrink-0">
                            <Activity className="h-6 w-6 text-slate-400" />
                          </div>
                          <div className="ml-4">
                            <div className="text-sm font-medium text-cyan-400 truncate">
                              Batch: {scan.id}
                            </div>
                            <div className="flex text-sm text-slate-400">
                              Triggered by: {scan.trigger_type}
                            </div>
                          </div>
                        </div>
                        <div className="mt-4 flex-shrink-0 sm:mt-0 sm:ml-5 flex items-center space-x-4">
                          <span className="text-sm text-slate-400">
                            {new Date(scan.created_at).toLocaleString()}
                          </span>
                          <span className={`px-2 inline-flex text-xs leading-5 font-semibold rounded-full ${
                            scan.status === 'completed'
                              ? 'bg-emerald-900/50 text-emerald-300'
                              : scan.status === 'running' || scan.status === 'queued'
                              ? 'bg-cyan-900/50 text-cyan-300'
                              : 'bg-slate-800 text-slate-300'
                          }`}>
                            {scan.status}
                          </span>
                          {CANCELABLE.has(scan.status) && hasPermission('scan.cancel') && (
                            <button
                              type="button"
                              onClick={(e) => handleCancel(scan.id, e)}
                              disabled={cancelLoading[scan.id]}
                              className="inline-flex items-center px-2 py-1 text-xs font-medium rounded-md text-white bg-rose-600 hover:bg-rose-700 disabled:opacity-50"
                            >
                              {cancelLoading[scan.id] ? <Loader2 className="h-3 w-3 animate-spin" /> : <><Ban className="h-3 w-3 mr-1" /> Cancel</>}
                            </button>
                          )}
                          {expandedScan === scan.id ? <ChevronUp className="h-5 w-5 text-slate-400" /> : <ChevronDown className="h-5 w-5 text-slate-400" />}
                        </div>
                      </div>
                      
                      {expandedScan === scan.id && (
                        <div className="mt-4 pl-10 border-t border-slate-800 pt-4">
                          <h4 className="text-sm font-medium text-slate-100 mb-2">Scan Jobs:</h4>
                          {scanDetails[scan.id] ? (
                            <ul className="text-sm text-slate-300 space-y-2">
                              {scanDetails[scan.id].jobs?.map((job) => (
                                <li key={job.id} className="bg-slate-950/50 border border-slate-800 p-2 rounded">
                                  <div className="flex justify-between items-center">
                                    <div>
                                      <span className="font-medium">Job {job.id.substring(0, 8)}</span>
                                      <span className="ml-2 text-xs text-slate-500">Asset: {job.asset_id}</span>
                                    </div>
                                    <div className="flex items-center gap-2">
                                      <span className={`px-2 inline-flex text-xs leading-5 font-semibold rounded-full ${
                                        job.status === 'completed' ? 'bg-emerald-900/50 text-emerald-300' :
                                        job.status === 'failed' ? 'bg-rose-900/50 text-rose-300' :
                                        'bg-cyan-900/50 text-cyan-300'
                                      }`}>
                                        {job.status}
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() => handleLoadResults(job.id)}
                                        className="text-xs text-cyan-400 hover:text-cyan-300"
                                      >
                                        {resultsLoading[job.id] ? 'Loading…' : jobResults[job.id] ? 'Hide results' : 'Load results'}
                                      </button>
                                    </div>
                                  </div>
                                  {jobResults[job.id] && (
                                    <ul className="mt-2 ml-2 space-y-1 border-l border-slate-700 pl-3">
                                      {jobResults[job.id].length === 0 ? (
                                        <li className="text-xs text-slate-500">No results</li>
                                      ) : (
                                        jobResults[job.id].map((r) => (
                                          <li key={r.id} className="text-xs">
                                            <span className="font-medium">{r.control_code || r.control_title}</span>
                                            <span className="ml-2 text-slate-500">{r.result}</span>
                                          </li>
                                        ))
                                      )}
                                    </ul>
                                  )}
                                </li>
                              ))}
                              {scanDetails[scan.id].jobs?.length === 0 && (
                                <p className="text-sm text-slate-500">No jobs associated with this batch.</p>
                              )}
                            </ul>
                          ) : (
                            <div className="flex items-center text-sm text-slate-500">
                              <Loader2 className="h-4 w-4 animate-spin mr-2" /> Loading details...
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </li>
                ))
              )}
            </ul>
          </div>
        )}

        <section className="mt-10">
          <h2 className="text-lg font-medium text-slate-100 mb-4 flex items-center gap-2">
            <Clock className="h-5 w-5 text-slate-400" />
            Scan Schedules
          </h2>

          {hasPermission('scan.run') && (
            <form
              onSubmit={handleCreateSchedule}
              className="mb-6 bg-slate-900/40 border border-slate-800 text-slate-200 rounded-md p-4 sm:p-6 space-y-4"
            >
              <h3 className="text-sm font-medium text-slate-100">Create Schedule</h3>
              {publishedVersions.length === 0 ? (
                <p className="text-sm text-amber-300">Publish a policy version before creating a schedule.</p>
              ) : (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium text-slate-300">Name</label>
                      <input
                        required
                        type="text"
                        className="mt-1 block w-full border border-slate-700 rounded-md shadow-sm p-2 bg-slate-950 text-slate-200"
                        value={scheduleForm.name}
                        onChange={(e) => setScheduleForm({ ...scheduleForm, name: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-slate-300">Policy Version (published)</label>
                      <select
                        required
                        className="mt-1 block w-full border border-slate-700 rounded-md shadow-sm p-2 bg-slate-950 text-slate-200"
                        value={scheduleForm.policy_version_id}
                        onChange={(e) => setScheduleForm({ ...scheduleForm, policy_version_id: e.target.value })}
                      >
                        {publishedVersions.map((v) => (
                          <option key={v.id} value={v.id}>{v.label}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-slate-300">Target</label>
                      <div className="mt-1 flex gap-2">
                        <select
                          className="border border-slate-700 rounded-md shadow-sm p-2 bg-slate-950 text-slate-200"
                          value={scheduleForm.target_type}
                          onChange={(e) => setScheduleForm({
                            ...scheduleForm,
                            target_type: e.target.value,
                            target_id: e.target.value === 'group' ? (groups[0]?.id || '') : (assets[0]?.id || '')
                          })}
                        >
                          <option value="asset">Asset</option>
                          <option value="group">Asset group</option>
                        </select>
                        <select
                          required
                          className="flex-1 border border-slate-700 rounded-md shadow-sm p-2 bg-slate-950 text-slate-200"
                          value={scheduleForm.target_id}
                          onChange={(e) => setScheduleForm({ ...scheduleForm, target_id: e.target.value })}
                        >
                          {scheduleForm.target_type === 'group'
                            ? groups.map((g) => (
                              <option key={g.id} value={g.id}>{g.name}</option>
                            ))
                            : assets.map((a) => (
                              <option key={a.id} value={a.id}>{a.hostname}</option>
                            ))}
                        </select>
                      </div>
                      <p className="mt-1 text-xs text-slate-500">
                        A schedule must target at least one asset or a group with members.
                      </p>
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-slate-300">Cron Preset</label>
                      <select
                        required
                        className="mt-1 block w-full border border-slate-700 rounded-md shadow-sm p-2 bg-slate-950 text-slate-200"
                        value={scheduleForm.cron_expression}
                        onChange={(e) => setScheduleForm({ ...scheduleForm, cron_expression: e.target.value })}
                      >
                        {CRON_PRESETS.map((p) => (
                          <option key={p.value} value={p.value}>{p.label} ({p.value})</option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={scheduleLoading}
                    className="inline-flex items-center px-4 py-2 border border-transparent shadow-sm text-sm font-medium rounded-md text-white bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50"
                  >
                    {scheduleLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Create Schedule'}
                  </button>
                </>
              )}
            </form>
          )}

          <div className="bg-slate-900/40 border border-slate-800 text-slate-200 shadow overflow-hidden sm:rounded-md">
            <ul className="divide-y divide-slate-800">
              {schedules.length === 0 ? (
                <li className="px-6 py-4 text-center text-slate-400">No schedules yet</li>
              ) : (
                schedules.map((s) => (
                  <li key={s.id} className="px-4 py-3 sm:px-6 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-sm font-medium text-cyan-400">{s.name || s.id}</div>
                      <div className="text-xs text-slate-400 mt-1">
                        {s.cron_expression}
                        {s.asset_group_id
                          ? ` · group ${s.asset_group_id}`
                          : (Array.isArray(s.asset_ids) && s.asset_ids.length
                            ? ` · ${s.asset_ids.length} asset(s)`
                            : ' · no targets')}
                        {s.next_run_at ? ` · next ${new Date(s.next_run_at).toLocaleString()}` : ''}
                      </div>
                    </div>
                    <span className={`px-2 inline-flex text-xs leading-5 font-semibold rounded-full ${
                      s.enabled !== false ? 'bg-emerald-900/50 text-emerald-300' : 'bg-slate-800 text-slate-400'
                    }`}>
                      {s.enabled !== false ? 'enabled' : 'disabled'}
                    </span>
                  </li>
                ))
              )}
            </ul>
          </div>
        </section>

        {showModal && (
          <div className="fixed z-10 inset-0 overflow-y-auto">
            <div className="flex items-end justify-center min-h-screen pt-4 px-4 pb-20 text-center sm:block sm:p-0">
              <div className="fixed inset-0 transition-opacity" aria-hidden="true">
                <div className="absolute inset-0 bg-black/70"></div>
              </div>
              <span className="hidden sm:inline-block sm:align-middle sm:h-screen" aria-hidden="true">&#8203;</span>
              <div className="inline-block align-bottom bg-slate-900 border border-slate-800 rounded-lg text-left overflow-hidden shadow-xl transform transition-all sm:my-8 sm:align-middle sm:max-w-lg sm:w-full">
                <form onSubmit={handleTrigger}>
                  <div className="px-4 pt-5 pb-4 sm:p-6 sm:pb-4">
                    <div className="flex justify-between items-center mb-4">
                      <h3 className="text-lg leading-6 font-medium text-slate-100">Trigger New Scan</h3>
                      <button type="button" onClick={() => setShowModal(false)} className="text-slate-400 hover:text-slate-200">
                        <X className="h-6 w-6" />
                      </button>
                    </div>
                    {publishedVersions.length === 0 ? (
                      <div className="rounded-md bg-amber-950/40 border border-amber-800 p-4 text-sm text-amber-200">
                        No published policy versions available. Publish a policy version before triggering a scan.
                      </div>
                    ) : (
                      <div className="mt-2 space-y-4">
                        <div>
                          <label className="block text-sm font-medium text-slate-300">Policy Version</label>
                          <select
                            required
                            className="mt-1 block w-full border border-slate-700 rounded-md shadow-sm p-2 bg-slate-950 text-slate-200"
                            value={newScan.policy_version_id}
                            onChange={(e) => setNewScan({ ...newScan, policy_version_id: e.target.value })}
                          >
                            {publishedVersions.map((v) => (
                              <option key={v.id} value={v.id}>{v.label}</option>
                            ))}
                          </select>
                        </div>
                        <div className="flex space-x-4">
                          <div className="w-1/3">
                            <label className="block text-sm font-medium text-slate-300">Target Type</label>
                            <select
                              className="mt-1 block w-full border border-slate-700 rounded-md shadow-sm p-2 bg-slate-950 text-slate-200"
                              value={newScan.target_type}
                              onChange={(e) => {
                                const newType = e.target.value;
                                setNewScan({
                                  ...newScan,
                                  target_type: newType,
                                  target_id: newType === 'asset' ? (assets[0]?.id || '') : (groups[0]?.id || '')
                                });
                              }}
                            >
                              <option value="asset">Single Asset</option>
                              <option value="asset_group">Asset Group</option>
                            </select>
                          </div>
                          <div className="w-2/3">
                            <label className="block text-sm font-medium text-slate-300">Target</label>
                            <select
                              required
                              className="mt-1 block w-full border border-slate-700 rounded-md shadow-sm p-2 bg-slate-950 text-slate-200"
                              value={newScan.target_id}
                              onChange={(e) => setNewScan({ ...newScan, target_id: e.target.value })}
                            >
                              {newScan.target_type === 'asset'
                                ? assets.map((a) => <option key={a.id} value={a.id}>{a.hostname}</option>)
                                : groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)
                              }
                            </select>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                  <div className="bg-slate-950/60 px-4 py-3 sm:px-6 sm:flex sm:flex-row-reverse border-t border-slate-800">
                    <button
                      type="submit"
                      disabled={submitLoading || publishedVersions.length === 0}
                      className="w-full inline-flex justify-center rounded-md border border-transparent shadow-sm px-4 py-2 bg-emerald-600 text-base font-medium text-white hover:bg-emerald-500 focus:outline-none sm:ml-3 sm:w-auto sm:text-sm disabled:opacity-50"
                    >
                      {submitLoading ? <Loader2 className="animate-spin h-5 w-5" /> : 'Run Scan'}
                    </button>
                    <button type="button" onClick={() => setShowModal(false)} className="mt-3 w-full inline-flex justify-center rounded-md border border-slate-700 shadow-sm px-4 py-2 bg-slate-900 text-base font-medium text-slate-200 hover:bg-slate-800 focus:outline-none sm:mt-0 sm:ml-3 sm:w-auto sm:text-sm">
                      Cancel
                    </button>
                  </div>
                </form>
              </div>
            </div>
          </div>
        )}
      </div>
    </Layout>
  );
}
