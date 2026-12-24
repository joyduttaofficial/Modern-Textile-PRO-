import React, { useMemo, useState } from 'react';
import { ArrowLeftRight, History, Plus, Printer, QrCode, Search, SlidersHorizontal, X } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { adjustRollLength, createFabricRoll, createStockTransfer } from '../lib/db.ts';
import { tr } from '../lib/i18n.ts';
import {
  computeLineTotalPaisa,
  formatLength,
  formatMoney,
  METER_SCALE,
  todayDateKey,
  toPaisa,
  unitToScaledMeters,
  type UnitOfMeasure,
} from '../lib/math.ts';
import type { FabricRoll } from '../lib/types.ts';
import { RollLabelSheetModal, RollQrModal } from '../components/PrintInvoiceModal.tsx';

export const RollsView: React.FC = () => {
  const { activeTenant, data, branchFilter, lang, permissions, refreshWorkspace, notify } = useApp();
  const currency = activeTenant?.currency || 'BDT';

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [whFilter, setWhFilter] = useState('all');
  const [showAdd, setShowAdd] = useState(false);
  const [qrRoll, setQrRoll] = useState<FabricRoll | null>(null);
  const [selectedRollIds, setSelectedRollIds] = useState<string[]>([]);
  const [showLabelSheet, setShowLabelSheet] = useState(false);
  const [adjustRoll, setAdjustRoll] = useState<FabricRoll | null>(null);
  const [transferRoll, setTransferRoll] = useState<FabricRoll | null>(null);
  const [historyRoll, setHistoryRoll] = useState<FabricRoll | null>(null);

  // Add Roll form
  const [addForm, setAddForm] = useState({
    productId: '', color: 'Standard', warehouseId: '', supplierId: '',
    length: '100', unit: 'meter' as UnitOfMeasure, costPerM: '', retailPerM: '',
    wholesalePerM: '', lowThreshold: '10', notes: '',
  });

  // Adjust form
  const [adjNewLen, setAdjNewLen] = useState('');
  const [adjType, setAdjType] = useState<'ADJUSTMENT' | 'DAMAGE_OUT'>('ADJUSTMENT');
  const [adjReason, setAdjReason] = useState('');

  // Transfer form
  const [targetWhId, setTargetWhId] = useState('');
  const [trfNotes, setTrfNotes] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.rolls.filter((r) => {
      if (branchFilter !== 'all' && r.branchId !== branchFilter) return false;
      if (whFilter !== 'all' && r.warehouseId !== whFilter) return false;
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      if (!q) return true;
      return (
        r.rollCode.toLowerCase().includes(q) ||
        r.productName.toLowerCase().includes(q) ||
        (r.color || '').toLowerCase().includes(q) ||
        (r.barcode || '').toLowerCase().includes(q)
      );
    });
  }, [data.rolls, search, statusFilter, whFilter, branchFilter]);

  const totalRemainingScaled = filtered.reduce((s, r) => s + r.remainingLengthScaled, 0);
  const totalValuePaisa = filtered.reduce(
    (s, r) => s + computeLineTotalPaisa(r.remainingLengthScaled, r.costPerMPaisa),
    0
  );

  const openAddModal = () => {
    const firstProd = data.products[0];
    setAddForm({
      productId: firstProd?.id || '',
      color: 'Standard',
      warehouseId: data.warehouses[0]?.id || '',
      supplierId: data.suppliers[0]?.id || '',
      length: '100',
      unit: activeTenant?.defaultUnit || 'meter',
      costPerM: firstProd ? String(firstProd.purchaseCostPaisa / 100) : '120',
      retailPerM: firstProd ? String(firstProd.retailPricePaisa / 100) : '180',
      wholesalePerM: firstProd ? String(firstProd.wholesalePricePaisa / 100) : '155',
      lowThreshold: '10',
      notes: '',
    });
    setShowAdd(true);
  };

  const handleCreateRoll = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTenant) return;
    const prod = data.products.find((p) => p.id === addForm.productId);
    const wh = data.warehouses.find((w) => w.id === addForm.warehouseId);
    if (!prod || !wh) {
      notify('Select a fabric product and warehouse.', 'error');
      return;
    }
    const scaled = unitToScaledMeters(addForm.length, addForm.unit);
    if (scaled <= 0) {
      notify('Roll length must be greater than zero.', 'error');
      return;
    }
    const nextCode = `ROLL-${String(data.rolls.length + 1).padStart(4, '0')}`;
    try {
      await createFabricRoll(activeTenant.id, {
        rollCode: nextCode,
        barcode: `890${String(data.rolls.length + 1).padStart(4, '0')}${Date.now().toString().slice(-3)}`,
        productId: prod.id,
        productName: prod.name,
        color: addForm.color.trim() || 'Standard',
        warehouseId: wh.id,
        branchId: wh.branchId,
        supplierId: addForm.supplierId || '',
        initialLengthScaled: scaled,
        remainingLengthScaled: scaled,
        damagedLengthScaled: 0,
        baseUnit: 'meter',
        displayUnit: addForm.unit,
        costPerMPaisa: toPaisa(addForm.costPerM),
        retailPricePerMPaisa: toPaisa(addForm.retailPerM),
        wholesalePricePerMPaisa: toPaisa(addForm.wholesalePerM),
        lowThresholdScaled: Math.round((Number(addForm.lowThreshold) || 10) * METER_SCALE),
        purchaseDate: todayDateKey(),
        status: 'full',
        notes: addForm.notes.trim(),
      });
      setShowAdd(false);
      await refreshWorkspace();
      notify(`Created ${nextCode} (${formatLength(scaled, 'meter', lang)})`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to create roll.', 'error');
    }
  };

  const handleAdjust = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTenant || !adjustRoll) return;
    if (!adjReason.trim()) {
      notify('Adjustment reason is required for audit history.', 'error');
      return;
    }
    const newScaled = unitToScaledMeters(adjNewLen, 'meter');
    try {
      await adjustRollLength({
        tenantId: activeTenant.id,
        rollId: adjustRoll.id,
        newRemainingScaled: newScaled,
        type: adjType,
        reason: adjReason.trim(),
      });
      setAdjustRoll(null);
      await refreshWorkspace();
      notify('Roll length adjusted and logged.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed adjusting roll.', 'error');
    }
  };

  const handleTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTenant || !transferRoll || !targetWhId) return;
    const wh = data.warehouses.find((w) => w.id === targetWhId);
    if (!wh) return;
    try {
      await createStockTransfer({
        tenantId: activeTenant.id,
        roll: transferRoll,
        toWarehouseId: wh.id,
        toBranchId: wh.branchId,
        notes: trfNotes.trim(),
      });
      setTransferRoll(null);
      await refreshWorkspace();
      notify('Roll transfer request created (approve inside Warehouses).', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed requesting transfer.', 'error');
    }
  };

  const statusColor = (status: FabricRoll['status']) => {
    if (status === 'full') return 'text-emerald-700 dark:text-emerald-400';
    if (status === 'partially_sold') return 'text-teal-700 dark:text-teal-400';
    if (status === 'low') return 'text-amber-700 dark:text-amber-400';
    if (status === 'damaged' || status === 'empty') return 'text-red-700 dark:text-red-400';
    return 'text-slate-600 dark:text-slate-400';
  };

  return (
    <div className="space-y-5">
      {/* Summary Header */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-500">Tracked Rolls</div>
          <div className="text-xl font-bold font-mono tabular-nums mt-1">{filtered.length}</div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-500">Remaining (Meters)</div>
          <div className="text-xl font-bold font-mono tabular-nums mt-1 text-teal-700 dark:text-teal-400">
            {formatLength(totalRemainingScaled, 'meter', lang)}
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-500">Equivalent (Yard / Gaj)</div>
          <div className="text-xl font-bold font-mono tabular-nums mt-1">
            {formatLength(totalRemainingScaled, 'yard', lang)}
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-500">Roll Stock Valuation</div>
          <div className="text-xl font-bold font-mono tabular-nums mt-1">
            {formatMoney(totalValuePaisa, currency, lang)}
          </div>
        </div>
      </div>

      {/* Filters & Add */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 flex-1">
          <div className="relative flex-1 min-w-[210px] max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search Roll ID, fabric, color, barcode..."
              className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
            />
          </div>
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs">
            <option value="all">All Statuses</option>
            <option value="full">Full</option>
            <option value="partially_sold">Partially Sold</option>
            <option value="low">Low</option>
            <option value="empty">Empty</option>
            <option value="damaged">Damaged</option>
          </select>
          <select value={whFilter} onChange={(e) => setWhFilter(e.target.value)} className="px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs">
            <option value="all">All Warehouses</option>
            {data.warehouses.map((w) => (
              <option key={w.id} value={w.id}>{w.name}</option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {selectedRollIds.length > 0 && (
            <button
              type="button"
              onClick={() => setShowLabelSheet(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0F1E36] dark:bg-slate-800 text-white text-xs font-medium hover:opacity-90 whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" />
              Print Labels ({selectedRollIds.length})
            </button>
          )}
          {permissions.canManageInventory && (
            <button
              onClick={openAddModal}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#1D4ED8] text-white text-sm font-medium hover:bg-[#1E40AF] whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              Add New Roll
            </button>
          )}
        </div>
      </div>

      {/* Rolls Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
        <table className="w-full text-xs">
          <thead className="bg-slate-50 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-800 text-slate-500">
            <tr>
              <th className="w-10 px-3 py-3 text-center">
                <input
                  type="checkbox"
                  aria-label="Select all filtered rolls"
                  checked={filtered.length > 0 && filtered.every((r) => selectedRollIds.includes(r.id))}
                  onChange={(e) => {
                    if (e.target.checked) {
                      setSelectedRollIds(filtered.map((r) => r.id));
                    } else {
                      setSelectedRollIds([]);
                    }
                  }}
                  className="rounded border-slate-300 dark:border-slate-600"
                />
              </th>
              <th className="px-4 py-3 text-left font-medium">Roll ID</th>
              <th className="px-4 py-3 text-left font-medium">Fabric & Color</th>
              <th className="px-4 py-3 text-left font-medium">Warehouse</th>
              <th className="px-4 py-3 text-left font-medium min-w-[160px]">Remaining Length</th>
              <th className="px-4 py-3 text-right font-medium">Cost/m</th>
              <th className="px-4 py-3 text-right font-medium">Valuation</th>
              <th className="px-4 py-3 text-left font-medium">Status</th>
              <th className="px-4 py-3 text-right font-medium">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {filtered.map((r) => {
              const pct = r.initialLengthScaled > 0
                ? Math.min(100, Math.round((r.remainingLengthScaled / r.initialLengthScaled) * 100))
                : 0;
              const whName = data.warehouses.find((w) => w.id === r.warehouseId)?.name || 'Warehouse';
              const valPaisa = computeLineTotalPaisa(r.remainingLengthScaled, r.costPerMPaisa);
              return (
                <tr key={r.id} className={`hover:bg-slate-50 dark:hover:bg-slate-800/40 ${selectedRollIds.includes(r.id) ? 'bg-blue-50/40 dark:bg-blue-950/20' : ''}`}>
                  <td className="px-3 py-3 text-center">
                    <input
                      type="checkbox"
                      aria-label={`Select ${r.rollCode}`}
                      checked={selectedRollIds.includes(r.id)}
                      onChange={(e) => {
                        setSelectedRollIds((prev) =>
                          e.target.checked ? [...prev, r.id] : prev.filter((id) => id !== r.id)
                        );
                      }}
                      className="rounded border-slate-300 dark:border-slate-600"
                    />
                  </td>
                  <td className="px-4 py-3 font-mono font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                    {r.rollCode}
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-medium text-slate-900 dark:text-slate-100">{r.productName}</div>
                    <div className="text-[11px] text-slate-500">{r.color || 'Standard'}</div>
                  </td>
                  <td className="px-4 py-3 text-slate-600 dark:text-slate-400 whitespace-nowrap">{whName}</td>
                  <td className="px-4 py-3">
                    <div className="flex justify-between font-mono tabular-nums text-[11px] mb-1">
                      <span className="font-semibold text-slate-900 dark:text-white">
                        {formatLength(r.remainingLengthScaled, 'meter', lang)}
                      </span>
                      <span className="text-slate-500">
                        {formatLength(r.remainingLengthScaled, 'yard', lang)} · {pct}%
                      </span>
                    </div>
                    <div className="w-full h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full ${pct <= 15 ? 'bg-amber-500' : 'bg-[#0D9488]'}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums">{formatMoney(r.costPerMPaisa, currency, lang)}</td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums font-medium">{formatMoney(valPaisa, currency, lang)}</td>
                  <td className={`px-4 py-3 font-medium whitespace-nowrap ${statusColor(r.status)}`}>
                    {tr(r.status, lang)}
                  </td>
                  <td className="px-4 py-3 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1">
                      <button
                        onClick={() => setQrRoll(r)}
                        title="QR / Barcode Tag"
                        className="p-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300"
                      >
                        <QrCode className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => setHistoryRoll(r)}
                        title="Movement History"
                        className="p-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300"
                      >
                        <History className="w-3.5 h-3.5" />
                      </button>
                      {permissions.canManageInventory && (
                        <>
                          <button
                            onClick={() => {
                              setAdjustRoll(r);
                              setAdjNewLen(String((r.remainingLengthScaled / METER_SCALE).toFixed(2)));
                              setAdjReason('');
                              setAdjType('ADJUSTMENT');
                            }}
                            title="Adjust / Mark Damaged"
                            className="p-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300"
                          >
                            <SlidersHorizontal className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => {
                              setTransferRoll(r);
                              setTargetWhId(data.warehouses.find((w) => w.id !== r.warehouseId)?.id || r.warehouseId);
                              setTrfNotes('');
                            }}
                            title="Transfer Roll"
                            className="p-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300"
                          >
                            <ArrowLeftRight className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={9} className="px-4 py-10 text-center text-slate-500">
                  No rolls match your filter. Add a roll directly or receive a purchase order to auto-generate roll IDs.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Add Roll Modal */}
      {showAdd && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="w-full max-w-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-semibold">Add Individual Fabric Roll / Thaan</h3>
              <button onClick={() => setShowAdd(false)}><X className="w-4 h-4 text-slate-400" /></button>
            </div>
            <form onSubmit={handleCreateRoll} className="grid sm:grid-cols-2 gap-3 text-sm">
              <div className="sm:col-span-2">
                <label className="block text-xs text-slate-500 mb-1">Fabric Product *</label>
                <select
                  required
                  value={addForm.productId}
                  onChange={(e) => {
                    const p = data.products.find((x) => x.id === e.target.value);
                    setAddForm({
                      ...addForm,
                      productId: e.target.value,
                      costPerM: p ? String(p.purchaseCostPaisa / 100) : addForm.costPerM,
                      retailPerM: p ? String(p.retailPricePaisa / 100) : addForm.retailPerM,
                      wholesalePerM: p ? String(p.wholesalePricePaisa / 100) : addForm.wholesalePerM,
                    });
                  }}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  {data.products.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.sku})</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs text-slate-500 mb-1">Color / Shade</label>
                <input value={addForm.color} onChange={(e) => setAddForm({ ...addForm, color: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
              </div>
              <div>
                <label className="block text-xs text-slate-500 mb-1">Warehouse *</label>
                <select required value={addForm.warehouseId} onChange={(e) => setAddForm({ ...addForm, warehouseId: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950">
                  {data.warehouses.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs text-slate-500 mb-1">Initial Length *</label>
                <input type="number" step="0.01" min="0.01" required value={addForm.length} onChange={(e) => setAddForm({ ...addForm, length: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono tabular-nums" />
              </div>
              <div>
                <label className="block text-xs text-slate-500 mb-1">Input Unit</label>
                <select value={addForm.unit} onChange={(e) => setAddForm({ ...addForm, unit: e.target.value as UnitOfMeasure })} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950">
                  <option value="meter">Meter (m)</option>
                  <option value="yard">Yard / Gaj (0.9144 m)</option>
                  <option value="feet">Feet (0.3048 m)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-slate-500 mb-1">Purchase Cost / m</label>
                <input type="number" step="0.01" min="0" required value={addForm.costPerM} onChange={(e) => setAddForm({ ...addForm, costPerM: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono tabular-nums" />
              </div>
              <div>
                <label className="block text-xs text-slate-500 mb-1">Retail Price / m</label>
                <input type="number" step="0.01" min="0" required value={addForm.retailPerM} onChange={(e) => setAddForm({ ...addForm, retailPerM: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono tabular-nums" />
              </div>
              <div>
                <label className="block text-xs text-slate-500 mb-1">Low Alert Threshold (m)</label>
                <input type="number" step="0.5" min="0" value={addForm.lowThreshold} onChange={(e) => setAddForm({ ...addForm, lowThreshold: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono tabular-nums" />
              </div>
              <div>
                <label className="block text-xs text-slate-500 mb-1">Supplier</label>
                <select value={addForm.supplierId} onChange={(e) => setAddForm({ ...addForm, supplierId: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950">
                  <option value="">None</option>
                  {data.suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
              </div>
              <div className="sm:col-span-2 flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button type="button" onClick={() => setShowAdd(false)} className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs">{tr('cancel', lang)}</button>
                <button type="submit" className="px-4 py-2 rounded-lg bg-[#1D4ED8] text-white text-xs font-medium">Generate Unique Roll</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Adjust / Damage Modal */}
      {adjustRoll && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-semibold">Adjust {adjustRoll.rollCode}</h3>
              <button onClick={() => setAdjustRoll(null)}><X className="w-4 h-4 text-slate-400" /></button>
            </div>
            <form onSubmit={handleAdjust} className="space-y-3 text-sm">
              <div className="text-xs text-slate-500">
                Current remaining: <strong className="font-mono">{formatLength(adjustRoll.remainingLengthScaled, 'meter', lang)}</strong>
              </div>
              <select value={adjType} onChange={(e) => setAdjType(e.target.value as 'ADJUSTMENT' | 'DAMAGE_OUT')} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950">
                <option value="ADJUSTMENT">Physical Stock Count Adjustment</option>
                <option value="DAMAGE_OUT">Damaged Fabric Write-Off</option>
              </select>
              <div>
                <label className="block text-xs text-slate-500 mb-1">New Remaining Length (m)</label>
                <input type="number" step="0.01" min="0" required value={adjNewLen} onChange={(e) => setAdjNewLen(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono tabular-nums" />
              </div>
              <div>
                <label className="block text-xs text-slate-500 mb-1">Audit Reason *</label>
                <input required value={adjReason} onChange={(e) => setAdjReason(e.target.value)} placeholder="e.g. Water stain on end edge" className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
              </div>
              <button type="submit" className="w-full py-2 rounded-lg bg-[#1D4ED8] text-white text-xs font-medium">Save Audited Adjustment</button>
            </form>
          </div>
        </div>
      )}

      {/* Transfer Modal */}
      {transferRoll && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-semibold">Transfer {transferRoll.rollCode}</h3>
              <button onClick={() => setTransferRoll(null)}><X className="w-4 h-4 text-slate-400" /></button>
            </div>
            <form onSubmit={handleTransfer} className="space-y-3 text-sm">
              <div>
                <label className="block text-xs text-slate-500 mb-1">Destination Warehouse</label>
                <select value={targetWhId} onChange={(e) => setTargetWhId(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950">
                  {data.warehouses.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs text-slate-500 mb-1">Transfer Notes</label>
                <input value={trfNotes} onChange={(e) => setTrfNotes(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
              </div>
              <button type="submit" className="w-full py-2 rounded-lg bg-[#1D4ED8] text-white text-xs font-medium">Request Transfer</button>
            </form>
          </div>
        </div>
      )}

      {/* Roll History Drawer */}
      {historyRoll && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="w-full max-w-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 max-h-[80vh] flex flex-col">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-semibold">Movement Ledger · {historyRoll.rollCode}</h3>
              <button onClick={() => setHistoryRoll(null)}><X className="w-4 h-4 text-slate-400" /></button>
            </div>
            <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {data.movements
                .filter((m) => m.rollId === historyRoll.id)
                .map((m) => (
                  <div key={m.id} className="py-2.5 flex items-center justify-between gap-2">
                    <div>
                      <div className="font-mono font-semibold text-slate-900 dark:text-white">{m.type}</div>
                      <div className="text-slate-500">{m.reason} · {m.actorName || 'Staff'}</div>
                    </div>
                    <div className="text-right font-mono tabular-nums shrink-0">
                      <div className={m.deltaScaled < 0 ? 'text-red-600' : 'text-emerald-600'}>
                        {m.deltaScaled > 0 ? '+' : ''}{formatLength(m.deltaScaled, 'meter', lang)}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        Bal: {formatLength(m.afterScaled, 'meter', lang)}
                      </div>
                    </div>
                  </div>
                ))}
            </div>
          </div>
        </div>
      )}

      {qrRoll && (
        <RollQrModal
          roll={qrRoll}
          tenantName={activeTenant?.name || 'FabricOS'}
          currency={currency}
          lang={lang}
          onClose={() => setQrRoll(null)}
        />
      )}

      {showLabelSheet && (
        <RollLabelSheetModal
          rolls={data.rolls.filter((r) => selectedRollIds.includes(r.id))}
          tenantName={activeTenant?.name || 'FabricOS'}
          currency={currency}
          lang={lang}
          onClose={() => setShowLabelSheet(false)}
        />
      )}
    </div>
  );
};
