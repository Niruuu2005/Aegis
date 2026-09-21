import React, { useEffect, useState } from 'react';
import { api } from '../api';
import { FileText, Loader2, Plus, X, Edit2, ChevronDown, ChevronUp, Trash2 } from 'lucide-react';
import Layout from '../components/Layout';
import { useAuth } from '../context/AuthContext';
import { TECHNOLOGY_TYPES, SEVERITY_LEVELS } from '../constants/enums';

const emptyControl = {
  control_code: '',
  title: '',
  description: '',
  severity: 'medium',
  expected_value: '{"state":"valid"}',
  check_logic: '{"plugin":"fixture-linux","rule":"ssh_permit_root_login","fixture_key":"hostname"}',
  remediation: '',
  enabled: true
};

export default function Policies() {
  const { hasPermission } = useAuth();
  const canCreate = hasPermission('policy.create');
  const canUpdate = hasPermission('policy.update');
  const canPublish = hasPermission('policy.publish');

  const [policies, setPolicies] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [showModal, setShowModal] = useState(false);
  const [expandedPolicy, setExpandedPolicy] = useState(null);
  const [editingPolicy, setEditingPolicy] = useState(null);
  const [newPolicy, setNewPolicy] = useState({ name: '', description: '', technology_type: 'linux', change_summary: 'Initial draft' });
  const [submitLoading, setSubmitLoading] = useState(false);

  const [versionControls, setVersionControls] = useState({});
  const [controlsLoading, setControlsLoading] = useState({});
  const [showControlModal, setShowControlModal] = useState(false);
  const [controlVersionId, setControlVersionId] = useState(null);
  const [controlVersionStatus, setControlVersionStatus] = useState('draft');
  const [newControl, setNewControl] = useState(emptyControl);

  const fetchPolicies = async () => {
    try {
      setLoading(true);
      const data = await api.get('/policies');
      setPolicies(data || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPolicies();
  }, []);

  const loadControls = async (versionId) => {
    setControlsLoading((prev) => ({ ...prev, [versionId]: true }));
    try {
      const rows = await api.get(`/policy-versions/${versionId}/controls`);
      setVersionControls((prev) => ({ ...prev, [versionId]: rows || [] }));
    } catch (err) {
      alert(`Error loading controls: ${err.message}`);
    } finally {
      setControlsLoading((prev) => ({ ...prev, [versionId]: false }));
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSubmitLoading(true);
    try {
      if (editingPolicy) {
        await api.patch(`/policies/${editingPolicy.id}`, newPolicy);
      } else {
        await api.post('/policies', newPolicy);
      }
      setShowModal(false);
      setNewPolicy({ name: '', description: '', technology_type: 'linux', change_summary: 'Initial draft' });
      setEditingPolicy(null);
      fetchPolicies();
    } catch (err) {
      alert(`Error saving policy: ${err.message}`);
    } finally {
      setSubmitLoading(false);
    }
  };

  const handleEdit = (policy) => {
    setEditingPolicy(policy);
    setNewPolicy({
      name: policy.name || '',
      description: policy.description || '',
      technology_type: policy.technology_type || 'linux',
      change_summary: ''
    });
    setShowModal(true);
  };

  const handleCreateVersion = async (policyId) => {
    const changeSummary = prompt('Enter a change summary for the new draft version:');
    if (!changeSummary) return;
    try {
      await api.post(`/policies/${policyId}/versions`, { change_summary: changeSummary });
      fetchPolicies();
    } catch (err) {
      alert(`Error creating version: ${err.message}`);
    }
  };

  const handlePublishVersion = async (versionId) => {
    if (!confirm('Are you sure you want to publish this draft version?')) return;
    try {
      await api.post(`/policy-versions/${versionId}/publish`);
      fetchPolicies();
      await loadControls(versionId);
    } catch (err) {
      alert(`Error publishing version: ${err.message}`);
    }
  };

  const openAddControl = (version) => {
    setControlVersionId(version.id);
    setControlVersionStatus(version.status);
    setNewControl(emptyControl);
    setShowControlModal(true);
  };

  const handleSaveControl = async (e) => {
    e.preventDefault();
    if (controlVersionStatus !== 'draft') {
      alert('Only draft versions can be modified');
      return;
    }
    setSubmitLoading(true);
    try {
      let expected_value = {};
      let check_logic = {};
      try {
        expected_value = JSON.parse(newControl.expected_value || '{}');
        check_logic = JSON.parse(newControl.check_logic || '{}');
      } catch {
        alert('expected_value and check_logic must be valid JSON');
        setSubmitLoading(false);
        return;
      }
      await api.post(`/policy-versions/${controlVersionId}/controls`, {
        control_code: newControl.control_code,
        title: newControl.title,
        description: newControl.description,
        severity: newControl.severity,
        expected_value,
        check_logic,
        remediation: newControl.remediation,
        enabled: newControl.enabled
      });
      setShowControlModal(false);
      await loadControls(controlVersionId);
    } catch (err) {
      alert(`Error saving control: ${err.message}`);
    } finally {
      setSubmitLoading(false);
    }
  };

  const handleDeleteControl = async (controlId, versionId, versionStatus) => {
    if (versionStatus !== 'draft') {
      alert('Only draft versions can be modified');
      return;
    }
    if (!confirm('Delete this control?')) return;
    try {
      await api.delete(`/controls/${controlId}`);
      await loadControls(versionId);
    } catch (err) {
      alert(`Error deleting control: ${err.message}`);
    }
  };

  const handleToggleExpand = async (policy) => {
    const next = expandedPolicy === policy.id ? null : policy.id;
    setExpandedPolicy(next);
    if (next) {
      for (const v of policy.versions || []) {
        if (!versionControls[v.id]) {
          await loadControls(v.id);
        }
      }
    }
  };

  const inputClass = 'mt-1 block w-full border border-slate-700 rounded-md shadow-sm p-2 bg-slate-950 text-slate-200';

  return (
    <Layout>
      <div className="px-4 py-6 sm:px-0 relative">
        <div className="flex justify-between items-center mb-6">
          <h1 className="text-2xl font-semibold text-slate-100">Security Policies</h1>
          {canCreate && (
            <button
              onClick={() => { setEditingPolicy(null); setNewPolicy({ name: '', description: '', technology_type: 'linux', change_summary: 'Initial draft' }); setShowModal(true); }}
              className="inline-flex items-center px-4 py-2 border border-transparent shadow-sm text-sm font-medium rounded-md text-white bg-emerald-600 hover:bg-emerald-500"
            >
              <Plus className="-ml-1 mr-2 h-4 w-4" />
              Create Policy
            </button>
          )}
        </div>

        {error && (
          <div className="mb-4 bg-rose-950/40 border-l-4 border-rose-500 p-4">
            <p className="text-sm text-rose-300">Error loading policies: {error}</p>
          </div>
        )}

        {loading ? (
          <div className="flex justify-center items-center h-64">
            <Loader2 className="h-8 w-8 animate-spin text-emerald-400" />
          </div>
        ) : (
          <div className="bg-slate-900/40 border border-slate-800 text-slate-200 shadow overflow-hidden sm:rounded-md">
            <ul className="divide-y divide-slate-800">
              {policies.length === 0 ? (
                <li className="px-6 py-4 text-center text-slate-400">No policies found</li>
              ) : (
                policies.map((policy) => (
                  <li key={policy.id}>
                    <div className="px-4 py-4 sm:px-6 hover:bg-slate-800/50">
                      <div className="flex items-center justify-between cursor-pointer" onClick={() => handleToggleExpand(policy)}>
                        <div className="flex items-center">
                          <div className="flex-shrink-0">
                            <FileText className="h-6 w-6 text-slate-400" />
                          </div>
                          <div className="ml-4">
                            <div className="text-sm font-medium text-cyan-400 truncate">
                              {policy.name}
                            </div>
                            <div className="flex text-sm text-slate-400">
                              {policy.technology_type} • v{policy.latest_version?.version_number || '1'}
                            </div>
                          </div>
                        </div>
                        <div className="mt-4 flex-shrink-0 sm:mt-0 sm:ml-5 flex items-center space-x-4">
                          <span className={`px-2 inline-flex text-xs leading-5 font-semibold rounded-full ${
                            policy.status === 'active'
                              ? 'bg-emerald-900/50 text-emerald-300'
                              : 'bg-slate-800 text-slate-300'
                          }`}>
                            {policy.status}
                          </span>
                          {canUpdate && (
                            <button onClick={(e) => { e.stopPropagation(); handleEdit(policy); }} className="text-slate-400 hover:text-cyan-400" aria-label="Edit policy">
                              <Edit2 className="h-5 w-5" />
                            </button>
                          )}
                          {expandedPolicy === policy.id ? <ChevronUp className="h-5 w-5 text-slate-400" /> : <ChevronDown className="h-5 w-5 text-slate-400" />}
                        </div>
                      </div>

                      {expandedPolicy === policy.id && (
                        <div className="mt-4 pl-10 border-t border-slate-800 pt-4 space-y-4">
                          <div className="flex justify-between items-center mb-2">
                            <h4 className="text-sm font-medium text-slate-100">Versions:</h4>
                            {canUpdate && (
                              <button onClick={() => handleCreateVersion(policy.id)} className="text-xs text-cyan-400 hover:text-cyan-300">
                                + Create Draft Version
                              </button>
                            )}
                          </div>
                          <ul className="text-sm text-slate-300 space-y-3">
                            {policy.versions?.map(v => (
                              <li key={v.id} className="bg-slate-950/50 border border-slate-800 p-3 rounded">
                                <div className="flex justify-between items-center">
                                  <div>
                                    <span className="font-medium">v{v.version_number}</span> - {v.change_summary}
                                    <span className={`ml-2 px-2 inline-flex text-xs leading-5 font-semibold rounded-full ${
                                      v.status === 'published' ? 'bg-emerald-900/50 text-emerald-300' : 'bg-amber-900/50 text-amber-300'
                                    }`}>
                                      {v.status}
                                    </span>
                                  </div>
                                  <div className="flex gap-2">
                                    {v.status === 'draft' && (
                                      <>
                                        {canUpdate && (
                                          <button onClick={() => openAddControl(v)} className="text-xs bg-slate-700 text-white px-2 py-1 rounded hover:bg-slate-600">
                                            Add Control
                                          </button>
                                        )}
                                        {canPublish && (
                                          <button onClick={() => handlePublishVersion(v.id)} className="text-xs bg-emerald-600 text-white px-2 py-1 rounded hover:bg-emerald-500">
                                            Publish
                                          </button>
                                        )}
                                      </>
                                    )}
                                  </div>
                                </div>
                                <div className="mt-2">
                                  {controlsLoading[v.id] ? (
                                    <Loader2 className="h-4 w-4 animate-spin" />
                                  ) : (
                                    <ul className="space-y-1 text-xs">
                                      {(versionControls[v.id] || []).map((c) => (
                                        <li key={c.id} className="flex justify-between items-center border border-slate-700 rounded px-2 py-1">
                                          <span>
                                            <strong>{c.control_code}</strong> — {c.title} ({c.severity})
                                            {!c.enabled && <em className="ml-1 text-slate-500">disabled</em>}
                                          </span>
                                          {v.status === 'draft' && canUpdate && (
                                            <button onClick={() => handleDeleteControl(c.id, v.id, v.status)} className="text-rose-400 hover:text-rose-300" aria-label="Delete control">
                                              <Trash2 className="h-3.5 w-3.5" />
                                            </button>
                                          )}
                                        </li>
                                      ))}
                                      {(versionControls[v.id] || []).length === 0 && (
                                        <li className="text-slate-500">No controls yet</li>
                                      )}
                                    </ul>
                                  )}
                                </div>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  </li>
                ))
              )}
            </ul>
          </div>
        )}

        {showModal && ((editingPolicy && canUpdate) || (!editingPolicy && canCreate)) && (
          <div className="fixed z-10 inset-0 overflow-y-auto">
            <div className="flex items-end justify-center min-h-screen pt-4 px-4 pb-20 text-center sm:block sm:p-0">
              <div className="fixed inset-0 transition-opacity" aria-hidden="true">
                <div className="absolute inset-0 bg-black/70"></div>
              </div>
              <span className="hidden sm:inline-block sm:align-middle sm:h-screen" aria-hidden="true">&#8203;</span>
              <div className="inline-block align-bottom bg-slate-900 border border-slate-800 rounded-lg text-left overflow-hidden shadow-xl transform transition-all sm:my-8 sm:align-middle sm:max-w-lg sm:w-full">
                <form onSubmit={handleSave}>
                  <div className="px-4 pt-5 pb-4 sm:p-6 sm:pb-4">
                    <div className="flex justify-between items-center mb-4">
                      <h3 className="text-lg leading-6 font-medium text-slate-100">{editingPolicy ? 'Edit Policy' : 'Create Policy'}</h3>
                      <button type="button" onClick={() => setShowModal(false)} className="text-slate-400 hover:text-slate-200">
                        <X className="h-6 w-6" />
                      </button>
                    </div>
                    <div className="mt-2 space-y-4">
                      <div>
                        <label className="block text-sm font-medium text-slate-300">Name</label>
                        <input type="text" required className={inputClass} value={newPolicy.name} onChange={e => setNewPolicy({...newPolicy, name: e.target.value})} />
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-slate-300">Description</label>
                        <textarea required className={inputClass} value={newPolicy.description} onChange={e => setNewPolicy({...newPolicy, description: e.target.value})} />
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-slate-300">Technology Type</label>
                        <select className={inputClass} value={newPolicy.technology_type} onChange={e => setNewPolicy({...newPolicy, technology_type: e.target.value})}>
                          {TECHNOLOGY_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
                        </select>
                      </div>
                      {!editingPolicy && (
                        <div>
                          <label className="block text-sm font-medium text-slate-300">Change Summary</label>
                          <input type="text" required className={inputClass} value={newPolicy.change_summary} onChange={e => setNewPolicy({...newPolicy, change_summary: e.target.value})} />
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="bg-slate-950/60 px-4 py-3 sm:px-6 sm:flex sm:flex-row-reverse border-t border-slate-800">
                    <button type="submit" disabled={submitLoading} className="w-full inline-flex justify-center rounded-md border border-transparent shadow-sm px-4 py-2 bg-emerald-600 text-base font-medium text-white hover:bg-emerald-500 focus:outline-none sm:ml-3 sm:w-auto sm:text-sm">
                      {submitLoading ? <Loader2 className="animate-spin h-5 w-5" /> : 'Save Policy'}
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

        {showControlModal && canUpdate && (
          <div className="fixed z-20 inset-0 overflow-y-auto">
            <div className="flex items-end justify-center min-h-screen pt-4 px-4 pb-20 text-center sm:block sm:p-0">
              <div className="fixed inset-0 bg-black/70" aria-hidden="true"></div>
              <div className="inline-block align-bottom bg-slate-900 border border-slate-800 rounded-lg text-left overflow-hidden shadow-xl transform transition-all sm:my-8 sm:align-middle sm:max-w-lg sm:w-full relative">
                <form onSubmit={handleSaveControl}>
                  <div className="px-4 pt-5 pb-4 sm:p-6 space-y-3">
                    <div className="flex justify-between items-center">
                      <h3 className="text-lg font-medium text-slate-100">Add Control</h3>
                      <button type="button" onClick={() => setShowControlModal(false)}><X className="h-5 w-5 text-slate-400" /></button>
                    </div>
                    <input required placeholder="Control code" className="w-full border border-slate-700 rounded p-2 bg-slate-950 text-slate-200" value={newControl.control_code} onChange={(e) => setNewControl({ ...newControl, control_code: e.target.value })} />
                    <input required placeholder="Title" className="w-full border border-slate-700 rounded p-2 bg-slate-950 text-slate-200" value={newControl.title} onChange={(e) => setNewControl({ ...newControl, title: e.target.value })} />
                    <textarea placeholder="Description" className="w-full border border-slate-700 rounded p-2 bg-slate-950 text-slate-200" value={newControl.description} onChange={(e) => setNewControl({ ...newControl, description: e.target.value })} />
                    <select className="w-full border border-slate-700 rounded p-2 bg-slate-950 text-slate-200" value={newControl.severity} onChange={(e) => setNewControl({ ...newControl, severity: e.target.value })}>
                      {SEVERITY_LEVELS.map((s) => <option key={s} value={s}>{s}</option>)}
                    </select>
                    <textarea required placeholder="expected_value JSON" className="w-full border border-slate-700 rounded p-2 font-mono text-xs bg-slate-950 text-slate-200" rows={3} value={newControl.expected_value} onChange={(e) => setNewControl({ ...newControl, expected_value: e.target.value })} />
                    <textarea required placeholder="check_logic JSON" className="w-full border border-slate-700 rounded p-2 font-mono text-xs bg-slate-950 text-slate-200" rows={3} value={newControl.check_logic} onChange={(e) => setNewControl({ ...newControl, check_logic: e.target.value })} />
                    <input placeholder="Remediation" className="w-full border border-slate-700 rounded p-2 bg-slate-950 text-slate-200" value={newControl.remediation} onChange={(e) => setNewControl({ ...newControl, remediation: e.target.value })} />
                  </div>
                  <div className="bg-slate-950/60 px-4 py-3 flex justify-end gap-2 border-t border-slate-800">
                    <button type="button" onClick={() => setShowControlModal(false)} className="px-3 py-2 border border-slate-700 rounded text-slate-200">Cancel</button>
                    <button type="submit" disabled={submitLoading} className="px-3 py-2 bg-emerald-600 text-white rounded">{submitLoading ? 'Saving…' : 'Save Control'}</button>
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
