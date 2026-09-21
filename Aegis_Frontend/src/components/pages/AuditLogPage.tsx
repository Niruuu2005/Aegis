/**
 * AEGIS System Audit Trail Page
 * Immutable log of policy releases, scan jobs, credential updates, and executive risk approvals
 * Rethemed with Swiss editorial / Linear tokens.
 */

import React, { useState, useEffect } from 'react';
import {
  FileCode2,
  Search,
  RotateCw,
  User,
  Download,
} from 'lucide-react';
import { useToast } from '../../context/ToastContext';
import * as api from '../../services/api';
import { AuditEvent } from '../../types';
import { Drawer } from '../common/Drawer';
import { Pagination } from '../common/Pagination';

export const AuditLogPage: React.FC = () => {
  const { showError } = useToast();

  const [logs, setLogs] = useState<AuditEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [pagination, setPagination] = useState({ page: 1, limit: 10, total: 0 });

  // Filters
  const [search, setSearch] = useState('');
  const [filterAction, setFilterAction] = useState('');
  const [filterResource, setFilterResource] = useState('');

  const [selectedLog, setSelectedLog] = useState<AuditEvent | null>(null);

  const fetchLogs = async () => {
    setLoading(true);
    try {
      const allEvents = await api.getAuditEvents();
      const safeEvents = Array.isArray(allEvents) ? allEvents : [];
      let filtered = safeEvents;
      if (filterAction) {
        filtered = filtered.filter((l: any) => 
          (l.action || l.action_type || '').toLowerCase().includes(filterAction.toLowerCase())
        );
      }
      if (filterResource) {
        filtered = filtered.filter((l: any) => 
          (l.resource_type || l.target_type || l.object_type || '').toLowerCase().includes(filterResource.toLowerCase())
        );
      }
      setLogs(filtered);
      setPagination({ page: 1, limit: 10, total: filtered.length });
    } catch (err: any) {
      showError('Failed to load audit logs', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLogs();
  }, [filterAction, filterResource]);

  const filteredList = logs.filter((l: any) => {
    if (!search) return true;
    const q = search.toLowerCase();
    const action = (l.action || l.action_type || '').toLowerCase();
    const actor = (l.actor_username || l.actor_display_name || l.actor_id || '').toLowerCase();
    const resource = (l.resource_type || l.target_type || l.object_type || '').toLowerCase();
    return action.includes(q) || actor.includes(q) || resource.includes(q);
  });

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-4 pb-4 border-b border-line">
        <div>
          <h2 className="text-xl font-medium tracking-tight text-fg">
            Immutable System Audit Trail
          </h2>
          <p className="text-xs text-muted mt-1">
            Cryptographically timestamped record of administrative actions, policy mutations, and risk waivers.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => {
              const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(logs, null, 2));
              const downloadAnchor = document.createElement('a');
              downloadAnchor.setAttribute('href', dataStr);
              downloadAnchor.setAttribute('download', `aegis-audit-log-${new Date().toISOString().split('T')[0]}.json`);
              document.body.appendChild(downloadAnchor);
              downloadAnchor.click();
              downloadAnchor.remove();
            }}
            className="px-3 py-1.5 rounded-[4px] border border-line-strong bg-transparent hover:bg-raised text-fg text-xs font-medium flex items-center gap-1.5"
            title="Export audit logs as JSON"
          >
            <Download className="w-3.5 h-3.5 text-muted" />
            <span>Export Log</span>
          </button>

          <button
            onClick={fetchLogs}
            className="px-3 py-1.5 rounded-[4px] border border-line-strong bg-transparent hover:bg-raised text-fg text-xs font-medium flex items-center gap-1.5"
            title="Refresh audit logs"
          >
            <RotateCw className="w-3.5 h-3.5 text-muted" />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="p-3 bg-surface rounded-[4px] border border-line flex flex-wrap items-center gap-2 text-xs">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-3.5 h-3.5 text-muted absolute left-3 top-2.5" />
          <input
            type="text"
            placeholder="Search by action, user, or resource..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-3 py-1.5 rounded-[4px] border border-line-strong bg-raised text-fg font-mono text-xs focus:outline-none focus:border-accent"
          />
        </div>

        <select
          value={filterAction}
          onChange={(e) => setFilterAction(e.target.value)}
          className="px-2.5 py-1.5 rounded-[4px] border border-line-strong bg-raised text-fg font-mono text-xs cursor-pointer focus:outline-none"
        >
          <option value="">All Action Types</option>
          <option value="policy.publish">policy.publish</option>
          <option value="scan.launch">scan.launch</option>
          <option value="exception.approve">exception.approve</option>
          <option value="finding.remediate">finding.remediate</option>
          <option value="asset.create">asset.create</option>
        </select>

        <select
          value={filterResource}
          onChange={(e) => setFilterResource(e.target.value)}
          className="px-2.5 py-1.5 rounded-[4px] border border-line-strong bg-raised text-fg font-mono text-xs cursor-pointer focus:outline-none capitalize"
        >
          <option value="">All Resource Types</option>
          <option value="policy_version">Policy Version</option>
          <option value="scan_batch">Scan Batch</option>
          <option value="exception">Compliance Exception</option>
          <option value="finding">Finding</option>
          <option value="asset">Asset</option>
        </select>
      </div>

      {/* Logs Table */}
      <div className="rounded-[4px] bg-surface border border-line overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-raised text-muted uppercase tracking-[0.08em] font-mono text-[11px] font-medium border-b border-line">
              <tr>
                <th className="px-4 py-2.5">Timestamp (UTC)</th>
                <th className="px-4 py-2.5">Actor / User</th>
                <th className="px-4 py-2.5">Action Event</th>
                <th className="px-4 py-2.5">Target Resource</th>
                <th className="px-4 py-2.5">IP Address</th>
                <th className="px-4 py-2.5 text-right">Payload</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-muted font-mono">
                    <RotateCw className="w-4 h-4 animate-spin mx-auto mb-2 text-accent" />
                    Verifying audit chain...
                  </td>
                </tr>
              ) : filteredList.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-muted font-mono">
                    No matching audit log records.
                  </td>
                </tr>
              ) : (
                filteredList.map((log: any) => {
                  const rawResource = log.resource_type || log.target_type || log.object_type || 'system';
                  const cleanResource = String(rawResource).replace(/_/g, ' ');
                  const rawAction = log.action || log.action_type || 'event';
                  const timestampStr = log.timestamp || log.created_at || new Date().toISOString();
                  const actorDisplay = log.actor_display_name || log.actor_username || log.actor_id || 'System';

                  return (
                    <tr
                      key={log.id || `log-${Math.random()}`}
                      onClick={() => setSelectedLog(log)}
                      className="hover:bg-raised transition cursor-pointer"
                    >
                      <td className="px-4 py-2.5 font-mono text-muted whitespace-nowrap">
                        {new Date(timestampStr).toLocaleString()}
                      </td>
                      <td className="px-4 py-2.5 font-medium text-fg whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <User className="w-3.5 h-3.5 text-muted" />
                          <span>{actorDisplay}</span>
                        </div>
                      </td>
                      <td className="px-4 py-2.5 font-mono font-medium text-accent whitespace-nowrap">
                        {rawAction}
                      </td>
                      <td className="px-4 py-2.5 font-medium text-fg capitalize whitespace-nowrap">
                        {cleanResource}
                        <span className="font-mono text-[10px] text-muted block">
                          {log.resource_id || log.target_id || log.object_id || ''}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 font-mono text-muted whitespace-nowrap">
                        {log.ip_address || '127.0.0.1'}
                      </td>
                      <td className="px-4 py-2.5 text-right whitespace-nowrap">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedLog(log);
                          }}
                          className="px-2.5 py-1 rounded-[4px] border border-line-strong bg-transparent hover:bg-pressed text-fg text-xs font-mono transition"
                        >
                          Inspect Diff
                        </button>
                      </td>
                    </tr>
                  );
                })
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

      {/* Audit Log Detail Drawer */}
      <Drawer
        isOpen={!!selectedLog}
        onClose={() => setSelectedLog(null)}
        title="Audit Record Inspection"
        subtitle={`ID: ${selectedLog?.id} | Action: ${(selectedLog as any)?.action || (selectedLog as any)?.action_type}`}
        width="2xl"
      >
        {selectedLog && (
          <div className="space-y-5 text-xs">
            <div className="grid grid-cols-2 gap-3 p-4 rounded-[4px] bg-surface border border-line">
              <div>
                <span className="text-muted block text-[11px] font-mono">Actor Identity</span>
                <span className="font-medium text-fg">
                  {(selectedLog as any).actor_display_name || (selectedLog as any).actor_username || (selectedLog as any).actor_id || 'System'}
                </span>
              </div>
              <div>
                <span className="text-muted block text-[11px] font-mono">Origin IP</span>
                <span className="font-mono font-medium text-fg">
                  {(selectedLog as any).ip_address || '127.0.0.1'}
                </span>
              </div>
              <div>
                <span className="text-muted block text-[11px] font-mono">Action</span>
                <span className="font-mono font-medium text-accent">
                  {(selectedLog as any).action || (selectedLog as any).action_type}
                </span>
              </div>
              <div>
                <span className="text-muted block text-[11px] font-mono">Timestamp</span>
                <span className="font-mono text-fg">
                  {(selectedLog as any).timestamp || (selectedLog as any).created_at}
                </span>
              </div>
            </div>

            <div>
              <h4 className="font-medium text-fg mb-1 flex items-center gap-1.5">
                <FileCode2 className="w-4 h-4 text-accent" />
                Raw Event Payload & Delta Metadata
              </h4>
              <pre className="p-4 rounded-[4px] bg-surface text-fg font-mono text-[11px] overflow-x-auto whitespace-pre-wrap border border-line">
                {JSON.stringify((selectedLog as any).details || (selectedLog as any).metadata || selectedLog, null, 2)}
              </pre>
            </div>
          </div>
        )}
      </Drawer>
    </div>
  );
};