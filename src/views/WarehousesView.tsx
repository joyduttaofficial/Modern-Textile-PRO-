import React, { useState } from 'react';
import { Check, Plus, X } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { addBranch, addWarehouse, resolveStockTransfer } from '../lib/db.ts';
import { formatLength } from '../lib/math.ts';

export const WarehousesView: React.FC = () => {
  const { activeTenant, data, lang, permissions, refreshWorkspace, notify } = useApp();
  const [brName, setBrName] = useState('');
  const [brCode, setBrCode] = useState('');
  const [whName, setWhName] = useState('');
  const [whCode, setWhCode] = useState('');
  const [whBranch, setWhBranch] = useState('');

  const handleAddBranch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTenant || !brName.trim()) return;
    await addBranch(activeTenant.id, brName.trim(), brCode.trim() || `BR-${data.branches.length + 1}`, '', '');
    setBrName(''); setBrCode('');
    await refreshWorkspace();
    notify('Branch added.', 'success');
  };

  const handleAddWarehouse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTenant || !whName.trim()) return;
    const bid = whBranch || data.branches[0]?.id || '';
    await addWarehouse(activeTenant.id, whName.trim(), whCode.trim() || `WH-${data.warehouses.length + 1}`, bid, '');
    setWhName(''); setWhCode('');
    await refreshWorkspace();
    notify('Warehouse added.', 'success');
  };

  return (
    <div className="space-y-6">
      <div className="grid lg:grid-cols-2 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
          <h2 className="text-sm font-semibold">Branches ({data.branches.length})</h2>
          <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
            {data.branches.map((b) => (
              <div key={b.id} className="py-2.5 flex justify-between">
                <div>
                  <div className="font-medium text-slate-900 dark:text-white">{b.name}</div>
                  <div className="font-mono text-slate-500">{b.code} {b.isMain ? '· Primary' : ''}</div>
                </div>
                <span className="text-slate-500 font-mono tabular-nums">
                  {data.rolls.filter((r) => r.branchId === b.id).length} rolls
                </span>
              </div>
            ))}
          </div>
          {permissions.canManageTeam && (
            <form onSubmit={handleAddBranch} className="flex gap-2 text-xs pt-2 border-t border-slate-100 dark:border-slate-800">
              <input required placeholder="Branch Name" value={brName} onChange={(e) => setBrName(e.target.value)} className="flex-1 px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
              <input placeholder="Code" value={brCode} onChange={(e) => setBrCode(e.target.value)} className="w-20 px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
              <button type="submit" className="px-3 py-1.5 rounded bg-[#1D4ED8] text-white inline-flex items-center gap-1"><Plus className="w-3.5 h-3.5" /> Add</button>
            </form>
          )}
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
          <h2 className="text-sm font-semibold">Warehouses ({data.warehouses.length})</h2>
          <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
            {data.warehouses.map((w) => (
              <div key={w.id} className="py-2.5 flex justify-between">
                <div>
                  <div className="font-medium text-slate-900 dark:text-white">{w.name}</div>
                  <div className="font-mono text-slate-500">{w.code} · {data.branches.find((b) => b.id === w.branchId)?.name || 'Branch'}</div>
                </div>
                <span className="text-slate-500 font-mono tabular-nums">
                  {formatLength(data.rolls.filter((r) => r.warehouseId === w.id).reduce((s, r) => s + r.remainingLengthScaled, 0), 'meter', lang)}
                </span>
              </div>
            ))}
          </div>
          {permissions.canManageInventory && (
            <form onSubmit={handleAddWarehouse} className="flex flex-wrap gap-2 text-xs pt-2 border-t border-slate-100 dark:border-slate-800">
              <input required placeholder="Warehouse Name" value={whName} onChange={(e) => setWhName(e.target.value)} className="flex-1 min-w-[120px] px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
              <select value={whBranch} onChange={(e) => setWhBranch(e.target.value)} className="px-2 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950">
                {data.branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
              <button type="submit" className="px-3 py-1.5 rounded bg-[#1D4ED8] text-white inline-flex items-center gap-1"><Plus className="w-3.5 h-3.5" /> Add</button>
            </form>
          )}
        </div>
      </div>

      {/* Pending Transfers Approval Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 text-sm font-semibold">
          Roll Transfers ({data.transfers.length})
        </div>
        <table className="w-full text-xs">
          <thead className="bg-slate-50 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-800 text-slate-500">
            <tr>
              <th className="px-4 py-2.5 text-left font-medium">Roll ID</th>
              <th className="px-4 py-2.5 text-left font-medium">From → To</th>
              <th className="px-4 py-2.5 text-right font-medium">Length</th>
              <th className="px-4 py-2.5 text-left font-medium">Status</th>
              <th className="px-4 py-2.5 text-right font-medium">Approval</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {data.transfers.map((t) => {
              const fromW = data.warehouses.find((w) => w.id === t.fromWarehouseId)?.name || t.fromWarehouseId;
              const toW = data.warehouses.find((w) => w.id === t.toWarehouseId)?.name || t.toWarehouseId;
              return (
                <tr key={t.id}>
                  <td className="px-4 py-3 font-mono font-semibold">{t.rollCode}<div className="font-sans font-normal text-slate-500">{t.productName}</div></td>
                  <td className="px-4 py-3">{fromW} → {toW}</td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums">{formatLength(t.lengthScaled, 'meter', lang)}</td>
                  <td className="px-4 py-3 capitalize font-medium">{t.status}</td>
                  <td className="px-4 py-3 text-right">
                    {t.status === 'pending' && permissions.canManageInventory && (
                      <div className="inline-flex gap-1.5">
                        <button
                          onClick={async () => {
                            if (!activeTenant) return;
                            await resolveStockTransfer(activeTenant.id, t, 'approved');
                            await refreshWorkspace();
                            notify('Transfer approved and roll relocated.', 'success');
                          }}
                          className="p-1.5 rounded bg-emerald-600 text-white"
                          title="Approve Transfer"
                        >
                          <Check className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={async () => {
                            if (!activeTenant) return;
                            await resolveStockTransfer(activeTenant.id, t, 'rejected');
                            await refreshWorkspace();
                            notify('Transfer rejected.', 'info');
                          }}
                          className="p-1.5 rounded bg-red-600 text-white"
                          title="Reject Transfer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              );
            })}
            {data.transfers.length === 0 && (
              <tr><td colSpan={5} className="px-4 py-8 text-center text-slate-500">No roll transfers requested yet.</td></tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Immutable Inventory Movement History */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 text-sm font-semibold">
          Audit Movement Ledger (Last {Math.min(50, data.movements.length)})
        </div>
        <table className="w-full text-xs">
          <thead className="bg-slate-50 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-800 text-slate-500">
            <tr>
              <th className="px-4 py-2.5 text-left font-medium">Type</th>
              <th className="px-4 py-2.5 text-left font-medium">Roll ID</th>
              <th className="px-4 py-2.5 text-left font-medium">Reason</th>
              <th className="px-4 py-2.5 text-right font-medium">Change</th>
              <th className="px-4 py-2.5 text-right font-medium">Balance After</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {data.movements.slice(0, 50).map((m) => (
              <tr key={m.id}>
                <td className="px-4 py-2.5 font-mono text-[11px] font-semibold">{m.type}</td>
                <td className="px-4 py-2.5 font-mono">{m.rollCode}</td>
                <td className="px-4 py-2.5 text-slate-600 dark:text-slate-400">{m.reason}</td>
                <td className={`px-4 py-2.5 text-right font-mono tabular-nums ${m.deltaScaled < 0 ? 'text-red-600' : 'text-emerald-600'}`}>
                  {m.deltaScaled > 0 ? '+' : ''}{formatLength(m.deltaScaled, 'meter', lang)}
                </td>
                <td className="px-4 py-2.5 text-right font-mono tabular-nums">{formatLength(m.afterScaled, 'meter', lang)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
