/**
 * AEGIS Policies & Baselines Page
 * Policy versioning, control management, and publication workflows
 * Rethemed with Swiss editorial / Linear tokens.
 */

import React, { useState, useEffect } from 'react';
import {
  ShieldCheck,
  Plus,
  Search,
  RotateCw,
  GitBranch,
  Trash2,
  Send,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import * as api from '../../services/api';
import { Policy, PolicyVersion, Control, Severity } from '../../types';
import { SeverityBadge, StatusBadge, TechBadge } from '../common/Badge';
import { Modal } from '../common/Modal';
import { Drawer } from '../common/Drawer';

export const PoliciesPage: React.FC = () => {
  const { hasPermission } = useAuth();
  const { showSuccess, showError } = useToast();

  const [policies, setPolicies] = useState<Policy[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filterTech, setFilterTech] = useState('');
  const [filterStatus, setFilterStatus] = useState('');

  // Selected policy & drill-down state
  const [selectedPolicy, setSelectedPolicy] = useState<Policy | null>(null);
  const [activeVersion, setActiveVersion] = useState<PolicyVersion | null>(null);
  const [controls, setControls] = useState<Control[]>([]);
  const [loadingControls, setLoadingControls] = useState(false);

  // Modals
  const [isCreatePolicyOpen, setIsCreatePolicyOpen] = useState(false);
  const [isNewVersionOpen, setIsNewVersionOpen] = useState(false);
  const [isNewControlOpen, setIsNewControlOpen] = useState(false);

  // New Policy form state
  const [newPolicy, setNewPolicy] = useState({
    name: '',
    description: '',
    technology_type: 'kubernetes',
  });

  // New Version form state
  const [newVersionChangelog, setNewVersionChangelog] = useState('');

  // New Control form state
  const [newControl, setNewControl] = useState({
    code: '',
    title: '',
    description: '',
    severity: 'high' as Severity,
    rationale: '',
    remediation_guidance: '',
    audit_rule: '',
  });

  const fetchPolicies = async () => {
    setLoading(true);
    try {
      const list = await api.getPolicies({
        technology_type: filterTech || undefined,
        status: filterStatus || undefined,
      });
      setPolicies(list || []);
    } catch (err: any) {
      showError('Failed to load policies', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPolicies();
  }, [filterTech, filterStatus]);

  // When a policy is opened in drawer
  const handleOpenPolicy = async (pol: Policy) => {
    setSelectedPolicy(pol);
    setLoadingControls(true);
    try {
      const verId = pol.active_version_id || `ver-${pol.id}-v1.0`;
      const ctrlList = await api.getPolicyVersionControls(verId);
      setControls(ctrlList);
      setActiveVersion({
        id: verId,
        policy_id: pol.id,
        version_number: pol.active_version || 'v1.0.0',
        status: pol.status === 'draft' ? 'draft' : 'published',
        created_at: pol.created_at,
        controls_count: ctrlList.length,
      });
    } catch (e: any) {
      setControls([]);
    } finally {
      setLoadingControls(false);
    }
  };

  const handleCreatePolicy = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const created = await api.createPolicy(newPolicy);
      showSuccess('Policy Created', `Policy "${created.name}" created as draft.`);
      setIsCreatePolicyOpen(false);
      setNewPolicy({ name: '', description: '', technology_type: 'kubernetes' });
      fetchPolicies();
    } catch (err) {
      showError('Failed to create policy', err);
    }
  };

  const handleCreateVersion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPolicy) return;
    try {
      const newVer = await api.createPolicyVersion(selectedPolicy.id, newVersionChangelog);
      showSuccess('Draft Version Created', `Created version ${newVer.version_number}`);
      setIsNewVersionOpen(false);
      setNewVersionChangelog('');
      setActiveVersion(newVer);
      setControls([]);
    } catch (err) {
      showError('Failed to create version', err);
    }
  };

  const handlePublishVersion = async () => {
    if (!activeVersion || !selectedPolicy) return;
    try {
      const published = await api.publishPolicyVersion(activeVersion.id);
      showSuccess('Policy Published', `Version ${published.version_number} is now live.`);
      setActiveVersion({ ...activeVersion, status: 'published' });
      fetchPolicies();
    } catch (err) {
      showError('Failed to publish', err);
    }
  };

  const handleCreateControl = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeVersion) return;
    try {
      const ctrl = await api.createControl(activeVersion.id, newControl);
      showSuccess('Control Added', `Added control ${ctrl.code}`);
      setIsNewControlOpen(false);
      setNewControl({
        code: '',
        title: '',
        description: '',
        severity: 'high',
        rationale: '',
        remediation_guidance: '',
        audit_rule: '',
      });
      const updated = await api.getPolicyVersionControls(activeVersion.id);
      setControls(updated);
    } catch (err) {
      showError('Failed to add control', err);
    }
  };

  const handleDeleteControl = async (controlId: string) => {
    if (!activeVersion) return;
    try {
      await api.deleteControl(controlId);
      showSuccess('Control Removed', 'Control deleted from version draft.');
      const updated = await api.getPolicyVersionControls(activeVersion.id);
      setControls(updated);
    } catch (err) {
      showError('Failed to delete control', err);
    }
  };

  const filtered = policies.filter((p) => {
    if (!search) return true;
    const q = search.toLowerCase();
    return p.name.toLowerCase().includes(q) || p.description.toLowerCase().includes(q);
  });

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-4 pb-4 border-b border-line">
        <div>
          <h2 className="text-xl font-medium tracking-tight text-fg">
            Security Policies & Compliance Baselines
          </h2>
          <p className="text-xs text-muted mt-1">
            Define declarative control expectations, CIS benchmarks, and audit rules for technical architectures.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={fetchPolicies}
            className="px-3 py-1.5 rounded-[4px] border border-line-strong bg-transparent hover:bg-raised text-fg text-xs font-medium flex items-center gap-1.5"
            title="Refresh policies"
          >
            <RotateCw className="w-3.5 h-3.5 text-muted" />
            <span>Refresh</span>
          </button>

          {hasPermission('policy.create') && (
            <button
              onClick={() => setIsCreatePolicyOpen(true)}
              className="px-3.5 py-1.5 rounded-[4px] bg-accent hover:bg-accent-hover text-on-accent font-medium text-xs transition flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              New Policy
            </button>
          )}
        </div>
      </div>

      {/* Filter Bar */}
      <div className="p-3 bg-surface rounded-[4px] border border-line flex flex-wrap items-center gap-2 text-xs">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-3.5 h-3.5 text-muted absolute left-3 top-2.5" />
          <input
            type="text"
            placeholder="Search policies by title or description..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-3 py-1.5 rounded-[4px] border border-line-strong bg-raised text-fg font-mono text-xs focus:outline-none focus:border-accent"
          />
        </div>

        <select
          value={filterTech}
          onChange={(e) => setFilterTech(e.target.value)}
          className="px-2.5 py-1.5 rounded-[4px] border border-line-strong bg-raised text-fg font-mono text-xs cursor-pointer focus:outline-none"
        >
          <option value="">All Technologies</option>
          <option value="kubernetes">Kubernetes</option>
          <option value="postgres_db">PostgreSQL</option>
          <option value="nginx_webserver">NGINX Ingress</option>
          <option value="linux_ubuntu">Ubuntu Linux</option>
        </select>

        <select
          value={filterStatus}
          onChange={(e) => setFilterStatus(e.target.value)}
          className="px-2.5 py-1.5 rounded-[4px] border border-line-strong bg-raised text-fg font-mono text-xs capitalize cursor-pointer focus:outline-none"
        >
          <option value="">All Statuses</option>
          <option value="active">Active / Published</option>
          <option value="draft">Draft</option>
        </select>
      </div>

      {/* Policies Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {loading ? (
          <div className="col-span-full py-12 text-center text-muted font-mono">
            <RotateCw className="w-4 h-4 animate-spin mx-auto mb-2 text-accent" />
            Loading policies...
          </div>
        ) : filtered.length === 0 ? (
          <div className="col-span-full py-12 text-center text-muted font-mono">
            No policies found matching filters.
          </div>
        ) : (
          filtered.map((pol) => (
            <div
              key={pol.id}
              onClick={() => handleOpenPolicy(pol)}
              className="p-5 rounded-[4px] bg-surface border border-line hover:border-line-strong transition cursor-pointer flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between gap-2 mb-2">
                  <div className="flex items-center gap-2">
                    <TechBadge tech={pol.technology_type} />
                    <span className="font-mono text-[11px] text-muted">
                      {pol.active_version || 'v1.0.0'}
                    </span>
                  </div>
                  <StatusBadge status={pol.status} />
                </div>

                <h3 className="text-sm font-medium text-fg flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-accent shrink-0" />
                  {pol.name}
                </h3>
                <p className="text-xs text-muted mt-1.5 line-clamp-2">
                  {pol.description}
                </p>
              </div>

              <div className="mt-4 pt-3 border-t border-line flex items-center justify-between text-xs text-muted">
                <span className="font-mono text-fg">
                  {pol.controls_count || 10} Enforced Controls
                </span>
                <span className="text-fg font-medium font-mono">
                  Drill In & Controls →
                </span>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Policy Drilldown Drawer */}
      <Drawer
        isOpen={!!selectedPolicy}
        onClose={() => setSelectedPolicy(null)}
        title={selectedPolicy?.name || 'Policy Details'}
        subtitle={`Technology: ${selectedPolicy?.technology_type} | Version: ${activeVersion?.version_number}`}
        width="2xl"
        actions={
          <div className="flex items-center gap-2">
            {hasPermission('policy.publish') && activeVersion?.status === 'draft' && (
              <button
                onClick={handlePublishVersion}
                className="px-2.5 py-1 rounded-[4px] bg-ok-bg text-ok border border-ok text-xs font-medium flex items-center gap-1"
              >
                <Send className="w-3.5 h-3.5" /> Publish Version
              </button>
            )}

            {hasPermission('policy.update') && (
              <button
                onClick={() => setIsNewVersionOpen(true)}
                className="px-2.5 py-1 rounded-[4px] border border-line-strong bg-transparent hover:bg-raised text-xs font-medium flex items-center gap-1 text-fg"
              >
                <GitBranch className="w-3.5 h-3.5 text-muted" /> New Version
              </button>
            )}
          </div>
        }
      >
        {selectedPolicy && (
          <div className="space-y-6 text-xs">
            {/* Version Status Pill Banner */}
            <div className="p-3 rounded-[4px] bg-surface border border-line flex items-center justify-between">
              <div>
                <span className="text-muted block text-[11px] font-mono">Active Working Version</span>
                <span className="font-mono font-medium text-sm text-fg">
                  {activeVersion?.version_number}
                </span>
              </div>
              <StatusBadge status={activeVersion?.status || 'published'} />
            </div>

            {/* Controls Section */}
            <div>
              <div className="flex items-center justify-between mb-3">
                <div>
                  <h4 className="font-medium text-fg">
                    Baseline Security Controls ({controls.length})
                  </h4>
                  <p className="text-[11px] text-muted">
                    Individual declarative rules evaluated against target assets
                  </p>
                </div>
                {hasPermission('policy.update') && (
                  <button
                    onClick={() => setIsNewControlOpen(true)}
                    className="px-2.5 py-1 rounded-[4px] bg-accent hover:bg-accent-hover text-on-accent font-medium text-xs flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Control
                  </button>
                )}
              </div>

              {loadingControls ? (
                <div className="p-4 text-center text-muted font-mono">Loading controls...</div>
              ) : controls.length === 0 ? (
                <div className="p-6 rounded-[4px] bg-surface border border-line text-center text-muted">
                  No controls currently defined for this version.
                </div>
              ) : (
                <div className="space-y-3">
                  {controls.map((ctrl) => (
                    <div
                      key={ctrl.id}
                      className="p-4 rounded-[4px] border border-line bg-surface space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2 mb-1">
                            <span className="font-mono font-semibold text-accent text-xs">
                              {ctrl.code}
                            </span>
                            <SeverityBadge severity={ctrl.severity} />
                          </div>
                          <h5 className="font-medium text-fg">
                            {ctrl.title}
                          </h5>
                        </div>

                        {hasPermission('policy.update') && (
                          <button
                            onClick={() => handleDeleteControl(ctrl.id)}
                            className="text-muted hover:text-critical p-1 transition"
                            title="Delete control"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>

                      <p className="text-muted text-[11px] leading-relaxed">
                        {ctrl.description}
                      </p>

                      {ctrl.audit_rule && (
                        <div className="pt-2 border-t border-line">
                          <span className="text-[10px] uppercase tracking-[0.08em] font-mono text-muted block mb-0.5">
                            Audit Rule Command / Query:
                          </span>
                          <code className="block p-2 rounded-[2px] bg-raised text-fg font-mono text-[11px] overflow-x-auto border border-line">
                            {ctrl.audit_rule}
                          </code>
                        </div>
                      )}

                      {ctrl.remediation_guidance && (
                        <div className="text-[11px] text-muted bg-raised p-2 rounded-[2px] border border-line">
                          <span className="font-medium text-fg font-mono">
                            Remediation:{' '}
                          </span>
                          {ctrl.remediation_guidance}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </Drawer>

      {/* Create Policy Modal */}
      <Modal
        isOpen={isCreatePolicyOpen}
        onClose={() => setIsCreatePolicyOpen(false)}
        title="Create New Policy Baseline"
        description="Establish a benchmark for a specific technology stack."
      >
        <form onSubmit={handleCreatePolicy} className="space-y-3.5 text-xs">
          <div>
            <label className="block font-medium text-fg mb-1">
              Policy Name
            </label>
            <input
              type="text"
              required
              placeholder="e.g. CIS Kubernetes 1.30 Hardening"
              value={newPolicy.name}
              onChange={(e) => setNewPolicy({ ...newPolicy, name: e.target.value })}
              className="w-full px-3 py-1.5 rounded-[4px] border border-line-strong bg-raised text-fg focus:outline-none focus:border-accent"
            />
          </div>

          <div>
            <label className="block font-medium text-fg mb-1">
              Target Technology
            </label>
            <select
              value={newPolicy.technology_type}
              onChange={(e) => setNewPolicy({ ...newPolicy, technology_type: e.target.value })}
              className="w-full px-3 py-1.5 rounded-[4px] border border-line-strong bg-raised text-fg font-mono focus:outline-none focus:border-accent"
            >
              <option value="kubernetes">Kubernetes</option>
              <option value="postgres_db">PostgreSQL</option>
              <option value="nginx_webserver">NGINX Ingress</option>
              <option value="linux_ubuntu">Ubuntu Linux</option>
              <option value="windows_server">Windows Server</option>
            </select>
          </div>

          <div>
            <label className="block font-medium text-fg mb-1">
              Description & Scope
            </label>
            <textarea
              rows={3}
              required
              placeholder="Benchmark specifications covering control plane parameters..."
              value={newPolicy.description}
              onChange={(e) => setNewPolicy({ ...newPolicy, description: e.target.value })}
              className="w-full px-3 py-1.5 rounded-[4px] border border-line-strong bg-raised text-fg focus:outline-none focus:border-accent"
            />
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-line">
            <button
              type="button"
              onClick={() => setIsCreatePolicyOpen(false)}
              className="px-3 py-1.5 rounded-[4px] text-muted hover:text-fg"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-1.5 rounded-[4px] bg-accent hover:bg-accent-hover text-on-accent font-medium"
            >
              Create Draft Policy
            </button>
          </div>
        </form>
      </Modal>

      {/* New Version Modal */}
      <Modal
        isOpen={isNewVersionOpen}
        onClose={() => setIsNewVersionOpen(false)}
        title="Create New Policy Draft Version"
        description="Clone current controls into a draft for modification and publication."
      >
        <form onSubmit={handleCreateVersion} className="space-y-3.5 text-xs">
          <div>
            <label className="block font-medium text-fg mb-1">
              Version Changelog & Release Notes
            </label>
            <textarea
              rows={3}
              required
              placeholder="e.g. Added checks for mandatory TLS 1.3 and updated SSH cipher suites..."
              value={newVersionChangelog}
              onChange={(e) => setNewVersionChangelog(e.target.value)}
              className="w-full px-3 py-1.5 rounded-[4px] border border-line-strong bg-raised text-fg focus:outline-none focus:border-accent"
            />
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-line">
            <button
              type="button"
              onClick={() => setIsNewVersionOpen(false)}
              className="px-3 py-1.5 rounded-[4px] text-muted hover:text-fg"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-1.5 rounded-[4px] bg-accent hover:bg-accent-hover text-on-accent font-medium"
            >
              Create Version
            </button>
          </div>
        </form>
      </Modal>

      {/* New Control Modal */}
      <Modal
        isOpen={isNewControlOpen}
        onClose={() => setIsNewControlOpen(false)}
        title="Add Control to Version"
        description="Define a specific security rule and automated audit query."
      >
        <form onSubmit={handleCreateControl} className="space-y-3 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-medium text-fg mb-1">
                Control Code
              </label>
              <input
                type="text"
                required
                placeholder="e.g. CIS-K8S-1.2.2"
                value={newControl.code}
                onChange={(e) => setNewControl({ ...newControl, code: e.target.value })}
                className="w-full px-3 py-1.5 rounded-[4px] border border-line-strong bg-raised text-fg font-mono focus:outline-none focus:border-accent"
              />
            </div>
            <div>
              <label className="block font-medium text-fg mb-1">
                Severity
              </label>
              <select
                value={newControl.severity}
                onChange={(e) =>
                  setNewControl({ ...newControl, severity: e.target.value as Severity })
                }
                className="w-full px-3 py-1.5 rounded-[4px] border border-line-strong bg-raised text-fg capitalize font-mono focus:outline-none focus:border-accent"
              >
                <option value="critical">Critical</option>
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block font-medium text-fg mb-1">
              Title
            </label>
            <input
              type="text"
              required
              placeholder="Ensure API server basic authentication is disabled"
              value={newControl.title}
              onChange={(e) => setNewControl({ ...newControl, title: e.target.value })}
              className="w-full px-3 py-1.5 rounded-[4px] border border-line-strong bg-raised text-fg focus:outline-none focus:border-accent"
            />
          </div>

          <div>
            <label className="block font-medium text-fg mb-1">
              Audit Rule / Command Check
            </label>
            <input
              type="text"
              placeholder="ps -ef | grep kube-apiserver | grep -v basic-auth-file"
              value={newControl.audit_rule}
              onChange={(e) => setNewControl({ ...newControl, audit_rule: e.target.value })}
              className="w-full px-3 py-1.5 rounded-[4px] border border-line-strong bg-raised text-fg font-mono text-[11px] focus:outline-none focus:border-accent"
            />
          </div>

          <div>
            <label className="block font-medium text-fg mb-1">
              Remediation Guidance
            </label>
            <textarea
              rows={2}
              placeholder="Remove --basic-auth-file from the kube-apiserver pod definition..."
              value={newControl.remediation_guidance}
              onChange={(e) =>
                setNewControl({ ...newControl, remediation_guidance: e.target.value })
              }
              className="w-full px-3 py-1.5 rounded-[4px] border border-line-strong bg-raised text-fg focus:outline-none focus:border-accent"
            />
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-line">
            <button
              type="button"
              onClick={() => setIsNewControlOpen(false)}
              className="px-3 py-1.5 rounded-[4px] text-muted hover:text-fg"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-1.5 rounded-[4px] bg-accent hover:bg-accent-hover text-on-accent font-medium"
            >
              Save Control
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
