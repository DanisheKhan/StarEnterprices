import { useState, useMemo } from 'react';
import { Button, Input, Modal, Badge, Select } from '@/shared/ui';
import ResponsiveSlideCommit from '@/components/ui/ResponsiveSlideCommit';
import { useToast } from '@/components/ui/ToastProvider';
import { useProcessReturn } from '../hooks/useBilling';
import { formatCurrency } from '@/shared/lib/format';
import { getErrorMessage } from '@/shared/lib/errors';
import { cn } from '@/shared/lib/cn';
import {
  RotateCcw,
  AlertCircle,
  CheckCircle2,
  Banknote,
  QrCode,
  CreditCard,
  Building,
  User,
  FileText,
  Package,
  PackageCheck,
  Barcode,
} from 'lucide-react';

const RETURN_REASONS = [
  'Customer Exchange / Return',
  'Defective / Hardware Issue',
  'Wrong Item Supplied',
  'Order Cancellation / Handover Failure',
  'Packaging Damaged',
];

const RETURN_REASON_OPTIONS = RETURN_REASONS.map((r) => ({ value: r, label: r }));

const DEDUCTION_REASON_OPTIONS = [
  { value: 'Restocking / Processing Fee', label: 'Restocking / Processing Fee' },
  { value: 'Packaging / Box Damaged', label: 'Packaging / Box Damaged' },
  { value: 'Usage & Depreciation', label: 'Usage & Depreciation' },
  { value: 'Missing Accessories / Parts', label: 'Missing Accessories / Parts' },
  { value: 'Physical Scratches / Wear', label: 'Physical Scratches / Wear' },
  { value: 'Special Agreement / Settlement', label: 'Special Agreement / Settlement' },
];

const REFUND_METHODS = [
  { id: 'cash', label: 'Cash Refund', icon: Banknote },
  { id: 'upi', label: 'UPI Transfer', icon: QrCode },
  { id: 'card', label: 'Card Reversal', icon: CreditCard },
  { id: 'store_credit', label: 'Store Credit', icon: Building },
];

export function ReturnProductModal({ isOpen, onClose, invoice }) {
  if (!isOpen || !invoice) return null;

  return <ReturnProductForm invoice={invoice} onClose={onClose} />;
}

