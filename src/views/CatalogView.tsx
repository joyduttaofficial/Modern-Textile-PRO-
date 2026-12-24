import React, { useMemo, useState } from 'react';
import { Layers, Plus, Search, Trash2, X } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { addVariant, deleteProduct, saveProduct } from '../lib/db.ts';
import { tr } from '../lib/i18n.ts';
import { formatLength, formatMoney, toPaisa } from '../lib/math.ts';
import { SWATCH_IMAGES, type Product } from '../lib/types.ts';

const PRESET_SWATCHES = [
  { label: 'Cotton', url: SWATCH_IMAGES.cotton },
  { label: 'Linen', url: SWATCH_IMAGES.linen },
  { label: 'Silk', url: SWATCH_IMAGES.silk },
  { label: 'Denim', url: SWATCH_IMAGES.denim },
];

export const CatalogView: React.FC = () => {
  const { activeTenant, data, lang, permissions, refreshWorkspace, notify } = useApp();
  const currency = activeTenant?.currency || 'BDT';

  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);
  const [variantTarget, setVariantTarget] = useState<Product | null>(null);

  // Product form
  const [form, setForm] = useState({
    name: '', sku: '', barcode: '', category: 'Cotton', brand: '', fabricType: 'Cotton',
    collection: '', designNo: '', pattern: 'Solid', composition: '100% Cotton',
    widthInch: '58"', gsm: '145', purchaseCost: '120', retailPrice: '180',
    wholesalePrice: '155', minPrice: '145', imageUrl: SWATCH_IMAGES.cotton,
    description: '', status: 'active' as 'active' | 'inactive',
  });
  const [customKey, setCustomKey] = useState('');
  const [customVal, setCustomVal] = useState('');
  const [customAttrs, setCustomAttrs] = useState<Record<string, string>>({});

  // Variant form
  const [vColor, setVColor] = useState('');
  const [vHex, setVHex] = useState('#0F1E36');
  const [vSku, setVSku] = useState('');

  const categories = useMemo(
    () => Array.from(new Set(data.products.map((p) => p.category))).sort(),
    [data.products]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.products.filter((p) => {
      if (catFilter !== 'all' && p.category !== catFilter) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        (p.barcode || '').toLowerCase().includes(q) ||
        p.fabricType.toLowerCase().includes(q) ||
        (p.designNo || '').toLowerCase().includes(q)
      );
    });
  }, [data.products, search, catFilter]);

  const openCreate = () => {
    setEditing(null);
    setForm({
      name: '', sku: `FAB-${Date.now().toString().slice(-4)}`, barcode: '', category: 'Cotton',
      brand: '', fabricType: 'Cotton', collection: '', designNo: '', pattern: 'Solid',
      composition: '100% Cotton', widthInch: '58"', gsm: '145', purchaseCost: '120',
      retailPrice: '180', wholesalePrice: '155', minPrice: '145', imageUrl: SWATCH_IMAGES.cotton,
      description: '', status: 'active',
    });
    setCustomAttrs({});
    setModalOpen(true);
  };

  const openEdit = (p: Product) => {
    setEditing(p);
    setForm({
      name: p.name, sku: p.sku, barcode: p.barcode || '', category: p.category,
      brand: p.brand || '', fabricType: p.fabricType, collection: p.collection || '',
      designNo: p.designNo || '', pattern: p.pattern || '', composition: p.composition || '',
      widthInch: p.widthInch || '', gsm: p.gsm || '',
      purchaseCost: String(p.purchaseCostPaisa / 100),
      retailPrice: String(p.retailPricePaisa / 100),
      wholesalePrice: String(p.wholesalePricePaisa / 100),
      minPrice: String((p.minPricePaisa || 0) / 100),
      imageUrl: p.imageUrl || SWATCH_IMAGES.cotton,
      description: p.description || '',
      status: p.status,
    });
    setCustomAttrs(p.customAttributes || {});
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTenant) return;
    try {
      await saveProduct(
        activeTenant.id,
        {
          name: form.name.trim(),
          sku: form.sku.trim(),
          barcode: form.barcode.trim(),
          category: form.category.trim(),
          brand: form.brand.trim(),
          fabricType: form.fabricType.trim(),
          collection: form.collection.trim(),
          designNo: form.designNo.trim(),
          pattern: form.pattern.trim(),
          composition: form.composition.trim(),
          widthInch: form.widthInch.trim(),
          gsm: form.gsm.trim(),
          purchaseCostPaisa: toPaisa(form.purchaseCost),
          retailPricePaisa: toPaisa(form.retailPrice),
          wholesalePricePaisa: toPaisa(form.wholesalePrice),
          minPricePaisa: toPaisa(form.minPrice),
          imageUrl: form.imageUrl,
          description: form.description.trim(),
          customAttributes: customAttrs,
          status: form.status,
        },
        editing?.id
      );
      setModalOpen(false);
      await refreshWorkspace();
      notify(editing ? 'Fabric updated.' : 'Fabric added to catalog.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to save product.', 'error');
    }
  };

  const handleAddVariant = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTenant || !variantTarget || !vColor.trim()) return;
    try {
      await addVariant(activeTenant.id, {
        productId: variantTarget.id,
        color: vColor.trim(),
        colorHex: vHex,
        sku: vSku.trim() || `${variantTarget.sku}-${vColor.trim().slice(0, 3).toUpperCase()}`,
        retailPricePaisa: variantTarget.retailPricePaisa,
        wholesalePricePaisa: variantTarget.wholesalePricePaisa,
        status: 'active',
      });
      setVColor('');
      setVSku('');
      await refreshWorkspace();
      notify('Variant added.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed adding variant.', 'error');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 flex-1 min-w-[240px] max-w-md">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, SKU, barcode, design no..."
              className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
            />
          </div>
          <select
            value={catFilter}
            onChange={(e) => setCatFilter(e.target.value)}
            className="px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
          >
            <option value="all">All Categories</option>
            {categories.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </div>
        {permissions.canManageInventory && (
          <button
            onClick={openCreate}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#1D4ED8] text-white text-sm font-medium hover:bg-[#1E40AF] whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Add Fabric
          </button>
        )}
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center">
          <p className="text-sm text-slate-500">No fabric products found. Add your first fabric to start tracking rolls.</p>
          {permissions.canManageInventory && (
            <button onClick={openCreate} className="mt-4 px-4 py-2 rounded-lg bg-[#1D4ED8] text-white text-sm font-medium">
              Add First Fabric
            </button>
          )}
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((p) => {
            const pRolls = data.rolls.filter((r) => r.productId === p.id);
            const totalScaled = pRolls.reduce((s, r) => s + r.remainingLengthScaled, 0);
            const variants = data.variants.filter((v) => v.productId === p.id);
            return (
              <div
                key={p.id}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden flex flex-col"
              >
                <div className="h-36 bg-slate-100 dark:bg-slate-800 relative overflow-hidden">
                  {p.imageUrl ? (
                    <img
                      src={p.imageUrl}
                      alt={p.name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-xs text-slate-400">
                      {p.fabricType}
                    </div>
                  )}
                </div>
                <div className="p-4 flex-1 flex flex-col">
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                    {p.sku} · {p.category} {p.gsm ? `· ${p.gsm} GSM` : ''}
                  </div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white mt-0.5 truncate">
                    {p.name}
                  </h3>
                  <div className="text-xs text-slate-500 mt-0.5">
                    {p.fabricType}{p.widthInch ? ` · ${p.widthInch} width` : ''}{p.designNo ? ` · #${p.designNo}` : ''}
                  </div>

                  <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 grid grid-cols-3 gap-2 text-xs font-mono tabular-nums">
                    <div>
                      <div className="text-[10px] font-sans text-slate-500">Cost/m</div>
                      <div className="font-medium text-slate-700 dark:text-slate-300">{formatMoney(p.purchaseCostPaisa, currency, lang)}</div>
                    </div>
                    <div>
                      <div className="text-[10px] font-sans text-slate-500">Retail/m</div>
                      <div className="font-semibold text-slate-900 dark:text-white">{formatMoney(p.retailPricePaisa, currency, lang)}</div>
                    </div>
                    <div>
                      <div className="text-[10px] font-sans text-slate-500">Wholesale</div>
                      <div className="font-medium text-teal-700 dark:text-teal-400">{formatMoney(p.wholesalePricePaisa, currency, lang)}</div>
                    </div>
                  </div>

                  <div className="mt-3 text-xs text-slate-600 dark:text-slate-400 flex items-center justify-between font-mono tabular-nums">
                    <span>{pRolls.length} rolls · {formatLength(totalScaled, 'meter', lang)}</span>
                    <span>{variants.length} colors</span>
                  </div>

                  {permissions.canManageInventory && (
                    <div className="mt-4 flex items-center gap-2">
                      <button
                        onClick={() => openEdit(p)}
                        className="flex-1 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        {tr('edit', lang)}
                      </button>
                      <button
                        onClick={() => setVariantTarget(p)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        <Layers className="w-3.5 h-3.5" />
                        Colors
                      </button>
                      <button
                        onClick={async () => {
                          if (!activeTenant) return;
                          await deleteProduct(activeTenant.id, p.id);
                          await refreshWorkspace();
                          notify('Fabric deleted.', 'info');
                        }}
                        aria-label={`Delete ${p.name}`}
                        className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-400 hover:text-red-600"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Product Create/Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4 overflow-y-auto">
          <div className="w-full max-w-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden my-6">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                {editing ? 'Edit Fabric Product' : 'Add Fabric Product'}
              </h3>
              <button onClick={() => setModalOpen(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSave} className="p-5 grid sm:grid-cols-2 gap-3.5 max-h-[78vh] overflow-y-auto text-sm">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Product Name *</label>
                <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Premium Combed Cotton" className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">SKU *</label>
                <input required value={form.sku} onChange={(e) => setForm({ ...form, sku: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Barcode</label>
                <input value={form.barcode} onChange={(e) => setForm({ ...form, barcode: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Category *</label>
                <input required value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Fabric Type *</label>
                <input required value={form.fabricType} onChange={(e) => setForm({ ...form, fabricType: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Design No / Collection</label>
                <input value={form.designNo} onChange={(e) => setForm({ ...form, designNo: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Material Composition</label>
                <input value={form.composition} onChange={(e) => setForm({ ...form, composition: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Width (e.g. 58&quot;)</label>
                <input value={form.widthInch} onChange={(e) => setForm({ ...form, widthInch: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">GSM (optional)</label>
                <input value={form.gsm} onChange={(e) => setForm({ ...form, gsm: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Purchase Cost / m *</label>
                <input type="number" step="0.01" min="0" required value={form.purchaseCost} onChange={(e) => setForm({ ...form, purchaseCost: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono tabular-nums" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Retail Price / m *</label>
                <input type="number" step="0.01" min="0" required value={form.retailPrice} onChange={(e) => setForm({ ...form, retailPrice: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono tabular-nums" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Wholesale Price / m *</label>
                <input type="number" step="0.01" min="0" required value={form.wholesalePrice} onChange={(e) => setForm({ ...form, wholesalePrice: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono tabular-nums" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Minimum Selling Price / m</label>
                <input type="number" step="0.01" min="0" value={form.minPrice} onChange={(e) => setForm({ ...form, minPrice: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono tabular-nums" />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">Fabric Swatch Image</label>
                <div className="grid grid-cols-4 gap-2">
                  {PRESET_SWATCHES.map((sw) => (
                    <button
                      key={sw.label}
                      type="button"
                      onClick={() => setForm({ ...form, imageUrl: sw.url })}
                      className={`rounded-lg border overflow-hidden text-xs ${
                        form.imageUrl === sw.url ? 'border-[#1D4ED8] ring-1 ring-[#1D4ED8]' : 'border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      <img src={sw.url} alt={sw.label} className="w-full h-12 object-cover" />
                      <div className="py-1 text-center">{sw.label}</div>
                    </button>
                  ))}
                </div>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Custom Fabric Attributes</label>
                <div className="flex gap-2">
                  <input value={customKey} onChange={(e) => setCustomKey(e.target.value)} placeholder="e.g. Finish" className="flex-1 px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
                  <input value={customVal} onChange={(e) => setCustomVal(e.target.value)} placeholder="e.g. Mercerized" className="flex-1 px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
                  <button
                    type="button"
                    onClick={() => {
                      if (!customKey.trim()) return;
                      setCustomAttrs({ ...customAttrs, [customKey.trim()]: customVal.trim() });
                      setCustomKey('');
                      setCustomVal('');
                    }}
                    className="px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700"
                  >
                    Add
                  </button>
                </div>
                {Object.keys(customAttrs).length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-2 text-xs text-slate-600 dark:text-slate-300">
                    {Object.entries(customAttrs).map(([k, v]) => (
                      <span key={k} className="inline-flex items-center gap-1">
                        <strong>{k}:</strong> {v}
                        <button type="button" onClick={() => { const n = { ...customAttrs }; delete n[k]; setCustomAttrs(n); }} className="text-slate-400 hover:text-red-500">×</button>
                      </span>
                    ))}
                  </div>
                )}
              </div>
              <div className="sm:col-span-2 flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium">{tr('cancel', lang)}</button>
                <button type="submit" className="px-4 py-2 rounded-lg bg-[#1D4ED8] text-white text-xs font-medium">{tr('save', lang)}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Variants Modal */}
      {variantTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-semibold">Color Variants · {variantTarget.name}</h3>
              <button onClick={() => setVariantTarget(null)}><X className="w-4 h-4 text-slate-400" /></button>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-48 overflow-y-auto mb-4">
              {data.variants.filter((v) => v.productId === variantTarget.id).map((v) => (
                <div key={v.id} className="py-2 flex items-center justify-between text-xs">
                  <span className="inline-flex items-center gap-2">
                    <span className="w-3.5 h-3.5 rounded-sm border border-slate-300" style={{ backgroundColor: v.colorHex || '#0F1E36' }} />
                    {v.color}
                  </span>
                  <span className="font-mono text-slate-500">{v.sku}</span>
                </div>
              ))}
              {data.variants.filter((v) => v.productId === variantTarget.id).length === 0 && (
                <div className="py-4 text-xs text-slate-500 text-center">No color variants added yet.</div>
              )}
            </div>
            <form onSubmit={handleAddVariant} className="space-y-2.5 text-xs">
              <div className="flex gap-2">
                <input required value={vColor} onChange={(e) => setVColor(e.target.value)} placeholder="Color (e.g. Maroon)" className="flex-1 px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
                <input type="color" value={vHex} onChange={(e) => setVHex(e.target.value)} className="w-10 h-9 rounded border border-slate-200 dark:border-slate-700" />
              </div>
              <input value={vSku} onChange={(e) => setVSku(e.target.value)} placeholder="Variant SKU (optional)" className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
              <button type="submit" className="w-full py-2 rounded-lg bg-[#1D4ED8] text-white font-medium">Add Color Variant</button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
