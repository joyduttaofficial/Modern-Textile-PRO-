import React, { useState } from 'react';
import { Globe, Plus, Trash2 } from 'lucide-react';
import type { CmsFaqItem, PlatformCmsContent, PlatformSeoConfig } from '../../lib/types.ts';

interface AdminCmsPanelProps {
  cms: PlatformCmsContent;
  setCms: React.Dispatch<React.SetStateAction<PlatformCmsContent>>;
  seo: PlatformSeoConfig;
  setSeo: React.Dispatch<React.SetStateAction<PlatformSeoConfig>>;
  banner: string;
  setBanner: (val: string) => void;
  saving: boolean;
  onSave: () => Promise<void>;
}

export const AdminCmsPanel: React.FC<AdminCmsPanelProps> = ({
  cms,
  setCms,
  seo,
  setSeo,
  banner,
  setBanner,
  saving,
  onSave,
}) => {
  const [subTab, setSubTab] = useState<'content' | 'faqs' | 'seo'>('content');
  const [newQ, setNewQ] = useState('');
  const [newA, setNewA] = useState('');

  const faqs: CmsFaqItem[] = cms.faqs || [];

  const addFaq = () => {
    if (!newQ.trim() || !newA.trim()) return;
    setCms((prev) => ({
      ...prev,
      faqs: [...(prev.faqs || []), { q: newQ.trim(), a: newA.trim() }],
    }));
    setNewQ('');
    setNewA('');
  };

  const removeFaq = (idx: number) => {
    setCms((prev) => ({
      ...prev,
      faqs: (prev.faqs || []).filter((_, i) => i !== idx),
    }));
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
            <Globe className="w-4 h-4 text-[#1D4ED8]" />
            Public Website CMS & SEO Manager
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Changes published here immediately update the live public homepage, FAQs, contact details, and meta tags without redeploying code.
          </p>
        </div>
        <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg text-xs">
          {(
            [
              ['content', 'Pages & Copy'],
              ['faqs', `FAQs (${faqs.length})`],
              ['seo', 'SEO & Meta'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setSubTab(id)}
              className={`px-3 py-1.5 rounded-md font-medium ${
                subTab === id
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {subTab === 'content' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 grid sm:grid-cols-2 gap-4 text-xs">
          <div className="sm:col-span-2">
            <label className="block text-[11px] font-medium text-slate-500 mb-1">
              Top Announcement / Maintenance Banner (optional)
            </label>
            <input
              value={banner}
              onChange={(e) => setBanner(e.target.value)}
              placeholder="Leave blank to hide banner"
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-[11px] font-medium text-slate-500 mb-1">Hero Eyebrow</label>
            <input
              value={cms.heroEyebrow || ''}
              onChange={(e) => setCms((p) => ({ ...p, heroEyebrow: e.target.value }))}
              placeholder="One Platform. Every Fabric Business. Every Market."
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-[11px] font-medium text-slate-500 mb-1">Hero Headline</label>
            <input
              value={cms.heroHeadline || ''}
              onChange={(e) => setCms((p) => ({ ...p, heroHeadline: e.target.value }))}
              placeholder="Smart Inventory. Smarter Fabric Business."
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-medium"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-[11px] font-medium text-slate-500 mb-1">Hero Subheadline</label>
            <textarea
              rows={2}
              value={cms.heroSubheadline || ''}
              onChange={(e) => setCms((p) => ({ ...p, heroSubheadline: e.target.value }))}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-500 mb-1">Primary CTA Button Label</label>
            <input
              value={cms.primaryCtaLabel || ''}
              onChange={(e) => setCms((p) => ({ ...p, primaryCtaLabel: e.target.value }))}
              placeholder="Start 14-Day Free Trial"
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-500 mb-1">Secondary CTA Button Label</label>
            <input
              value={cms.secondaryCtaLabel || ''}
              onChange={(e) => setCms((p) => ({ ...p, secondaryCtaLabel: e.target.value }))}
              placeholder="Book a Demo"
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <div className="sm:col-span-2 pt-2 border-t border-slate-100 dark:border-slate-800">
            <label className="block text-[11px] font-medium text-slate-500 mb-1">About Us Headline</label>
            <input
              value={cms.aboutHeadline || ''}
              onChange={(e) => setCms((p) => ({ ...p, aboutHeadline: e.target.value }))}
              placeholder="Dedicated Infrastructure for the Modern Textile Trade"
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-[11px] font-medium text-slate-500 mb-1">About Us Body</label>
            <textarea
              rows={3}
              value={cms.aboutBody || ''}
              onChange={(e) => setCms((p) => ({ ...p, aboutBody: e.target.value }))}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-500 mb-1">Public Contact Email</label>
            <input
              value={cms.contactEmail || ''}
              onChange={(e) => setCms((p) => ({ ...p, contactEmail: e.target.value }))}
              placeholder="support@fabricos.global"
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-500 mb-1">Public Contact Phone / WhatsApp</label>
            <input
              value={cms.contactPhone || ''}
              onChange={(e) => setCms((p) => ({ ...p, contactPhone: e.target.value }))}
              placeholder="+880..."
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-500 mb-1">Office / Region Line</label>
            <input
              value={cms.contactAddress || ''}
              onChange={(e) => setCms((p) => ({ ...p, contactAddress: e.target.value }))}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-500 mb-1">Footer Note</label>
            <input
              value={cms.footerNote || ''}
              onChange={(e) => setCms((p) => ({ ...p, footerNote: e.target.value }))}
              placeholder="FabricOS · Smart Inventory. Smarter Fabric Business."
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
        </div>
      )}

      {subTab === 'faqs' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4 text-xs">
          <div className="grid sm:grid-cols-12 gap-2 items-end">
            <div className="sm:col-span-5">
              <label className="block text-[11px] text-slate-500 mb-1">Question</label>
              <input
                value={newQ}
                onChange={(e) => setNewQ(e.target.value)}
                placeholder="e.g. Can I import my existing fabric catalog?"
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div className="sm:col-span-5">
              <label className="block text-[11px] text-slate-500 mb-1">Answer</label>
              <input
                value={newA}
                onChange={(e) => setNewA(e.target.value)}
                placeholder="Short, clear answer..."
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div className="sm:col-span-2">
              <button
                type="button"
                onClick={addFaq}
                className="w-full inline-flex items-center justify-center gap-1 px-3 py-2 rounded-lg bg-[#0F1E36] text-white font-medium"
              >
                <Plus className="w-3.5 h-3.5" /> Add FAQ
              </button>
            </div>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {faqs.map((f, i) => (
              <div key={`${f.q}-${i}`} className="py-3 flex items-start justify-between gap-3">
                <div>
                  <div className="font-semibold text-slate-900 dark:text-white">{f.q}</div>
                  <div className="text-slate-500 mt-0.5">{f.a}</div>
                </div>
                <button
                  type="button"
                  onClick={() => removeFaq(i)}
                  className="p-1.5 text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30 rounded"
                  title="Remove FAQ"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
            {faqs.length === 0 && (
              <div className="py-6 text-center text-slate-500">
                No custom FAQs added. The public site shows the built-in default FAQs until you add and publish your own.
              </div>
            )}
          </div>
        </div>
      )}

      {subTab === 'seo' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 grid sm:grid-cols-2 gap-4 text-xs">
          <div className="sm:col-span-2">
            <label className="block text-[11px] font-medium text-slate-500 mb-1">SEO Title Tag</label>
            <input
              value={seo.title || ''}
              onChange={(e) => setSeo((p) => ({ ...p, title: e.target.value }))}
              placeholder="FabricOS — Global Fabric & Textile ERP SaaS"
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-[11px] font-medium text-slate-500 mb-1">Meta Description</label>
            <textarea
              rows={2}
              value={seo.description || ''}
              onChange={(e) => setSeo((p) => ({ ...p, description: e.target.value }))}
              placeholder="Roll- and thaan-level textile inventory ERP for fabric retailers and wholesalers..."
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-500 mb-1">Keywords</label>
            <input
              value={seo.keywords || ''}
              onChange={(e) => setSeo((p) => ({ ...p, keywords: e.target.value }))}
              placeholder="fabric pos, textile erp, roll inventory"
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-500 mb-1">Canonical URL</label>
            <input
              value={seo.canonicalUrl || ''}
              onChange={(e) => setSeo((p) => ({ ...p, canonicalUrl: e.target.value }))}
              placeholder="https://fabricos.global/"
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
            />
          </div>
        </div>
      )}

      <div className="flex items-center justify-between pt-1">
        <span className="text-[11px] text-slate-500">
          Security note: CMS values are rendered strictly as plain text (no raw HTML or script injection permitted).
        </span>
        <button
          type="button"
          disabled={saving}
          onClick={() => void onSave()}
          className="px-5 py-2.5 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-semibold disabled:opacity-50"
        >
          {saving ? 'Publishing...' : 'Publish Website & SEO Changes'}
        </button>
      </div>
    </div>
  );
};
