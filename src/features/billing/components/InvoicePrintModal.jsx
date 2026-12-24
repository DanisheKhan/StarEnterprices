import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Button, WhatsAppIcon } from '@/shared/ui';
import { formatCurrency, formatDate, amountToWords, toTitleCase } from '@/shared/lib/format';
import { lockBodyScroll, unlockBodyScroll } from '@/shared/lib/scrollLock';
import { cn } from '@/shared/lib/cn';
import { SITE } from '@/shared/lib/site';
import { useToast } from '@/components/ui/ToastProvider';
import { downloadInvoicePdf, shareOrSendInvoicePdf } from '../lib/generateInvoicePdf';
import { Download, Printer, Send, X } from 'lucide-react';

/**
 * Resolves standard or item-specific warranty coverage text
 */
function resolveItemWarranty(item) {
  if (item.warranty) return item.warranty;
  if (item.product_units?.warranty_months) {
    return `${item.product_units.warranty_months} Months Store Warranty`;
  }
  if (item.products?.specs?.warranty) {
    return item.products.specs.warranty;
  }
  const name = (item.item_name || item.name || '').toLowerCase();
  if (name.includes('iphone') || name.includes('apple')) {
    return '1 Year Official Apple India Warranty';
  }
  if (name.includes('samsung') || name.includes('galaxy')) {
    return '1 Year Official Samsung Warranty';
  }
  if (name.includes('tv') || name.includes('bravia') || name.includes('sony')) {
    return '2 Years Brand Comprehensive';
  }
  if (name.includes('refrigerator') || name.includes('fridge') || name.includes('washing machine')) {
    return '2 Yrs Comprehensive + 10 Yrs Motor';
  }
  if (name.includes('sofa') || name.includes('recliner') || name.includes('furniture') || name.includes('desk') || name.includes('chair')) {
    return '3 Years Frame & Structural Warranty';
  }
  return '1 Year Official Brand Warranty';
}

/**
 * InvoicePrintModal renders the official standard A4 GST Tax Invoice.
 * Designed with timeless, classic typography, minimal layout, proper branding,
 * and comprehensive warranty & statutory GST Rule 46 compliance.
 */
