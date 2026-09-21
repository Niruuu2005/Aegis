/**
 * AEGIS Findings Page
 * Non-compliant configuration discrepancies, triage, remediation, and exception workflows
 * Rethemed with Swiss editorial / Linear tokens.
 */

import React, { useState, useEffect } from 'react';
import {
  Search,
  CheckCircle2,
  FileCheck2,
  RotateCw,
  Wrench,
  Server,
  Zap,
  Play,
  Terminal,
  Code2,
  FileText
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import * as api from '../../services/api';
import { Finding, FindingStatus, RemediationArtifacts, RemediationResult } from '../../types';
import { SeverityBadge, StatusBadge } from '../common/Badge';
import { Drawer } from '../common/Drawer';
import { Modal } from '../common/Modal';
import { Pagination } from '../common/Pagination';

export const FindingsPage: React.FC = () => {
  const { hasPermission } = useAuth();
  const { showSuccess, showError } = useToast();

  const [findings, setFindings] = useState<Finding[]>([]);
  const [loading, setLoading] = useState(true);
  const [pagination, setPagination] = useState({ page: 1, limit: 10, total: 0 });

  // Filters
  const [search, setSearch] = useState('');
  const [filterSeverity, setFilterSeverity] = useState('');
  const [filterStatus, setFilterStatus] = useState('');

  // Selected finding & drawer
  const [selectedFinding, setSelectedFinding] = useState<Finding | null>(null);
  const [remediating, setRemediating] = useState(false);

  // Auto-Remediation Modal State
  const [isRemediateModalOpen, setIsRemediateModalOpen] = useState(false);
  const [remediationArtifacts, setRemediationArtifacts] = useState<RemediationArtifacts | null>(null);
  const [remediationResult, setRemediationResult] = useState<RemediationResult | null>(null);
  const [isExecutingRemediation, setIsExecutingRemediation] = useState(false);
  const [activePlaybookTab, setActivePlaybookTab] = useState<'ansible' | 'script' | 'terminal'>('ansible');

  // Exception Request Modal
  const [isExceptionModalOpen, setIsExceptionModalOpen] = useState(false);
  const [exceptionReason, setExceptionReason] = useState('');
  const [compensatingControls, setCompensatingControls] = useState('');
  const [exceptionExpiresAt, setExceptionExpiresAt] = useState('');

  const fetchFindings = async () => {
    setLoading(true);
    try {
      const res = await api.getFindings({
        severity: filterSeverity || undefined,
        status: filterStatus || undefined,
        page: pagination.page,
        limit: pagination.limit,
      });
      setFindings(res.findings || []);
      setPagination(res.pagination || { page: 1, limit: 10, total: res.findings.length });
    } catch (err: any) {
      showError('Failed to load findings', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchFindings();
  }, [filterSeverity, filterStatus, pagination.page]);

  const handleUpdateStatus = async (status: FindingStatus, notes?: string) => {
    if (!selectedFinding) return;
    setRemediating(true);
    try {
      const updated = await api.patchFinding(selectedFinding.id, {
        status,
        manual_close: status === 'closed',
        remediation_notes: notes,
      });
      showSuccess('Finding Updated', `Status changed to ${status}`);
      setSelectedFinding(updated);
      fetchFindings();
    } catch (err) {
      showError('Failed to update status', err);
    } finally {
      setRemediating(false);
    }
  };

  const handleCreateException = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFinding) return;
    try {
      await api.createException({
        finding_id: selectedFinding.id,
        reason: exceptionReason,
        risk_assessment: compensatingControls,
        valid_until: exceptionExpiresAt
          ? new Date(exceptionExpiresAt).toISOString()
          : new Date(Date.now() + 90 * 86400000).toISOString(),
      });
      showSuccess(
        'Exception Requested',
        'Submitted to Risk Approver for formal review.'
      );
      setIsExceptionModalOpen(false);
      setExceptionReason('');
      setCompensatingControls('');
      setExceptionExpiresAt('');
      setSelectedFinding({
        ...selectedFinding,
        status: 'exception',
      });
      fetchFindings();
    } catch (err) {
      showError('Failed to submit exception', err);
    }
  };

  const filteredList = findings.filter((f) => {
    if (!search) return true;
    const q = search.toLowerCase();
    return (
      f.title.toLowerCase().includes(q) ||
      f.control_code?.toLowerCase().includes(q) ||
      f.asset_name?.toLowerCase().includes(q)
    );
  });

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-4 pb-4 border-b border-line">
        <div>
          <h2 className="text-xl font-medium tracking-tight text-fg">
            Security Findings & Non-Compliance Items
          </h2>
          <p className="text-xs text-muted mt-1">
            Triage configuration drift, verify remediation SLA timers, or submit temporary risk exception waivers.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={fetchFindings}
            className="px-3 py-1.5 rounded-[4px] border border-line-strong bg-transparent hover:bg-raised text-fg text-xs font-medium flex items-center gap-1.5"
            title="Refresh findings"
          >
            <RotateCw className="w-3.5 h-3.5 text-muted" />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="p-3 bg-surface rounded-[4px] border border-line flex flex-wrap items-center gap-2 text-xs">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-3.5 h-3.5 text-muted absolute left-3 top-2.5" />
          <input
            type="text"
            placeholder="Search findings by control, asset, or title..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-3 py-1.5 rounded-[4px] border border-line-strong bg-raised text-fg font-mono text-xs focus:outline-none focus:border-accent"
          />
        </div>

        <select
          value={filterSeverity}
          onChange={(e) => setFilterSeverity(e.target.value)}
          className="px-2.5 py-1.5 rounded-[4px] border border-line-strong bg-raised text-fg font-mono text-xs capitalize cursor-pointer focus:outline-none"
        >
          <option value="">All Severities</option>
          <option value="critical">Critical</option>
          <option value="high">High</option>
          <option value="medium">Medium</option>
          <option value="low">Low</option>
        </select>

        <select
          value={filterStatus}
          onChange={(e) => setFilterStatus(e.target.value)}
          className="px-2.5 py-1.5 rounded-[4px] border border-line-strong bg-raised text-fg font-mono text-xs capitalize cursor-pointer focus:outline-none"
        >
          <option value="">All Statuses</option>
          <option value="open">Open</option>
          <option value="remediated">Remediated</option>
          <option value="exception_granted">Exception Granted</option>
          <option value="suppressed">Suppressed</option>
        </select>
      </div>

      {/* Findings Table */}
      <div className="rounded-[4px] bg-surface border border-line overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-raised text-muted uppercase tracking-[0.08em] font-mono text-[11px] font-medium border-b border-line">
              <tr>
                <th className="px-4 py-2.5">Control & Finding</th>
                <th className="px-4 py-2.5">Asset Target</th>
                <th className="px-4 py-2.5">Severity</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5">Detected</th>
                <th className="px-4 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-muted font-mono">
                    <RotateCw className="w-4 h-4 animate-spin mx-auto mb-2 text-accent" />
                    Querying findings...
                  </td>
                </tr>
              ) : filteredList.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-muted font-mono">
                    No open findings matching criteria. All systems compliant.
                  </td>
                </tr>
              ) : (
                filteredList.map((f) => (
                  <tr
                    key={f.id}
                    onClick={() => setSelectedFinding(f)}
                    className="hover:bg-raised transition cursor-pointer"
                  >
                    <td className="px-4 py-2.5 max-w-md">
                      <div className="flex items-center gap-1.5 mb-0.5">
                        <span className="font-mono font-medium text-accent text-xs">
                          {f.control_code}
                        </span>
                      </div>
                      <div className="font-medium text-fg line-clamp-1">
                        {f.title}
                      </div>
                    </td>
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      <div className="flex items-center gap-1.5 font-medium text-fg">
                        <Server className="w-3.5 h-3.5 text-muted" />
                        <span>{f.asset_name || f.asset_id}</span>
                      </div>
                    </td>
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      <SeverityBadge severity={f.severity} />
                    </td>
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      <StatusBadge status={f.status} />
                    </td>
                    <td className="px-4 py-2.5 whitespace-nowrap text-muted font-mono">
                      {f.first_detected_at
                        ? new Date(f.first_detected_at).toLocaleDateString()
                        : 'Recent'}
                    </td>
                    <td className="px-4 py-2.5 text-right whitespace-nowrap">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedFinding(f);
                        }}
                        className="px-2.5 py-1 rounded-[4px] border border-line-strong bg-transparent hover:bg-pressed text-fg text-xs font-mono transition"
                      >
                        Inspect
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <Pagination
          pagination={pagination}
          currentPage={pagination.page}
          onPageChange={(p) => setPagination((prev) => ({ ...prev, page: p }))}
        />
      </div>

      {/* Finding Detail Drawer */}
      <Drawer
        isOpen={!!selectedFinding}
        onClose={() => setSelectedFinding(null)}
        title={selectedFinding?.title || 'Finding Details'}
        subtitle={`Control: ${selectedFinding?.control_code} | Target: ${selectedFinding?.asset_name}`}
        width="2xl"
        actions={
          <div className="flex items-center gap-2">
            {selectedFinding?.status === 'open' && (
              <button
                onClick={async () => {
                  try {
                    const artifacts = await api.getRemediationScript(selectedFinding.id);
                    setRemediationArtifacts(artifacts);
                    setRemediationResult(null);
                    setActivePlaybookTab('ansible');
                    setIsRemediateModalOpen(true);
                  } catch (err: any) {
                    showError('Failed to generate remediation playbook', err);
                  }
                }}
                className="px-2.5 py-1 rounded-[4px] bg-accent text-accent-fg hover:bg-accent/90 text-xs font-medium flex items-center gap-1.5 shadow-sm"
              >
                <Zap className="w-3.5 h-3.5" /> Auto-Remediate
              </button>
            )}

            {hasPermission('exception.request') && selectedFinding?.status === 'open' && (
              <button
                onClick={() => setIsExceptionModalOpen(true)}
                className="px-2.5 py-1 rounded-[4px] border border-warning text-warning hover:bg-warning-bg text-xs font-medium flex items-center gap-1"
              >
                <FileCheck2 className="w-3.5 h-3.5" /> Request Exception
              </button>
            )}

            {hasPermission('finding.remediate') && selectedFinding?.status === 'open' && (
              <button
                onClick={() => handleUpdateStatus('closed', 'Remediated by operator')}
                disabled={remediating}
                className="px-2.5 py-1 rounded-[4px] bg-ok-bg text-ok border border-ok text-xs font-medium flex items-center gap-1"
              >
                <CheckCircle2 className="w-3.5 h-3.5" /> Mark Remediated
              </button>
            )}
          </div>
        }
      >
        {selectedFinding && (
          <div className="space-y-5 text-xs">
            {/* Status Grid */}
            <div className="grid grid-cols-2 gap-3 p-4 rounded-[4px] bg-surface border border-line">
              <div>
                <span className="text-muted block text-[11px] font-mono">Severity Rating</span>
                <SeverityBadge severity={selectedFinding.severity} />
              </div>
              <div>
                <span className="text-muted block text-[11px] font-mono">Current Status</span>
                <StatusBadge status={selectedFinding.status} />
              </div>
              <div>
                <span className="text-muted block text-[11px] font-mono">Target System</span>
                <span className="font-medium text-fg">
                  {selectedFinding.asset_name}
                </span>
              </div>
              <div>
                <span className="text-muted block text-[11px] font-mono">First Detected</span>
                <span className="text-fg font-mono">
                  {new Date(selectedFinding.first_detected_at).toLocaleString()}
                </span>
              </div>
            </div>

            {/* Configuration Discrepancy Diff */}
            <div>
              <h4 className="font-medium text-fg mb-2">
                Discrepancy Evaluation
              </h4>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="p-3 rounded-[4px] border border-critical bg-critical-bg">
                  <span className="text-[10px] uppercase font-mono font-medium text-critical tracking-wider block mb-1">
                    Observed Live Configuration
                  </span>
                  <pre className="font-mono text-xs text-critical whitespace-pre-wrap">
                    {selectedFinding.observed_value || 'Value failed compliance threshold'}
                  </pre>
                </div>
                <div className="p-3 rounded-[4px] border border-ok bg-ok-bg">
                  <span className="text-[10px] uppercase font-mono font-medium text-ok tracking-wider block mb-1">
                    Expected Policy Baseline State
                  </span>
                  <pre className="font-mono text-xs text-ok whitespace-pre-wrap">
                    {selectedFinding.expected_value || 'Compliant with benchmark configuration'}
                  </pre>
                </div>
              </div>
            </div>

            {/* Remediation Steps */}
            <div>
              <h4 className="font-medium text-fg mb-1 flex items-center gap-1.5">
                <Wrench className="w-3.5 h-3.5 text-accent" />
                Remediation Guidance
              </h4>
              <div className="p-4 rounded-[4px] bg-surface text-fg font-mono text-xs border border-line space-y-2">
                <p className="text-muted font-sans text-xs leading-relaxed">
                  {selectedFinding.remediation_guidance ||
                    'Review target configuration file, apply secure parameters, and restart the service.'}
                </p>
                <div className="pt-2 border-t border-line text-[11px] text-muted">
                  Run ad-hoc scan once changes are applied to automatically close this finding.
                </div>
              </div>
            </div>

            {/* Suppress action if permitted */}
            {hasPermission('finding.suppress') && selectedFinding.status === 'open' && (
              <div className="pt-3 border-t border-line flex justify-between items-center">
                <div>
                  <p className="font-medium text-fg">
                    False Positive / Noise Suppression
                  </p>
                  <p className="text-[11px] text-muted">
                    Mark finding as suppressed if verified inapplicable.
                  </p>
                </div>
                <button
                  onClick={() => handleUpdateStatus('closed', 'Suppressed as verified false positive')}
                  className="px-3 py-1.5 rounded-[4px] border border-line-strong bg-transparent hover:bg-raised text-fg text-xs font-medium"
                >
                  Suppress Finding
                </button>
              </div>
            )}
          </div>
        )}
      </Drawer>

      {/* Exception Request Modal */}
      <Modal
        isOpen={isExceptionModalOpen}
        onClose={() => setIsExceptionModalOpen(false)}
        title="Request Risk & Compliance Exception"
        description="Submit a formal business justification and compensating controls for executive risk approval."
      >
        <form onSubmit={handleCreateException} className="space-y-3.5 text-xs">
          <div>
            <label className="block font-medium text-fg mb-1">
              Business Justification & Need for Non-Compliance
            </label>
            <textarea
              rows={3}
              required
              placeholder="e.g. Legacy client application requires TLS 1.0 until Q4 migration is completed..."
              value={exceptionReason}
              onChange={(e) => setExceptionReason(e.target.value)}
              className="w-full px-3 py-1.5 rounded-[4px] border border-line-strong bg-raised text-fg focus:outline-none focus:border-accent"
            />
          </div>

          <div>
            <label className="block font-medium text-fg mb-1">
              Compensating Controls (Mitigations)
            </label>
            <textarea
              rows={2}
              required
              placeholder="e.g. Endpoint is restricted to internal VPC via strict security group IP whitelisting..."
              value={compensatingControls}
              onChange={(e) => setCompensatingControls(e.target.value)}
              className="w-full px-3 py-1.5 rounded-[4px] border border-line-strong bg-raised text-fg focus:outline-none focus:border-accent"
            />
          </div>

          <div>
            <label className="block font-medium text-fg mb-1">
              Requested Expiration Date (Temporary Waiver)
            </label>
            <input
              type="date"
              required
              value={exceptionExpiresAt}
              onChange={(e) => setExceptionExpiresAt(e.target.value)}
              className="w-full px-3 py-1.5 rounded-[4px] border border-line-strong bg-raised text-fg font-mono focus:outline-none focus:border-accent"
            />
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-line">
            <button
              type="button"
              onClick={() => setIsExceptionModalOpen(false)}
              className="px-3 py-1.5 rounded-[4px] text-muted hover:text-fg"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-1.5 rounded-[4px] bg-accent hover:bg-accent-hover text-on-accent font-medium"
            >
              Submit for Approval
            </button>
          </div>
        </form>
      </Modal>

      {/* ARCON Auto-Remediation Playbook Modal */}
      <Modal
        isOpen={isRemediateModalOpen}
        onClose={() => setIsRemediateModalOpen(false)}
        title="ARCON SCM Automated Remediation Playbook"
        description={`Hardening target endpoint ${selectedFinding?.asset_name || ''} to match baseline policy`}
      >
        <div className="space-y-4 text-xs">
          {/* Tabs */}
          <div className="flex items-center gap-2 border-b border-line pb-2">
            <button
              onClick={() => setActivePlaybookTab('ansible')}
              className={`px-3 py-1.5 rounded-md font-medium flex items-center gap-1.5 transition-colors ${
                activePlaybookTab === 'ansible'
                  ? 'bg-accent text-accent-fg'
                  : 'text-muted hover:text-fg hover:bg-raised'
              }`}
            >
              <FileText className="w-3.5 h-3.5" /> Ansible Playbook
            </button>
            <button
              onClick={() => setActivePlaybookTab('script')}
              className={`px-3 py-1.5 rounded-md font-medium flex items-center gap-1.5 transition-colors ${
                activePlaybookTab === 'script'
                  ? 'bg-accent text-accent-fg'
                  : 'text-muted hover:text-fg hover:bg-raised'
              }`}
            >
              <Code2 className="w-3.5 h-3.5" /> Shell Script
            </button>
            {remediationResult && (
              <button
                onClick={() => setActivePlaybookTab('terminal')}
                className={`px-3 py-1.5 rounded-md font-medium flex items-center gap-1.5 transition-colors ${
                  activePlaybookTab === 'terminal'
                    ? 'bg-accent text-accent-fg'
                    : 'text-muted hover:text-fg hover:bg-raised'
                }`}
              >
                <Terminal className="w-3.5 h-3.5" /> Execution Log
              </button>
            )}
          </div>

          {/* Content */}
          {activePlaybookTab === 'ansible' && (
            <div className="p-3 bg-raised rounded-md border border-line">
              <span className="text-[10px] text-muted uppercase font-mono block mb-1">
                Automated Hardening Task
              </span>
              <pre className="font-mono text-[11px] text-fg overflow-x-auto whitespace-pre-wrap max-h-56">
                {remediationArtifacts?.ansible_playbook || '# Generating playbook...'}
              </pre>
            </div>
          )}

          {activePlaybookTab === 'script' && (
            <div className="p-3 bg-raised rounded-md border border-line">
              <span className="text-[10px] text-muted uppercase font-mono block mb-1">
                Target CLI Script ({remediationArtifacts?.technology_type || 'shell'})
              </span>
              <pre className="font-mono text-[11px] text-accent overflow-x-auto whitespace-pre-wrap max-h-56">
                {remediationArtifacts?.bash_script || remediationArtifacts?.powershell_script || remediationArtifacts?.remediation_command}
              </pre>
            </div>
          )}

          {activePlaybookTab === 'terminal' && remediationResult && (
            <div className="p-3 bg-black rounded-md border border-line font-mono text-[11px] text-emerald-400 space-y-2">
              <div className="flex items-center justify-between border-b border-line/40 pb-1 text-[10px] text-muted">
                <span>Agent Execution Terminal</span>
                <span>{remediationResult.duration_ms}ms</span>
              </div>
              <pre className="overflow-x-auto whitespace-pre-wrap max-h-56">
                {remediationResult.execution_log}
              </pre>
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex items-center justify-end gap-2 pt-3 border-t border-line">
            <button
              type="button"
              onClick={() => setIsRemediateModalOpen(false)}
              className="px-3 py-1.5 rounded-[4px] border border-line-strong text-muted hover:text-fg text-xs font-medium"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={isExecutingRemediation}
              onClick={async () => {
                if (!selectedFinding) return;
                setIsExecutingRemediation(true);
                try {
                  const res = await api.remediateFinding(selectedFinding.id, true);
                  setRemediationResult(res);
                  setActivePlaybookTab('terminal');
                  showSuccess('Dry-run completed successfully without modifying target');
                } catch (err: any) {
                  showError('Dry-run failed', err);
                } finally {
                  setIsExecutingRemediation(false);
                }
              }}
              className="px-3 py-1.5 rounded-[4px] border border-line-strong bg-raised hover:bg-surface text-fg text-xs font-medium flex items-center gap-1.5"
            >
              <Play className="w-3.5 h-3.5 text-muted" />
              <span>Dry Run</span>
            </button>
            <button
              type="button"
              disabled={isExecutingRemediation}
              onClick={async () => {
                if (!selectedFinding) return;
                setIsExecutingRemediation(true);
                try {
                  const res = await api.remediateFinding(selectedFinding.id, false);
                  setRemediationResult(res);
                  setActivePlaybookTab('terminal');
                  showSuccess('Playbook applied. Finding moved to pending validation.');
                  fetchFindings();
                } catch (err: any) {
                  showError('Auto-remediation failed', err);
                } finally {
                  setIsExecutingRemediation(false);
                }
              }}
              className="px-3.5 py-1.5 rounded-[4px] bg-accent hover:bg-accent/90 text-accent-fg text-xs font-medium flex items-center gap-1.5 shadow-sm disabled:opacity-50"
            >
              <Zap className="w-3.5 h-3.5" />
              <span>{isExecutingRemediation ? 'Executing...' : 'Apply Fix Now'}</span>
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
