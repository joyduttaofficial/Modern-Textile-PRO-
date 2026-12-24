import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Mail, Printer, Share2, X } from 'lucide-react';
import {
  formatDateForLocale,
  formatLength,
  formatMoney,
  isRtlLang,
  type CurrencyCode,
  type Lang,
} from '../lib/math.ts';
import { tr } from '../lib/i18n.ts';
import { resolveTenantCountry, type InvoiceTemplateId } from '../lib/countries.ts';
import { getPaymentMethodLabel } from '../lib/paymentAdapters.ts';
import type { FabricRoll, Sale, Tenant } from '../lib/types.ts';
import { BarcodeSvg } from './BarcodeSvg.tsx';

function templateHeading(templateId: InvoiceTemplateId): { title: string; subtitle: string; taxNote: string } {
  switch (templateId) {
    case 'in_gst':
      return {
        title: 'TAX INVOICE (GST)',
        subtitle: 'GST Format · CGST / SGST / IGST Breakdown',
        taxNote: 'Verify HSN/SAC & GSTIN compliance with your Chartered Accountant.',
      };
    case 'bd_vat':
      return {
        title: 'VAT TAX INVOICE',
        subtitle: 'Mushak-Ready Commercial Layout',
        taxNote: 'Verify BIN & statutory Mushak requirements with your local VAT advisor.',
      };
    case 'pk_sales':
      return {
        title: 'SALES TAX INVOICE',
        subtitle: 'NTN / STRN Format',
        taxNote: 'Confirm FBR / provincial sales tax requirements with your tax consultant.',
      };
    case 'np_vat':
      return {
        title: 'VAT / PAN INVOICE',
        subtitle: 'Nepal Commercial Invoice Layout',
        taxNote: 'Confirm IRD Nepal billing requirements with your local auditor.',
      };
    case 'lk_vat':
      return {
        title: 'TAX INVOICE (VAT)',
        subtitle: 'Sri Lanka TIN / VAT Layout',
        taxNote: 'Confirm IRD Sri Lanka VAT format with your tax advisor.',
      };
    case 'ae_vat':
      return {
        title: 'TAX INVOICE / فاتورة ضريبية',
        subtitle: 'UAE VAT / TRN Format',
        taxNote: 'Verify FTA Tax Invoice requirements & TRN details with a registered tax agent.',
      };
    case 'sa_vat':
      return {
        title: 'TAX INVOICE / فاتورة ضريبية',
        subtitle: 'Saudi Arabia VAT Reference Format',
        taxNote: 'ZATCA Phase 2 e-invoicing requires certified middleware.',
      };
    default:
      return {
        title: 'COMMERCIAL INVOICE',
        subtitle: 'International Standard Format',
        taxNote: 'Configured for international textile retail & wholesale billing.',
      };
  }
}

