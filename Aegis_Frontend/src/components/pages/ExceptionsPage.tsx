/**
 * AEGIS Compliance Exceptions & Risk Waivers Page
 * Multi-role review workflow for risk acceptance, mitigating controls, and time-bound approvals
 * Rethemed with Swiss editorial / Linear tokens.
 */

import React, { useState, useEffect } from 'react';
import {
  CheckCircle,
  XCircle,
  RotateCw,
  Clock,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import * as api from '../../services/api';
import { ExceptionRequest } from '../../types';
import { StatusBadge } from '../common/Badge';
import { Drawer } from '../common/Drawer';
import { Modal } from '../common/Modal';

export const ExceptionsPage: React.FC = () => {
  const { hasPermission } = useAuth();
  const { showSuccess, showError } = useToast();

  const [exceptions, setExceptions] = useState<ExceptionRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterStatus, setFilterStatus] = useState<string>('');

  const [selectedException, setSelectedException] = useState<ExceptionRequest | null>(null);
  const [actionLoading, setActionLoading] = useState(false);

  // Review Reject modal
  const [isRejectOpen, setIsRejectOpen] = useState(false);
  const [rejectReason, setRejectReason] = useState('');

  const fetchExceptions = async () => {
    setLoading(true);
    try {
      const list = await api.getExceptions();
      const filtered = filterStatus
        ? list.filter((e) => e.status === filterStatus)
        : list;
      setExceptions(filtered || []);
    } catch (err: any) {
      showError('Failed to load exceptions', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchExceptions();
  }, [filterStatus]);

  const handleApprove = async (exId: string) => {
    setActionLoading(true);
    try {
      const approved = await api.approveException(exId);
      showSuccess('Exception Approved', 'Risk waiver officially logged in audit trail.');
      setSelectedException(approved);
      fetchExceptions();
    } catch (err) {
      showError('Failed to approve exception', err);
    } finally {
      setActionLoading(false);
    }
  };

  const handleReject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedException) return;
    setActionLoading(true);
    try {
      const rejected = await api.rejectException(selectedException.id, rejectReason);
      showSuccess('Exception Rejected', 'Finding remains open and requires active remediation.');
      setIsRejectOpen(false);
      setRejectReason('');
      setSelectedException(rejected);
      fetchExceptions();
    } catch (err) {
      showError('Failed to reject exception', err);
    } finally {
      setActionLoading(false);
    }
  };

  const pendingCount = exceptions.filter((e) => e.status === 'pending').length;
  const approvedCount = exceptions.filter((e) => e.status === 'approved').length;
  const rejectedCount = exceptions.filter((e) => e.status === 'rejected').length;

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-4 pb-4 border-b border-line">
        <div>
          <h2 className="text-xl font-medium tracking-tight text-fg">
            Compliance Exceptions & Risk Acceptance
          </h2>
          <p className="text-xs text-muted mt-1">
            Formal governance workflow for temporary risk waivers, compensating controls, and executive sign-off.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={fetchExceptions}
            className="px-3 py-1.5 rounded-[4px] border border-line-strong bg-transparent hover:bg-raised text-fg text-xs font-medium flex items-center gap-1.5"
            title="Refresh exceptions"
          >
            <RotateCw className="w-3.5 h-3.5 text-muted" />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Quick Status Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div
          onClick={() => setFilterStatus(filterStatus === 'pending' ? '' : 'pending')}
          className={`p-4 rounded-[4px] border transition cursor-pointer ${
            filterStatus === 'pending'
              ? 'border-accent bg-raised'
              : 'border-line bg-surface hover:bg-raised'
          }`}
        >
          <div className="flex items-center justify-between text-xs text-muted mb-1 font-mono">
            <span className="font-medium text-fg">Awaiting Sign-off</span>
            <Clock className="w-3.5 h-3.5 text-warning" />
          </div>
          <div className="text-2xl font-mono tabular-nums font-medium text-fg">{pendingCount}</div>
        </div>

        <div
          onClick={() => setFilterStatus(filterStatus === 'approved' ? '' : 'approved')}
          className={`p-4 rounded-[4px] border transition cursor-pointer ${
            filterStatus === 'approved'
              ? 'border-accent bg-raised'
              : 'border-line bg-surface hover:bg-raised'
          }`}
        >
          <div className="flex items-center justify-between text-xs text-muted mb-1 font-mono">
            <span className="font-medium text-fg">Active Waivers</span>
            <ShieldCheck className="w-3.5 h-3.5 text-ok" />
          </div>
          <div className="text-2xl font-mono tabular-nums font-medium text-fg">{approvedCount}</div>
        </div>

        <div
          onClick={() => setFilterStatus(filterStatus === 'rejected' ? '' : 'rejected')}
          className={`p-4 rounded-[4px] border transition cursor-pointer ${
            filterStatus === 'rejected'
              ? 'border-accent bg-raised'
              : 'border-line bg-surface hover:bg-raised'
          }`}
        >
          <div className="flex items-center justify-between text-xs text-muted mb-1 font-mono">
            <span className="font-medium text-fg">Rejected Requests</span>
            <XCircle className="w-3.5 h-3.5 text-critical" />
          </div>
          <div className="text-2xl font-mono tabular-nums font-medium text-fg">{rejectedCount}</div>
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="flex gap-2 text-xs font-mono">
        {['', 'pending', 'approved', 'rejected', 'revoked'].map((st) => (
          <button
            key={st}
            onClick={() => setFilterStatus(st)}
            className={`px-3 py-1.5 rounded-[4px] border font-medium transition capitalize ${
              filterStatus === st
                ? 'bg-accent text-on-accent border-accent'
                : 'bg-surface border-line text-muted hover:text-fg hover:bg-raised'
            }`}
          >
            {st === '' ? 'All Exceptions' : st}
          </button>
        ))}
      </div>

      {/* Exceptions Table */}
      <div className="rounded-[4px] bg-surface border border-line overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-raised text-muted uppercase tracking-[0.08em] font-mono text-[11px] font-medium border-b border-line">
              <tr>
                <th className="px-4 py-2.5">Control & Finding</th>
                <th className="px-4 py-2.5">Asset Target</th>
                <th className="px-4 py-2.5">Requester</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5">Expires</th>
                <th className="px-4 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-muted font-mono">
                    <RotateCw className="w-4 h-4 animate-spin mx-auto mb-2 text-accent" />
                    Loading exceptions...
                  </td>
                </tr>
              ) : exceptions.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-muted font-mono">
                    No exceptions recorded for this filter.
                  </td>
                </tr>
              ) : (
                exceptions.map((ex) => (
                  <tr
                    key={ex.id}
                    onClick={() => setSelectedException(ex)}
                    className="hover:bg-raised transition cursor-pointer"
                  >
                    <td className="px-4 py-2.5 max-w-md">
                      <div className="font-medium text-fg line-clamp-1">
                        {ex.finding_title || ex.reason}
                      </div>
                      <div className="font-mono text-muted text-[11px]">
                        ID: {ex.finding_id}
                      </div>
                    </td>
                    <td className="px-4 py-2.5 whitespace-nowrap font-medium text-fg">
                      {ex.asset_name || 'System Asset'}
                    </td>
                    <td className="px-4 py-2.5 whitespace-nowrap text-muted">
                      {ex.requested_by_name || 'Asset Owner'}
                    </td>
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      <StatusBadge status={ex.status} />
                    </td>
                    <td className="px-4 py-2.5 whitespace-nowrap font-mono text-muted">
                      {ex.valid_until ? new Date(ex.valid_until).toLocaleDateString() : 'Permanent'}
                    </td>
                    <td className="px-4 py-2.5 text-right whitespace-nowrap">
                      <div className="flex items-center justify-end gap-2">
                        {hasPermission('exception.approve') && ex.status === 'pending' && (
                          <>
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                handleApprove(ex.id);
                              }}
                              disabled={actionLoading}
                              className="px-2 py-1 rounded-[4px] bg-ok-bg text-ok border border-ok text-xs font-medium flex items-center gap-1 font-mono"
                            >
                              <CheckCircle className="w-3.5 h-3.5" /> Approve
                            </button>
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedException(ex);
                                setIsRejectOpen(true);
                              }}
                              disabled={actionLoading}
                              className="px-2 py-1 rounded-[4px] border border-critical text-critical hover:bg-critical-bg text-xs font-medium flex items-center gap-1 font-mono"
                            >
                              <XCircle className="w-3.5 h-3.5" /> Reject
                            </button>
                          </>
                        )}
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedException(ex);
                          }}
                          className="px-2.5 py-1 rounded-[4px] border border-line-strong bg-transparent hover:bg-pressed text-fg text-xs font-mono transition"
                        >
                          Review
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

      {/* Exception Detail Drawer */}
      <Drawer
        isOpen={!!selectedException}
        onClose={() => setSelectedException(null)}
        title="Exception Review & Attestation"
        subtitle={`ID: ${selectedException?.id} | Status: ${selectedException?.status}`}
        width="2xl"
        actions={
          hasPermission('exception.approve') &&
          selectedException?.status === 'pending' && (
            <div className="flex items-center gap-2">
              <button
                onClick={() => setIsRejectOpen(true)}
                className="px-3 py-1.5 rounded-[4px] border border-critical text-critical hover:bg-critical-bg text-xs font-medium flex items-center gap-1.5"
              >
                <XCircle className="w-3.5 h-3.5" /> Reject Waiver
              </button>
              <button
                onClick={() => handleApprove(selectedException.id)}
                disabled={actionLoading}
                className="px-3 py-1.5 rounded-[4px] bg-ok-bg text-ok border border-ok text-xs font-medium flex items-center gap-1.5"
              >
                <CheckCircle className="w-3.5 h-3.5" /> Approve Exception
              </button>
            </div>
          )
        }
      >
        {selectedException && (
          <div className="space-y-5 text-xs">
            {/* Status Banner */}
            <div className="p-4 rounded-[4px] bg-surface border border-line flex items-center justify-between">
              <div>
                <span className="text-muted block text-[11px] font-mono">Lifecycle State</span>
                <StatusBadge status={selectedException.status} className="mt-1" />
              </div>
              <div className="text-right">
                <span className="text-muted block text-[11px] font-mono">Waiver Expiration</span>
                <span className="font-mono font-medium text-fg">
                  {selectedException.valid_until
                    ? new Date(selectedException.valid_until).toLocaleDateString()
                    : 'Permanent'}
                </span>
              </div>
            </div>

            {/* Business Justification */}
            <div>
              <h4 className="font-medium text-fg mb-1">
                Business Justification
              </h4>
              <p className="p-3.5 rounded-[4px] bg-surface border border-line text-fg leading-relaxed">
                {selectedException.reason}
              </p>
            </div>

            {/* Compensating Controls / Risk Assessment */}
            <div>
              <h4 className="font-medium text-fg mb-1 flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-ok" />
                Compensating Mitigations & Risk Assessment
              </h4>
              <p className="p-3.5 rounded-[4px] bg-ok-bg border border-ok text-ok leading-relaxed font-mono">
                {selectedException.risk_assessment ||
                  'Compensating mitigations: egress firewall containment and enhanced audit logging.'}
              </p>
            </div>

            {/* Sign-off Details */}
            <div className="pt-3 border-t border-line grid grid-cols-2 gap-3 text-muted">
              <div>
                <span className="block text-[11px] font-mono">Requested By</span>
                <span className="font-medium text-fg">
                  {selectedException.requested_by_name || 'asset.owner'}
                </span>
              </div>
              <div>
                <span className="block text-[11px] font-mono">Reviewed By</span>
                <span className="font-medium text-fg">
                  {selectedException.approved_by_name || 'Pending Review'}
                </span>
              </div>
            </div>
          </div>
        )}
      </Drawer>

      {/* Rejection Modal */}
      <Modal
        isOpen={isRejectOpen}
        onClose={() => setIsRejectOpen(false)}
        title="Reject Exception Request"
        description="Provide a governance justification for denying this risk waiver."
      >
        <form onSubmit={handleReject} className="space-y-4 text-xs">
          <div>
            <label className="block font-medium text-fg mb-1">
              Rejection Rationale & Required Remediation
            </label>
            <textarea
              rows={3}
              required
              placeholder="e.g. Compensating controls insufficient to mitigate CVSS 8.5 lateral movement risk..."
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              className="w-full px-3 py-2 rounded-[4px] border border-line-strong bg-raised text-fg focus:outline-none focus:border-accent"
            />
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-line">
            <button
              type="button"
              onClick={() => setIsRejectOpen(false)}
              className="px-3 py-1.5 rounded-[4px] text-muted hover:text-fg"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={actionLoading}
              className="px-4 py-1.5 rounded-[4px] bg-critical text-on-accent font-medium hover:bg-critical-hover"
            >
              Confirm Rejection
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
