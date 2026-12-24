import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Printer, Share2, X } from 'lucide-react';
import { formatLength, formatMoney, type CurrencyCode, type Lang } from '../lib/math.ts';
import type { FabricRoll, Sale, Tenant } from '../lib/types.ts';

export const PrintInvoiceModal: React.FC<{
  sale: Sale;
  tenant: Tenant;
  lang: Lang;
  onClose: () => void;
}> = ({ sale, tenant, lang, onClose }) => {
  const [mode, setMode] = useState<'thermal' | 'a4'>('a4');
  const currency = tenant.currency as CurrencyCode;

  const waMessage = [
    `*${tenant.name}*`,
    `Invoice: ${sale.invoiceNo}`,
    `Date: ${sale.dateKey}`,
    `Customer: ${sale.customerName || 'Walk-in'}`,
    '---',
    ...sale.items.map(
      (it) =>
        `${it.productName} (${it.rollCode}) · ${formatLength(it.lengthScaled, it.inputUnit, lang)} = ${formatMoney(it.lineTotalPaisa, currency, lang)}`
    ),
    '---',
    `Total: ${formatMoney(sale.totalPaisa, currency, lang)}`,
    `Paid: ${formatMoney(sale.paidPaisa, currency, lang)}`,
    `Due: ${formatMoney(sale.duePaisa, currency, lang)}`,
    'Thank you for shopping with us!',
  ].join('\n');

  const waUrl = `https://wa.me/?text=${encodeURIComponent(waMessage)}`;

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4 overflow-y-auto">
      <div className="w-full max-w-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="no-print flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {sale.invoiceNo}
            </h3>
            <div className="flex items-center gap-1 p-0.5 bg-slate-100 dark:bg-slate-800 rounded-lg ml-2">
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
          <div className="flex items-center gap-2">
            <a
              href={waUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 whitespace-nowrap"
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
            className={`bg-white text-slate-900 border border-slate-200 ${
              mode === 'thermal' ? 'print-thermal w-[300px] p-4 text-xs' : 'print-a4 w-full p-8 text-sm'
            }`}
          >
            <div className={`${mode === 'thermal' ? 'text-center border-b border-dashed border-slate-300 pb-3' : 'flex items-start justify-between border-b border-slate-200 pb-5'}`}>
              <div>
                <div className={`${mode === 'thermal' ? 'text-base' : 'text-xl'} font-bold text-[#0F1E36]`}>
                  {tenant.name}
                </div>
                {tenant.address && <div className="text-slate-500 text-xs mt-0.5">{tenant.address}</div>}
                {tenant.phone && <div className="text-slate-500 text-xs">{tenant.phone}</div>}
              </div>
              <div className={`${mode === 'thermal' ? 'mt-2' : 'text-right'} text-xs text-slate-600 font-mono tabular-nums`}>
                <div className="font-semibold text-slate-900">{sale.invoiceNo}</div>
                <div>{sale.dateKey}</div>
                <div className="capitalize">{sale.saleType} · {sale.paymentMethod}</div>
              </div>
            </div>

            <div className="py-3 text-xs text-slate-700 flex justify-between border-b border-slate-200">
              <span><strong>Customer:</strong> {sale.customerName || 'Walk-in Customer'}</span>
              <span><strong>Billed by:</strong> {sale.actorName || 'Cashier'}</span>
            </div>

            <table className="w-full mt-3 text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-1.5 text-left font-medium">Fabric & Roll</th>
                  <th className="py-1.5 text-right font-medium">Cut</th>
                  <th className="py-1.5 text-right font-medium">Rate/m</th>
                  <th className="py-1.5 text-right font-medium">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {sale.items.map((it, idx) => (
                  <tr key={idx}>
                    <td className="py-2 pr-2">
                      <div className="font-medium text-slate-900">{it.productName}</div>
                      <div className="text-[11px] font-mono text-slate-500">
                        {it.rollCode}{it.color ? ` · ${it.color}` : ''}
                      </div>
                    </td>
                    <td className="py-2 text-right font-mono tabular-nums">
                      {formatLength(it.lengthScaled, 'meter', lang)}
                    </td>
                    <td className="py-2 text-right font-mono tabular-nums">
                      {formatMoney(it.unitPricePerMPaisa, currency, lang)}
                    </td>
                    <td className="py-2 text-right font-mono tabular-nums font-medium">
                      {formatMoney(it.lineTotalPaisa, currency, lang)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="mt-4 pt-3 border-t border-slate-200 space-y-1 text-xs font-mono tabular-nums ml-auto max-w-[240px]">
              <div className="flex justify-between text-slate-600">
                <span>Subtotal</span>
                <span>{formatMoney(sale.subtotalPaisa, currency, lang)}</span>
              </div>
              {(sale.discountPaisa || 0) > 0 && (
                <div className="flex justify-between text-slate-600">
                  <span>Discount</span>
                  <span>-{formatMoney(sale.discountPaisa || 0, currency, lang)}</span>
                </div>
              )}
              {(sale.vatPaisa || 0) > 0 && (
                <div className="flex justify-between text-slate-600">
                  <span>VAT</span>
                  <span>{formatMoney(sale.vatPaisa || 0, currency, lang)}</span>
                </div>
              )}
              {(sale.deliveryPaisa || 0) > 0 && (
                <div className="flex justify-between text-slate-600">
                  <span>Delivery</span>
                  <span>{formatMoney(sale.deliveryPaisa || 0, currency, lang)}</span>
                </div>
              )}
              <div className="flex justify-between font-bold text-slate-900 text-sm pt-1.5 border-t border-slate-200">
                <span>Total</span>
                <span>{formatMoney(sale.totalPaisa, currency, lang)}</span>
              </div>
              <div className="flex justify-between text-emerald-700">
                <span>Paid</span>
                <span>{formatMoney(sale.paidPaisa, currency, lang)}</span>
              </div>
              <div className="flex justify-between text-red-700">
                <span>Due</span>
                <span>{formatMoney(sale.duePaisa, currency, lang)}</span>
              </div>
            </div>

            <div className="mt-6 pt-3 border-t border-dashed border-slate-300 text-center text-[11px] text-slate-500">
              Powered by FabricOS · Thank you for your business.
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
          {qrUrl && <img src={qrUrl} alt={`QR code for ${roll.rollCode}`} className="w-40 h-40 my-3" />}
          <div className="text-xs font-mono text-slate-700 tabular-nums">
            Remaining: {formatLength(roll.remainingLengthScaled, 'meter', lang)} ·{' '}
            {formatLength(roll.remainingLengthScaled, 'yard', lang)}
          </div>
          <div className="text-xs font-mono text-slate-600 mt-0.5 tabular-nums">
            Retail: {formatMoney(roll.retailPricePerMPaisa, currency, lang)}/m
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
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
