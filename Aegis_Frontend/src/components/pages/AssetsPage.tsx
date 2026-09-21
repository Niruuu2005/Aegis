/**
 * AEGIS Assets Page
 * Infrastructure inventory, filtering, detail drawer, credentials, and asset onboarding
 * Converted to Swiss editorial / Linear semantic tokens:
 * - Table card: --surface background, 1px --line border, 4px radius.
 * - Table header: --raised background, uppercase tracking-[0.08em] mono, --line border.
 * - Inputs, selects, filters: --raised background, 1px --line-strong border, 4px radius, font-sans/mono.
 * - Buttons: Ghost style with 1px --line-strong border or --accent filled.
 * - Scores: ScoreCell with threshold styling.
 */

import React, { useState, useEffect } from 'react';
import {
  Server,
  Plus,
  Search,
  Key,
  RotateCw,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import * as api from '../../services/api';
import { Asset, AssetCredential, Environment, Severity, AssetStatus } from '../../types';
import { SeverityBadge, StatusBadge, TechBadge } from '../common/Badge';
import { ScoreCell } from '../common/ScoreCell';
import { Modal } from '../common/Modal';
import { Drawer } from '../common/Drawer';
import { Pagination } from '../common/Pagination';

export const AssetsPage: React.FC = () => {
  const { hasPermission } = useAuth();
  const { showSuccess, showError } = useToast();

  const [assets, setAssets] = useState<Asset[]>([]);
  const [loading, setLoading] = useState(true);
  const [pagination, setPagination] = useState({ page: 1, limit: 10, total: 0 });

  // Filters
  const [search, setSearch] = useState('');
  const [filterTech, setFilterTech] = useState('');
  const [filterEnv, setFilterEnv] = useState('');
  const [filterCrit, setFilterCrit] = useState('');
  const [filterStatus, setFilterStatus] = useState('');

  // Drawers & Modals
  const [selectedAsset, setSelectedAsset] = useState<Asset | null>(null);
  const [assetCredentials, setAssetCredentials] = useState<AssetCredential[]>([]);
  const [loadingCreds, setLoadingCreds] = useState(false);
  const [isAddAssetOpen, setIsAddAssetOpen] = useState(false);
  const [isAddCredOpen, setIsAddCredOpen] = useState(false);

  // New Asset form state
  const [newAsset, setNewAsset] = useState({
    name: '',
    hostname: '',
    ip_address: '',
    technology_type: 'kubernetes',
    environment: 'production' as Environment,
    criticality: 'high' as Severity,
    status: 'active' as AssetStatus,
  });

  // New Credential form state
  const [newCred, setNewCred] = useState({
    label: '',
    username: '',
    secret: '',
    type: 'ssh_key',
  });

  const fetchAssets = async () => {
    setLoading(true);
    try {
      const res = await api.getAssets({
        technology_type: filterTech || undefined,
        environment: filterEnv || undefined,
        criticality: filterCrit || undefined,
        status: filterStatus || undefined,
        page: pagination.page,
        limit: pagination.limit,
      });
      setAssets(res.assets || []);
      setPagination(res.pagination || { page: 1, limit: 10, total: res.assets.length });
    } catch (err: any) {
      showError('Failed to load assets', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAssets();
  }, [filterTech, filterEnv, filterCrit, filterStatus, pagination.page]);

  const handleSelectAsset = async (asset: Asset) => {
    setSelectedAsset(asset);
    setLoadingCreds(true);
    try {
      const creds = await api.getAssetCredentials(asset.id);
      setAssetCredentials(creds);
    } catch (e) {
      setAssetCredentials([]);
    } finally {
      setLoadingCreds(false);
    }
  };

  const handleCreateAsset = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.createAsset(newAsset);
      showSuccess('Asset Enrolled', `Target ${newAsset.name} enrolled.`);
      setIsAddAssetOpen(false);
      setNewAsset({
        name: '',
        hostname: '',
        ip_address: '',
        technology_type: 'kubernetes',
        environment: 'production',
        criticality: 'high',
        status: 'active',
      });
      fetchAssets();
    } catch (err: any) {
      showError('Enrollment failed', err);
    }
  };

  const handleAddCredential = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAsset) return;
    try {
      await api.addAssetCredential(selectedAsset.id, newCred);
      showSuccess('Credential Stored', 'Encrypted and vaulted.');
      setIsAddCredOpen(false);
      setNewCred({ label: '', username: '', secret: '', type: 'ssh_key' });
      const creds = await api.getAssetCredentials(selectedAsset.id);
      setAssetCredentials(creds);
    } catch (err: any) {
      showError('Vault failure', err);
    }
  };

  const filteredList = assets.filter((a) => {
    if (!search.trim()) return true;
    const term = search.toLowerCase();
    return (
      a.name.toLowerCase().includes(term) ||
      a.hostname?.toLowerCase().includes(term) ||
      a.ip_address?.toLowerCase().includes(term)
    );
  });

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-4 pb-4 border-b border-line">
        <div>
          <h2 className="text-xl font-medium tracking-tight text-fg">
            Asset Inventory
          </h2>
          <p className="text-xs text-muted mt-1">
            Manage hosts, databases, kubernetes clusters, and cloud environments subject to baseline policies.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={fetchAssets}
            className="px-3 py-1.5 rounded-[4px] border border-line-strong bg-transparent hover:bg-raised text-fg text-xs font-medium flex items-center gap-1.5"
            title="Refresh assets"
          >
            <RotateCw className="w-3.5 h-3.5 text-muted" />
            <span>Refresh</span>
          </button>

          {hasPermission('asset.write') && (
            <button
              onClick={() => setIsAddAssetOpen(true)}
              className="px-3.5 py-1.5 rounded-[4px] bg-accent hover:bg-accent-hover text-on-accent font-medium text-xs transition flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              Onboard Asset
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
            placeholder="Search by asset name, host, or IP..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-3 py-1.5 rounded-[4px] border border-line-strong bg-raised text-fg focus:outline-none focus:border-accent font-mono text-xs"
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
          <option value="nginx_webserver">NGINX Edge</option>
          <option value="linux_ubuntu">Ubuntu Linux</option>
          <option value="windows_server">Windows Server</option>
          <option value="docker_host">Docker Host</option>
          <option value="aws_account">AWS Account</option>
        </select>

        <select
          value={filterEnv}
          onChange={(e) => setFilterEnv(e.target.value)}
          className="px-2.5 py-1.5 rounded-[4px] border border-line-strong bg-raised text-fg font-mono text-xs capitalize cursor-pointer focus:outline-none"
        >
          <option value="">All Environments</option>
          <option value="production">Production</option>
          <option value="staging">Staging</option>
          <option value="development">Development</option>
        </select>

        <select
          value={filterCrit}
          onChange={(e) => setFilterCrit(e.target.value)}
          className="px-2.5 py-1.5 rounded-[4px] border border-line-strong bg-raised text-fg font-mono text-xs capitalize cursor-pointer focus:outline-none"
        >
          <option value="">All Criticalities</option>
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
          <option value="active">Active</option>
          <option value="maintenance">Maintenance</option>
          <option value="decommissioned">Decommissioned</option>
        </select>
      </div>

      {/* Assets Inventory Table */}
      <div className="rounded-[4px] bg-surface border border-line overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-raised text-muted uppercase tracking-[0.08em] font-mono text-[11px] font-medium border-b border-line">
              <tr>
                <th className="px-4 py-2.5">Asset Name & Endpoint</th>
                <th className="px-4 py-2.5">Technology Type</th>
                <th className="px-4 py-2.5">Environment</th>
                <th className="px-4 py-2.5">Criticality</th>
                <th className="px-4 py-2.5 text-center">Score</th>
                <th className="px-4 py-2.5 text-center">Open Findings</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5">Owner</th>
                <th className="px-4 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {loading ? (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-muted font-mono">
                    <RotateCw className="w-4 h-4 animate-spin mx-auto mb-2 text-accent" />
                    Fetching inventory...
                  </td>
                </tr>
              ) : filteredList.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-muted font-mono">
                    No assets matched current filter criteria.
                  </td>
                </tr>
              ) : (
                filteredList.map((asset) => (
                  <tr
                    key={asset.id}
                    className="hover:bg-raised transition cursor-pointer"
                    onClick={() => handleSelectAsset(asset)}
                  >
                    <td className="px-4 py-2.5">
                      <div className="font-medium text-fg flex items-center gap-1.5">
                        <Server className="w-3.5 h-3.5 text-accent shrink-0" />
                        <span className="truncate max-w-xs">{asset.name}</span>
                      </div>
                      <div className="text-[11px] text-muted font-mono">
                        {asset.ip_address || asset.hostname || 'No endpoint IP'}
                      </div>
                    </td>
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      <TechBadge tech={asset.technology_type} />
                    </td>
                    <td className="px-4 py-2.5 whitespace-nowrap capitalize font-medium text-fg">
                      {asset.environment}
                    </td>
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      <SeverityBadge severity={asset.criticality} />
                    </td>
                    <td className="px-4 py-2.5 text-center whitespace-nowrap">
                      <ScoreCell score={asset.compliance_score} />
                    </td>
                    <td className="px-4 py-2.5 text-center whitespace-nowrap font-mono tabular-nums">
                      {asset.findings_count?.total ? (
                        <span className="font-medium text-critical">
                          {asset.findings_count.total} ({asset.findings_count.critical} crit)
                        </span>
                      ) : (
                        <span className="text-ok">0</span>
                      )}
                    </td>
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      <StatusBadge status={asset.status} />
                    </td>
                    <td className="px-4 py-2.5 whitespace-nowrap text-muted">
                      {asset.owner_name || 'SecOps Team'}
                    </td>
                    <td className="px-4 py-2.5 text-right whitespace-nowrap">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleSelectAsset(asset);
                        }}
                        className="px-2.5 py-1 rounded-[4px] border border-line-strong bg-transparent hover:bg-pressed text-fg text-xs font-mono transition"
                      >
                        Details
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

      {/* Asset Detail Drawer */}
      <Drawer
        isOpen={!!selectedAsset}
        onClose={() => setSelectedAsset(null)}
        title={selectedAsset?.name || 'Asset Details'}
        subtitle={`ID: ${selectedAsset?.id} | Technology: ${selectedAsset?.technology_type}`}
        actions={
          hasPermission('asset.decommission') &&
          selectedAsset?.status !== 'decommissioned' && (
            <button
              onClick={async () => {
                try {
                  await api.deleteAsset(selectedAsset.id);
                  showSuccess('Asset Decommissioned', `Marked ${selectedAsset.name} as decommissioned.`);
                  setSelectedAsset(null);
                  fetchAssets();
                } catch (err: any) {
                  showError('Decommission failed', err);
                }
              }}
              className="px-2.5 py-1 rounded-[4px] border border-critical text-critical hover:bg-critical-bg text-xs font-medium flex items-center gap-1 transition"
            >
              <Trash2 className="w-3.5 h-3.5" /> Decommission
            </button>
          )
        }
      >
        {selectedAsset && (
          <div className="space-y-6 text-xs">
            {/* Overview Box */}
            <div className="grid grid-cols-2 gap-3 p-4 rounded-[4px] bg-surface border border-line">
              <div>
                <span className="text-muted block text-[11px] font-mono">Hostname</span>
                <span className="font-mono font-medium text-fg">
                  {selectedAsset.hostname || 'None'}
                </span>
              </div>
              <div>
                <span className="text-muted block text-[11px] font-mono">IP Address</span>
                <span className="font-mono font-medium text-fg">
                  {selectedAsset.ip_address || 'None'}
                </span>
              </div>
              <div>
                <span className="text-muted block text-[11px] font-mono">Environment</span>
                <span className="capitalize font-medium text-fg">
                  {selectedAsset.environment}
                </span>
              </div>
              <div>
                <span className="text-muted block text-[11px] font-mono">Criticality</span>
                <SeverityBadge severity={selectedAsset.criticality} />
              </div>
              <div>
                <span className="text-muted block text-[11px] font-mono">Owner</span>
                <span className="font-medium text-fg">
                  {selectedAsset.owner_name}
                </span>
              </div>
              <div>
                <span className="text-muted block text-[11px] font-mono">Current Score</span>
                <ScoreCell score={selectedAsset.compliance_score} />
              </div>
            </div>

            {/* Tags */}
            {selectedAsset.tags && Object.keys(selectedAsset.tags).length > 0 && (
              <div>
                <h4 className="font-medium text-fg mb-2">Metadata Tags</h4>
                <div className="flex flex-wrap gap-1.5">
                  {Object.entries(selectedAsset.tags).map(([k, v]) => (
                    <span
                      key={k}
                      className="px-2 py-0.5 rounded-[3px] bg-surface border border-line-strong font-mono text-[11px] text-fg"
                    >
                      <span className="text-muted">{k}:</span> {v}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Credentials Section */}
            <div className="border-t border-line pt-4">
              <div className="flex items-center justify-between mb-3">
                <div>
                  <h4 className="font-medium text-fg">
                    Audit Credentials & Vault Keys
                  </h4>
                  <p className="text-[11px] text-muted">
                    Credentials utilized by the AEGIS scanner to inspect this target
                  </p>
                </div>
                {hasPermission('asset.write') && (
                  <button
                    onClick={() => setIsAddCredOpen(true)}
                    className="px-2.5 py-1 rounded-[4px] bg-accent hover:bg-accent-hover text-on-accent font-medium text-xs flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Credential
                  </button>
                )}
              </div>

              {loadingCreds ? (
                <div className="p-4 text-center text-muted font-mono">Loading credentials...</div>
              ) : assetCredentials.length === 0 ? (
                <div className="p-4 rounded-[4px] bg-surface border border-line text-center text-muted">
                  No automated credentials configured yet for this asset.
                </div>
              ) : (
                <div className="space-y-2">
                  {assetCredentials.map((c) => (
                    <div
                      key={c.id}
                      className="p-3 rounded-[4px] border border-line bg-surface flex items-center justify-between"
                    >
                      <div className="flex items-center gap-2.5">
                        <Key className="w-4 h-4 text-accent" />
                        <div>
                          <div className="font-medium text-fg">
                            {c.label}
                          </div>
                          <div className="text-[11px] text-muted font-mono">
                            Username: {c.username} | Type: {c.type || 'ssh_key'}
                          </div>
                        </div>
                      </div>
                      <span className="text-[10px] px-2 py-0.5 rounded-[2px] bg-ok-bg text-ok border border-ok font-mono">
                        VERIFIED
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </Drawer>

      {/* Onboard Asset Modal */}
      <Modal
        isOpen={isAddAssetOpen}
        onClose={() => setIsAddAssetOpen(false)}
        title="Onboard New Target Asset"
        description="Register a server, container cluster, or database to be continuously audited."
      >
        <form onSubmit={handleCreateAsset} className="space-y-3.5 text-xs">
          <div>
            <label className="block font-medium text-fg mb-1">
              Asset Display Name
            </label>
            <input
              type="text"
              required
              placeholder="e.g. prod-redis-cluster-01"
              value={newAsset.name}
              onChange={(e) => setNewAsset({ ...newAsset, name: e.target.value })}
              className="w-full px-3 py-1.5 rounded-[4px] border border-line-strong bg-raised text-fg focus:outline-none focus:border-accent"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-medium text-fg mb-1">
                Hostname / FQDN
              </label>
              <input
                type="text"
                placeholder="redis-01.prod.internal"
                value={newAsset.hostname}
                onChange={(e) => setNewAsset({ ...newAsset, hostname: e.target.value })}
                className="w-full px-3 py-1.5 rounded-[4px] border border-line-strong bg-raised text-fg font-mono focus:outline-none focus:border-accent"
              />
            </div>
            <div>
              <label className="block font-medium text-fg mb-1">
                IP Address
              </label>
              <input
                type="text"
                placeholder="10.240.10.15"
                value={newAsset.ip_address}
                onChange={(e) => setNewAsset({ ...newAsset, ip_address: e.target.value })}
                className="w-full px-3 py-1.5 rounded-[4px] border border-line-strong bg-raised text-fg font-mono focus:outline-none focus:border-accent"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-medium text-fg mb-1">
                Technology Type
              </label>
              <select
                value={newAsset.technology_type}
                onChange={(e) => setNewAsset({ ...newAsset, technology_type: e.target.value })}
                className="w-full px-3 py-1.5 rounded-[4px] border border-line-strong bg-raised text-fg focus:outline-none focus:border-accent font-mono"
              >
                <option value="kubernetes">Kubernetes</option>
                <option value="postgres_db">PostgreSQL</option>
                <option value="nginx_webserver">NGINX Ingress</option>
                <option value="linux_ubuntu">Ubuntu Linux</option>
                <option value="windows_server">Windows Server</option>
                <option value="docker_host">Docker Host</option>
                <option value="aws_account">AWS Account</option>
              </select>
            </div>
            <div>
              <label className="block font-medium text-fg mb-1">
                Environment
              </label>
              <select
                value={newAsset.environment}
                onChange={(e) =>
                  setNewAsset({ ...newAsset, environment: e.target.value as Environment })
                }
                className="w-full px-3 py-1.5 rounded-[4px] border border-line-strong bg-raised text-fg capitalize focus:outline-none focus:border-accent font-mono"
              >
                <option value="production">Production</option>
                <option value="staging">Staging</option>
                <option value="development">Development</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block font-medium text-fg mb-1">
              Criticality Rating
            </label>
            <select
              value={newAsset.criticality}
              onChange={(e) =>
                setNewAsset({ ...newAsset, criticality: e.target.value as Severity })
              }
              className="w-full px-3 py-1.5 rounded-[4px] border border-line-strong bg-raised text-fg capitalize focus:outline-none focus:border-accent font-mono"
            >
              <option value="critical">Critical (Tier 0 Core)</option>
              <option value="high">High (Production Data)</option>
              <option value="medium">Medium (Internal App)</option>
              <option value="low">Low (Non-sensitive)</option>
            </select>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-line">
            <button
              type="button"
              onClick={() => setIsAddAssetOpen(false)}
              className="px-3 py-1.5 rounded-[4px] text-muted hover:text-fg"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-1.5 rounded-[4px] bg-accent hover:bg-accent-hover text-on-accent font-medium"
            >
              Save Asset
            </button>
          </div>
        </form>
      </Modal>

      {/* Add Credential Modal */}
      <Modal
        isOpen={isAddCredOpen}
        onClose={() => setIsAddCredOpen(false)}
        title="Add Asset Credential"
        description="Provide auditor access secret for configuration inspection."
      >
        <form onSubmit={handleAddCredential} className="space-y-3 text-xs">
          <div>
            <label className="block font-medium text-fg mb-1">
              Credential Label
            </label>
            <input
              type="text"
              required
              placeholder="e.g. Production Read-Only SSH Key"
              value={newCred.label}
              onChange={(e) => setNewCred({ ...newCred, label: e.target.value })}
              className="w-full px-3 py-1.5 rounded-[4px] border border-line-strong bg-raised text-fg focus:outline-none focus:border-accent"
            />
          </div>

          <div>
            <label className="block font-medium text-fg mb-1">
              Username
            </label>
            <input
              type="text"
              required
              placeholder="aegis-auditor"
              value={newCred.username}
              onChange={(e) => setNewCred({ ...newCred, username: e.target.value })}
              className="w-full px-3 py-1.5 rounded-[4px] border border-line-strong bg-raised text-fg font-mono focus:outline-none focus:border-accent"
            />
          </div>

          <div>
            <label className="block font-medium text-fg mb-1">
              Secret (Private Key or API Token)
            </label>
            <textarea
              rows={3}
              required
              placeholder="-----BEGIN OPENSSH PRIVATE KEY-----"
              value={newCred.secret}
              onChange={(e) => setNewCred({ ...newCred, secret: e.target.value })}
              className="w-full px-3 py-1.5 rounded-[4px] border border-line-strong bg-raised text-fg font-mono text-[11px] focus:outline-none focus:border-accent"
            />
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-line">
            <button
              type="button"
              onClick={() => setIsAddCredOpen(false)}
              className="px-3 py-1.5 rounded-[4px] text-muted hover:text-fg"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-1.5 rounded-[4px] bg-accent hover:bg-accent-hover text-on-accent font-medium"
            >
              Store Securely
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
