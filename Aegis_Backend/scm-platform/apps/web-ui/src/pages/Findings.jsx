import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api } from '../api';
import { AlertTriangle, Loader2, X, RefreshCw, MessageSquare } from 'lucide-react';
import Layout from '../components/Layout';
import { useAuth } from '../context/AuthContext';
import { FINDING_STATUS_TRANSITIONS, FINDING_STATUSES, SEVERITY_LEVELS } from '../constants/enums';

export default function Findings() {
  const { hasPermission } = useAuth();
  const [searchParams] = useSearchParams();
  const [findings, setFindings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [filters, setFilters] = useState({
    status: searchParams.get('status') || '',
    severity: searchParams.get('severity') || ''
  });

  const [drawerFinding, setDrawerFinding] = useState(null);
  const [drawerDetail, setDrawerDetail] = useState(null);
  const [drawerLoading, setDrawerLoading] = useState(false);
  const [comments, setComments] = useState([]);
  const [commentBody, setCommentBody] = useState('');
  const [commentLoading, setCommentLoading] = useState(false);
  const [users, setUsers] = useState([]);
  const [actionLoading, setActionLoading] = useState(false);

  const [showExceptionModal, setShowExceptionModal] = useState(false);
  const [selectedFinding, setSelectedFinding] = useState(null);
  const [exceptionRequest, setExceptionRequest] = useState({
    reason: '',
    business_justification: '',
    compensating_control: '',
    valid_until: ''
  });
  const [submitLoading, setSubmitLoading] = useState(false);

  const allowedTransitions = useMemo(() => {
    if (!drawerDetail?.status) return [];
    return FINDING_STATUS_TRANSITIONS[drawerDetail.status] || [];
  }, [drawerDetail?.status]);

  const fetchFindings = async (currentFilters = filters) => {
    try {
      setLoading(true);
      const query = new URLSearchParams();
      if (currentFilters.status) query.append('status', currentFilters.status);
      if (currentFilters.severity) query.append('severity', currentFilters.severity);

      const data = await api.get(`/findings?${query.toString()}`);
      setFindings(data || []);
      setError(null);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchFindings();
  }, []);

  const openDrawer = async (finding) => {
    setDrawerFinding(finding);
    setDrawerLoading(true);
    setCommentBody('');
    try {
      const [detail, commentsData, usersData] = await Promise.all([
        api.get(`/findings/${finding.id}`),
        api.get(`/findings/${finding.id}/comments`).catch(() => []),
        hasPermission('finding.assign') ? api.get('/users').catch(() => []) : Promise.resolve([])
      ]);
      setDrawerDetail(detail);
      setComments(commentsData || []);
      setUsers(usersData || []);
    } catch (err) {
      alert(`Error loading finding: ${err.message}`);
      setDrawerFinding(null);
    } finally {
      setDrawerLoading(false);
    }
  };

  const closeDrawer = () => {
    setDrawerFinding(null);
    setDrawerDetail(null);
    setComments([]);
  };

  const handleAssign = async (ownerUserId) => {
    if (!drawerDetail) return;
    setActionLoading(true);
    try {
      const updated = await api.patch(`/findings/${drawerDetail.id}`, {
        owner_user_id: ownerUserId || null
      });
      setDrawerDetail(updated);
      fetchFindings();
    } catch (err) {
      alert(`Error assigning owner: ${err.message}`);
    } finally {
      setActionLoading(false);
    }
  };

  const handleStatusChange = async (status) => {
    if (!drawerDetail) return;
    setActionLoading(true);
    try {
      const body = { status };
      if (status === 'closed') body.manual_close = true;
      const updated = await api.patch(`/findings/${drawerDetail.id}`, body);
      setDrawerDetail(updated);
      fetchFindings();
    } catch (err) {
      alert(`Error updating status: ${err.message}`);
    } finally {
      setActionLoading(false);
    }
  };

  const handleRevalidate = async () => {
    if (!drawerDetail) return;
    setActionLoading(true);
    try {
      const result = await api.post(`/findings/${drawerDetail.id}/revalidate`, {});
      setDrawerDetail(result.finding || result);
      fetchFindings();
      alert('Revalidation scan queued.');
    } catch (err) {
      alert(`Error revalidating: ${err.message}`);
    } finally {
      setActionLoading(false);
    }
  };

  const handleAddComment = async (e) => {
    e.preventDefault();
    if (!commentBody.trim() || !drawerDetail) return;
    setCommentLoading(true);
    try {
      await api.post(`/findings/${drawerDetail.id}/comments`, { body: commentBody.trim() });
      const commentsData = await api.get(`/findings/${drawerDetail.id}/comments`);
      setComments(commentsData || []);
      setCommentBody('');
    } catch (err) {
      alert(`Error adding comment: ${err.message}`);
    } finally {
      setCommentLoading(false);
    }
  };

  const handleRequestExceptionClick = (finding, e) => {
    e?.stopPropagation();
    setSelectedFinding(finding);
    setShowExceptionModal(true);
  };

  const handleSubmitException = async (e) => {
    e.preventDefault();
    setSubmitLoading(true);
    try {
      await api.post('/exceptions', {
        finding_id: selectedFinding.id,
        ...exceptionRequest
      });
      setShowExceptionModal(false);
      setExceptionRequest({ reason: '', business_justification: '', compensating_control: '', valid_until: '' });
      setSelectedFinding(null);
      fetchFindings();
      if (drawerDetail?.id === selectedFinding.id) {
        openDrawer(selectedFinding);
      }
    } catch (err) {
      alert(`Error requesting exception: ${err.message}`);
    } finally {
      setSubmitLoading(false);
    }
  };

  return (
    <Layout>
      <div className="px-4 py-6 sm:px-0 relative">
        <div className="flex justify-between items-center mb-6">
          <h1 className="text-2xl font-semibold text-slate-100">Compliance Findings</h1>
          <div className="flex space-x-4">
            <select
              className="border border-slate-700 rounded-md shadow-sm p-2 text-sm bg-slate-950 text-slate-200"
              value={filters.status}
              onChange={(e) => {
                const newFilters = { ...filters, status: e.target.value };
                setFilters(newFilters);
                fetchFindings(newFilters);
              }}
            >
              <option value="">All Statuses</option>
              {FINDING_STATUSES.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
            <select
              className="border border-slate-700 rounded-md shadow-sm p-2 text-sm bg-slate-950 text-slate-200"
              value={filters.severity}
              onChange={(e) => {
                const newFilters = { ...filters, severity: e.target.value };
                setFilters(newFilters);
                fetchFindings(newFilters);
              }}
            >
              <option value="">All Severities</option>
              {SEVERITY_LEVELS.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </div>
        </div>

        {error && (
          <div className="mb-4 bg-rose-950/40 border-l-4 border-rose-500 p-4">
            <p className="text-sm text-rose-300">Error loading findings: {error}</p>
          </div>
        )}

        {loading ? (
          <div className="flex justify-center items-center h-64">
            <Loader2 className="h-8 w-8 animate-spin text-emerald-400" />
          </div>
        ) : (
          <div className="bg-slate-900/40 border border-slate-800 text-slate-200 shadow overflow-hidden sm:rounded-md">
            <ul className="divide-y divide-slate-800">
              {findings.length === 0 ? (
                <li className="px-6 py-4 text-center text-slate-400">No findings found. Excellent!</li>
              ) : (
                findings.map((finding) => (
                  <li key={finding.id}>
                    <div
                      className="px-4 py-4 flex items-center sm:px-6 hover:bg-slate-800/50 cursor-pointer"
                      onClick={() => openDrawer(finding)}
                    >
                      <div className="min-w-0 flex-1 sm:flex sm:items-center sm:justify-between">
                        <div className="flex items-center">
                          <div className="flex-shrink-0">
                            <AlertTriangle className={`h-6 w-6 ${
                              finding.severity === 'critical' ? 'text-red-500' :
                              finding.severity === 'high' ? 'text-orange-400' :
                              'text-amber-300'
                            }`} />
                          </div>
                          <div className="ml-4">
                            <div className="text-sm font-medium text-cyan-400 truncate">
                              {finding.control_title} ({finding.asset_hostname})
                            </div>
                            <div className="flex text-sm text-slate-400">
                              Risk Score: {finding.risk_score}
                            </div>
                          </div>
                        </div>
                        <div className="mt-4 flex-shrink-0 sm:mt-0 sm:ml-5 flex items-center space-x-4">
                          <span className={`px-2 inline-flex text-xs leading-5 font-semibold rounded-full ${
                            finding.status === 'open'
                              ? 'bg-rose-900/50 text-rose-300'
                              : finding.status === 'exception_requested'
                              ? 'bg-violet-900/50 text-violet-300'
                              : 'bg-amber-900/50 text-amber-300'
                          }`}>
                            {finding.status}
                          </span>
                          {finding.status === 'open' && hasPermission('exception.request') && (
                            <button
                              onClick={(e) => handleRequestExceptionClick(finding, e)}
                              className="text-xs text-cyan-300 bg-slate-800 hover:bg-slate-700 px-3 py-1 rounded-md transition-colors"
                            >
                              Request Exception
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  </li>
                ))
              )}
            </ul>
          </div>
        )}

        {/* Detail drawer */}
        {drawerFinding && (
          <div className="fixed inset-0 z-20 flex justify-end">
            <div className="absolute inset-0 bg-black/50" onClick={closeDrawer} aria-hidden="true" />
            <div className="relative w-full max-w-lg h-full bg-slate-900 shadow-2xl overflow-y-auto border-l border-slate-800">
              <div className="sticky top-0 z-10 flex items-center justify-between px-5 py-4 border-b border-slate-800 bg-slate-900">
                <h3 className="text-lg font-medium text-slate-100">Finding Detail</h3>
                <button type="button" onClick={closeDrawer} className="text-slate-400 hover:text-slate-200">
                  <X className="h-6 w-6" />
                </button>
              </div>

              {drawerLoading || !drawerDetail ? (
                <div className="flex justify-center items-center h-48">
                  <Loader2 className="h-8 w-8 animate-spin text-blue-500" />
                </div>
              ) : (
                <div className="p-5 space-y-5">
                  <div>
                    <p className="text-sm font-semibold text-slate-100">{drawerDetail.control_title}</p>
                    <p className="text-sm text-slate-400 mt-1">
                      {drawerDetail.asset_hostname} · {drawerDetail.severity} · risk {drawerDetail.risk_score}
                    </p>
                    <p className="text-xs text-slate-500 mt-2 font-mono">{drawerDetail.id}</p>
                  </div>

                  {hasPermission('finding.assign') && (
                    <div>
                      <label className="block text-sm font-medium text-slate-300 mb-1">Assign Owner</label>
                      <select
                        disabled={actionLoading}
                        className="block w-full border border-slate-700 rounded-md shadow-sm p-2 text-sm bg-slate-950 text-slate-200"
                        value={drawerDetail.owner_user_id || ''}
                        onChange={(e) => handleAssign(e.target.value)}
                      >
                        <option value="">Unassigned</option>
                        {users.map((u) => (
                          <option key={u.id} value={u.id}>{u.display_name || u.username}</option>
                        ))}
                      </select>
                    </div>
                  )}

                  {hasPermission('finding.update') && (
                    <div>
                      <label className="block text-sm font-medium text-slate-300 mb-1">Status</label>
                      <select
                        disabled={actionLoading || allowedTransitions.length === 0}
                        className="block w-full border border-slate-700 rounded-md shadow-sm p-2 text-sm bg-slate-950 text-slate-200"
                        value={drawerDetail.status}
                        onChange={(e) => {
                          if (e.target.value !== drawerDetail.status) handleStatusChange(e.target.value);
                        }}
                      >
                        <option value={drawerDetail.status}>{drawerDetail.status}</option>
                        {allowedTransitions.map((s) => (
                          <option key={s} value={s}>{s}</option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div className="flex flex-wrap gap-2">
                    {hasPermission('finding.update') && (
                      <button
                        type="button"
                        disabled={actionLoading}
                        onClick={handleRevalidate}
                        className="inline-flex items-center px-3 py-2 text-sm font-medium rounded-md text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50"
                      >
                        <RefreshCw className="h-4 w-4 mr-1.5" />
                        Revalidate
                      </button>
                    )}
                    {drawerDetail.status === 'open' && hasPermission('exception.request') && (
                      <button
                        type="button"
                        onClick={() => handleRequestExceptionClick(drawerDetail)}
                        className="inline-flex items-center px-3 py-2 text-sm font-medium rounded-md text-cyan-200 bg-slate-800 hover:bg-slate-700 border border-slate-600"
                      >
                        Request Exception
                      </button>
                    )}
                    {hasPermission('finding.update') || hasPermission('admin.manage_integrations') ? (
                      <button
                        type="button"
                        disabled={actionLoading}
                        onClick={async () => {
                          setActionLoading(true);
                          try {
                            const task = await api.post(`/findings/${drawerDetail.id}/ticket`, {});
                            alert(`Ticket created: ${task.external_ticket_id}`);
                          } catch (err) {
                            alert(err.message);
                          } finally {
                            setActionLoading(false);
                          }
                        }}
                        className="inline-flex items-center px-3 py-2 text-sm font-medium rounded-md text-slate-100 bg-slate-700 hover:bg-slate-600"
                      >
                        Create Ticket
                      </button>
                    ) : null}
                  </div>

                  <div>
                    <h4 className="text-sm font-medium text-slate-100 mb-2 flex items-center gap-1.5">
                      <MessageSquare className="h-4 w-4" /> Comments
                    </h4>
                    <ul className="space-y-2 mb-3 max-h-48 overflow-y-auto">
                      {comments.length === 0 ? (
                        <li className="text-sm text-slate-500">No comments yet</li>
                      ) : (
                        comments.map((c) => (
                          <li key={c.id} className="text-sm bg-slate-800/70 rounded p-2">
                            <p className="text-slate-200">{c.body}</p>
                            <p className="text-xs text-slate-500 mt-1">
                              {c.author_display_name || c.author_username || 'User'} · {new Date(c.created_at).toLocaleString()}
                            </p>
                          </li>
                        ))
                      )}
                    </ul>
                    {hasPermission('finding.update') && (
                      <form onSubmit={handleAddComment} className="space-y-2">
                        <textarea
                          className="block w-full border border-slate-700 rounded-md shadow-sm p-2 text-sm bg-slate-950 text-slate-200"
                          rows={2}
                          placeholder="Add a comment…"
                          value={commentBody}
                          onChange={(e) => setCommentBody(e.target.value)}
                        />
                        <button
                          type="submit"
                          disabled={commentLoading || !commentBody.trim()}
                          className="inline-flex items-center px-3 py-1.5 text-sm font-medium rounded-md text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50"
                        >
                          {commentLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Post Comment'}
                        </button>
                      </form>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {showExceptionModal && (
          <div className="fixed z-30 inset-0 overflow-y-auto">
            <div className="flex items-end justify-center min-h-screen pt-4 px-4 pb-20 text-center sm:block sm:p-0">
              <div className="fixed inset-0 transition-opacity" aria-hidden="true">
                <div className="absolute inset-0 bg-slate-950/80"></div>
              </div>
              <span className="hidden sm:inline-block sm:align-middle sm:h-screen" aria-hidden="true">&#8203;</span>
              <div className="inline-block align-bottom bg-slate-900 border border-slate-800 rounded-lg text-left overflow-hidden shadow-xl transform transition-all sm:my-8 sm:align-middle sm:max-w-lg sm:w-full">
                <form onSubmit={handleSubmitException}>
                  <div className="bg-slate-900 px-4 pt-5 pb-4 sm:p-6 sm:pb-4">
                    <div className="flex justify-between items-center mb-4">
                      <h3 className="text-lg leading-6 font-medium text-slate-100">Request Exception</h3>
                      <button type="button" onClick={() => setShowExceptionModal(false)} className="text-slate-400 hover:text-slate-200">
                        <X className="h-6 w-6" />
                      </button>
                    </div>
                    <div className="mb-4">
                      <p className="text-sm text-slate-400">
                        Finding: <span className="font-semibold text-slate-200">{selectedFinding?.control_title}</span> on {selectedFinding?.asset_hostname}
                      </p>
                    </div>
                    <div className="mt-2 space-y-4">
                      <div>
                        <label className="block text-sm font-medium text-slate-300">Reason</label>
                        <textarea required className="mt-1 block w-full border border-slate-700 rounded-md shadow-sm p-2 bg-slate-950 text-slate-200" value={exceptionRequest.reason} onChange={(e) => setExceptionRequest({ ...exceptionRequest, reason: e.target.value })} />
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-slate-300">Business Justification</label>
                        <textarea required className="mt-1 block w-full border border-slate-700 rounded-md shadow-sm p-2 bg-slate-950 text-slate-200" value={exceptionRequest.business_justification} onChange={(e) => setExceptionRequest({ ...exceptionRequest, business_justification: e.target.value })} />
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-slate-300">Compensating Control</label>
                        <textarea required className="mt-1 block w-full border border-slate-700 rounded-md shadow-sm p-2 bg-slate-950 text-slate-200" value={exceptionRequest.compensating_control} onChange={(e) => setExceptionRequest({ ...exceptionRequest, compensating_control: e.target.value })} />
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-slate-300">Valid Until</label>
                        <input type="date" required className="mt-1 block w-full border border-slate-700 rounded-md shadow-sm p-2 bg-slate-950 text-slate-200" value={exceptionRequest.valid_until} onChange={(e) => setExceptionRequest({ ...exceptionRequest, valid_until: e.target.value })} />
                      </div>
                    </div>
                  </div>
                  <div className="bg-slate-950/60 px-4 py-3 sm:px-6 sm:flex sm:flex-row-reverse border-t border-slate-800">
                    <button type="submit" disabled={submitLoading} className="w-full inline-flex justify-center rounded-md border border-transparent shadow-sm px-4 py-2 bg-emerald-600 text-base font-medium text-white hover:bg-emerald-700 focus:outline-none sm:ml-3 sm:w-auto sm:text-sm">
                      {submitLoading ? <Loader2 className="animate-spin h-5 w-5" /> : 'Submit Request'}
                    </button>
                    <button type="button" onClick={() => setShowExceptionModal(false)} className="mt-3 w-full inline-flex justify-center rounded-md border border-slate-700 shadow-sm px-4 py-2 bg-slate-900 text-base font-medium text-slate-200 hover:bg-slate-800 focus:outline-none sm:mt-0 sm:ml-3 sm:w-auto sm:text-sm">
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
