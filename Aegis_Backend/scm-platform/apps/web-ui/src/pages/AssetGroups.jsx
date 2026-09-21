import React, { useEffect, useState } from 'react';
import { api } from '../api';
import { Users, Loader2, Plus, X, ChevronDown, ChevronUp } from 'lucide-react';
import Layout from '../components/Layout';
import { useAuth } from '../context/AuthContext';

export default function AssetGroups() {
  const { hasPermission } = useAuth();
  const canWrite = hasPermission('asset.write');
  const [groups, setGroups] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [expandedGroup, setExpandedGroup] = useState(null);
  const [showModal, setShowModal] = useState(false);
  const [newGroup, setNewGroup] = useState({ name: '', description: '', type: 'static', asset_ids: [], query: '{}' });
  const [assets, setAssets] = useState([]);
  const [submitLoading, setSubmitLoading] = useState(false);

  const fetchGroups = async () => {
    try {
      setLoading(true);
      const [data, assetsData] = await Promise.all([
        api.get('/asset-groups'),
        api.get('/assets')
      ]);
      setGroups(data || []);
      setAssets(assetsData || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchGroups();
  }, []);

  const handleCreate = async (e) => {
    e.preventDefault();
    setSubmitLoading(true);
    try {
      const payload = { ...newGroup };
      if (payload.type === 'dynamic') {
        try {
          payload.query = JSON.parse(payload.query);
        } catch (e) {
          throw new Error('Invalid JSON in query');
        }
      } else {
        delete payload.query;
      }
      
      await api.post('/asset-groups', payload);
      setShowModal(false);
      setNewGroup({ name: '', description: '', type: 'static', asset_ids: [], query: '{}' });
      fetchGroups();
    } catch (err) {
      alert(`Error creating asset group: ${err.message}`);
    } finally {
      setSubmitLoading(false);
    }
  };

  return (
    <Layout>
      <div className="px-4 py-6 sm:px-0 relative">
        <div className="flex justify-between items-center mb-6">
          <h1 className="text-2xl font-semibold text-slate-100">Asset Groups</h1>
          {canWrite && (
            <button 
              onClick={() => setShowModal(true)}
              className="inline-flex items-center px-4 py-2 border border-transparent shadow-sm text-sm font-medium rounded-md text-white bg-emerald-600 hover:bg-emerald-500"
            >
              <Plus className="-ml-1 mr-2 h-4 w-4" />
              Create Group
            </button>
          )}
        </div>
        
        {error && (
          <div className="mb-4 bg-rose-950/40 border-l-4 border-rose-500 p-4">
            <p className="text-sm text-rose-300">Error loading asset groups: {error}</p>
          </div>
        )}

        {loading ? (
          <div className="flex justify-center items-center h-64">
            <Loader2 className="h-8 w-8 animate-spin text-emerald-400" />
          </div>
        ) : (
          <div className="bg-slate-900/40 border border-slate-800 text-slate-200 shadow overflow-hidden sm:rounded-md">
            <ul className="divide-y divide-slate-800">
              {groups.length === 0 ? (
                <li className="px-6 py-4 text-center text-slate-400">No asset groups found</li>
              ) : (
                groups.map((group) => (
                  <li key={group.id}>
                    <div className="px-4 py-4 sm:px-6 hover:bg-slate-800/50">
                      <div className="flex items-center justify-between cursor-pointer" onClick={() => setExpandedGroup(expandedGroup === group.id ? null : group.id)}>
                        <div className="flex items-center">
                          <div className="flex-shrink-0">
                            <Users className="h-6 w-6 text-slate-400" />
                          </div>
                          <div className="ml-4">
                            <div className="text-sm font-medium text-cyan-400 truncate">
                              {group.name}
                            </div>
                            <div className="flex text-sm text-slate-400">
                              {group.type} • {group.member_count} members • {group.description || 'No description provided'}
                            </div>
                          </div>
                        </div>
                        <div>
                           {expandedGroup === group.id ? <ChevronUp className="h-5 w-5 text-slate-400" /> : <ChevronDown className="h-5 w-5 text-slate-400" />}
                        </div>
                      </div>
                      {expandedGroup === group.id && (
                        <div className="mt-4 pl-10 border-t border-slate-800 pt-4">
                          <h4 className="text-sm font-medium text-slate-100 mb-2">Members:</h4>
                          {group.members?.length > 0 ? (
                            <ul className="text-sm text-slate-300 space-y-1">
                              {group.members.map(m => (
                                <li key={m.id}>• {m.hostname} ({m.ip_address})</li>
                              ))}
                            </ul>
                          ) : (
                            <p className="text-sm text-slate-500">No members found.</p>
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

        {showModal && canWrite && (
          <div className="fixed z-10 inset-0 overflow-y-auto">
            <div className="flex items-end justify-center min-h-screen pt-4 px-4 pb-20 text-center sm:block sm:p-0">
              <div className="fixed inset-0 transition-opacity" aria-hidden="true">
                <div className="absolute inset-0 bg-black/70"></div>
              </div>
              <span className="hidden sm:inline-block sm:align-middle sm:h-screen" aria-hidden="true">&#8203;</span>
              <div className="inline-block align-bottom bg-slate-900 border border-slate-800 rounded-lg text-left overflow-hidden shadow-xl transform transition-all sm:my-8 sm:align-middle sm:max-w-lg sm:w-full">
                <form onSubmit={handleCreate}>
                  <div className="px-4 pt-5 pb-4 sm:p-6 sm:pb-4">
                    <div className="flex justify-between items-center mb-4">
                      <h3 className="text-lg leading-6 font-medium text-slate-100">Create Asset Group</h3>
                      <button type="button" onClick={() => setShowModal(false)} className="text-slate-400 hover:text-slate-200">
                        <X className="h-6 w-6" />
                      </button>
                    </div>
                    <div className="mt-2 space-y-4">
                      <div>
                        <label className="block text-sm font-medium text-slate-300">Name</label>
                        <input type="text" required className="mt-1 block w-full border border-slate-700 rounded-md shadow-sm p-2 bg-slate-950 text-slate-200" value={newGroup.name} onChange={e => setNewGroup({...newGroup, name: e.target.value})} />
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-slate-300">Description</label>
                        <textarea required className="mt-1 block w-full border border-slate-700 rounded-md shadow-sm p-2 bg-slate-950 text-slate-200" value={newGroup.description} onChange={e => setNewGroup({...newGroup, description: e.target.value})} />
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-slate-300">Type</label>
                        <select className="mt-1 block w-full border border-slate-700 rounded-md shadow-sm p-2 bg-slate-950 text-slate-200" value={newGroup.type} onChange={e => setNewGroup({...newGroup, type: e.target.value})}>
                          <option value="static">Static</option>
                          <option value="dynamic">Dynamic</option>
                        </select>
                      </div>
                      {newGroup.type === 'static' && (
                        <div>
                          <label className="block text-sm font-medium text-slate-300">Select Assets</label>
                          <select multiple className="mt-1 block w-full border border-slate-700 rounded-md shadow-sm p-2 bg-slate-950 text-slate-200" value={newGroup.asset_ids} onChange={e => {
                            const values = Array.from(e.target.selectedOptions, option => option.value);
                            setNewGroup({...newGroup, asset_ids: values});
                          }}>
                            {assets.map(a => (
                              <option key={a.id} value={a.id}>{a.hostname}</option>
                            ))}
                          </select>
                          <p className="mt-1 text-xs text-slate-500">Hold Ctrl/Cmd to select multiple.</p>
                        </div>
                      )}
                      {newGroup.type === 'dynamic' && (
                        <div>
                          <label className="block text-sm font-medium text-slate-300">Query (JSON)</label>
                          <textarea className="mt-1 block w-full border border-slate-700 rounded-md shadow-sm p-2 font-mono text-sm bg-slate-950 text-slate-200" value={newGroup.query} onChange={e => setNewGroup({...newGroup, query: e.target.value})} />
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="bg-slate-950/60 px-4 py-3 sm:px-6 sm:flex sm:flex-row-reverse border-t border-slate-800">
                    <button type="submit" disabled={submitLoading} className="w-full inline-flex justify-center rounded-md border border-transparent shadow-sm px-4 py-2 bg-emerald-600 text-base font-medium text-white hover:bg-emerald-500 focus:outline-none sm:ml-3 sm:w-auto sm:text-sm">
                      {submitLoading ? <Loader2 className="animate-spin h-5 w-5" /> : 'Save Group'}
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