export const PrintInvoiceModal: React.FC<{
  sale: Sale;
  tenant: Tenant;
  lang: Lang;
  onClose: () => void;
}> = ({ sale, tenant, lang, onClose }) => {
  const [mode, setMode] = useState<'thermal' | 'a4'>('a4');
  const country = resolveTenantCountry(tenant);
  const templateId = sale.invoiceTemplate || tenant.invoiceTemplate || country.invoiceTemplate;
  const currency = (sale.currency || tenant.currency) as CurrencyCode;
  const heading = templateHeading(templateId);
  const rtl = isRtlLang(lang);
  const formattedDate = formatDateForLocale(sale.dateKey, tenant.dateFormat || country.dateFormat, tenant.timezone || country.timezone);

  const taxComponents = sale.taxComponents && sale.taxComponents.length > 0 ? sale.taxComponents : [];
  const invoiceSummaryLines = [
    `*${tenant.legalName || tenant.name}*`,
    `${heading.title}`,
    `${tr('invoiceNo', lang)}: ${sale.invoiceNo}`,
    `Date: ${formattedDate}`,
    `${tr('customer', lang)}: ${sale.customerName || 'Walk-in'}`,
    tenant.taxRegistrationNo ? `${tenant.taxRegistrationLabel || country.tax.taxIdLabel}: ${tenant.taxRegistrationNo}` : '',
    '---',
    ...sale.items.map(
      (it) =>
        `${it.productName} (${it.rollCode}) · ${formatLength(it.lengthScaled, it.inputUnit, lang)} = ${formatMoney(it.lineTotalPaisa, currency, lang)}`
    ),
    '---',
    ...taxComponents.map((tc) => `${tc.label} (${tc.ratePercent}%): ${formatMoney(tc.amountPaisa, currency, lang)}`),
    `${tr('grandTotal', lang)}: ${formatMoney(sale.totalPaisa, currency, lang)}`,
    `${tr('paidAmount', lang)}: ${formatMoney(sale.paidPaisa, currency, lang)}`,
    `${tr('dueAmount', lang)}: ${formatMoney(sale.duePaisa, currency, lang)}`,
    tr('thankYou', lang),
  ].filter(Boolean);

  const waUrl = `https://wa.me/?text=${encodeURIComponent(invoiceSummaryLines.join('\n'))}`;
  const mailtoUrl = `mailto:?subject=${encodeURIComponent(`${tenant.name} — Invoice ${sale.invoiceNo}`)}&body=${encodeURIComponent(invoiceSummaryLines.join('\n'))}`;

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4 overflow-y-auto">
      <div className="w-full max-w-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="no-print flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 font-mono">
              {sale.invoiceNo}
            </h3>
            <div className="flex items-center gap-1 p-0.5 bg-slate-100 dark:bg-slate-800 rounded-lg ms-2">
              <button
                onClick={() => setMode('a4')}
                className={`px-2.5 py-1 text-xs font-medium rounded-md whitespace-nowrap ${
                  mode === 'a4'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                A4 Invoice
              </button>
              <button
                onClick={() => setMode('thermal')}
                className={`px-2.5 py-1 text-xs font-medium rounded-md whitespace-nowrap ${
                  mode === 'thermal'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Thermal 80mm
              </button>
            </div>
          </div>
          <div className="flex items-center gap-1.5 flex-wrap">
            <a
              href={mailtoUrl}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              <Mail className="w-3.5 h-3.5" />
              {tr('email', lang)}
            </a>
            <a
              href={waUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 whitespace-nowrap"
            >
              <Share2 className="w-3.5 h-3.5" />
              WhatsApp
            </a>
            <button
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1D4ED8] text-white text-xs font-medium hover:bg-[#1E40AF] whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" />
              Print / PDF
            </button>
            <button
              onClick={onClose}
              aria-label="Close invoice"
              className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-6 max-h-[75vh] overflow-y-auto bg-slate-50 dark:bg-slate-950 flex justify-center">
          <div
            dir={rtl ? 'rtl' : 'ltr'}
            className={`bg-white text-slate-900 border border-slate-200 ${
              mode === 'thermal' ? 'print-thermal w-[300px] p-4 text-xs' : 'print-a4 w-full p-8 text-sm'
            }`}
          >
            <div className={`${mode === 'thermal' ? 'text-center border-b border-dashed border-slate-300 pb-3' : 'flex items-start justify-between gap-4 border-b border-slate-200 pb-5'}`}>
              <div>
                <div className="text-[10px] font-semibold tracking-wider text-[#1D4ED8] uppercase">
                  {heading.title}
                </div>
                <div className={`${mode === 'thermal' ? 'text-base' : 'text-xl'} font-bold text-[#0F1E36] mt-0.5`}>
                  {tenant.legalName || tenant.name}
                </div>
                {tenant.address && <div className="text-slate-500 text-xs mt-0.5">{tenant.address}</div>}
                {tenant.phone && <div className="text-slate-500 text-xs font-mono">{tenant.phone}</div>}
                {tenant.taxRegistrationNo && (
                  <div className="text-slate-700 text-[11px] font-mono mt-1">
                    {tenant.taxRegistrationLabel || country.tax.taxIdLabel}: {tenant.taxRegistrationNo}
                  </div>
                )}
              </div>
              <div className={`${mode === 'thermal' ? 'mt-2' : 'text-end'} text-xs text-slate-600 font-mono tabular-nums shrink-0`}>
                <div className="font-semibold text-slate-900">{sale.invoiceNo}</div>
                <div>{formattedDate}</div>
                <div className="capitalize">
                  {tr(sale.saleType, lang)} · {getPaymentMethodLabel(sale.paymentMethod)}
                </div>
                <div className="text-[10px] text-slate-400">{currency} · {country.code}</div>
              </div>
            </div>

            <div className="py-3 text-xs text-slate-700 flex flex-wrap justify-between gap-2 border-b border-slate-200">
              <span>
                <strong>{tr('customer', lang)}:</strong> {sale.customerName || 'Walk-in Customer'}
                {sale.customerTaxId ? ` · ${country.tax.taxIdLabel}: ${sale.customerTaxId}` : ''}
              </span>
              <span>
                <strong>{tr('billedBy', lang)}:</strong> {sale.actorName || 'Cashier'}
              </span>
            </div>

            <table className="w-full mt-3 text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-1.5 text-start font-medium">Fabric & Roll</th>
                  <th className="py-1.5 text-end font-medium">Cut</th>
                  <th className="py-1.5 text-end font-medium">Rate/m</th>
                  <th className="py-1.5 text-end font-medium">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {sale.items.map((it, idx) => (
                  <tr key={idx}>
                    <td className="py-2 pe-2">
                      <div className="font-medium text-slate-900">{it.productName}</div>
                      <div className="text-[11px] font-mono text-slate-500">
                        {it.rollCode}{it.color ? ` · ${it.color}` : ''}
                        {it.inputUnit !== 'meter' ? ` · (${it.inputQty} ${it.inputUnit})` : ''}
                      </div>
                    </td>
                    <td className="py-2 text-end font-mono tabular-nums">
                      {formatLength(it.lengthScaled, 'meter', lang)}
                    </td>
                    <td className="py-2 text-end font-mono tabular-nums">
                      {formatMoney(it.unitPricePerMPaisa, currency, lang)}
                    </td>
                    <td className="py-2 text-end font-mono tabular-nums font-medium">
                      {formatMoney(it.lineTotalPaisa, currency, lang)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="mt-4 pt-3 border-t border-slate-200 space-y-1 text-xs font-mono tabular-nums ms-auto max-w-[260px]">
              <div className="flex justify-between text-slate-600">
                <span className="font-sans">{tr('subtotal', lang)}</span>
                <span>{formatMoney(sale.subtotalPaisa, currency, lang)}</span>
              </div>
              {(sale.discountPaisa || 0) > 0 && (
                <div className="flex justify-between text-slate-600">
                  <span className="font-sans">{tr('discount', lang)}</span>
                  <span>-{formatMoney(sale.discountPaisa || 0, currency, lang)}</span>
                </div>
              )}
              {taxComponents.length > 0 ? (
                taxComponents.map((tc) => (
                  <div key={tc.id} className="flex justify-between text-slate-600">
                    <span className="font-sans">
                      {tc.label} ({tc.ratePercent}%)
                      {sale.taxMode === 'inclusive' ? ' incl.' : ''}
                    </span>
                    <span>{formatMoney(tc.amountPaisa, currency, lang)}</span>
                  </div>
                ))
              ) : (sale.vatPaisa || 0) > 0 ? (
                <div className="flex justify-between text-slate-600">
                  <span className="font-sans">{tr('vat', lang)}</span>
                  <span>{formatMoney(sale.vatPaisa || 0, currency, lang)}</span>
                </div>
              ) : null}
              {(sale.deliveryPaisa || 0) > 0 && (
                <div className="flex justify-between text-slate-600">
                  <span className="font-sans">{tr('delivery', lang)}</span>
                  <span>{formatMoney(sale.deliveryPaisa || 0, currency, lang)}</span>
                </div>
              )}
              <div className="flex justify-between font-bold text-slate-900 text-sm pt-1.5 border-t border-slate-200">
                <span className="font-sans">{tr('grandTotal', lang)}</span>
                <span>{formatMoney(sale.totalPaisa, currency, lang)}</span>
              </div>
              <div className="flex justify-between text-emerald-700">
                <span className="font-sans">{tr('paidAmount', lang)}</span>
                <span>{formatMoney(sale.paidPaisa, currency, lang)}</span>
              </div>
              {sale.paymentBreakdown && (
                <div className="ps-2 text-[10px] text-slate-500 space-y-0.5">
                  {Object.entries(sale.paymentBreakdown)
                    .filter(([, amt]) => (amt || 0) > 0)
                    .map(([method, amt]) => (
                      <div key={method} className="flex justify-between">
                        <span className="font-sans">via {getPaymentMethodLabel(method)}</span>
                        <span>{formatMoney(amt || 0, currency, lang)}</span>
                      </div>
                    ))}
                </div>
              )}
              <div className="flex justify-between text-red-700">
                <span className="font-sans">{tr('dueAmount', lang)}</span>
                <span>{formatMoney(sale.duePaisa, currency, lang)}</span>
              </div>
            </div>

            <div className="mt-6 pt-3 border-t border-dashed border-slate-300 text-center text-[10px] text-slate-500 space-y-1">
              <div>{tr('thankYou', lang)} · Powered by FabricOS</div>
              <div className="text-slate-400">{heading.subtitle} — {heading.taxNote}</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export const RollQrModal: React.FC<{
  roll: FabricRoll;
  tenantName: string;
  currency: CurrencyCode;
  lang: Lang;
  onClose: () => void;
}> = ({ roll, tenantName, currency, lang, onClose }) => {
  const [qrUrl, setQrUrl] = useState('');

  useEffect(() => {
    QRCode.toDataURL(
      JSON.stringify({
        rollCode: roll.rollCode,
        barcode: roll.barcode || roll.rollCode,
        product: roll.productName,
      }),
      { width: 200, margin: 1 }
    )
      .then(setQrUrl)
      .catch(() => setQrUrl(''));
  }, [roll]);

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
      <div className="w-full max-w-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="no-print flex items-center justify-between px-4 py-3 border-b border-slate-200 dark:border-slate-800">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Roll QR & Barcode Label
          </h3>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-6 flex flex-col items-center text-center bg-white text-slate-900">
          <div className="text-xs font-medium text-slate-500">{tenantName}</div>
          <div className="text-lg font-bold font-mono mt-0.5">{roll.rollCode}</div>
          <div className="text-sm font-medium mt-1">{roll.productName}</div>
          <div className="text-xs text-slate-500">{roll.color || 'Standard'}</div>
          {qrUrl && <img src={qrUrl} alt={`QR code for ${roll.rollCode}`} className="w-36 h-36 my-2.5" />}
          <div className="flex flex-col items-center w-full mt-1 mb-2">
            <BarcodeSvg value={roll.barcode || roll.rollCode} height={36} width={1.4} className="max-w-full" />
            <span className="text-[10px] font-mono text-slate-500 tracking-wider mt-0.5">
              {roll.barcode || roll.rollCode}
            </span>
          </div>
          <div className="text-xs font-mono text-slate-700 tabular-nums">
            {tr('remainingLength', lang)}: {formatLength(roll.remainingLengthScaled, 'meter', lang)} ·{' '}
            {formatLength(roll.remainingLengthScaled, 'yard', lang)}
          </div>
          <div className="text-xs font-mono text-slate-600 mt-0.5 tabular-nums">
            {tr('retail', lang)}: {formatMoney(roll.retailPricePerMPaisa, currency, lang)}/m
          </div>
        </div>
        <div className="no-print flex gap-2 p-4 border-t border-slate-200 dark:border-slate-800">
          <button
            onClick={() => window.print()}
            className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 rounded-lg bg-[#1D4ED8] text-white text-sm font-medium"
          >
            <Printer className="w-4 h-4" />
            Print Tag
          </button>
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-sm text-slate-700 dark:text-slate-200"
          >
            {tr('close', lang)}
          </button>
        </div>
      </div>
    </div>
  );
};

export const RollLabelSheetModal: React.FC<{
  rolls: FabricRoll[];
  tenantName: string;
  currency: CurrencyCode;
  lang: Lang;
  onClose: () => void;
}> = ({ rolls, tenantName, currency, lang, onClose }) => {
  const [layout, setLayout] = useState<'a4' | 'thermal'>('a4');
  const [copies, setCopies] = useState(1);
  const [qrMap, setQrMap] = useState<Record<string, string>>({});

  useEffect(() => {
    let active = true;
    Promise.all(
      rolls.map(async (r) => {
        const url = await QRCode.toDataURL(
          JSON.stringify({
            rollCode: r.rollCode,
            barcode: r.barcode || r.rollCode,
            product: r.productName,
          }),
          { width: 150, margin: 0 }
        );
        return [r.id, url] as const;
      })
    )
      .then((entries) => {
        if (!active) return;
        const map: Record<string, string> = {};
        for (const [id, url] of entries) map[id] = url;
        setQrMap(map);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [rolls]);

  const expandedRolls = rolls.flatMap((r) =>
    Array.from({ length: Math.max(1, Math.min(4, copies)) }, (_, copyIdx) => ({ roll: r, key: `${r.id}-${copyIdx}` }))
  );

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4 overflow-y-auto">
      <div className="w-full max-w-4xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="no-print flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
          <div className="flex flex-wrap items-center gap-3">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Printable Roll Tags ({expandedRolls.length})
            </h3>
            <div className="flex items-center gap-1 p-0.5 bg-slate-100 dark:bg-slate-800 rounded-lg">
              <button
                type="button"
                onClick={() => setLayout('a4')}
                className={`px-2.5 py-1 text-xs font-medium rounded-md whitespace-nowrap ${
                  layout === 'a4'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                A4 Label Grid
              </button>
              <button
                type="button"
                onClick={() => setLayout('thermal')}
                className={`px-2.5 py-1 text-xs font-medium rounded-md whitespace-nowrap ${
                  layout === 'thermal'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Thermal 80mm Strip
              </button>
            </div>
            <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300">
              <span>Copies</span>
              <select
                value={copies}
                onChange={(e) => setCopies(Number(e.target.value) || 1)}
                className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
              >
                <option value={1}>1</option>
                <option value={2}>2</option>
                <option value={3}>3</option>
                <option value={4}>4</option>
              </select>
            </label>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#1D4ED8] text-white text-xs font-medium hover:bg-[#1E40AF] whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" />
              Print Sheet
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close label sheet"
              className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-5 max-h-[75vh] overflow-y-auto bg-slate-50 dark:bg-slate-950 flex justify-center">
          <div
            className={
              layout === 'thermal'
                ? 'print-thermal w-[300px] space-y-3 bg-white p-3'
                : 'print-a4 w-full grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 bg-white p-4'
            }
          >
            {expandedRolls.map(({ roll, key }) => (
              <div
                key={key}
                className="border border-dashed border-slate-400 rounded-lg p-3 bg-white text-slate-900 flex flex-col justify-between break-inside-avoid"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-[10px] font-medium text-slate-500 truncate">{tenantName}</div>
                    <div className="text-sm font-bold font-mono leading-tight">{roll.rollCode}</div>
                    <div className="text-xs font-medium truncate mt-0.5">{roll.productName}</div>
                    <div className="text-[10px] text-slate-500 truncate">{roll.color || 'Standard'}</div>
                  </div>
                  {qrMap[roll.id] && (
                    <img
                      src={qrMap[roll.id]}
                      alt={`QR ${roll.rollCode}`}
                      className="w-16 h-16 shrink-0"
                    />
                  )}
                </div>
                <div className="my-2 flex flex-col items-center">
                  <BarcodeSvg value={roll.barcode || roll.rollCode} height={28} width={1.2} className="max-w-full" />
                  <span className="text-[9px] font-mono text-slate-500 tracking-wider mt-0.5">
                    {roll.barcode || roll.rollCode}
                  </span>
                </div>
                <div className="pt-1.5 border-t border-slate-200 flex items-center justify-between text-[10px] font-mono tabular-nums">
                  <span>{formatLength(roll.remainingLengthScaled, 'meter', lang)}</span>
                  <span className="font-semibold">{formatMoney(roll.retailPricePerMPaisa, currency, lang)}/m</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
