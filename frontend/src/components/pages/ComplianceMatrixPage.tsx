import React, { useEffect, useState } from 'react';
import { getComplianceMatrix } from '../../services/api';
import { ComplianceMatrixResponse, ComplianceFramework } from '../../types';
import { Badge } from '../common/Badge';
import {
  ShieldCheck,
  ShieldAlert,
  Download,
  Search,
  Filter,
  CheckCircle2,
  AlertTriangle,
  Layers,
  Sparkles
} from 'lucide-react';

export const ComplianceMatrixPage: React.FC = () => {
  const [data, setData] = useState<ComplianceMatrixResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedFramework, setSelectedFramework] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    loadMatrix();
  }, []);

  const loadMatrix = async () => {
    try {
      setLoading(true);
      const res = await getComplianceMatrix();
      setData(res);
    } catch (err) {
      console.error('Failed to load compliance matrix', err);
    } finally {
      setLoading(false);
    }
  };

  const frameworks = data?.frameworks || [];
  const activeFrameworks = selectedFramework === 'all'
    ? frameworks
    : frameworks.filter(f => f.name.toLowerCase() === selectedFramework.toLowerCase());

  const allControls = activeFrameworks.flatMap(f => f.controls.map(c => ({ ...c, framework_name: f.name, framework_version: f.version })));
  const filteredControls = allControls.filter(c =>
    c.control_code.toLowerCase().includes(searchQuery.toLowerCase()) ||
    c.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
    c.framework_control_id.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const exportCertification = () => {
    if (!data) return;
    const csvContent = 'Framework,Version,Control ID,Control Code,Title,Severity,Status\n' +
      allControls.map(c => `"${c.framework_name}","${c.framework_version}","${c.framework_control_id}","${c.control_code}","${c.title}","${c.severity}","${c.status}"`).join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `ARCON_SCM_Compliance_Matrix_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-line pb-5">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="px-2 py-0.5 rounded text-[10px] font-mono uppercase tracking-wider bg-accent-subtle text-accent border border-accent/30 font-medium">
              ARCON SCM Compliance Engine
            </span>
            <span className="text-xs text-muted">v4.0 Matrix</span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-fg">Multi-Framework Compliance Matrix</h1>
          <p className="text-sm text-muted mt-1">
            Continuous posture assessment mapped against CIS Controls, NIST SP 800-53, PCI-DSS 4.0, and ISO/IEC 27001.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={exportCertification}
            className="flex items-center gap-2 px-3.5 py-2 rounded-md bg-raised hover:bg-surface border border-line text-xs font-medium text-fg shadow-xs transition-colors"
          >
            <Download className="w-4 h-4 text-muted" />
            <span>Export Certification</span>
          </button>
        </div>
      </div>

      {/* Framework Summary Cards */}
      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map(i => (
            <div key={i} className="h-32 bg-surface/50 border border-line rounded-lg animate-pulse" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {frameworks.map(fw => {
            const isCompliant = fw.compliance_percentage >= 90;
            return (
              <div
                key={fw.name}
                onClick={() => setSelectedFramework(selectedFramework === fw.name ? 'all' : fw.name)}
                className={`cursor-pointer p-4 rounded-lg border transition-all ${
                  selectedFramework === fw.name
                    ? 'border-accent bg-accent-subtle ring-1 ring-accent/40 shadow-xs'
                    : 'border-line bg-surface hover:border-line-strong hover:shadow-xs'
                }`}
              >
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className={`w-5 h-5 ${isCompliant ? 'text-ok' : 'text-warning'}`} />
                    <span className="font-semibold text-sm text-fg">{fw.name}</span>
                  </div>
                  <span className="text-[11px] font-mono px-1.5 py-0.5 rounded bg-raised text-muted border border-line">
                    {fw.version}
                  </span>
                </div>

                <div className="flex items-baseline justify-between mt-3 mb-2">
                  <span className="text-2xl font-bold tracking-tight text-fg">
                    {fw.compliance_percentage}%
                  </span>
                  <span className="text-xs text-muted">
                    {fw.passed_controls} / {fw.total_controls} passed
                  </span>
                </div>

                {/* Progress Bar */}
                <div className="w-full bg-raised rounded-full h-1.5 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${
                      fw.compliance_percentage === 100
                        ? 'bg-ok'
                        : fw.compliance_percentage >= 80
                        ? 'bg-accent'
                        : 'bg-warning'
                    }`}
                    style={{ width: `${fw.compliance_percentage}%` }}
                  />
                </div>

                <div className="flex items-center justify-between text-[11px] text-muted mt-2.5 pt-2 border-t border-line/50">
                  <span>Failures: {fw.failed_controls}</span>
                  {fw.critical_failures > 0 && (
                    <span className="text-critical font-medium">{fw.critical_failures} critical</span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-surface p-3 rounded-lg border border-line shadow-xs">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
          {['all', 'CIS', 'NIST', 'PCI-DSS', 'ISO27001'].map(tab => (
            <button
              key={tab}
              onClick={() => setSelectedFramework(tab)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                selectedFramework.toLowerCase() === tab.toLowerCase()
                  ? 'bg-accent text-on-accent shadow-xs'
                  : 'text-muted hover:text-fg hover:bg-raised'
              }`}
            >
              {tab.toUpperCase()}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search framework controls..."
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            className="w-full bg-bg border border-line rounded-md pl-9 pr-3 py-1.5 text-xs text-fg placeholder:text-muted focus:outline-none focus:border-accent"
          />
        </div>
      </div>

      {/* Control Mappings Table */}
      <div className="bg-surface border border-line rounded-lg overflow-hidden">
        <div className="p-3.5 border-b border-line bg-surface/80 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Layers className="w-4 h-4 text-accent" />
            <h3 className="text-xs font-semibold text-fg uppercase tracking-wider font-mono">
              Control Traceability & Posture Matrix ({filteredControls.length})
            </h3>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-raised/50 border-b border-line text-[11px] text-muted font-mono uppercase tracking-wider">
              <tr>
                <th className="py-2.5 px-4">Framework ID</th>
                <th className="py-2.5 px-4">Framework</th>
                <th className="py-2.5 px-4">Control Code</th>
                <th className="py-2.5 px-4">Control Title</th>
                <th className="py-2.5 px-4">Severity</th>
                <th className="py-2.5 px-4">Mapping</th>
                <th className="py-2.5 px-4">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {filteredControls.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-muted text-xs">
                    No framework controls matching criteria
                  </td>
                </tr>
              ) : (
                filteredControls.map((c, idx) => (
                  <tr key={`${c.control_id}-${c.framework_control_id}-${idx}`} className="hover:bg-raised/30 transition-colors">
                    <td className="py-3 px-4 font-mono font-medium text-accent">
                      {c.framework_control_id}
                    </td>
                    <td className="py-3 px-4">
                      <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-raised border border-line text-fg">
                        {c.framework_name}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-mono text-muted">
                      {c.control_code}
                    </td>
                    <td className="py-3 px-4 font-medium text-fg max-w-xs truncate">
                      {c.title}
                    </td>
                    <td className="py-3 px-4">
                      <Badge variant={c.severity as any}>{c.severity}</Badge>
                    </td>
                    <td className="py-3 px-4 text-muted capitalize text-[11px]">
                      {c.mapping_strength}
                    </td>
                    <td className="py-3 px-4">
                      {c.status === 'compliant' ? (
                        <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[11px] font-medium bg-ok-bg text-ok border border-ok/25">
                          <CheckCircle2 className="w-3 h-3" />
                          Compliant
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[11px] font-medium bg-critical-bg text-critical border border-critical/25">
                          <AlertTriangle className="w-3 h-3" />
                          Non-Compliant
                        </span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
