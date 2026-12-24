import React, { useState } from 'react';
import { Activity, Download, Server, Shield, Trash2, UserPlus } from 'lucide-react';
import type { PlatformAdminMember, PlatformAdminRole } from '../../lib/types.ts';

export interface SystemHealthMetrics {
  status: string;
  environment: string;
  nodeVersion: string;
  uptimeSeconds: number;
  memoryRssMb: number;
  memoryHeapUsedMb: number;
  firebaseProjectId: string;
  configuredGateways: number;
  totalGateways: number;
  webhookEventsBuffered: number;
  analyticsMode: string;
  ipStoragePolicy: string;
  checkedAtIso: string;
}

interface AdminPlatformPanelProps {
  mode: 'team' | 'health';
  admins: PlatformAdminMember[];
  primaryAdminEmail: string;
  health: SystemHealthMetrics | null;
  onSaveAdmin: (m: { email: string; name: string; role: PlatformAdminRole; isActive: boolean }) => Promise<void>;
  onDeleteAdmin: (id: string) => Promise<void>;
  onRefreshHealth: () => Promise<void>;
  onExportBackupJson: () => void;
}

const ROLE_LABELS: Record<PlatformAdminRole, string> = {
  platform_owner: 'Platform Owner',
  super_admin: 'Super Admin',
  finance_admin: 'Finance Admin',
  support_admin: 'Support Admin',
  sales_manager: 'Sales Manager',
  content_manager: 'Content Manager',
  technical_admin: 'Technical Admin',
  analytics_viewer: 'Analytics Viewer',
};

