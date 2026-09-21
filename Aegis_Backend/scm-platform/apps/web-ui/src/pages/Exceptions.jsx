import React, { useEffect, useState } from 'react';
import { api } from '../api';
import { CheckSquare, Loader2, Check, X, ChevronDown, ChevronUp, Ban } from 'lucide-react';
import Layout from '../components/Layout';
import { useAuth } from '../context/AuthContext';

export default function Exceptions() {
  const { hasPermission } = useAuth();
  const [exceptions, setExceptions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [expandedException, setExpandedException] = useState(null);
  const [reviewComments, setReviewComments] = useState({});
  const [reviewLoading, setReviewLoading] = useState({});

  const canApprove = hasPermission('exception.approve');

  const fetchExceptions = async () => {
    try {
      const data = await api.get('/exceptions');
      setExceptions(data || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchExceptions();
  }, []);

  const handleReview = async (id, decision) => {
    const comments = (reviewComments[id] || '').trim();
    if (!window.confirm(`Are you sure you want to ${decision === 'approved' ? 'approve' : 'reject'} this exception?`)) {
      return;
    }
    setReviewLoading((prev) => ({ ...prev, [id]: true }));
    try {
      await api.post(`/exceptions/${id}/review`, { decision, comments: comments || undefined });
      setReviewComments((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
      await fetchExceptions();
    } catch (err) {
      alert(`Error reviewing exception: ${err.message}`);
    } finally {
      setReviewLoading((prev) => ({ ...prev, [id]: false }));
    }
  };

  const handleRevoke = async (id) => {
    if (!window.confirm('Revoke this approved exception? The finding will be reopened.')) {
      return;
    }
    setReviewLoading((prev) => ({ ...prev, [id]: true }));
    try {
      await api.post(`/exceptions/${id}/revoke`, {});
      await fetchExceptions();
    } catch (err) {
      alert(`Error revoking exception: ${err.message}`);
    } finally {
      setReviewLoading((prev) => ({ ...prev, [id]: false }));
    }
  };

  return (
    <Layout>
      <div className="px-4 py-6 sm:px-0">
        <h1 className="text-2xl font-semibold text-slate-100 mb-6">Risk Exceptions</h1>
        
        {error && (
          <div className="mb-4 bg-rose-950/40 border-l-4 border-rose-500 p-4">
            <p className="text-sm text-rose-300">Error loading exceptions: {error}</p>
          </div>
        )}

        {loading ? (
          <div className="flex justify-center items-center h-64">
            <Loader2 className="h-8 w-8 animate-spin text-emerald-400" />
          </div>
        ) : (
          <div className="bg-slate-900/40 border border-slate-800 text-slate-200 shadow overflow-hidden sm:rounded-md">
            <ul className="divide-y divide-slate-800">
              {exceptions.length === 0 ? (
                <li className="px-6 py-4 text-center text-slate-400">No exception requests found</li>
              ) : (
                exceptions.map((exc) => (
                  <li key={exc.id}>
                    <div className="px-4 py-4 sm:px-6 hover:bg-slate-800/50">
                      <div className="flex items-center justify-between cursor-pointer" onClick={() => setExpandedException(expandedException === exc.id ? null : exc.id)}>
                        <div className="flex items-center">
                          <div className="flex-shrink-0">
                            <CheckSquare className="h-6 w-6 text-slate-400" />
                          </div>
                          <div className="ml-4">
                            <div className="text-sm font-medium text-cyan-400 truncate">
                              {exc.control_title} ({exc.asset_hostname})
                            </div>
                            <div className="flex text-sm text-slate-400">
                              Reason: {exc.reason}
                            </div>
                          </div>
                        </div>
                        <div className="mt-4 flex-shrink-0 sm:mt-0 sm:ml-5 flex items-center space-x-4">
                          <span className={`px-2 inline-flex text-xs leading-5 font-semibold rounded-full ${
                            exc.status === 'approved'
                              ? 'bg-emerald-900/50 text-emerald-300'
                              : exc.status === 'rejected' || exc.status === 'revoked'
                              ? 'bg-rose-900/50 text-rose-300'
                              : exc.status === 'expired'
                              ? 'bg-slate-700 text-slate-300'
                              : 'bg-amber-900/50 text-amber-300'
                          }`}>
                            {exc.status}
                          </span>
                          {expandedException === exc.id ? <ChevronUp className="h-5 w-5 text-slate-400" /> : <ChevronDown className="h-5 w-5 text-slate-400" />}
                        </div>
                      </div>
                      
                      {expandedException === exc.id && (
                        <div className="mt-4 pl-10 border-t border-slate-800 pt-4">
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm text-slate-300">
                            <div>
                              <p className="font-semibold text-slate-100">Business Justification</p>
                              <p className="mt-1">{exc.business_justification || 'N/A'}</p>
                            </div>
                            <div>
                              <p className="font-semibold text-slate-100">Compensating Control</p>
                              <p className="mt-1">{exc.compensating_control || 'N/A'}</p>
                            </div>
                            <div>
                              <p className="font-semibold text-slate-100">Valid Until</p>
                              <p className="mt-1">{new Date(exc.valid_until).toLocaleDateString()}</p>
                            </div>
                          </div>

                          {exc.status === 'requested' && canApprove && (
                            <div className="mt-4 space-y-3" onClick={(e) => e.stopPropagation()}>
                              <div>
                                <label className="block text-sm font-medium text-slate-300 mb-1">Review comments</label>
                                <textarea
                                  className="block w-full border border-slate-700 rounded-md shadow-sm p-2 text-sm bg-slate-950 text-slate-200"
                                  rows={2}
                                  placeholder="Optional comments for approve/reject…"
                                  value={reviewComments[exc.id] || ''}
                                  onChange={(e) => setReviewComments((prev) => ({ ...prev, [exc.id]: e.target.value }))}
                                />
                              </div>
                              <div className="flex space-x-2">
                                <button
                                  type="button"
                                  disabled={reviewLoading[exc.id]}
                                  onClick={() => handleReview(exc.id, 'approved')}
                                  className="inline-flex items-center px-3 py-1.5 border border-transparent rounded-md shadow-sm text-sm text-white bg-green-600 hover:bg-green-700 disabled:opacity-50"
                                >
                                  {reviewLoading[exc.id] ? <Loader2 className="h-4 w-4 animate-spin" /> : <><Check className="h-4 w-4 mr-1" /> Approve</>}
                                </button>
                                <button
                                  type="button"
                                  disabled={reviewLoading[exc.id]}
                                  onClick={() => handleReview(exc.id, 'rejected')}
                                  className="inline-flex items-center px-3 py-1.5 border border-transparent rounded-md shadow-sm text-sm text-white bg-red-600 hover:bg-red-700 disabled:opacity-50"
                                >
                                  <X className="h-4 w-4 mr-1" /> Reject
                                </button>
                              </div>
                            </div>
                          )}
                          {exc.status === 'approved' && canApprove && (
                            <div className="mt-4" onClick={(e) => e.stopPropagation()}>
                              <button
                                type="button"
                                disabled={reviewLoading[exc.id]}
                                onClick={() => handleRevoke(exc.id)}
                                className="inline-flex items-center px-3 py-1.5 border border-transparent rounded-md shadow-sm text-sm text-white bg-rose-700 hover:bg-rose-800 disabled:opacity-50"
                              >
                                {reviewLoading[exc.id] ? <Loader2 className="h-4 w-4 animate-spin" /> : <><Ban className="h-4 w-4 mr-1" /> Revoke</>}
                              </button>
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
      </div>
    </Layout>
  );
}
