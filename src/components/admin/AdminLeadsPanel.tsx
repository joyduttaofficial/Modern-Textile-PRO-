import React, { useMemo, useState } from 'react';
import { Download, Search, Trash2 } from 'lucide-react';
import { downloadCsv } from '../../lib/analytics.ts';
import type { LeadRecord, LeadStatus } from '../../lib/types.ts';

interface AdminLeadsPanelProps {
  leads: LeadRecord[];
  onUpdateLead: (id: string, updates: Partial<Pick<LeadRecord, 'status' | 'internalNotes' | 'assignedTo'>>) => Promise<void>;
  onDeleteLead: (id: string) => Promise<void>;
  formatTs: (v: unknown) => string;
}

const LEAD_STATUSES: LeadStatus[] = [
  'new',
  'contacted',
  'qualified',
  'demo_scheduled',
  'trial_started',
  'converted',
  'lost',
];

export const AdminLeadsPanel: React.FC<AdminLeadsPanelProps> = ({
  leads,
  onUpdateLead,
  onDeleteLead,
  formatTs,
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | LeadStatus>('all');
  const [typeFilter, setTypeFilter] = useState<'all' | LeadRecord['inquiryType']>('all');
  const [notesDraft, setNotesDraft] = useState<Record<string, string>>({});

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return leads.filter((l) => {
      if (statusFilter !== 'all' && l.status !== statusFilter) return false;
      if (typeFilter !== 'all' && l.inquiryType !== typeFilter) return false;
      if (!q) return true;
      return (
        l.name.toLowerCase().includes(q) ||
        l.email.toLowerCase().includes(q) ||
        (l.company || '').toLowerCase().includes(q) ||
        (l.country || '').toLowerCase().includes(q) ||
        l.message.toLowerCase().includes(q)
      );
    });
  }, [leads, search, statusFilter, typeFilter]);

  return (
    <div className="space-y-4">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute start-2.5 top-2.5 text-slate-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search lead, email, company..."
              className="ps-8 pe-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 w-60"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
            className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
          >
            <option value="all">All statuses</option>
            {LEAD_STATUSES.map((s) => (
              <option key={s} value={s} className="capitalize">
                {s.replace('_', ' ')}
              </option>
            ))}
          </select>
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as typeof typeFilter)}
            className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
          >
            <option value="all">All inquiry types</option>
            <option value="demo">Book a Demo</option>
            <option value="contact">Contact Form</option>
            <option value="pricing">Pricing Inquiry</option>
            <option value="enterprise">Enterprise</option>
          </select>
        </div>

        <button
          type="button"
          onClick={() =>
            downloadCsv(
              'fabricos-leads.csv',
              ['Date', 'Name', 'Email', 'Phone', 'Company', 'Country', 'Type', 'Source', 'Status', 'Message', 'Internal Notes'],
              filtered.map((l) => [
                formatTs(l.createdAt),
                l.name,
                l.email,
                l.phone || '',
                l.company || '',
                l.country || '',
                l.inquiryType,
                l.source,
                l.status,
                l.message,
                l.internalNotes || '',
              ])
            )
          }
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
        >
          <Download className="w-3.5 h-3.5" />
          Export CSV
        </button>
      </div>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-100 dark:divide-slate-800 text-xs">
        {filtered.map((lead) => (
          <div key={lead.id} className="p-5 space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-0.5">
                <div className="flex flex-wrap items-center gap-2 font-semibold text-sm text-slate-900 dark:text-white">
                  <span>{lead.name}</span>
                  {lead.company && <span className="text-slate-400 font-normal">· {lead.company}</span>}
                  <span className="text-[11px] font-mono uppercase text-[#1D4ED8]">{lead.inquiryType}</span>
                </div>
                <div className="font-mono text-[11px] text-slate-500">
                  {lead.email} {lead.phone ? `· ${lead.phone}` : ''} · {lead.country || 'GLOBAL'} · source: {lead.source} · {formatTs(lead.createdAt)}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <select
                  value={lead.status}
                  onChange={(e) => void onUpdateLead(lead.id, { status: e.target.value as LeadStatus })}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 capitalize font-medium"
                >
                  {LEAD_STATUSES.map((s) => (
                    <option key={s} value={s}>{s.replace('_', ' ')}</option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => void onDeleteLead(lead.id)}
                  className="p-1.5 text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30 rounded"
                  title="Delete lead"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <p className="text-slate-700 dark:text-slate-300 leading-relaxed bg-slate-50 dark:bg-slate-950/60 p-3 rounded-lg border border-slate-100 dark:border-slate-800">
              {lead.message}
            </p>

            <div className="flex flex-wrap items-center gap-2">
              <input
                value={notesDraft[lead.id] ?? lead.internalNotes ?? ''}
                onChange={(e) => setNotesDraft((p) => ({ ...p, [lead.id]: e.target.value }))}
                placeholder="Internal sales follow-up note..."
                className="flex-1 min-w-[220px] px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
              <button
                type="button"
                onClick={() => void onUpdateLead(lead.id, { internalNotes: notesDraft[lead.id] ?? lead.internalNotes ?? '' })}
                className="px-3 py-1.5 rounded-lg bg-[#0F1E36] text-white font-medium"
              >
                Save Note
              </button>
            </div>
          </div>
        ))}
        {filtered.length === 0 && (
          <div className="p-10 text-center text-slate-500">
            No demo requests or contact messages recorded yet. Inquiries from the public website contact form appear here immediately.
          </div>
        )}
      </div>
    </div>
  );
};