export function InvoicePrintModal({ isOpen, onClose, invoiceDetail }) {
  const toast = useToast();
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [isSendingPdf, setIsSendingPdf] = useState(false);
  const [printPortalNode] = useState(() => {
    if (typeof document === 'undefined') return null;
    let portal = document.getElementById('print-portal');
    if (!portal) {
      portal = document.createElement('div');
      portal.id = 'print-portal';
      document.body.appendChild(portal);
    }
    return portal;
  });

  useEffect(() => {
    if (!isOpen) return undefined;
    function handleKeyDown(e) {
      if (e.key === 'Escape') onClose();
    }
    lockBodyScroll();
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      unlockBodyScroll();
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen || !invoiceDetail) return null;

  const store = invoiceDetail.stores || {};
  const items = invoiceDetail.items || [];
  const payments = invoiceDetail.payments || [];
  const returns = invoiceDetail.returns || [];

  const grandTotal = Math.round(Number(invoiceDetail.grand_total || 0));
  const subtotal = Math.round(Number(invoiceDetail.subtotal || 0));
  const cgstAmount = Math.round(Number(invoiceDetail.cgst_amount || 0));
  const sgstAmount = Math.round(Number(invoiceDetail.sgst_amount || 0));
  const igstAmount = Math.round(Number(invoiceDetail.igst_amount || 0));
  const discountAmount = Math.round(Number(invoiceDetail.discount_amount || 0));
  const totalPaid = Math.round(payments.reduce((acc, p) => acc + (parseFloat(p.amount) || 0), 0));
  const balanceDue = Math.round(Math.max(grandTotal - totalPaid, 0));

  const gstin = store.gstin || SITE.gstin;

  const isReturned = invoiceDetail.status === 'returned';
  const isPartReturned = invoiceDetail.status === 'partially_returned';

  function handlePrint() {
    document.body.classList.add('printing-portal-active');
    window.addEventListener(
      'afterprint',
      () => {
        document.body.classList.remove('printing-portal-active');
      },
      { once: true }
    );
    window.print();
  }

  function handleShareWhatsApp() {
    const isDue = balanceDue > 0.01;
    const storeName = toTitleCase(store.name || SITE.name);
    const storePhone = store.phone || SITE.displayPhone;
    const customerName = toTitleCase(invoiceDetail.customer_name?.trim() || 'Valued Customer');
    const purchaseDate = invoiceDetail.created_at
      ? formatDate(invoiceDetail.created_at, false)
      : 'Recent Purchase';

    const itemsList =
      Array.isArray(items) && items.length > 0
        ? items
            .slice(0, 3)
            .map((it) => `• ${it.item_name || 'Product'} (Qty: ${it.quantity || 1})`)
            .join('\n')
        : '• Purchased Store Goods';

    const message = isDue
      ? `*PAYMENT REMINDER - ${storeName.toUpperCase()}*
----------------------------------------
*Dear ${customerName},*
This is a gentle reminder regarding the outstanding balance for your purchase invoice:

*Invoice No:* #${invoiceDetail.invoice_number}
*Date of Purchase:* ${purchaseDate}
*Items Purchased:*
${itemsList}

*Total Bill Amount:* ${formatCurrency(grandTotal)}
*Amount Received:* ${formatCurrency(totalPaid)}
----------------------------------------
*REMAINING AMOUNT DUE:* ${formatCurrency(balanceDue)}
----------------------------------------
Kindly arrange payment clearance to ${storeName} at your earliest convenience.

*Pay To:* ${storeName}
*Store Contact:* ${storePhone}

Thank you for your business!`
      : `*TAX INVOICE RECEIPT - ${storeName.toUpperCase()}*
----------------------------------------
*Dear ${customerName},*
Thank you for your purchase with ${storeName}!

*Invoice No:* #${invoiceDetail.invoice_number}
*Date of Purchase:* ${purchaseDate}
*Items Purchased:*
${itemsList}

*Total Bill Amount:* ${formatCurrency(grandTotal)}
*Amount Paid:* ${formatCurrency(totalPaid)}
*Payment Status:* Fully Settled / Paid
----------------------------------------
*Store:* ${storeName}
*Store Contact:* ${storePhone}

We appreciate your business and look forward to serving you again!`;

    const cleanPhone = (invoiceDetail.customer_phone || '').replace(/\D/g, '');
    const phoneWithCountry = cleanPhone.length === 10 ? `91${cleanPhone}` : cleanPhone;
    const encoded = encodeURIComponent(message);
    const url = phoneWithCountry
      ? `https://wa.me/${phoneWithCountry}?text=${encoded}`
      : `https://wa.me/?text=${encoded}`;

    window.open(url, '_blank', 'noopener,noreferrer');
  }

  async function handleDownloadPdf() {
    if (isExportingPdf) return;
    setIsExportingPdf(true);
    try {
      const filename = await downloadInvoicePdf(invoiceDetail);
      toast.success('PDF downloaded', filename);
    } catch (err) {
      console.error('Failed to generate PDF:', err);
      toast.error('PDF failed', 'Could not generate invoice PDF.');
    } finally {
      setIsExportingPdf(false);
    }
  }

  async function handleSendPdf() {
    if (isSendingPdf) return;
    setIsSendingPdf(true);
    try {
      await shareOrSendInvoicePdf(invoiceDetail, {
        onShared: () => toast.success('PDF shared', `#${invoiceDetail.invoice_number}`),
        onFallbackDownload: () =>
          toast.info('PDF downloaded', 'Attach the PDF in WhatsApp chat.', { duration: 4500 }),
      });
    } catch (err) {
      console.error('Failed to send PDF:', err);
      toast.error('Send PDF failed', 'Could not share invoice PDF.');
    } finally {
      setIsSendingPdf(false);
    }
  }

  /* ------------------------------------------------------------- */
  /* PRINTABLE DOCUMENT NODE                                       */
  /* ------------------------------------------------------------- */
  const invoiceDocumentNode = (
    <div className="bill-container-normal p-6 sm:p-8 bg-white text-slate-900 font-sans text-[11px] leading-relaxed">
      {/* 1. Branded Green Masthead with Star Enterprises Logo */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center pb-4 border-b-2 border-accent gap-3">
        {/* Left: Star Enterprises Logo & Store Identity */}
        <div className="space-y-1">
          <img
            src="/images/Star%20logo%20transparent.png"
            alt="Star Enterprises"
            className="h-11 sm:h-12 w-auto object-contain object-left block"
          />
          <div className="flex flex-wrap items-center gap-x-2 text-xs font-bold text-accent tracking-wide">
            <span>{toTitleCase(store.name || 'Star Furniture & Electronics')}</span>
            <span className="text-[9.5px] font-mono font-semibold tracking-widest text-brand-sage uppercase border-l border-brand-sage-border pl-2">
              EST. 2013
            </span>
          </div>
          <div className="text-[10px] text-slate-600 font-medium">
            Consumer Electronics • Furniture • Mobiles • Smart Appliances
          </div>
        </div>

        {/* Right: Clean Invoice Title */}
        <div className="text-left sm:text-right">
          <div className="inline-block px-2.5 py-0.5 rounded border border-accent bg-accent text-white font-mono text-[9.5px] uppercase tracking-wider font-semibold">
            Original For Recipient
          </div>
          <div className="text-lg font-extrabold tracking-tight uppercase text-accent mt-1.5">
            GST TAX INVOICE
          </div>
          <div className="text-[10px] text-slate-600 font-mono">
            Maharashtra (State Code: 27)
          </div>
        </div>
      </div>

      {/* 2. Billed By vs Billed To (Clean Customer-Facing Details Only) */}
      <div className="grid grid-cols-2 gap-4 py-3 text-[11px]">
        {/* Supplier / Seller */}
        <div className="space-y-0.5 pr-3 border-r border-accent/20">
          <div className="text-[9.5px] font-bold uppercase tracking-wider text-brand-sage">
            Billed By
          </div>
          <div className="font-bold text-sm tracking-wide text-slate-950">
            {toTitleCase(store.name || 'STAR ENTERPRISES')}
          </div>
          <div className="text-slate-700">
            {toTitleCase(store.address_line1 || 'Khadka Road, Near Reliance Smart Bazar')}, {toTitleCase(store.city || SITE.city)}
            {store.pincode ? ` - ${store.pincode}` : ` - ${SITE.pincode}`}
          </div>
          <div className="text-slate-700">
            <span className="font-semibold text-slate-900">GSTIN:</span>{' '}
            <span className="font-mono font-bold text-accent">{gstin}</span>
          </div>
          <div className="flex flex-wrap gap-x-3 text-slate-700">
            <div>
              <span className="font-semibold text-slate-900">Phone:</span>{' '}
              <span className="font-mono">{store.phone || SITE.displayPhone}</span>
            </div>
            <div>
              <span className="font-semibold text-slate-900">State:</span> Maharashtra (27)
            </div>
          </div>
          {store.email && (
            <div className="text-slate-700">
              <span className="font-semibold text-slate-900">Email:</span> {store.email}
            </div>
          )}
        </div>

        {/* Recipient / Customer */}
        <div className="space-y-0.5 pl-1">
          <div className="text-[9.5px] font-bold uppercase tracking-wider text-brand-sage">
            Billed To
          </div>
          <div className="font-bold text-sm tracking-wide text-slate-950">
            {toTitleCase(invoiceDetail.customer_name || 'Walk-in Customer')}
          </div>
          {invoiceDetail.customer_phone && (
            <div className="text-slate-700">
              <span className="font-semibold text-slate-900">Mobile:</span>{' '}
              <span className="font-mono">{invoiceDetail.customer_phone}</span>
            </div>
          )}
          {(invoiceDetail.customer_address || invoiceDetail.customer_city) && (
            <div className="text-slate-700">
              <span className="font-semibold text-slate-900">Address:</span>{' '}
              {[toTitleCase(invoiceDetail.customer_address), toTitleCase(invoiceDetail.customer_city)]
                .filter(Boolean)
                .join(', ')}
            </div>
          )}
          {invoiceDetail.customer_gstin && (
            <div className="text-slate-700">
              <span className="font-semibold text-slate-900">GSTIN:</span>{' '}
              <span className="font-mono font-bold text-accent">
                {invoiceDetail.customer_gstin.toUpperCase()}
              </span>
            </div>
          )}
          <div className="text-slate-700">
            <span className="font-semibold text-slate-900">Place of Supply:</span> Maharashtra (27)
          </div>
        </div>
      </div>

      {/* 3. Rounded Invoice Metadata Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 py-2.5 px-3.5 rounded-lg border border-accent/25 mb-3.5 text-[11px] bg-brand-sage-subtle/50">
        <div>
          <span className="text-[9.5px] font-bold uppercase tracking-wider text-brand-sage-text/80 block">
            Invoice Number
          </span>
          <span className="font-mono font-bold text-accent text-xs">
            #{invoiceDetail.invoice_number}
          </span>
        </div>

        <div>
          <span className="text-[9.5px] font-bold uppercase tracking-wider text-brand-sage-text/80 block">
            Date & Time
          </span>
          <span className="font-semibold text-slate-950">
            {formatDate(invoiceDetail.created_at, true)}
          </span>
        </div>

        <div>
          <span className="text-[9.5px] font-bold uppercase tracking-wider text-brand-sage-text/80 block">
            Financial Year
          </span>
          <span className="font-semibold text-slate-950">
            FY {invoiceDetail.financial_year || '2026-27'}
          </span>
        </div>

        <div>
          <span className="text-[9.5px] font-bold uppercase tracking-wider text-brand-sage-text/80 block">
            Status
          </span>
          <span
            className={cn(
              'font-bold uppercase tracking-wider text-[10px] px-2 py-0.5 rounded border inline-block font-mono',
              isReturned || isPartReturned
                ? 'bg-purple-100 text-purple-900 border-purple-400'
                : balanceDue <= 0.01
                ? 'bg-brand-sage-subtle text-brand-sage-text border-brand-sage-border'
                : totalPaid > 0
                ? 'bg-amber-100 text-amber-900 border-amber-400'
                : 'bg-red-100 text-red-900 border-red-400'
            )}
          >
            {isReturned
              ? 'RETURNED'
              : isPartReturned
              ? 'PART RETURN'
              : balanceDue <= 0.01
              ? 'PAID'
              : `DUE (${formatCurrency(balanceDue)})`}
          </span>
        </div>
      </div>

      {/* 4. Unified Smoothly Rounded Invoice Card (fills full A4 height cleanly) */}
      <div className="flex-1 flex flex-col rounded-lg overflow-hidden border border-accent/25 bg-white">
        <table className="w-full flex-1 border-collapse text-[10.5px]">
          <thead>
            <tr className="bg-accent border-b border-accent text-center font-semibold text-white">
              <th className="border-r border-white/15 p-2 w-8">#</th>
              <th className="border-r border-white/15 p-2 text-left">Description of Goods</th>
              <th className="border-r border-white/15 p-2 w-16 text-center">HSN</th>
              <th className="border-r border-white/15 p-2 w-10 text-center">Qty</th>
              <th className="border-r border-white/15 p-2 w-20 text-right">Rate</th>
              <th className="border-r border-white/15 p-2 w-20 text-right">Taxable</th>
              <th className="border-r border-white/15 p-2 w-18 text-right">CGST</th>
              <th className="border-r border-white/15 p-2 w-18 text-right">SGST</th>
              <th className="p-2 w-24 text-right">Total</th>
            </tr>
          </thead>
          <tbody className="align-top">
            {items.map((item, idx) => {
              const qty = Number(item.quantity) || 1;
              const rate = Number(item.unit_price) || 0;
              const gstRate = Number(item.gst_rate ?? 18);
              const halfRate = (gstRate / 2).toFixed(1);
              const taxable = item.taxable_value != null ? Number(item.taxable_value) : rate * qty;
              const cgst = item.cgst_amount != null ? Number(item.cgst_amount) : Math.round(taxable * (gstRate / 200));
              const sgst = item.sgst_amount != null ? Number(item.sgst_amount) : Math.round(taxable * (gstRate / 200));
              const total = item.total_amount != null ? Number(item.total_amount) : taxable + cgst + sgst;
              const itemWarranty = resolveItemWarranty(item);

              return (
                <tr key={idx} className="border-b border-accent/20">
                  <td className="border-r border-accent/20 p-2 text-center text-slate-600">{idx + 1}</td>
                  <td className="border-r border-accent/20 p-2">
                    <div className="font-bold text-slate-950 leading-snug">{toTitleCase(item.item_name)}</div>
                    {item.serial_number && (
                      <div className="text-[9.5px] font-mono text-slate-600 mt-0.5 leading-snug whitespace-nowrap">
                        Serial / IMEI: {item.serial_number}
                      </div>
                    )}
                    <div className="text-[9.5px] text-brand-sage-text font-sans font-semibold mt-0.5 leading-snug">
                      Warranty: {itemWarranty}
                    </div>
                  </td>
                  <td className="border-r border-accent/20 p-2 text-center font-mono text-slate-700">
                    {item.hsn_code || '8517'}
                  </td>
                  <td className="border-r border-accent/20 p-2 text-center font-semibold text-slate-950">
                    {qty}
                  </td>
                  <td className="border-r border-accent/20 p-2 text-right font-mono tabular-nums">
                    {formatCurrency(rate, true)}
                  </td>
                  <td className="border-r border-accent/20 p-2 text-right font-mono tabular-nums">
                    {formatCurrency(taxable, true)}
                  </td>
                  <td className="border-r border-accent/20 p-2 text-right font-mono tabular-nums text-[9.5px]">
                    <div>{formatCurrency(cgst, true)}</div>
                    <div className="text-slate-500 font-sans">{halfRate}%</div>
                  </td>
                  <td className="border-r border-accent/20 p-2 text-right font-mono tabular-nums text-[9.5px]">
                    <div>{formatCurrency(sgst, true)}</div>
                    <div className="text-slate-500 font-sans">{halfRate}%</div>
                  </td>
                  <td className="p-2 text-right font-bold font-mono tabular-nums text-accent">
                    {formatCurrency(total, true)}
                  </td>
                </tr>
              );
            })}
            {/* A4 full-height spacer row keeping continuous vertical gridlines down to TOTAL */}
            <tr aria-hidden="true" className="h-full">
              <td className="border-r border-accent/20" />
              <td className="border-r border-accent/20" />
              <td className="border-r border-accent/20" />
              <td className="border-r border-accent/20" />
              <td className="border-r border-accent/20" />
              <td className="border-r border-accent/20" />
              <td className="border-r border-accent/20" />
              <td className="border-r border-accent/20" />
              <td />
            </tr>
          </tbody>
          <tfoot>
            <tr className="bg-brand-sage-subtle/50 border-t border-b border-accent/25 font-bold text-accent">
              <td colSpan={3} className="border-r border-accent/20 p-2 text-right uppercase tracking-wider text-[10px]">
                TOTAL:
              </td>
              <td className="border-r border-accent/20 p-2 text-center font-mono">
                {items.reduce((acc, it) => acc + (Number(it.quantity) || 1), 0)}
              </td>
              <td className="border-r border-accent/20 p-2" />
              <td className="border-r border-accent/20 p-2 text-right font-mono tabular-nums">
                {formatCurrency(subtotal, true)}
              </td>
              <td className="border-r border-accent/20 p-2 text-right font-mono tabular-nums">
                {formatCurrency(cgstAmount, true)}
              </td>
              <td className="border-r border-accent/20 p-2 text-right font-mono tabular-nums">
                {formatCurrency(sgstAmount, true)}
              </td>
              <td className="p-2 text-right font-mono tabular-nums text-sm font-extrabold">
                {formatCurrency(grandTotal, true)}
              </td>
            </tr>
          </tfoot>
        </table>

        {/* 5. Amount Words, Payment & Warranty (Left 7 Cols) vs Totals (Right 5 Cols) */}
        <div className="grid grid-cols-12 border-b border-accent/25 text-[11px]">
          {/* Left: Words, Payments, Returns, Warranty Coverage */}
          <div className="col-span-7 p-3 border-r border-accent/20 space-y-3">
          <div>
            <div className="text-[9.5px] font-bold uppercase tracking-wider text-brand-sage">
              Amount in Words
            </div>
            <div className="font-semibold text-slate-950 italic pt-0.5 text-xs">
              {amountToWords(grandTotal)}
            </div>
          </div>

          {/* Payment Breakdown */}
          <div className="pt-2 border-t border-accent/15">
            <div className="text-[9.5px] font-bold uppercase tracking-wider text-brand-sage pb-1">
              Payment Details
            </div>
            {payments.length > 0 ? (
              <div className="space-y-0.5">
                {payments.map((p, i) => (
                  <div key={i} className="flex justify-between font-mono text-slate-800 text-[10.5px]">
                    <span>
                      Paid via <strong className="uppercase font-sans font-bold">{p.payment_method}</strong>
                    </span>
                    <span className="font-bold">{formatCurrency(p.amount, true)}</span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-red-700 font-semibold text-xs">
                Payment Pending
              </div>
            )}
          </div>

          {/* Return Summary (if returns exist) */}
          {returns.length > 0 && (
            <div className="pt-2 border-t border-accent/15 text-[10px]">
              <div className="text-[9.5px] font-bold uppercase tracking-wider text-purple-900 pb-1">
                Return Summary
              </div>
              <div className="space-y-1">
                {returns.map((ret) => (
                  <div key={ret.id} className="p-1.5 rounded bg-purple-50/70 border border-purple-200 font-mono text-[10px]">
                    <div className="flex justify-between font-bold text-slate-950">
                      <span>#{ret.return_number}</span>
                      <span>Refund: {formatCurrency(ret.refund_amount, true)}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Product Warranty Coverage */}
          <div className="p-2.5 rounded border border-brand-sage-border bg-brand-sage-subtle/50 space-y-1.5 text-[10.5px]">
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold uppercase tracking-wider text-accent text-[9.5px]">
                Warranty Coverage
              </span>
              <span className="text-[9px] font-mono font-bold text-brand-sage-text bg-brand-sage-subtle px-2 py-0.5 rounded border border-brand-sage-border">
                GENUINE WARRANTY
              </span>
            </div>

            <div className="space-y-1">
              {items.map((it, idx) => (
                <div key={idx} className="flex justify-between items-baseline font-mono text-[10px]">
                  <span className="font-sans font-medium text-slate-900 truncate max-w-60">
                    {toTitleCase(it.item_name)}
                  </span>
                  <span className="font-bold text-accent shrink-0 ml-2">
                    {resolveItemWarranty(it)}
                  </span>
                </div>
              ))}
            </div>

            <div className="text-[9px] text-slate-600 pt-1 border-t border-brand-sage-border/60">
              Valid from {formatDate(invoiceDetail.created_at, false)}
            </div>
          </div>
        </div>

        {/* Right: Calculations Summary Ledger */}
        <div className="col-span-5 p-3 space-y-1.5">
          <div className="flex justify-between text-slate-700">
            <span>Taxable Subtotal:</span>
            <span className="font-mono tabular-nums">{formatCurrency(subtotal, true)}</span>
          </div>

          {discountAmount > 0 && (
            <div className="flex justify-between text-slate-700">
              <span>Discount:</span>
              <span className="font-mono tabular-nums text-brand-sage">
                -{formatCurrency(discountAmount, true)}
              </span>
            </div>
          )}

          <div className="flex justify-between text-slate-700">
            <span>CGST:</span>
            <span className="font-mono tabular-nums">{formatCurrency(cgstAmount, true)}</span>
          </div>

          <div className="flex justify-between text-slate-700">
            <span>SGST:</span>
            <span className="font-mono tabular-nums">{formatCurrency(sgstAmount, true)}</span>
          </div>

          {igstAmount > 0 && (
            <div className="flex justify-between text-slate-700">
              <span>IGST:</span>
              <span className="font-mono tabular-nums">{formatCurrency(igstAmount, true)}</span>
            </div>
          )}

          <div className="flex justify-between font-bold text-base pt-1.5 border-t-2 border-accent text-accent">
            <span>Grand Total:</span>
            <span className="font-mono tabular-nums font-extrabold">{formatCurrency(grandTotal, true)}</span>
          </div>

          <div className="flex justify-between text-slate-700 pt-0.5">
            <span>Amount Paid:</span>
            <span className="font-mono tabular-nums font-bold text-slate-950">
              {formatCurrency(totalPaid, true)}
            </span>
          </div>

          <div className="flex justify-between font-bold text-xs pt-1 border-t border-accent/25">
            <span>Balance Due:</span>
            <span
              className={cn(
                'font-mono tabular-nums',
                balanceDue > 0 ? 'text-red-700 text-sm' : 'text-brand-sage'
              )}
            >
              {balanceDue > 0 ? formatCurrency(balanceDue, true) : '₹0 (Settled)'}
            </span>
          </div>
        </div>
      </div>

        {/* 6. Terms & Dual Signatures (anchored at bottom of A4 card) */}
        <div className="mt-auto grid grid-cols-2 p-3.5 text-[10px]">
          <div className="space-y-1.5 pr-3 border-r border-accent/20">
            <div className="font-bold uppercase tracking-wider text-accent">TERMS & CONDITIONS:</div>
            <ol className="list-decimal pl-3 space-y-0.5 text-slate-600 leading-snug">
              <li>Goods once sold will not be returned or exchanged without original invoice.</li>
              <li>Warranty on electronics and mobiles is handled by authorized brand service centres.</li>
              <li>Star Enterprises is not liable for data loss or physical/liquid damage post delivery.</li>
              <li>All disputes subject to Bhusawal jurisdiction only.</li>
            </ol>
            <div className="pt-8">
              <div className="border-t border-accent/30 w-44 pt-1 text-center text-slate-700 font-medium">
                Customer Signature
              </div>
            </div>
          </div>

          <div className="flex flex-col justify-between items-end pl-3 text-right">
            <div>
              <div className="font-semibold text-slate-800">
                For <span className="font-bold text-accent">{toTitleCase(store.name || 'Star Enterprises')}</span>
              </div>
              <div className="text-[9px] text-slate-500 font-mono mt-0.5">
                Authorized Signatory & Seal
              </div>
            </div>
            <div className="pt-12">
              <div className="border-t border-accent w-44 pt-1 text-center font-bold text-accent">
                Authorized Signatory
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Subtle Full-A4 Footer Line */}
      <div className="pt-2.5 text-center text-[9.5px] text-slate-500 font-medium">
        Thank you for shopping with {toTitleCase(store.name || 'Star Enterprises')} • Computer-generated GST Tax Invoice
      </div>
    </div>
  );

  return (
    <>
      {/* On-screen Modal Dialog Window */}
      <div
        className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-black/60"
        role="dialog"
        aria-modal="true"
        onClick={onClose}
      >
        <div
          className="relative invoice-dialog-window rounded-xl border border-border bg-surface text-text shadow-2xs"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header Bar */}
          <div className="px-5 py-3.5 border-b border-border flex items-center justify-between bg-surface">
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base sm:text-lg font-bold tracking-tight">
                  GST Tax Invoice
                </h3>
                <span className="px-2 py-0.5 rounded border border-border bg-surface-subtle font-mono text-xs font-semibold text-text">
                  #{invoiceDetail.invoice_number}
                </span>
              </div>
              <div className="text-xs text-muted">
                {store.name} • {formatDate(invoiceDetail.created_at, true)}
              </div>
            </div>

            {/* Close Button */}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-muted hover:text-text rounded-lg hover:bg-bg transition-colors cursor-pointer"
              aria-label="Close"
            >
              <X size={18} />
            </button>
          </div>

          {/* Single Scrollable Preview Container */}
          <div className="invoice-preview-body bg-bg flex justify-center items-start">
            <div className="preview-sheet-normal">
              {invoiceDocumentNode}
            </div>
          </div>

          {/* Footer Bar */}
          <div className="px-5 py-3 border-t border-border flex flex-col sm:flex-row items-center justify-between gap-3 bg-surface">
            <div className="text-xs text-muted">
              Official Indian GST Tax Invoice • Formatted for standard A4 paper and PDF export.
            </div>
            <div className="flex flex-wrap items-center justify-end gap-2">
              <Button variant="outline" size="sm" onClick={onClose}>
                Close
              </Button>
              <Button
                variant="outline"
                size="sm"
                pending={isExportingPdf}
                onClick={handleDownloadPdf}
                className="gap-1.5"
                title="Download A4 Invoice PDF"
              >
                <Download size={14} />
                <span>PDF</span>
              </Button>
              <Button
                variant="outline"
                size="sm"
                pending={isSendingPdf}
                onClick={handleSendPdf}
                className="gap-1.5 text-brand-sage-text border-brand-sage-border bg-brand-sage-subtle/60 hover:bg-brand-sage-subtle"
                title="Send Invoice PDF to Customer"
              >
                <Send size={14} />
                <span>Send PDF</span>
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={handleShareWhatsApp}
                className={cn(
                  'gap-1.5 cursor-pointer font-medium',
                  balanceDue > 0.01
                    ? 'text-emerald-700 border-emerald-400 bg-emerald-50 hover:bg-emerald-100 hover:border-emerald-500'
                    : 'text-emerald-700 border-border hover:bg-emerald-50 hover:border-emerald-300'
                )}
                title={
                  balanceDue > 0.01
                    ? `Send WhatsApp Payment Reminder (Due: ${formatCurrency(balanceDue)})`
                    : 'Send Invoice on WhatsApp'
                }
              >
                <WhatsAppIcon size={14} />
                <span>{balanceDue > 0.01 ? 'Remind on WhatsApp' : 'WhatsApp'}</span>
              </Button>
              <Button variant="solid" size="sm" onClick={handlePrint} className="gap-1.5">
                <Printer size={14} />
                <span>Print Invoice</span>
              </Button>
            </div>
          </div>
        </div>
      </div>

      {/* Hidden isolated print portal mounted directly to document.body */}
      {printPortalNode &&
        createPortal(
          <div id="print-document-root">
            {invoiceDocumentNode}
          </div>,
          printPortalNode
        )}
    </>
  );
}
