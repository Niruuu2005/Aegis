/**
 * AEGIS Asset Groups Page
 * Logical asset clustering for targeted compliance scans and reporting
 * Rethemed to Swiss editorial / Linear aesthetic.
 */

import React, { useState, useEffect } from 'react';
import { Boxes, Plus, Search, Server, RotateCw } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import * as api from '../../services/api';
import { AssetGroup, Asset } from '../../types';
import { Modal } from '../common/Modal';
import { Drawer } from '../common/Drawer';

export const AssetGroupsPage: React.FC = () => {
  const { hasPermission } = useAuth();
  const { showSuccess, showError } = useToast();

  const [groups, setGroups] = useState<AssetGroup[]>([]);
  const [allAssets, setAllAssets] = useState<Asset[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  const [selectedGroup, setSelectedGroup] = useState<AssetGroup | null>(null);
  const [isCreateOpen, setIsCreateOpen] = useState(false);

  // Form state
  const [newGroup, setNewGroup] = useState({
    name: '',
    description: '',
    query: '',
    selectedAssetIds: [] as string[],
  });

  const fetchData = async () => {
    setLoading(true);
    try {
      const [grpList, astRes] = await Promise.all([
        api.getAssetGroups(),
        api.getAssets({ limit: 100 }),
      ]);
      setGroups(grpList || []);
      setAllAssets(astRes.assets || []);
    } catch (err: any) {
      showError('Failed to load asset groups', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const handleCreateGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const created = await api.createAssetGroup({
        name: newGroup.name,
        description: newGroup.description,
        query: newGroup.query || undefined,
        asset_ids: newGroup.selectedAssetIds,
      });
      showSuccess('Group Created', `Created asset group "${created.name}"`);
      setIsCreateOpen(false);
      setNewGroup({ name: '', description: '', query: '', selectedAssetIds: [] });
      fetchData();
    } catch (err) {
      showError('Failed to create group', err);
    }
  };

  const filteredGroups = groups.filter((g) => {
    if (!search) return true;
    const q = search.toLowerCase();
    return g.name.toLowerCase().includes(q) || g.description.toLowerCase().includes(q);
  });

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-4 pb-4 border-b border-line">
        <div>
          <h2 className="text-xl font-medium tracking-tight text-fg">
            Asset Groups & Scopes
          </h2>
          <p className="text-xs text-muted mt-1">
            Define logical boundaries for automated scan batches, compliance baselines, and ownership.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={fetchData}
            className="px-3 py-1.5 rounded-[4px] border border-line-strong bg-transparent hover:bg-raised text-fg text-xs font-medium flex items-center gap-1.5"
            title="Refresh groups"
          >
            <RotateCw className="w-3.5 h-3.5 text-muted" />
            <span>Refresh</span>
          </button>

          {hasPermission('asset.write') && (
            <button
              onClick={() => setIsCreateOpen(true)}
              className="px-3.5 py-1.5 rounded-[4px] bg-accent hover:bg-accent-hover text-on-accent font-medium text-xs transition flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              New Asset Group
            </button>
          )}
        </div>
      </div>

      {/* Search */}
      <div className="relative max-w-md">
        <Search className="w-3.5 h-3.5 text-muted absolute left-3 top-2.5" />
        <input
          type="text"
          placeholder="Filter groups by name or description..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full pl-9 pr-3 py-1.5 rounded-[4px] border border-line-strong bg-raised text-fg text-xs focus:outline-none focus:border-accent font-mono"
        />
      </div>

      {/* Grid of Groups */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {loading ? (
          <div className="col-span-full py-12 text-center text-muted font-mono">
            <RotateCw className="w-4 h-4 animate-spin mx-auto mb-2 text-accent" />
            Loading asset groups...
          </div>
        ) : filteredGroups.length === 0 ? (
          <div className="col-span-full py-12 text-center text-muted font-mono">
            No asset groups found.
          </div>
        ) : (
          filteredGroups.map((grp) => (
            <div
              key={grp.id}
              onClick={() => setSelectedGroup(grp)}
              className="p-5 rounded-[4px] bg-surface border border-line hover:border-line-strong transition cursor-pointer flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between mb-2">
                  <div className="w-7 h-7 rounded-[2px] bg-raised text-accent flex items-center justify-center">
                    <Boxes className="w-3.5 h-3.5" />
                  </div>
                  <span className="text-[11px] font-mono px-2 py-0.5 rounded-[2px] bg-raised text-muted border border-line">
                    {grp.asset_count || grp.asset_ids?.length || 0} Assets
                  </span>
                </div>
                <h3 className="text-sm font-medium text-fg">
                  {grp.name}
                </h3>
                <p className="text-xs text-muted mt-1 line-clamp-2">
                  {grp.description}
                </p>
              </div>

              <div className="mt-4 pt-3 border-t border-line text-[11px] flex items-center justify-between text-muted">
                <span className="truncate max-w-[200px] font-mono">
                  {grp.query ? `Query: ${grp.query}` : 'Manual Assignment'}
                </span>
                <span className="text-fg font-medium font-mono">Inspect →</span>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Inspect Group Drawer */}
      <Drawer
        isOpen={!!selectedGroup}
        onClose={() => setSelectedGroup(null)}
        title={selectedGroup?.name || 'Asset Group'}
        subtitle={`ID: ${selectedGroup?.id}`}
      >
        {selectedGroup && (
          <div className="space-y-5 text-xs">
            <div>
              <h4 className="font-medium text-fg mb-1">Description</h4>
              <p className="text-muted bg-surface p-3 rounded-[4px] border border-line leading-relaxed">
                {selectedGroup.description}
              </p>
            </div>

            {selectedGroup.query && (
              <div>
                <h4 className="font-medium text-fg mb-1">
                  Dynamic Selection Query
                </h4>
                <code className="block p-3 rounded-[4px] bg-surface text-fg font-mono text-xs border border-line">
                  {selectedGroup.query}
                </code>
              </div>
            )}

            <div>
              <h4 className="font-medium text-fg mb-2">
                Member Assets ({selectedGroup.asset_ids?.length || 0})
              </h4>
              <div className="space-y-2">
                {selectedGroup.asset_ids && selectedGroup.asset_ids.length > 0 ? (
                  selectedGroup.asset_ids.map((id) => {
                    const ast = allAssets.find((a) => a.id === id);
                    return (
                      <div
                        key={id}
                        className="p-3 rounded-[4px] border border-line bg-surface flex items-center justify-between"
                      >
                        <div className="flex items-center gap-2">
                          <Server className="w-3.5 h-3.5 text-accent" />
                          <span className="font-medium text-fg">
                            {ast?.name || id}
                          </span>
                        </div>
                        <span className="text-[11px] font-mono text-muted">
                          {ast?.ip_address || ast?.technology_type || 'Active'}
                        </span>
                      </div>
                    );
                  })
                ) : (
                  <p className="text-muted p-4 text-center">No explicit member IDs assigned.</p>
                )}
              </div>
            </div>
          </div>
        )}
      </Drawer>

      {/* Create Group Modal */}
      <Modal
        isOpen={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        title="Create New Asset Group"
        description="Bundle infrastructure assets for recurring policy audits."
      >
        <form onSubmit={handleCreateGroup} className="space-y-3.5 text-xs">
          <div>
            <label className="block font-medium text-fg mb-1">
              Group Name
            </label>
            <input
              type="text"
              required
              placeholder="e.g. EU GDPR Production Databases"
              value={newGroup.name}
              onChange={(e) => setNewGroup({ ...newGroup, name: e.target.value })}
              className="w-full px-3 py-1.5 rounded-[4px] border border-line-strong bg-raised text-fg focus:outline-none focus:border-accent"
            />
          </div>

          <div>
            <label className="block font-medium text-fg mb-1">
              Description
            </label>
            <textarea
              rows={2}
              required
              placeholder="Systems in EU region handling customer PII..."
              value={newGroup.description}
              onChange={(e) => setNewGroup({ ...newGroup, description: e.target.value })}
              className="w-full px-3 py-1.5 rounded-[4px] border border-line-strong bg-raised text-fg focus:outline-none focus:border-accent"
            />
          </div>

          <div>
            <label className="block font-medium text-fg mb-1">
              Dynamic Query Filter (Optional)
            </label>
            <input
              type="text"
              placeholder="e.g. environment:production AND technology_type:postgres_db"
              value={newGroup.query}
              onChange={(e) => setNewGroup({ ...newGroup, query: e.target.value })}
              className="w-full px-3 py-1.5 rounded-[4px] border border-line-strong bg-raised text-fg font-mono text-[11px] focus:outline-none focus:border-accent"
            />
          </div>

          <div>
            <label className="block font-medium text-fg mb-1">
              Select Assets Manually
            </label>
            <div className="max-h-40 overflow-y-auto border border-line rounded-[4px] p-2 space-y-1.5 bg-surface">
              {allAssets.map((ast) => {
                const checked = newGroup.selectedAssetIds.includes(ast.id);
                return (
                  <label
                    key={ast.id}
                    className="flex items-center gap-2 p-1 rounded-[2px] hover:bg-raised cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) => {
                        if (e.target.checked) {
                          setNewGroup({
                            ...newGroup,
                            selectedAssetIds: [...newGroup.selectedAssetIds, ast.id],
                          });
                        } else {
                          setNewGroup({
                            ...newGroup,
                            selectedAssetIds: newGroup.selectedAssetIds.filter((id) => id !== ast.id),
                          });
                        }
                      }}
                      className="rounded-[2px] text-accent focus:ring-0"
                    />
                    <span className="font-medium text-fg">{ast.name}</span>
                    <span className="text-[10px] text-muted font-mono">({ast.technology_type})</span>
                  </label>
                );
              })}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-line">
            <button
              type="button"
              onClick={() => setIsCreateOpen(false)}
              className="px-3 py-1.5 rounded-[4px] text-muted hover:text-fg"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-1.5 rounded-[4px] bg-accent hover:bg-accent-hover text-on-accent font-medium"
            >
              Save Group
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
