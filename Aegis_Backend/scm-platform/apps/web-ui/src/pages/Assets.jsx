import React, { useEffect, useState } from 'react';
import { api } from '../api';
import { Server, Loader2, Plus, X, Edit2, Trash2 } from 'lucide-react';
import Layout from '../components/Layout';
import { useAuth } from '../context/AuthContext';
import { TECHNOLOGY_TYPES, ENVIRONMENTS, CRITICALITIES, ASSET_STATUSES } from '../constants/enums';

export default function Assets() {
  const { user, hasPermission } = useAuth();
  const [assets, setAssets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [filters, setFilters] = useState({ environment: '', criticality: '', status: '' });

  const [showModal, setShowModal] = useState(false);
  const [editingAsset, setEditingAsset] = useState(null);
  const [users, setUsers] = useState([]);
  const [newAsset, setNewAsset] = useState({ 
    hostname: '', 
    ip_address: '', 
    technology_type: 'linux', 
    environment: 'dev',
    criticality: 'medium',
    owner_user_id: '',
    fallback_owner_user_id: ''
  });
  const [submitLoading, setSubmitLoading] = useState(false);

  const canWrite = hasPermission('asset.write');
  const canDecommission = hasPermission('asset.decommission');

  const fetchAssets = async (currentFilters = filters) => {
    try {
      setLoading(true);
      const query = new URLSearchParams();
      if (currentFilters.environment) query.append('environment', currentFilters.environment);
      if (currentFilters.criticality) query.append('criticality', currentFilters.criticality);
      if (currentFilters.status) query.append('status', currentFilters.status);
      const data = await api.get(`/assets?${query.toString()}`);
      setAssets(data || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const fetchUsers = async () => {
    try {
      const data = await api.get('/users');
      setUsers(data || []);
    } catch (err) {
      console.error('Failed to load users list:', err);
    }
  };

  useEffect(() => {
    fetchAssets();
    fetchUsers();
  }, []);

  const handleSave = async (e) => {
    e.preventDefault();
    setSubmitLoading(true);
    
    const payload = {
      hostname: newAsset.hostname,
      ip_address: newAsset.ip_address,
      technology_type: newAsset.technology_type,
      environment: newAsset.environment,
      criticality: newAsset.criticality,
      owner_user_id: newAsset.owner_user_id || user?.id,
    };
    
    if (newAsset.fallback_owner_user_id) {
      payload.fallback_owner_user_id = newAsset.fallback_owner_user_id;
    }
    
    try {
      if (editingAsset) {
        await api.patch(`/assets/${editingAsset.id}`, payload);
      } else {
        await api.post('/assets', payload);
      }
      setShowModal(false);
      setNewAsset({
        hostname: '',
        ip_address: '',
        technology_type: 'linux',
        environment: 'dev',
        criticality: 'medium',
        owner_user_id: user?.id || '',
        fallback_owner_user_id: ''
      });
      setEditingAsset(null);
      fetchAssets();
    } catch (err) {
      alert(`Error saving asset: ${err.message}`);
    } finally {
      setSubmitLoading(false);
    }
  };

  const handleEdit = (asset) => {
    setEditingAsset(asset);
    setNewAsset({
      hostname: asset.hostname || '',
      ip_address: asset.ip_address || '',
      technology_type: asset.technology_type || 'linux',
      environment: asset.environment || 'dev',
      criticality: asset.criticality || 'medium',
      owner_user_id: asset.owner_user_id || '',
      fallback_owner_user_id: asset.fallback_owner_user_id || ''
    });
    setShowModal(true);
  };

  const handleDelete = async (id) => {
    if (!confirm('Are you sure you want to decommission this asset?')) return;
    try {
      await api.delete(`/assets/${id}`);
      fetchAssets();
    } catch (err) {
      alert(`Error: ${err.message}`);
    }
  };

  const selectClass = 'border border-slate-700 rounded-md shadow-sm p-2 text-sm bg-slate-950 text-slate-200';
  const inputClass = 'mt-1 block w-full border border-slate-700 rounded-md shadow-sm p-2 bg-slate-950 text-slate-200';

  return (
    <Layout>
      <div className="px-4 py-6 sm:px-0 relative">
        <div className="flex justify-between items-center mb-6 flex-wrap gap-3">
          <h1 className="text-2xl font-semibold text-slate-100">Asset Inventory</h1>
          <div className="flex space-x-4 flex-wrap gap-2">
            <select className={selectClass} value={filters.environment} onChange={e => {
              const newFilters = {...filters, environment: e.target.value};
              setFilters(newFilters);
              fetchAssets(newFilters);
            }}>
              <option value="">All Environments</option>
              {ENVIRONMENTS.map((env) => (
                <option key={env} value={env}>{env}</option>
              ))}
            </select>
            <select className={selectClass} value={filters.criticality} onChange={e => {
              const newFilters = {...filters, criticality: e.target.value};
              setFilters(newFilters);
              fetchAssets(newFilters);
            }}>
              <option value="">All Criticalities</option>
              {CRITICALITIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
            <select className={selectClass} value={filters.status} onChange={e => {
              const newFilters = {...filters, status: e.target.value};
              setFilters(newFilters);
              fetchAssets(newFilters);
            }}>
              <option value="">All Statuses</option>
              {ASSET_STATUSES.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
            {canWrite && (
              <button 
                onClick={() => { setEditingAsset(null); setNewAsset({ hostname: '', ip_address: '', technology_type: 'linux', environment: 'dev', criticality: 'medium', owner_user_id: user?.id || '', fallback_owner_user_id: '' }); setShowModal(true); }}
                className="inline-flex items-center px-4 py-2 border border-transparent shadow-sm text-sm font-medium rounded-md text-white bg-emerald-600 hover:bg-emerald-500"
              >
                <Plus className="-ml-1 mr-2 h-4 w-4" />
                Add Asset
              </button>
            )}
          </div>
        </div>
        
        {error && (
          <div className="mb-4 bg-rose-950/40 border-l-4 border-rose-500 p-4">
            <p className="text-sm text-rose-300">Error loading assets: {error}</p>
          </div>
        )}

        {loading ? (
          <div className="flex justify-center items-center h-64">
            <Loader2 className="h-8 w-8 animate-spin text-emerald-400" />
          </div>
        ) : (
          <div className="bg-slate-900/40 border border-slate-800 text-slate-200 shadow overflow-hidden sm:rounded-md">
            <ul className="divide-y divide-slate-800">
              {assets.length === 0 ? (
                <li className="px-6 py-4 text-center text-slate-400">No assets found</li>
              ) : (
                assets.map((asset) => (
                  <li key={asset.id}>
                    <div className="px-4 py-4 flex items-center sm:px-6 hover:bg-slate-800/50">
                      <div className="min-w-0 flex-1 sm:flex sm:items-center sm:justify-between">
                        <div className="flex items-center">
                          <div className="flex-shrink-0">
                            <Server className="h-6 w-6 text-slate-400" />
                          </div>
                          <div className="ml-4">
                            <div className="text-sm font-medium text-cyan-400 truncate">
                              {asset.hostname} ({asset.ip_address})
                            </div>
                            <div className="flex text-sm text-slate-400">
                              {asset.technology_type} • {asset.environment} • Criticality: {asset.criticality}
                            </div>
                          </div>
                        </div>
                        <div className="mt-4 flex-shrink-0 sm:mt-0 sm:ml-5 flex items-center space-x-4">
                          <span className={`px-2 inline-flex text-xs leading-5 font-semibold rounded-full ${
                            asset.status === 'active' 
                              ? 'bg-emerald-900/50 text-emerald-300' 
                              : 'bg-slate-800 text-slate-300'
                          }`}>
                            {asset.status}
                          </span>
                          {canWrite && (
                            <button onClick={() => handleEdit(asset)} className="text-slate-400 hover:text-cyan-400">
                              <Edit2 className="h-5 w-5" />
                            </button>
                          )}
                          {canDecommission && (
                            <button onClick={() => handleDelete(asset.id)} className="text-slate-400 hover:text-rose-400" disabled={asset.status === 'decommissioned'}>
                              <Trash2 className="h-5 w-5" />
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

        {showModal && canWrite && (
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
                      <h3 className="text-lg leading-6 font-medium text-slate-100">{editingAsset ? 'Edit Asset' : 'Add New Asset'}</h3>
                      <button type="button" onClick={() => setShowModal(false)} className="text-slate-400 hover:text-slate-200">
                        <X className="h-6 w-6" />
                      </button>
                    </div>
                    <div className="mt-2 space-y-4">
                      <div>
                        <label className="block text-sm font-medium text-slate-300">Hostname</label>
                        <input type="text" required className={inputClass} value={newAsset.hostname} onChange={e => setNewAsset({...newAsset, hostname: e.target.value})} />
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-slate-300">IP Address</label>
                        <input type="text" required className={inputClass} value={newAsset.ip_address} onChange={e => setNewAsset({...newAsset, ip_address: e.target.value})} />
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-slate-300">Technology Type</label>
                        <select className={inputClass} value={newAsset.technology_type} onChange={e => setNewAsset({...newAsset, technology_type: e.target.value})}>
                          {TECHNOLOGY_TYPES.map((t) => (
                            <option key={t} value={t}>{t}</option>
                          ))}
                        </select>
                      </div>
                      <div className="flex space-x-4">
                        <div className="flex-1">
                          <label className="block text-sm font-medium text-slate-300">Environment</label>
                          <select className={inputClass} value={newAsset.environment} onChange={e => setNewAsset({...newAsset, environment: e.target.value})}>
                            {ENVIRONMENTS.map((env) => (
                              <option key={env} value={env}>{env}</option>
                            ))}
                          </select>
                        </div>
                        <div className="flex-1">
                          <label className="block text-sm font-medium text-slate-300">Criticality</label>
                          <select className={inputClass} value={newAsset.criticality} onChange={e => setNewAsset({...newAsset, criticality: e.target.value})}>
                            {CRITICALITIES.map((c) => (
                              <option key={c} value={c}>{c}</option>
                            ))}
                          </select>
                        </div>
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-slate-300">Owner User</label>
                        <select required className={inputClass} value={newAsset.owner_user_id} onChange={e => setNewAsset({...newAsset, owner_user_id: e.target.value})}>
                          <option value="">Select Owner</option>
                          {users.map(u => (
                            <option key={u.id} value={u.id}>{u.display_name || u.username}</option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-slate-300">
                          Fallback Owner {newAsset.environment === 'prod' && <span className="text-rose-400">*</span>}
                        </label>
                        <select required={newAsset.environment === 'prod'} className={inputClass} value={newAsset.fallback_owner_user_id} onChange={e => setNewAsset({...newAsset, fallback_owner_user_id: e.target.value})}>
                          <option value="">Select Fallback Owner</option>
                          {users.map(u => (
                            <option key={u.id} value={u.id}>{u.display_name || u.username}</option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </div>
                  <div className="bg-slate-950/60 px-4 py-3 sm:px-6 sm:flex sm:flex-row-reverse border-t border-slate-800">
                    <button type="submit" disabled={submitLoading} className="w-full inline-flex justify-center rounded-md border border-transparent shadow-sm px-4 py-2 bg-emerald-600 text-base font-medium text-white hover:bg-emerald-500 focus:outline-none sm:ml-3 sm:w-auto sm:text-sm">
                      {submitLoading ? <Loader2 className="animate-spin h-5 w-5" /> : 'Save Asset'}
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