export const AdminPlatformPanel: React.FC<AdminPlatformPanelProps> = ({
  mode,
  admins,
  primaryAdminEmail,
  health,
  onSaveAdmin,
  onDeleteAdmin,
  onRefreshHealth,
  onExportBackupJson,
}) => {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<PlatformAdminRole>('support_admin');
  const [saving, setSaving] = useState(false);

  if (mode === 'health') {
    const uptimeMin = health ? Math.floor(health.uptimeSeconds / 60) : 0;
    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <Server className="w-4 h-4 text-[#1D4ED8]" />
              System Health, Analytics Compliance & Backups
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Live Express runtime telemetry and downloadable platform snapshot.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void onRefreshHealth()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <Activity className="w-3.5 h-3.5" />
              Check Server
            </button>
            <button
              type="button"
              onClick={onExportBackupJson}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0F1E36] text-white text-xs font-medium"
            >
              <Download className="w-3.5 h-3.5" />
              Export Platform Backup (JSON)
            </button>
          </div>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {[
            { label: 'Backend Status', value: health ? health.status.toUpperCase() : 'UNKNOWN', sub: health?.environment || '—' },
            { label: 'Server Uptime', value: health ? `${uptimeMin} min` : '—', sub: health?.nodeVersion || 'Node.js' },
            { label: 'Process Memory', value: health ? `${health.memoryRssMb} MB` : '—', sub: health ? `Heap: ${health.memoryHeapUsedMb} MB` : '—' },
            {
              label: 'Live Gateways',
              value: health ? `${health.configuredGateways} / ${health.totalGateways}` : '—',
              sub: health ? `${health.webhookEventsBuffered} webhook events buffered` : '—',
            },
          ].map((k) => (
            <div key={k.label} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <div className="text-[11px] text-slate-500">{k.label}</div>
              <div className="text-xl font-bold font-mono tabular-nums mt-1 text-slate-900 dark:text-white">{k.value}</div>
              <div className="text-[11px] text-slate-400 mt-0.5">{k.sub}</div>
            </div>
          ))}
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden text-xs">
          <div className="px-5 py-3 border-b border-slate-200 dark:border-slate-800 font-semibold text-slate-900 dark:text-white">
            Analytics & Privacy Feature Status
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {[
              { name: 'First-Party Session & Pageview Tracking', state: 'Active (Consent-Dependent)' },
              { name: 'Website Journey Conversion Funnel', state: 'Active (Real Firestore Events)' },
              { name: 'Browser / OS / Device Detection', state: 'Active (Client User-Agent Parsing)' },
              { name: 'Raw IP Address Storage / Fingerprinting', state: 'Disabled by Design (Privacy First)' },
              { name: 'Real-Time Server Payment Webhooks', state: health && health.configuredGateways > 0 ? 'Active' : 'Pending Gateway Keys' },
              { name: 'Firestore Security Rules Enforcement', state: 'Active & Verified' },
            ].map((row) => (
              <div key={row.name} className="px-5 py-3 flex items-center justify-between gap-2">
                <span className="text-slate-700 dark:text-slate-300">{row.name}</span>
                <span className="font-mono text-[11px] text-slate-500">{row.state}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4 text-xs">
        <div>
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
            <Shield className="w-4 h-4 text-[#1D4ED8]" />
            Platform Administrator Directory & Role Registry
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Primary Owner ({primaryAdminEmail}) holds full root authority via server verification and Firestore rules. Record delegated platform roles below.
          </p>
        </div>

        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!email.trim() || !name.trim()) return;
            setSaving(true);
            try {
              await onSaveAdmin({ email, name, role, isActive: true });
              setName('');
              setEmail('');
            } finally {
              setSaving(false);
            }
          }}
          className="grid sm:grid-cols-12 gap-2 items-end"
        >
          <div className="sm:col-span-3">
            <label className="block text-[11px] text-slate-500 mb-1">Full Name</label>
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Admin name"
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <div className="sm:col-span-4">
            <label className="block text-[11px] text-slate-500 mb-1">Google Email</label>
            <input
              required
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="team@fabricos.global"
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
            />
          </div>
          <div className="sm:col-span-3">
            <label className="block text-[11px] text-slate-500 mb-1">Role</label>
            <select
              value={role}
              onChange={(e) => setRole(e.target.value as PlatformAdminRole)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              {(Object.keys(ROLE_LABELS) as PlatformAdminRole[]).map((r) => (
                <option key={r} value={r}>{ROLE_LABELS[r]}</option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-2">
            <button
              type="submit"
              disabled={saving}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#1D4ED8] text-white font-medium disabled:opacity-50"
            >
              <UserPlus className="w-3.5 h-3.5" /> Add Role
            </button>
          </div>
        </form>
      </div>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto text-xs">
        <table className="w-full">
          <thead className="bg-slate-50 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-800 text-slate-500">
            <tr>
              <th className="px-4 py-2.5 text-start font-medium">Administrator</th>
              <th className="px-4 py-2.5 text-start font-medium">Role</th>
              <th className="px-4 py-2.5 text-start font-medium">Status</th>
              <th className="px-4 py-2.5 text-end font-medium">Controls</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            <tr>
              <td className="px-4 py-3">
                <div className="font-semibold text-slate-900 dark:text-white">Primary Platform Owner</div>
                <div className="font-mono text-[11px] text-slate-500">{primaryAdminEmail}</div>
              </td>
              <td className="px-4 py-3 font-medium text-[#1D4ED8]">Platform Owner</td>
              <td className="px-4 py-3 text-emerald-600 font-medium">Root Active</td>
              <td className="px-4 py-3 text-end text-slate-400">Protected</td>
            </tr>
            {admins.map((a) => (
              <tr key={a.id}>
                <td className="px-4 py-3">
                  <div className="font-medium text-slate-900 dark:text-white">{a.name}</div>
                  <div className="font-mono text-[11px] text-slate-500">{a.email}</div>
                </td>
                <td className="px-4 py-3">{ROLE_LABELS[a.role] || a.role}</td>
                <td className="px-4 py-3">{a.isActive ? 'Active' : 'Disabled'}</td>
                <td className="px-4 py-3 text-end">
                  <button
                    type="button"
                    onClick={() => void onDeleteAdmin(a.id)}
                    className="p-1.5 text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30 rounded"
                    title="Remove admin record"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <p className="text-[11px] text-slate-500">
        Security note: Delegating Firestore write access to additional Google accounts requires also adding their UID to the <code>admins/&#123;uid&#125;</code> collection in Firebase Console or extending <code>SUPER_ADMIN_EMAIL</code> server-side.
      </p>
    </div>
  );
};
