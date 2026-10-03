import React, { useState, useEffect } from 'react';
import { 
  getRemediationPlans, 
  approveRemediationPlan, 
  executeRemediationPlan, 
  rollbackRemediationPlan, 
  getFreezeWindows, 
  createFreezeWindow 
} from '../../services/api';
import { RemediationPlan, RemediationFreezeWindow } from '../../types';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { 
  Wrench, 
  ShieldAlert, 
  RotateCcw, 
  CheckCircle2, 
  Clock, 
  Play, 
  Users, 
  Percent, 
  AlertTriangle, 
  Lock, 
  Plus, 
  FileCode,
  Terminal,
  RefreshCw
} from 'lucide-react';

export const RemediationsPage: React.FC = () => {
  const { user } = useAuth();
  const { addToast } = useToast();
  const [plans, setPlans] = useState<RemediationPlan[]>([]);
  const [freezeWindows, setFreezeWindows] = useState<RemediationFreezeWindow[]>([]);
  const [selectedPlan, setSelectedPlan] = useState<RemediationPlan | null>(null);
  const [loading, setLoading] = useState(true);
  const [executingPlanId, setExecutingPlanId] = useState<string | null>(null);
  const [rollbackReason, setRollbackReason] = useState('');
  const [isRollbackModalOpen, setIsRollbackModalOpen] = useState(false);
  const [isFreezeModalOpen, setIsFreezeModalOpen] = useState(false);
  const [newFreeze, setNewFreeze] = useState({ name: '', reason: '', hours: 24 });

  const fetchData = async () => {
    setLoading(true);
    try {
      const [fetchedPlans, fetchedWindows] = await Promise.all([
        getRemediationPlans(),
        getFreezeWindows()
      ]);
      setPlans(fetchedPlans);
      setFreezeWindows(fetchedWindows);
      if (fetchedPlans.length > 0 && !selectedPlan) {
        setSelectedPlan(fetchedPlans[0]);
      }
    } catch (err: any) {
      addToast('Failed to load remediation data: ' + err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const handleApprove = async (planId: string) => {
    try {
      await approveRemediationPlan(planId, {
        approverId: user?.id || 'admin',
        role: user?.roles[0] || 'secops',
        comment: 'Dual-custodian cryptographic approval by ' + (user?.username || 'admin')
      });
      addToast('Remediation plan approved successfully', 'success');
      fetchData();
    } catch (err: any) {
      addToast('Approval failed: ' + err.message, 'error');
    }
  };

  const handleExecute = async (planId: string) => {
    setExecutingPlanId(planId);
    try {
      await executeRemediationPlan(planId);
      addToast('Remediation playbook dispatched to background worker', 'success');
      fetchData();
    } catch (err: any) {
      addToast('Execution failed: ' + err.message, 'error');
    } finally {
      setExecutingPlanId(null);
    }
  };

  const handleRollback = async () => {
    if (!selectedPlan) return;
    try {
      await rollbackRemediationPlan(selectedPlan.id, rollbackReason || 'Manual operational rollback initiated from console');
      addToast('Inverse rollback executed successfully', 'success');
      setIsRollbackModalOpen(false);
      setRollbackReason('');
      fetchData();
    } catch (err: any) {
      addToast('Rollback failed: ' + err.message, 'error');
    }
  };

  const handleCreateFreeze = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const startTime = new Date().toISOString();
      const endTime = new Date(Date.now() + newFreeze.hours * 3600000).toISOString();
      await createFreezeWindow({
        name: newFreeze.name,
        reason: newFreeze.reason,
        start_time: startTime,
        end_time: endTime,
        is_active: true,
        created_by: user?.username || 'admin'
      });
      addToast('Change freeze window activated', 'success');
      setIsFreezeModalOpen(false);
      setNewFreeze({ name: '', reason: '', hours: 24 });
      fetchData();
    } catch (err: any) {
      addToast('Freeze window activation failed: ' + err.message, 'error');
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'RESOLVED':
        return <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-mono font-medium bg-emerald-500/10 text-emerald-400 border border-emerald-500/20"><CheckCircle2 className="w-3.5 h-3.5" /> RESOLVED</span>;
      case 'EXECUTING':
      case 'VERIFYING':
        return <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-mono font-medium bg-cyan-500/10 text-cyan-400 border border-cyan-500/20 animate-pulse"><RefreshCw className="w-3.5 h-3.5 animate-spin" /> {status}</span>;
      case 'APPROVAL_PENDING':
        return <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-mono font-medium bg-amber-500/10 text-amber-400 border border-amber-500/20"><Users className="w-3.5 h-3.5" /> PENDING MULTI-SIG</span>;
      case 'APPROVED':
        return <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-mono font-medium bg-blue-500/10 text-blue-400 border border-blue-500/20"><Clock className="w-3.5 h-3.5" /> APPROVED (READY)</span>;
      case 'ROLLED_BACK':
        return <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-mono font-medium bg-rose-500/10 text-rose-400 border border-rose-500/20"><RotateCcw className="w-3.5 h-3.5" /> ROLLED BACK</span>;
      default:
        return <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-mono font-medium bg-slate-500/10 text-slate-400 border border-slate-500/20">{status}</span>;
    }
  };

  const isFreezeActive = freezeWindows.some(w => w.is_active);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-border/40 pb-5">
        <div>
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">
              <Wrench className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-xl font-semibold tracking-tight text-foreground flex items-center gap-2">
                Autonomous Remediation & Safe Rollback
                <span className="text-xs px-2 py-0.5 rounded bg-muted font-mono font-normal text-muted-foreground">Domain 6.13 - 6.15</span>
              </h1>
              <p className="text-sm text-muted-foreground">
                Dual-custodian multi-signature validation, canary staged rollout, zero-mutation verification & automated rollback
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={() => setIsFreezeModalOpen(true)}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-md bg-amber-500/10 text-amber-300 border border-amber-500/20 hover:bg-amber-500/20 transition-colors"
          >
            <Lock className="w-3.5 h-3.5" />
            Change Freeze Window
          </button>
          <button
            onClick={fetchData}
            className="inline-flex items-center gap-2 px-3 py-2 text-xs font-medium rounded-md bg-surface border border-border text-foreground hover:bg-muted transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {/* Freeze Window Alert banner if active */}
      {isFreezeActive && (
        <div className="rounded-lg bg-amber-500/10 border border-amber-500/30 p-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 text-amber-300">
            <AlertTriangle className="w-5 h-5 flex-shrink-0" />
            <div className="text-sm">
              <span className="font-semibold">Active Change Freeze In Effect: </span>
              {freezeWindows.find(w => w.is_active)?.name} - {freezeWindows.find(w => w.is_active)?.reason}
            </div>
          </div>
          <span className="text-xs font-mono uppercase bg-amber-500/20 px-2 py-1 rounded text-amber-200">
            Remediations Gated
          </span>
        </div>
      )}

      {/* Main Grid: Left = Plan List, Right = Plan Detail & Playbook Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Plans List */}
        <div className="lg:col-span-5 space-y-3">
          <div className="text-xs font-mono uppercase tracking-wider text-muted-foreground flex items-center justify-between px-1">
            <span>Remediation Plans ({plans.length})</span>
            <span className="text-[10px] text-muted-foreground">LIVE QUEUE</span>
          </div>

          <div className="space-y-2.5">
            {plans.map((p) => {
              const isSelected = selectedPlan?.id === p.id;
              return (
                <div
                  key={p.id}
                  onClick={() => setSelectedPlan(p)}
                  className={`p-4 rounded-lg border transition-all cursor-pointer ${
                    isSelected
                      ? 'bg-card border-indigo-500/50 shadow-md shadow-indigo-500/5'
                      : 'bg-surface border-border hover:border-muted-foreground/30'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2 mb-2">
                    <h3 className="text-sm font-medium text-foreground line-clamp-1">{p.title}</h3>
                    {getStatusBadge(p.status)}
                  </div>
                  <p className="text-xs text-muted-foreground line-clamp-2 mb-3">{p.description}</p>

                  <div className="flex items-center justify-between text-xs font-mono text-muted-foreground pt-2 border-t border-border/40">
                    <span className="flex items-center gap-1.5">
                      <FileCode className="w-3.5 h-3.5 text-indigo-400" />
                      {p.strategy}
                    </span>
                    <span className="flex items-center gap-1.5">
                      <Percent className="w-3.5 h-3.5 text-cyan-400" />
                      {p.canary_percentage || 0}% Canary
                    </span>
                    <span className="flex items-center gap-1.5">
                      <Users className="w-3.5 h-3.5 text-amber-400" />
                      {p.signatures_count}/{p.min_signatures_required} Sigs
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Selected Plan Details & Execution Plane */}
        <div className="lg:col-span-7">
          {selectedPlan ? (
            <div className="bg-surface rounded-lg border border-border p-6 space-y-6">
              {/* Plan Header */}
              <div className="flex items-start justify-between gap-4 border-b border-border/40 pb-4">
                <div>
                  <h2 className="text-base font-semibold text-foreground">{selectedPlan.title}</h2>
                  <p className="text-xs text-muted-foreground mt-1">ID: <span className="font-mono text-foreground">{selectedPlan.id}</span></p>
                </div>
                {getStatusBadge(selectedPlan.status)}
              </div>

              {/* Multi-sig & Canary Posture Bar */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-muted/30 p-3.5 rounded-lg border border-border/40">
                <div>
                  <span className="text-[11px] text-muted-foreground font-mono uppercase block">Strategy</span>
                  <span className="text-xs font-semibold text-foreground font-mono">{selectedPlan.strategy}</span>
                </div>
                <div>
                  <span className="text-[11px] text-muted-foreground font-mono uppercase block">Signatures</span>
                  <span className="text-xs font-semibold text-foreground font-mono">
                    {selectedPlan.signatures_count} of {selectedPlan.min_signatures_required} Required
                  </span>
                </div>
                <div>
                  <span className="text-[11px] text-muted-foreground font-mono uppercase block">Canary Staging</span>
                  <span className="text-xs font-semibold text-foreground font-mono">
                    {selectedPlan.canary_percentage || 0}% Fleet
                  </span>
                </div>
                <div>
                  <span className="text-[11px] text-muted-foreground font-mono uppercase block">Preflight Hash</span>
                  <span className="text-xs font-mono text-muted-foreground truncate block" title={selectedPlan.preflight_snapshot_hash}>
                    {selectedPlan.preflight_snapshot_hash ? `${selectedPlan.preflight_snapshot_hash.slice(0, 10)}...` : 'N/A'}
                  </span>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-wrap items-center gap-3">
                {selectedPlan.status === 'APPROVAL_PENDING' && (
                  <button
                    onClick={() => handleApprove(selectedPlan.id)}
                    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-md bg-emerald-600 hover:bg-emerald-500 text-white shadow transition-colors"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Dual-Custodian Approve (Sign)
                  </button>
                )}

                {(selectedPlan.status === 'APPROVED' || selectedPlan.status === 'APPROVAL_PENDING') && (
                  <button
                    onClick={() => handleExecute(selectedPlan.id)}
                    disabled={executingPlanId === selectedPlan.id || isFreezeActive}
                    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-md bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white shadow transition-colors"
                  >
                    <Play className="w-3.5 h-3.5" />
                    {executingPlanId === selectedPlan.id ? 'Dispatching...' : 'Execute Remediation'}
                  </button>
                )}

                {selectedPlan.status === 'RESOLVED' && (
                  <button
                    onClick={() => setIsRollbackModalOpen(true)}
                    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-md bg-rose-600 hover:bg-rose-500 text-white shadow transition-colors"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Emergency Inverse Rollback
                  </button>
                )}
              </div>

              {/* Playbook Content Tabs */}
              <div className="space-y-2">
                <div className="text-xs font-mono uppercase tracking-wider text-muted-foreground flex items-center justify-between">
                  <span className="flex items-center gap-2">
                    <Terminal className="w-3.5 h-3.5 text-indigo-400" />
                    Hardened Playbook Content
                  </span>
                  <span className="text-[10px] text-muted-foreground font-mono">AUTOMATED VERIFIED</span>
                </div>
                <div className="bg-slate-950 p-3.5 rounded-lg border border-slate-800 text-slate-200 font-mono text-xs overflow-x-auto">
                  <pre>{selectedPlan.playbook_content}</pre>
                </div>
              </div>

              {/* Inverse Rollback Script Tabs */}
              {selectedPlan.inverse_rollback_script && (
                <div className="space-y-2">
                  <div className="text-xs font-mono uppercase tracking-wider text-muted-foreground flex items-center justify-between">
                    <span className="flex items-center gap-2 text-rose-400">
                      <RotateCcw className="w-3.5 h-3.5" />
                      Inverse Rollback Safety Script (Pre-Computed)
                    </span>
                    <span className="text-[10px] text-rose-400/80 font-mono">FAIL-SAFE</span>
                  </div>
                  <div className="bg-slate-950 p-3.5 rounded-lg border border-slate-800 text-slate-300 font-mono text-xs overflow-x-auto">
                    <pre>{selectedPlan.inverse_rollback_script}</pre>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="bg-surface rounded-lg border border-dashed border-border p-12 text-center text-muted-foreground">
              Select a remediation plan to inspect details and dual-custodian controls.
            </div>
          )}
        </div>
      </div>

      {/* Rollback Modal */}
      {isRollbackModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-surface border border-border rounded-lg max-w-md w-full p-6 space-y-4">
            <h3 className="text-base font-semibold text-foreground flex items-center gap-2 text-rose-400">
              <AlertTriangle className="w-5 h-5" />
              Confirm Emergency Inverse Rollback
            </h3>
            <p className="text-xs text-muted-foreground">
              This will execute the pre-computed inverse script to revert state mutations made to the target asset.
            </p>
            <div>
              <label className="text-xs font-mono uppercase text-muted-foreground block mb-1">Reason for Rollback</label>
              <textarea
                value={rollbackReason}
                onChange={(e) => setRollbackReason(e.target.value)}
                placeholder="e.g. Service performance regression detected in Prometheus metrics"
                className="w-full bg-background border border-border rounded p-2 text-xs text-foreground focus:outline-none focus:border-rose-500 h-20"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                onClick={() => setIsRollbackModalOpen(false)}
                className="px-3 py-1.5 text-xs rounded border border-border hover:bg-muted text-foreground"
              >
                Cancel
              </button>
              <button
                onClick={handleRollback}
                className="px-3 py-1.5 text-xs rounded bg-rose-600 hover:bg-rose-500 text-white font-medium"
              >
                Execute Rollback
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Freeze Window Modal */}
      {isFreezeModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <form onSubmit={handleCreateFreeze} className="bg-surface border border-border rounded-lg max-w-md w-full p-6 space-y-4">
            <h3 className="text-base font-semibold text-foreground flex items-center gap-2 text-amber-400">
              <Lock className="w-5 h-5" />
              Activate Change Freeze Window
            </h3>
            <p className="text-xs text-muted-foreground">
              Gates all automated playbook dispatches across the fleet during high-stakes operational windows.
            </p>
            <div className="space-y-3">
              <div>
                <label className="text-xs font-mono uppercase text-muted-foreground block mb-1">Freeze Window Name</label>
                <input
                  type="text"
                  required
                  value={newFreeze.name}
                  onChange={(e) => setNewFreeze({ ...newFreeze, name: e.target.value })}
                  placeholder="e.g. Critical Defense System Exercise"
                  className="w-full bg-background border border-border rounded p-2 text-xs text-foreground"
                />
              </div>
              <div>
                <label className="text-xs font-mono uppercase text-muted-foreground block mb-1">Justification</label>
                <textarea
                  required
                  value={newFreeze.reason}
                  onChange={(e) => setNewFreeze({ ...newFreeze, reason: e.target.value })}
                  placeholder="Operational stability requirement during exercise window."
                  className="w-full bg-background border border-border rounded p-2 text-xs text-foreground h-16"
                />
              </div>
              <div>
                <label className="text-xs font-mono uppercase text-muted-foreground block mb-1">Duration (Hours)</label>
                <input
                  type="number"
                  min="1"
                  max="168"
                  value={newFreeze.hours}
                  onChange={(e) => setNewFreeze({ ...newFreeze, hours: parseInt(e.target.value, 10) || 24 })}
                  className="w-full bg-background border border-border rounded p-2 text-xs text-foreground"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setIsFreezeModalOpen(false)}
                className="px-3 py-1.5 text-xs rounded border border-border hover:bg-muted text-foreground"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-3 py-1.5 text-xs rounded bg-amber-600 hover:bg-amber-500 text-white font-medium"
              >
                Activate Window
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
