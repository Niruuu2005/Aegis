/**
 * AEGIS Scans & Jobs Page
 * Execution of configuration audits, job details, results inspection, and recurring schedules
 * Rethemed with Swiss editorial / Linear semantic tokens.
 */

import React, { useState, useEffect } from 'react';
import {
  Radar,
  Play,
  RotateCw,
  Calendar,
  ChevronRight,
  Server,
  StopCircle,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import * as api from '../../services/api';
import {
  ScanBatch,
  ScanJob,
  ScanJobResult,
  ScanSchedule,
  Policy,
  Asset,
  AssetGroup,
} from '../../types';
import { StatusBadge } from '../common/Badge';
import { Modal } from '../common/Modal';
import { Drawer } from '../common/Drawer';

export const ScansPage: React.FC = () => {
  const { hasPermission } = useAuth();
  const { showSuccess, showError } = useToast();

  const [scans, setScans] = useState<ScanBatch[]>([]);
  const [schedules, setSchedules] = useState<ScanSchedule[]>([]);
  const [policies, setPolicies] = useState<Policy[]>([]);
  const [assets, setAssets] = useState<Asset[]>([]);
  const [groups, setGroups] = useState<AssetGroup[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'scans' | 'schedules'>('scans');

  // Selected scan batch & drilldown
  const [selectedScan, setSelectedScan] = useState<ScanBatch | null>(null);
  const [scanJobs, setScanJobs] = useState<ScanJob[]>([]);
  const [selectedJob, setSelectedJob] = useState<ScanJob | null>(null);
  const [jobResults, setJobResults] = useState<ScanJobResult[]>([]);
  const [loadingJobs, setLoadingJobs] = useState(false);

  // Launch Scan Modal
  const [isLaunchOpen, setIsLaunchOpen] = useState(false);
  const [isScheduleOpen, setIsScheduleOpen] = useState(false);

  // Form state
  const [scanTargetType, setScanTargetType] = useState<'group' | 'assets'>('group');
  const [selectedPolicyVersionId, setSelectedPolicyVersionId] = useState('');
  const [selectedGroupId, setSelectedGroupId] = useState('');
  const [selectedAssetIds, setSelectedAssetIds] = useState<string[]>([]);
  const [scanName, setScanName] = useState('');

  // Schedule form state
  const [schedulePolicyId, setSchedulePolicyId] = useState('');
  const [cronExpression, setCronExpression] = useState('0 2 * * 0');

  const fetchData = async () => {
    setLoading(true);
    try {
      const [scanList, schList, polList, astRes, grpList] = await Promise.all([
        api.getScans(),
        api.getScanSchedules(),
        api.getPolicies(),
        api.getAssets({ limit: 100 }),
        api.getAssetGroups(),
      ]);
      setScans(scanList || []);
      setSchedules(schList || []);
      setPolicies(polList || []);
      setAssets(astRes.assets || []);
      setGroups(grpList || []);

      if (polList && polList.length > 0) {
        setSelectedPolicyVersionId(polList[0].active_version_id || 'ver-cis-k8s-v1.3');
        setSchedulePolicyId(polList[0].active_version_id || 'ver-cis-k8s-v1.3');
      }
      if (grpList && grpList.length > 0) {
        setSelectedGroupId(grpList[0].id);
      }
    } catch (err: any) {
      showError('Failed to load scan records', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const handleSelectScan = async (scan: ScanBatch) => {
    setSelectedScan(scan);
    setLoadingJobs(true);
    setSelectedJob(null);
    setJobResults([]);
    try {
      const jobs = await api.getScanJobs(scan.id);
      setScanJobs(jobs);
      if (jobs.length > 0) {
        handleSelectJob(jobs[0]);
      }
    } catch (e) {
      setScanJobs([]);
    } finally {
      setLoadingJobs(false);
    }
  };

  const handleSelectJob = async (job: ScanJob) => {
    setSelectedJob(job);
    try {
      const results = await api.getScanJobResults(job.id);
      setJobResults(results);
    } catch (e) {
      setJobResults([]);
    }
  };

  const handleCancelScan = async (scanId: string) => {
    try {
      await api.cancelScan(scanId);
      showSuccess('Scan Cancelled', 'The scan batch has been terminated.');
      fetchData();
      if (selectedScan?.id === scanId) {
        setSelectedScan((prev) => (prev ? { ...prev, status: 'cancelled' } : null));
      }
    } catch (err) {
      showError('Failed to cancel scan', err);
    }
  };

  const handleLaunchScan = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const launched = await api.launchScan({
        name: scanName || undefined,
        policy_version_id: selectedPolicyVersionId,
        asset_group_id: scanTargetType === 'group' ? selectedGroupId : undefined,
        asset_ids: scanTargetType === 'assets' ? selectedAssetIds : undefined,
      });
      showSuccess('Scan Launched', `Scan job batch ${launched.id} is now running.`);
      setIsLaunchOpen(false);
      setScanName('');
      fetchData();
    } catch (err) {
      showError('Failed to launch scan', err);
    }
  };

  const handleCreateSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.createScanSchedule({
        policy_version_id: schedulePolicyId,
        cron_expression: cronExpression,
      });
      showSuccess('Schedule Created', `Automated cadence configured.`);
      setIsScheduleOpen(false);
      fetchData();
    } catch (err) {
      showError('Failed to create schedule', err);
    }
  };

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-4 pb-4 border-b border-line">
        <div>
          <h2 className="text-xl font-medium tracking-tight text-fg">
            Configuration Scans & Audit Batches
          </h2>
          <p className="text-xs text-muted mt-1">
            Execute automated checks against infrastructure credentials and collect findings.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={fetchData}
            className="px-3 py-1.5 rounded-[4px] border border-line-strong bg-transparent hover:bg-raised text-fg text-xs font-medium flex items-center gap-1.5"
            title="Refresh scans"
          >
            <RotateCw className="w-3.5 h-3.5 text-muted" />
            <span>Refresh</span>
          </button>

          {hasPermission('scan.run') && (
            <button
              onClick={() => setIsLaunchOpen(true)}
              className="px-3.5 py-1.5 rounded-[4px] bg-accent hover:bg-accent-hover text-on-accent font-medium text-xs transition flex items-center gap-1.5"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              Launch Scan
            </button>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-line gap-4 text-xs font-medium font-mono">
        <button
          onClick={() => setActiveTab('scans')}
          className={`pb-2 px-1 border-b-2 transition flex items-center gap-2 ${
            activeTab === 'scans'
              ? 'border-accent text-fg'
              : 'border-transparent text-muted hover:text-fg'
          }`}
        >
          <Radar className="w-4 h-4" />
          Scan Batches ({scans.length})
        </button>
        <button
          onClick={() => setActiveTab('schedules')}
          className={`pb-2 px-1 border-b-2 transition flex items-center gap-2 ${
            activeTab === 'schedules'
              ? 'border-accent text-fg'
              : 'border-transparent text-muted hover:text-fg'
          }`}
        >
          <Calendar className="w-4 h-4" />
          Recurring Schedules ({schedules.length})
        </button>
      </div>

      {activeTab === 'scans' ? (
        /* Scans Table */
        <div className="rounded-[4px] bg-surface border border-line overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-raised text-muted uppercase tracking-[0.08em] font-mono text-[11px] font-medium border-b border-line">
                <tr>
                  <th className="px-4 py-2.5">Scan Batch & Benchmark</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5 text-center">Jobs (Targets)</th>
                  <th className="px-4 py-2.5 text-center">Checks (Pass / Fail)</th>
                  <th className="px-4 py-2.5">Execution Time</th>
                  <th className="px-4 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {loading ? (
                  <tr>
                    <td colSpan={6} className="py-12 text-center text-muted font-mono">
                      <RotateCw className="w-4 h-4 animate-spin mx-auto mb-2 text-accent" />
                      Loading scan runs...
                    </td>
                  </tr>
                ) : scans.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-12 text-center text-muted font-mono">
                      No scan batches recorded.
                    </td>
                  </tr>
                ) : (
                  scans.map((scan) => (
                    <tr
                      key={scan.id}
                      onClick={() => handleSelectScan(scan)}
                      className="hover:bg-raised transition cursor-pointer"
                    >
                      <td className="px-4 py-2.5">
                        <div className="font-medium text-fg flex items-center gap-1.5">
                          <Radar className="w-3.5 h-3.5 text-accent" />
                          <span>{scan.name || scan.id}</span>
                        </div>
                        <div className="text-[11px] text-muted font-mono mt-0.5">
                          {scan.policy_name || scan.policy_version_id}
                        </div>
                      </td>
                      <td className="px-4 py-2.5 whitespace-nowrap">
                        <StatusBadge status={scan.status} />
                      </td>
                      <td className="px-4 py-2.5 text-center whitespace-nowrap font-mono tabular-nums text-fg">
                        {scan.completed_jobs} / {scan.total_jobs}
                      </td>
                      <td className="px-4 py-2.5 text-center whitespace-nowrap font-mono tabular-nums">
                        <span className="text-ok font-medium">{scan.passed_checks}</span> /{' '}
                        <span className="text-critical font-medium">{scan.failed_checks}</span>
                      </td>
                      <td className="px-4 py-2.5 whitespace-nowrap text-muted font-mono">
                        {scan.started_at
                          ? new Date(scan.started_at).toLocaleTimeString()
                          : 'Pending'}
                      </td>
                      <td className="px-4 py-2.5 text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-2">
                          {hasPermission('scan.cancel') && scan.status === 'running' && (
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                handleCancelScan(scan.id);
                              }}
                              className="px-2 py-1 rounded-[4px] border border-critical text-critical hover:bg-critical-bg text-xs font-mono flex items-center gap-1"
                            >
                              <StopCircle className="w-3.5 h-3.5" /> Cancel
                            </button>
                          )}
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              handleSelectScan(scan);
                            }}
                            className="px-2.5 py-1 rounded-[4px] border border-line-strong bg-transparent hover:bg-pressed text-fg text-xs font-mono transition"
                          >
                            View Results
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        /* Schedules Tab */
        <div className="space-y-4">
          <div className="flex justify-between items-center">
            <p className="text-xs text-muted">
              Configured automated scan schedules trigger recurring policy audits across targets.
            </p>
            {hasPermission('scan.run') && (
              <button
                onClick={() => setIsScheduleOpen(true)}
                className="px-3.5 py-1.5 rounded-[4px] bg-accent hover:bg-accent-hover text-on-accent font-medium text-xs flex items-center gap-1.5"
              >
                <Calendar className="w-3.5 h-3.5" />
                Add Schedule
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {schedules.map((sch) => (
              <div
                key={sch.id}
                className="p-5 rounded-[4px] bg-surface border border-line flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="font-mono text-xs font-medium text-accent">
                      {sch.cron_expression}
                    </span>
                    <span
                      className={`text-[10px] px-2 py-0.5 rounded-[2px] font-mono ${
                        sch.enabled
                          ? 'bg-ok-bg text-ok border border-ok'
                          : 'bg-raised text-muted border border-line'
                      }`}
                    >
                      {sch.enabled ? 'ACTIVE' : 'PAUSED'}
                    </span>
                  </div>
                  <h4 className="text-sm font-medium text-fg">
                    {sch.policy_name || sch.policy_version_id}
                  </h4>
                </div>

                <div className="mt-4 pt-3 border-t border-line text-xs font-mono flex items-center justify-between text-muted">
                  <span>Last: {sch.last_run_at ? new Date(sch.last_run_at).toLocaleDateString() : 'Never'}</span>
                  <span>Next: {sch.next_run_at ? new Date(sch.next_run_at).toLocaleDateString() : 'Pending'}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Scan Results Drawer */}
      <Drawer
        isOpen={!!selectedScan}
        onClose={() => setSelectedScan(null)}
        title={selectedScan?.name || 'Scan Results'}
        subtitle={`ID: ${selectedScan?.id} | Policy: ${selectedScan?.policy_name}`}
        width="2xl"
      >
        {selectedScan && (
          <div className="space-y-5 text-xs">
            {/* Status Summary Banner */}
            <div className="grid grid-cols-3 gap-3 p-4 rounded-[4px] bg-surface border border-line text-center">
              <div>
                <span className="text-muted block text-[11px] font-mono">Status</span>
                <StatusBadge status={selectedScan.status} className="mt-1" />
              </div>
              <div>
                <span className="text-muted block text-[11px] font-mono">Passed Controls</span>
                <span className="font-mono font-medium text-ok text-sm">
                  {selectedScan.passed_checks}
                </span>
              </div>
              <div>
                <span className="text-muted block text-[11px] font-mono">Failed Discrepancies</span>
                <span className="font-mono font-medium text-critical text-sm">
                  {selectedScan.failed_checks}
                </span>
              </div>
            </div>

            {/* Target Jobs List */}
            <div>
              <h4 className="font-medium text-fg mb-2">
                Target Audit Jobs ({scanJobs.length})
              </h4>
              <div className="space-y-1.5">
                {loadingJobs ? (
                  <p className="text-muted font-mono text-center p-4">Loading target jobs...</p>
                ) : scanJobs.length === 0 ? (
                  <p className="text-muted text-center p-4">No individual jobs registered.</p>
                ) : (
                  scanJobs.map((job) => (
                    <div
                      key={job.id}
                      onClick={() => handleSelectJob(job)}
                      className={`p-3 rounded-[4px] border transition cursor-pointer flex items-center justify-between ${
                        selectedJob?.id === job.id
                          ? 'border-accent bg-raised'
                          : 'border-line bg-surface hover:bg-raised'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <Server className="w-4 h-4 text-accent" />
                        <div>
                          <span className="font-medium text-fg">
                            {job.asset_name || job.asset_id}
                          </span>
                          <div className="text-[11px] text-muted font-mono">
                            {job.status} {job.findings_count ? `• ${job.findings_count} findings` : ''}
                          </div>
                        </div>
                      </div>
                      <ChevronRight className="w-4 h-4 text-muted" />
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Job Execution Output */}
            {selectedJob && (
              <div className="pt-3 border-t border-line">
                <h4 className="font-medium text-fg mb-2">
                  Control Check Results on {selectedJob.asset_name || selectedJob.asset_id}
                </h4>
                <div className="space-y-2">
                  {jobResults.length === 0 ? (
                    <div className="p-3 bg-surface border border-line rounded-[4px] text-muted text-center">
                      All evaluated rules passed cleanly on this target.
                    </div>
                  ) : (
                    jobResults.map((res) => (
                      <div
                        key={res.id}
                        className="p-3 rounded-[4px] border border-line bg-surface space-y-1"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-mono font-medium text-accent">
                            {res.control_code}
                          </span>
                          <StatusBadge status={res.status} />
                        </div>
                        <p className="font-medium text-fg">
                          {res.control_title}
                        </p>
                        {res.output && (
                          <pre className="p-2 rounded-[2px] bg-raised text-fg font-mono text-[11px] overflow-x-auto whitespace-pre-wrap border border-line">
                            {res.output}
                          </pre>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </Drawer>

      {/* Launch Scan Modal */}
      <Modal
        isOpen={isLaunchOpen}
        onClose={() => setIsLaunchOpen(false)}
        title="Launch Configuration Audit Scan"
        description="Select policy version and targets to execute real-time posture checks."
      >
        <form onSubmit={handleLaunchScan} className="space-y-3.5 text-xs">
          <div>
            <label className="block font-medium text-fg mb-1">
              Scan Batch Label (Optional)
            </label>
            <input
              type="text"
              placeholder="e.g. Ad-Hoc Pre-Audit Kubernetes Sweep"
              value={scanName}
              onChange={(e) => setScanName(e.target.value)}
              className="w-full px-3 py-1.5 rounded-[4px] border border-line-strong bg-raised text-fg focus:outline-none focus:border-accent"
            />
          </div>

          <div>
            <label className="block font-medium text-fg mb-1">
              Select Policy Baseline
            </label>
            <select
              value={selectedPolicyVersionId}
              onChange={(e) => setSelectedPolicyVersionId(e.target.value)}
              className="w-full px-3 py-1.5 rounded-[4px] border border-line-strong bg-raised text-fg focus:outline-none focus:border-accent font-mono"
            >
              {policies.map((p) => (
                <option key={p.id} value={p.active_version_id || p.id}>
                  {p.name} ({p.active_version || 'Active'})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block font-medium text-fg mb-1">
              Audit Target Scope
            </label>
            <div className="flex gap-4 mb-2">
              <label className="flex items-center gap-1.5 cursor-pointer font-medium text-fg">
                <input
                  type="radio"
                  name="targetType"
                  checked={scanTargetType === 'group'}
                  onChange={() => setScanTargetType('group')}
                  className="text-accent"
                />
                Asset Group
              </label>
              <label className="flex items-center gap-1.5 cursor-pointer font-medium text-fg">
                <input
                  type="radio"
                  name="targetType"
                  checked={scanTargetType === 'assets'}
                  onChange={() => setScanTargetType('assets')}
                  className="text-accent"
                />
                Individual Assets
              </label>
            </div>

            {scanTargetType === 'group' ? (
              <select
                value={selectedGroupId}
                onChange={(e) => setSelectedGroupId(e.target.value)}
                className="w-full px-3 py-1.5 rounded-[4px] border border-line-strong bg-raised text-fg focus:outline-none focus:border-accent font-mono"
              >
                {groups.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name} ({g.asset_count || g.asset_ids?.length || 0} assets)
                  </option>
                ))}
              </select>
            ) : (
              <div className="max-h-32 overflow-y-auto border border-line rounded-[4px] p-2 space-y-1 bg-surface">
                {assets.map((a) => (
                  <label key={a.id} className="flex items-center gap-2 text-xs cursor-pointer hover:bg-raised p-1 rounded-[2px]">
                    <input
                      type="checkbox"
                      checked={selectedAssetIds.includes(a.id)}
                      onChange={(e) => {
                        if (e.target.checked) {
                          setSelectedAssetIds([...selectedAssetIds, a.id]);
                        } else {
                          setSelectedAssetIds(selectedAssetIds.filter((id) => id !== a.id));
                        }
                      }}
                      className="rounded-[2px] text-accent focus:ring-0"
                    />
                    <span className="text-fg">{a.name}</span>
                  </label>
                ))}
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-line">
            <button
              type="button"
              onClick={() => setIsLaunchOpen(false)}
              className="px-3 py-1.5 rounded-[4px] text-muted hover:text-fg"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-1.5 rounded-[4px] bg-accent hover:bg-accent-hover text-on-accent font-medium flex items-center gap-1.5"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              Start Audit Now
            </button>
          </div>
        </form>
      </Modal>

      {/* Schedule Modal */}
      <Modal
        isOpen={isScheduleOpen}
        onClose={() => setIsScheduleOpen(false)}
        title="Configure Automated Scan Schedule"
        description="Set recurring cron evaluation cadence."
      >
        <form onSubmit={handleCreateSchedule} className="space-y-3.5 text-xs">
          <div>
            <label className="block font-medium text-fg mb-1">
              Policy Version
            </label>
            <select
              value={schedulePolicyId}
              onChange={(e) => setSchedulePolicyId(e.target.value)}
              className="w-full px-3 py-1.5 rounded-[4px] border border-line-strong bg-raised text-fg font-mono focus:outline-none focus:border-accent"
            >
              {policies.map((p) => (
                <option key={p.id} value={p.active_version_id || p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block font-medium text-fg mb-1">
              Cron Expression (5-part standard)
            </label>
            <input
              type="text"
              required
              placeholder="0 2 * * 0"
              value={cronExpression}
              onChange={(e) => setCronExpression(e.target.value)}
              className="w-full px-3 py-1.5 rounded-[4px] border border-line-strong bg-raised text-fg font-mono focus:outline-none focus:border-accent"
            />
            <p className="text-[11px] text-muted mt-1 font-mono">
              e.g. <code className="text-fg">0 2 * * 0</code> (Weekly Sunday 2am), <code className="text-fg">30 4 * * *</code> (Daily 4:30am)
            </p>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-line">
            <button
              type="button"
              onClick={() => setIsScheduleOpen(false)}
              className="px-3 py-1.5 rounded-[4px] text-muted hover:text-fg"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-1.5 rounded-[4px] bg-accent hover:bg-accent-hover text-on-accent font-medium"
            >
              Save Schedule
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