function ReturnProductForm({ invoice, onClose }) {
  const processReturnMutation = useProcessReturn();
  const toast = useToast();
  const orderItems = useMemo(() => invoice.order_items || [], [invoice.order_items]);

  // State for which items are selected to return and their return quantity
  const [selectedItems, setSelectedItems] = useState(() => {
    const init = {};
    orderItems.forEach((it) => {
      init[it.id] = {
        selected: false,
        returnQty: 1,
        restock: true,
        condition: 'good',
      };
    });
    return init;
  });

  const [returnReason, setReturnReason] = useState(RETURN_REASONS[0]);
  const [deductionAmount, setDeductionAmount] = useState('0');
  const [deductionReason, setDeductionReason] = useState(DEDUCTION_REASON_OPTIONS[0].value);
  const [refundMethod, setRefundMethod] = useState('cash');
  const [notes, setNotes] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [successInfo, setSuccessInfo] = useState(null);

  // Toggle selection
  function handleToggleItem(itemId) {
    setSelectedItems((prev) => ({
      ...prev,
      [itemId]: {
        ...prev[itemId],
        selected: !prev[itemId]?.selected,
      },
    }));
  }

  // Update return quantity for non-serialized items
  function handleUpdateQty(itemId, val, maxQty) {
    const qty = Math.max(1, Math.min(parseInt(val, 10) || 1, maxQty));
    setSelectedItems((prev) => ({
      ...prev,
      [itemId]: {
        ...prev[itemId],
        returnQty: qty,
      },
    }));
  }

  // Update restock option
  function handleUpdateRestock(itemId, restock) {
    setSelectedItems((prev) => ({
      ...prev,
      [itemId]: {
        ...prev[itemId],
        restock,
        condition: restock ? 'good' : 'defective',
      },
    }));
  }

  // Compute gross item return value
  const { grossRefundAmount, selectedCount, itemsToSubmit } = useMemo(() => {
    let sum = 0;
    let count = 0;
    const items = [];

    orderItems.forEach((it) => {
      const state = selectedItems[it.id];
      if (state?.selected) {
        count += 1;
        const returnQty = it.unit_id ? 1 : state.returnQty;
        const unitRate = parseFloat(it.unit_price) || 0;
        const unitDisc = parseFloat(it.discount) || 0;
        const taxable = Math.max(unitRate - unitDisc, 0) * returnQty;
        const gstRate = parseFloat(it.gst_rate) || 18;
        const itemRefund = it.total_amount || Math.round(taxable * (1 + gstRate / 100));

        sum += itemRefund;
        items.push({
          order_item_id: it.id,
          product_id: it.product_id,
          unit_id: it.unit_id || null,
          quantity: returnQty,
          refund_amount: itemRefund,
          restock: state.restock,
          condition: state.condition,
        });
      }
    });

    return { grossRefundAmount: sum, selectedCount: count, itemsToSubmit: items };
  }, [orderItems, selectedItems]);

  // Net payable after applying deduction
  const numDeduction = Math.max(0, parseFloat(deductionAmount) || 0);
  const totalRefundAmount = Math.max(0, grossRefundAmount - numDeduction);

  async function handleSubmit(e) {
    e?.preventDefault?.();
    setErrorMessage('');

    if (itemsToSubmit.length === 0) {
      const msg = 'Please select at least one product item to return.';
      setErrorMessage(msg);
      throw new Error(msg);
    }

    if (numDeduction > grossRefundAmount) {
      const msg = `Deduction amount (${formatCurrency(numDeduction)}) cannot exceed actual item return price (${formatCurrency(grossRefundAmount)}).`;
      setErrorMessage(msg);
      throw new Error(msg);
    }

    const finalNotes = [
      notes.trim(),
      numDeduction > 0
        ? `[Deduction: -${formatCurrency(numDeduction)} (${deductionReason}) applied. Actual Price: ${formatCurrency(grossRefundAmount)}. Net Refund: ${formatCurrency(totalRefundAmount)}]`
        : '',
    ]
      .filter(Boolean)
      .join(' • ');

    try {
      const result = await processReturnMutation.mutateAsync({
        invoiceId: invoice.id,
        items: itemsToSubmit,
        refundAmount: totalRefundAmount,
        deductionAmount: numDeduction,
        deductionReason: numDeduction > 0 ? deductionReason : null,
        grossAmount: grossRefundAmount,
        refundMethod,
        reason: returnReason,
        notes: finalNotes || null,
      });

      setSuccessInfo(result);
      toast.success(
        'Return processed',
        `${result.return_number} • Refund ${formatCurrency(totalRefundAmount)}`
      );
      return result;
    } catch (err) {
      const msg = getErrorMessage(err);
      setErrorMessage(msg);
      toast.error('Return failed', msg);
      throw err;
    }
  }

  return (
    <Modal
      isOpen={true}
      onClose={onClose}
      title={
        <div className="flex items-center gap-2">
          <RotateCcw size={16} className="text-brand-sage" />
          <span>Process Return & Refund — {invoice.invoice_number}</span>
        </div>
      }
      size="xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4 text-text">
        {/* Invoice & Customer Header Ribbon */}
        <div className="p-4 rounded-xl border border-border bg-surface-subtle flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-2xs">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg border border-border bg-surface flex items-center justify-center shrink-0 text-brand-sage shadow-2xs">
              <User size={18} />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-bold text-text text-sm sm:text-base">
                  {invoice.customer_name || 'Walk-in Customer'}
                </span>
                {invoice.customer_phone && (
                  <span className="text-muted font-mono text-xs">({invoice.customer_phone})</span>
                )}
              </div>
              <div className="text-[11px] text-muted flex items-center gap-1.5 mt-0.5">
                <Building size={11} className="shrink-0" />
                <span>{invoice.stores?.name || 'Star Enterprises'}</span>
              </div>
            </div>
          </div>

          <div className="flex sm:flex-col sm:items-end gap-1.5 pt-2 sm:pt-0 border-t sm:border-t-0 border-border/60">
            <div className="flex items-center gap-1.5 font-mono text-xs font-semibold text-text">
              <FileText size={13} className="text-brand-sage shrink-0" />
              <span>#{invoice.invoice_number}</span>
            </div>
            <div className="text-[11px] text-muted">
              Bill Total: <strong className="font-mono text-text">{formatCurrency(invoice.grand_total || 0)}</strong>
            </div>
          </div>
        </div>

        {errorMessage && (
          <div className="p-3.5 rounded-xl border border-danger/30 bg-danger/10 text-danger text-xs flex items-center gap-2.5 shadow-2xs">
            <AlertCircle size={15} className="shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        {successInfo && (
          <div className="p-3.5 rounded-xl border border-brand-sage-border bg-brand-sage-subtle text-brand-sage-text text-xs flex items-center gap-2.5 shadow-2xs">
            <CheckCircle2 size={15} className="shrink-0 text-brand-sage" />
            <span>
              Return <strong>{successInfo.return_number}</strong> recorded successfully! Refund of{' '}
              <strong>{formatCurrency(totalRefundAmount)}</strong> issued
              {numDeduction > 0 && (
                <> (Deduction of <strong>{formatCurrency(numDeduction)}</strong> applied)</>
              )}
              .
            </span>
          </div>
        )}

        {/* Line Items Selection List */}
        <div className="space-y-2">
          <div className="flex items-center justify-between px-0.5">
            <span className="text-xs font-bold uppercase tracking-wider text-text flex items-center gap-1.5">
              <Package size={14} className="text-brand-sage" />
              <span>Select Items to Return</span>
            </span>
            <span className="text-[11px] text-muted font-medium">
              {selectedCount} of {orderItems.length} {orderItems.length === 1 ? 'item' : 'items'} selected
            </span>
          </div>

          <div className="divide-y divide-border border border-border rounded-xl overflow-hidden bg-surface max-h-60 overflow-y-auto shadow-2xs">
            {orderItems.map((it) => {
              const state = selectedItems[it.id] || {};
              const isSelected = Boolean(state.selected);
              const unitPrice = parseFloat(it.unit_price) || 0;
              const gstRate = parseFloat(it.gst_rate) || 18;
              const lineTotal = it.total_amount || Math.round(unitPrice * it.quantity * (1 + gstRate / 100));

              return (
                <div
                  key={it.id}
                  className={cn(
                    'p-3.5 transition-colors text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 min-h-14',
                    isSelected ? 'bg-surface-subtle/80' : 'hover:bg-surface-subtle/30'
                  )}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <input
                      type="checkbox"
                      id={`item-${it.id}`}
                      checked={isSelected}
                      onChange={() => handleToggleItem(it.id)}
                      className="h-4 w-4 rounded border-border text-brand-sage focus:ring-brand-sage cursor-pointer shrink-0"
                    />
                    <label htmlFor={`item-${it.id}`} className="cursor-pointer min-w-0 space-y-0.5">
                      <div className="font-semibold text-text text-sm truncate">{it.item_name}</div>
                      <div className="text-[11px] text-muted flex flex-wrap items-center gap-2">
                        <span className="font-mono">Purchased: {it.quantity} {it.quantity === 1 ? 'unit' : 'units'}</span>
                        <span>•</span>
                        <span className="font-mono font-bold text-text">{formatCurrency(lineTotal)}</span>
                        {it.serial_number && (
                          <>
                            <span>•</span>
                            <span className="inline-flex items-center gap-1 font-mono text-[10px] bg-surface px-1.5 py-0.2 rounded border border-border text-text">
                              <Barcode size={11} className="text-brand-sage shrink-0" />
                              <span>{it.serial_number}</span>
                            </span>
                          </>
                        )}
                      </div>
                    </label>
                  </div>

                  {/* Symmetrical Right Slot: Same height whether checked or unchecked */}
                  <div className="flex items-center gap-2.5 shrink-0 self-end sm:self-auto">
                    {isSelected ? (
                      <div className="flex items-center gap-2">
                        {!it.unit_id && it.quantity > 1 && (
                          <div className="flex items-center gap-1.5">
                            <span className="text-[11px] text-muted font-medium">Qty:</span>
                            <input
                              type="number"
                              min="1"
                              max={it.quantity}
                              value={state.returnQty || 1}
                              onChange={(e) => handleUpdateQty(it.id, e.target.value, it.quantity)}
                              className="w-14 rounded-lg border border-border bg-surface px-2 py-1 text-xs font-mono font-semibold text-center"
                            />
                          </div>
                        )}

                        <div className="inline-flex rounded-lg border border-border bg-surface p-0.5 text-xs shadow-2xs">
                          <button
                            type="button"
                            onClick={() => handleUpdateRestock(it.id, true)}
                            className={cn(
                              'px-2.5 py-1 rounded-md cursor-pointer font-semibold transition-all inline-flex items-center gap-1 text-xs',
                              state.restock
                                ? 'bg-accent text-accent-fg shadow-2xs'
                                : 'text-muted hover:text-text'
                            )}
                            title="Return item to in-stock inventory"
                          >
                            <PackageCheck size={12} />
                            <span>Restock</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleUpdateRestock(it.id, false)}
                            className={cn(
                              'px-2.5 py-1 rounded-md cursor-pointer font-semibold transition-all inline-flex items-center gap-1 text-xs',
                              !state.restock
                                ? 'bg-danger text-white shadow-2xs'
                                : 'text-muted hover:text-text'
                            )}
                            title="Mark item as defective or damaged"
                          >
                            <AlertCircle size={12} />
                            <span>Defective</span>
                          </button>
                        </div>
                      </div>
                    ) : (
                      <span className="text-[11px] text-muted bg-surface px-2.5 py-1 rounded-lg border border-border/70 select-none">
                        Not Selected
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Stable 2x2 Form Grid (Zero layout shift on check/uncheck) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Select
            id="return-reason"
            label="Return Reason"
            value={returnReason}
            onChange={(e) => setReturnReason(e.target.value)}
            options={RETURN_REASON_OPTIONS}
          />

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label htmlFor="return-deduction" className="text-xs font-semibold text-text">
                Deduction Amount (₹)
              </label>
              <div className="flex items-center gap-1 text-[10px] text-muted">
                <span>Presets:</span>
                {['0', '5', '10', '20'].map((pct) => (
                  <button
                    key={pct}
                    type="button"
                    disabled={grossRefundAmount <= 0}
                    onClick={() => {
                      if (grossRefundAmount > 0) {
                        const val = pct === '0' ? '0' : String(Math.round(grossRefundAmount * (parseInt(pct, 10) / 100)));
                        setDeductionAmount(val);
                      }
                    }}
                    className={cn(
                      'px-1.5 py-0.5 rounded border border-border bg-surface font-mono text-text transition-colors shadow-2xs',
                      grossRefundAmount > 0 ? 'hover:bg-surface-subtle cursor-pointer' : 'opacity-40 cursor-not-allowed'
                    )}
                    title={grossRefundAmount > 0 ? `Apply ${pct}% deduction` : 'Select an item first'}
                  >
                    {pct === '0' ? '₹0' : `${pct}%`}
                  </button>
                ))}
              </div>
            </div>

            <Input
              id="return-deduction"
              formatCommas
              value={deductionAmount}
              onChange={(e) => setDeductionAmount(e.target.value)}
              placeholder="0"
            />
          </div>

          <Select
            id="deduction-reason"
            label="Deduction Category"
            value={numDeduction > 0 ? deductionReason : ''}
            disabled={numDeduction <= 0}
            onChange={(e) => setDeductionReason(e.target.value)}
            options={[
              { value: '', label: 'No deduction applied (₹0)' },
              ...DEDUCTION_REASON_OPTIONS,
            ]}
          />

          <Input
            id="return-notes"
            label="Inspector Remarks & Serial Inspection"
            titleCase
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="e.g. Unit tested, flawless condition, original packaging"
          />
        </div>

        {/* Refund Method Selector (Full Width 4-Card Ribbon) */}
        <div className="space-y-2">
          <label className="text-xs font-bold uppercase tracking-wider text-text block">
            Refund Disbursement Method
          </label>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {REFUND_METHODS.map((m) => {
              const Icon = m.icon;
              const isSelected = refundMethod === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setRefundMethod(m.id)}
                  className={cn(
                    'p-2.5 rounded-xl border text-xs font-semibold flex items-center justify-center gap-2 transition-all cursor-pointer select-none',
                    isSelected
                      ? 'bg-accent text-accent-fg border-accent shadow-2xs'
                      : 'border-border bg-surface text-muted hover:text-text hover:bg-surface-subtle shadow-2xs'
                  )}
                >
                  <Icon size={14} className="shrink-0" />
                  <span className="truncate">{m.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Total Refund Banner with Real-Time Math Breakdown */}
        <div className="p-4 rounded-xl border border-border bg-surface shadow-2xs space-y-2.5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <span className="text-[11px] uppercase font-bold text-muted tracking-wider block">
                TOTAL REFUND PAYABLE
              </span>
              <div className="text-2xl sm:text-3xl font-bold font-mono tracking-tight text-text mt-0.5">
                {formatCurrency(totalRefundAmount)}
              </div>
              <span className="text-xs text-muted block mt-0.5">
                {numDeduction > 0
                  ? `Actual item price ${formatCurrency(grossRefundAmount)} minus ${formatCurrency(numDeduction)} deduction`
                  : 'Calculated from original invoice tax rates'}
              </span>
            </div>

            <div className="flex flex-col sm:items-end gap-1.5 self-start sm:self-auto">
              <Badge
                variant={totalRefundAmount > 0 ? 'success' : 'default'}
                className="text-xs font-semibold py-1 px-3"
              >
                {selectedCount} {selectedCount === 1 ? 'item' : 'items'} returning
              </Badge>

              {numDeduction > 0 && (
                <span className="text-[11px] font-mono font-semibold text-amber-700 bg-amber-500/10 border border-amber-500/30 px-2 py-0.5 rounded">
                  -{formatCurrency(numDeduction)} deduction ({deductionReason})
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Actions */}
        <div className="space-y-2.5 pt-4 border-t border-border">
          <ResponsiveSlideCommit
            label={`Slide to refund ${formatCurrency(totalRefundAmount)}`}
            doneLabel="Return Processed"
            errorLabel="Return failed"
            disabled={selectedCount === 0 || totalRefundAmount < 0}
            height={48}
            radius={24}
            onConfirm={handleSubmit}
            onDone={() => setTimeout(onClose, 800)}
          />
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            disabled={processReturnMutation.isPending}
            className="w-full justify-center text-xs font-semibold rounded-lg px-4 cursor-pointer"
          >
            Cancel
          </Button>
        </div>
      </form>
    </Modal>
  );
}
