/**
 * AEGIS Reports & Attestations Page
 * Executive compliance exports, CSV/JSON downloads, and recurring delivery schedules
 * Rethemed with Swiss editorial / Linear tokens.
 */

import React, { useState, useEffect } from 'react';
import {
  FileText,
  Download,
  Plus,
  RotateCw,
  Calendar,
  FileCheck2,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import * as api from '../../services/api';
import { Report, ReportSchedule } from '../../types';
import { StatusBadge } from '../common/Badge';
import { Modal } from '../common/Modal';

export const ReportsPage: React.FC = () => {
  const { hasPermission, user } = useAuth();
  const { showSuccess, showError } = useToast();

  const [reports, setReports] = useState<Report[]>([]);
  const [schedules, setSchedules] = useState<ReportSchedule[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'reports' | 'schedules'>('reports');

  // Modals
  const [isGenerateOpen, setIsGenerateOpen] = useState(false);
  const [isScheduleOpen, setIsScheduleOpen] = useState(false);

  // Generate form
  const [reportType, setReportType] = useState<Report['type']>('executive_summary');
  const [reportFormat, setReportFormat] = useState<'json' | 'csv' | 'pdf'>('json');

  // Schedule form
  const [schedType, setSchedType] = useState('compliance_posture');
  const [schedFreq, setSchedFreq] = useState('weekly');
  const [schedRecipients, setSchedRecipients] = useState('ciso-office@enterprise.corp');

  const fetchData = async () => {
    setLoading(true);
    try {
      const [repList, schList] = await Promise.all([
        api.getReports(),
        api.getReportSchedules(),
      ]);
      setReports(repList || []);
      setSchedules(schList || []);
    } catch (err: any) {
      showError('Failed to load reports', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.generateReport({
        type: reportType,
        format: reportFormat,
        user: user || undefined,
      });
      showSuccess('Report Generated', `Ready for export.`);
      setIsGenerateOpen(false);
      fetchData();
    } catch (err) {
      showError('Failed to generate report', err);
    }
  };

  const handleCreateSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.createReportSchedule({
        report_type: schedType,
        format: 'pdf',
        frequency: schedFreq,
        recipients: schedRecipients.split(',').map((r) => r.trim()),
      });
      showSuccess('Schedule Configured', 'Automated email dispatch configured.');
      setIsScheduleOpen(false);
      fetchData();
    } catch (err) {
      showError('Failed to create report schedule', err);
    }
  };

  const handleDownload = (rep: Report) => {
    try {
      api.downloadReportFile(rep);
      showSuccess('Download Initiated', `Exporting ${rep.title}`);
    } catch (err) {
      showError('Download failed', err);
    }
  };

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-4 pb-4 border-b border-line">
        <div>
          <h2 className="text-xl font-medium tracking-tight text-fg">
            Compliance & Audit Attestations
          </h2>
          <p className="text-xs text-muted mt-1">
            Generate point-in-time compliance posture briefs, SOC 2 / CIS benchmark evidence, and CSV finding lists.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={fetchData}
            className="px-3 py-1.5 rounded-[4px] border border-line-strong bg-transparent hover:bg-raised text-fg text-xs font-medium flex items-center gap-1.5"
            title="Refresh reports"
          >
            <RotateCw className="w-3.5 h-3.5 text-muted" />
            <span>Refresh</span>
          </button>

          {hasPermission('report.generate') && (
            <button
              onClick={() => setIsGenerateOpen(true)}
              className="px-3.5 py-1.5 rounded-[4px] bg-accent hover:bg-accent-hover text-on-accent font-medium text-xs transition flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              Generate Report
            </button>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-line gap-4 text-xs font-medium font-mono">
        <button
          onClick={() => setActiveTab('reports')}
          className={`pb-2 px-1 border-b-2 transition flex items-center gap-2 ${
            activeTab === 'reports'
              ? 'border-accent text-fg'
              : 'border-transparent text-muted hover:text-fg'
          }`}
        >
          <FileText className="w-4 h-4" />
          Generated Reports ({reports.length})
        </button>
        <button
          onClick={() => setActiveTab('schedules')}
          className={`pb-2 px-1 border-b-2 transition flex items-center gap-2 ${
            activeTab === 'schedules'
              ? 'border-accent text-fg'
              : 'border-transparent text-muted hover:text-fg'
          }`}
        >
          <Calendar className="w-4 h-4" />
          Recurring Deliveries ({schedules.length})
        </button>
      </div>

      {activeTab === 'reports' ? (
        /* Reports Grid */
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {loading ? (
            <div className="col-span-full py-12 text-center text-muted font-mono">
              <RotateCw className="w-4 h-4 animate-spin mx-auto mb-2 text-accent" />
              Loading report catalog...
            </div>
          ) : reports.length === 0 ? (
            <div className="col-span-full py-12 text-center text-muted font-mono">
              No reports generated yet.
            </div>
          ) : (
            reports.map((rep) => (
              <div
                key={rep.id}
                className="p-5 rounded-[4px] bg-surface border border-line flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-[10px] font-mono font-medium uppercase tracking-wider px-1.5 py-0.5 rounded-[2px] bg-raised text-fg border border-line">
                      {rep.format.toUpperCase()}
                    </span>
                    <StatusBadge status={rep.status} />
                  </div>

                  <h3 className="text-sm font-medium text-fg flex items-center gap-2">
                    <FileCheck2 className="w-4 h-4 text-accent shrink-0" />
                    {rep.title}
                  </h3>
                  <p className="text-xs text-muted mt-1 capitalize font-mono">
                    Type: {rep.type.replace('_', ' ')}
                  </p>
                  {rep.file_size && (
                    <span className="text-[11px] text-muted font-mono mt-1 block">
                      Size: {rep.file_size}
                    </span>
                  )}
                </div>

                <div className="mt-4 pt-3 border-t border-line flex items-center justify-between text-xs font-mono">
                  <span className="text-muted text-[11px]">
                    {new Date(rep.created_at).toLocaleDateString()}
                  </span>
                  <button
                    onClick={() => handleDownload(rep)}
                    className="px-2.5 py-1 rounded-[4px] border border-line-strong bg-transparent hover:bg-raised text-fg font-medium text-xs flex items-center gap-1.5 transition"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Export
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      ) : (
        /* Recurring Schedules */
        <div className="space-y-4">
          <div className="flex justify-between items-center">
            <p className="text-xs text-muted">
              Automated delivery pipelines dispatch audit digests to stakeholders on a recurring basis.
            </p>
            {hasPermission('report.generate') && (
              <button
                onClick={() => setIsScheduleOpen(true)}
                className="px-3.5 py-1.5 rounded-[4px] bg-accent hover:bg-accent-hover text-on-accent font-medium text-xs flex items-center gap-1.5"
              >
                <Calendar className="w-3.5 h-3.5" />
                Add Delivery Schedule
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {schedules.map((sch) => (
              <div
                key={sch.id}
                className="p-5 rounded-[4px] bg-surface border border-line flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="font-mono text-xs font-medium text-accent uppercase">
                      {sch.frequency}
                    </span>
                    <span className="text-[10px] px-2 py-0.5 rounded-[2px] font-mono bg-ok-bg text-ok border border-ok">
                      ACTIVE
                    </span>
                  </div>
                  <h4 className="text-sm font-medium text-fg capitalize">
                    {sch.report_type.replace('_', ' ')}
                  </h4>
                </div>

                <div className="mt-3 pt-3 border-t border-line text-xs text-muted space-y-1 font-mono">
                  <div>
                    <span className="text-fg">
                      Recipients:{' '}
                    </span>
                    <span className="text-[11px] text-muted">{sch.recipients?.join(', ')}</span>
                  </div>
                  <div className="text-[11px]">
                    Format: {sch.format.toUpperCase()}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Generate Report Modal */}
      <Modal
        isOpen={isGenerateOpen}
        onClose={() => setIsGenerateOpen(false)}
        title="Generate Compliance Report"
        description="Compile configuration telemetry and audit findings into an exportable document."
      >
        <form onSubmit={handleGenerate} className="space-y-3.5 text-xs">
          <div>
            <label className="block font-medium text-fg mb-1">
              Report Framework / Template
            </label>
            <select
              value={reportType}
              onChange={(e) => setReportType(e.target.value as Report['type'])}
              className="w-full px-3 py-1.5 rounded-[4px] border border-line-strong bg-raised text-fg font-mono focus:outline-none focus:border-accent capitalize"
            >
              <option value="executive_summary">Executive Summary Compliance Posture</option>
              <option value="compliance_posture">Detailed Policy Benchmark Evaluation</option>
              <option value="asset_inventory">Full Asset Inventory & Risk Matrix</option>
              <option value="findings_remediation">Finding & Remediation SLA Register</option>
            </select>
          </div>

          <div>
            <label className="block font-medium text-fg mb-1">
              Export Format
            </label>
            <div className="flex gap-4">
              <label className="flex items-center gap-1.5 cursor-pointer font-medium text-fg">
                <input
                  type="radio"
                  name="format"
                  value="json"
                  checked={reportFormat === 'json'}
                  onChange={() => setReportFormat('json')}
                  className="text-accent"
                />
                JSON (Machine-readable)
              </label>
              <label className="flex items-center gap-1.5 cursor-pointer font-medium text-fg">
                <input
                  type="radio"
                  name="format"
                  value="csv"
                  checked={reportFormat === 'csv'}
                  onChange={() => setReportFormat('csv')}
                  className="text-accent"
                />
                CSV (Audit spreadsheet)
              </label>
              <label className="flex items-center gap-1.5 cursor-pointer font-medium text-fg">
                <input
                  type="radio"
                  name="format"
                  value="pdf"
                  checked={reportFormat === 'pdf'}
                  onChange={() => setReportFormat('pdf')}
                  className="text-accent"
                />
                PDF Document
              </label>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-line">
            <button
              type="button"
              onClick={() => setIsGenerateOpen(false)}
              className="px-3 py-1.5 rounded-[4px] text-muted hover:text-fg"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-1.5 rounded-[4px] bg-accent hover:bg-accent-hover text-on-accent font-medium"
            >
              Generate Now
            </button>
          </div>
        </form>
      </Modal>

      {/* Schedule Modal */}
      <Modal
        isOpen={isScheduleOpen}
        onClose={() => setIsScheduleOpen(false)}
        title="Schedule Recurring Compliance Report"
        description="Configure automated dispatch to auditors or compliance officers."
      >
        <form onSubmit={handleCreateSchedule} className="space-y-3.5 text-xs">
          <div>
            <label className="block font-medium text-fg mb-1">
              Report Template
            </label>
            <select
              value={schedType}
              onChange={(e) => setSchedType(e.target.value)}
              className="w-full px-3 py-1.5 rounded-[4px] border border-line-strong bg-raised text-fg font-mono focus:outline-none focus:border-accent capitalize"
            >
              <option value="executive_summary">Executive Summary</option>
              <option value="compliance_posture">Policy Posture Evaluation</option>
              <option value="findings_remediation">Finding Remediation SLAs</option>
            </select>
          </div>

          <div>
            <label className="block font-medium text-fg mb-1">
              Delivery Cadence / Frequency
            </label>
            <select
              value={schedFreq}
              onChange={(e) => setSchedFreq(e.target.value)}
              className="w-full px-3 py-1.5 rounded-[4px] border border-line-strong bg-raised text-fg font-mono focus:outline-none focus:border-accent"
            >
              <option value="daily">Daily 08:00 AM</option>
              <option value="weekly">Weekly (Mondays 08:00 AM)</option>
              <option value="monthly">Monthly (1st of month)</option>
            </select>
          </div>

          <div>
            <label className="block font-medium text-fg mb-1">
              Recipients (comma separated emails)
            </label>
            <input
              type="text"
              required
              placeholder="ciso-office@enterprise.corp, compliance@enterprise.corp"
              value={schedRecipients}
              onChange={(e) => setSchedRecipients(e.target.value)}
              className="w-full px-3 py-1.5 rounded-[4px] border border-line-strong bg-raised text-fg font-mono focus:outline-none focus:border-accent"
            />
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-line">
            <button
              type="button"
              onClick={() => setIsScheduleOpen(false)}
              className="px-3 py-1.5 rounded-[4px] text-muted hover:text-fg"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-1.5 rounded-[4px] bg-accent hover:bg-accent-hover text-on-accent font-medium"
            >
              Save Schedule
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
