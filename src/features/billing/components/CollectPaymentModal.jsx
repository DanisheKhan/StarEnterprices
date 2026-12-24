import { useState, useMemo } from 'react';
import { Button, Input, Modal } from '@/shared/ui';
import ResponsiveSlideCommit from '@/components/ui/ResponsiveSlideCommit';
import { useToast } from '@/components/ui/ToastProvider';
import { useRecordPayment } from '../hooks/useBilling';
import { formatCurrency } from '@/shared/lib/format';
import { getErrorMessage } from '@/shared/lib/errors';
import { cn } from '@/shared/lib/cn';
import {
  Banknote,
  QrCode,
  CreditCard,
  FileCheck2,
  Coins,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react';

const PAYMENT_METHODS = [
  { id: 'cash', label: 'Cash', icon: Banknote },
  { id: 'upi', label: 'UPI / QR', icon: QrCode },
  { id: 'card', label: 'Card / EDC', icon: CreditCard },
  { id: 'emi', label: 'Consumer EMI', icon: FileCheck2 },
];

export function CollectPaymentModal({ isOpen, onClose, invoice }) {
  if (!isOpen || !invoice) return null;

  return <CollectPaymentForm invoice={invoice} onClose={onClose} />;
}

function CollectPaymentForm({ invoice, onClose }) {
  const recordPaymentMutation = useRecordPayment();
  const toast = useToast();

  // Compute existing payments and balance due (rounded to whole rupees)
  const grandTotal = Math.round(parseFloat(invoice.grand_total || 0));
  const totalPaid = useMemo(() => {
    return Math.round((invoice.payments || []).reduce((acc, p) => acc + (parseFloat(p.amount) || 0), 0));
  }, [invoice.payments]);

  const balanceDue = Math.round(Math.max(grandTotal - totalPaid, 0));

  const [collectAmount, setCollectAmount] = useState(balanceDue.toString());
  const [paymentMethod, setPaymentMethod] = useState('cash');
  const [referenceNumber, setReferenceNumber] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  const parsedCollect = Math.round(parseFloat(collectAmount) || 0);
  const newBalance = Math.round(Math.max(balanceDue - parsedCollect, 0));

  if (balanceDue <= 0) {
    return (
      <Modal
        isOpen={true}
        onClose={onClose}
        title={
          <div className="flex items-center gap-2">
            <CheckCircle2 size={16} className="text-brand-sage" />
            <span>Bill Settled — {invoice.invoice_number}</span>
          </div>
        }
        size="md"
      >
        <div className="space-y-4 py-2">
          {/* Customer & Bill Overview Box */}
          <div className="p-3.5 rounded-xl border border-border bg-surface-subtle text-xs space-y-2">
            <div className="flex items-center justify-between">
              <div>
                <span className="font-semibold text-text">{invoice.customer_name || 'Walk-in Customer'}</span>
                {invoice.customer_phone && (
                  <span className="text-muted ml-1.5 font-mono">({invoice.customer_phone})</span>
                )}
              </div>
              <span className="text-[10px] font-mono text-muted uppercase">
                {invoice.stores?.name || 'Star Store'}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2 pt-2.5 border-t border-border/60 text-center">
              <div>
                <span className="text-[10px] uppercase font-semibold tracking-wider text-muted block mb-0.5">Bill Total</span>
                <span className="font-mono text-sm sm:text-base font-bold text-text">{formatCurrency(grandTotal)}</span>
              </div>
              <div>
                <span className="text-[10px] uppercase font-semibold tracking-wider text-muted block mb-0.5">Paid So Far</span>
                <span className="font-mono text-sm sm:text-base font-bold text-brand-sage">{formatCurrency(totalPaid)}</span>
              </div>
              <div>
                <span className="text-[10px] uppercase font-semibold tracking-wider text-muted block mb-0.5">Outstanding Balance</span>
                <span className="font-mono text-base sm:text-lg font-extrabold text-brand-sage">₹0 (Settled)</span>
              </div>
            </div>
          </div>

          <div className="p-4 rounded-xl border border-brand-sage/20 bg-brand-sage/5 text-center space-y-2">
            <div className="w-10 h-10 rounded-full bg-brand-sage/10 text-brand-sage flex items-center justify-center mx-auto">
              <CheckCircle2 size={22} />
            </div>
            <div className="font-semibold text-sm text-text">This Invoice is Fully Settled</div>
            <p className="text-xs text-muted leading-relaxed max-w-sm mx-auto">
              All {formatCurrency(grandTotal)} has already been received. No additional balance remains to collect for this invoice.
            </p>
          </div>

          <div className="flex justify-end pt-2">
            <Button variant="solid" onClick={onClose} className="px-6">
              Close
            </Button>
          </div>
        </div>
      </Modal>
    );
  }

  async function handleSubmit(e) {
    e?.preventDefault?.();
    setErrorMessage('');

    if (parsedCollect <= 0) {
      const msg = 'Please enter an amount greater than ₹0.';
      setErrorMessage(msg);
      throw new Error(msg);
    }

    if (parsedCollect > balanceDue + 0.01) {
      const msg = `Amount cannot exceed the remaining balance of ${formatCurrency(balanceDue)}.`;
      setErrorMessage(msg);
      throw new Error(msg);
    }

    if (paymentMethod !== 'cash' && !referenceNumber.trim()) {
      const msg = 'Please enter a transaction ID or reference number.';
      setErrorMessage(msg);
      throw new Error(msg);
    }

    try {
      await recordPaymentMutation.mutateAsync({
        invoiceId: invoice.id,
        paymentMethod,
        amount: parsedCollect,
        referenceNumber: referenceNumber.trim() || null,
      });

      const msg = `Payment of ${formatCurrency(parsedCollect)} recorded successfully!`;
      setSuccessMessage(msg);
      toast.success('Payment collected', `${formatCurrency(parsedCollect)} for ${invoice.invoice_number}`);
    } catch (err) {
      const msg = getErrorMessage(err);
      setErrorMessage(msg);
      toast.error('Collection failed', msg);
      throw err;
    }
  }

  return (
    <Modal
      isOpen={true}
      onClose={onClose}
      title={
        <div className="flex items-center gap-2">
          <Coins size={16} className="text-brand-sage" />
          <span>Collect Payment — {invoice.invoice_number}</span>
        </div>
      }
      size="md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Customer & Bill Overview Box */}
        <div className="p-3.5 rounded-xl border border-border bg-surface-subtle text-xs space-y-2">
          <div className="flex items-center justify-between">
            <div>
              <span className="font-semibold text-text">{invoice.customer_name || 'Walk-in Customer'}</span>
              {invoice.customer_phone && (
                <span className="text-muted ml-1.5 font-mono">({invoice.customer_phone})</span>
              )}
            </div>
            <span className="text-[10px] font-mono text-muted uppercase">
              {invoice.stores?.name || 'Star Store'}
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2 pt-2.5 border-t border-border/60 text-center">
            <div>
              <span className="text-[10px] uppercase font-semibold tracking-wider text-muted block mb-0.5">Bill Total</span>
              <span className="font-mono text-sm sm:text-base font-bold text-text">{formatCurrency(grandTotal)}</span>
            </div>
            <div>
              <span className="text-[10px] uppercase font-semibold tracking-wider text-muted block mb-0.5">Paid So Far</span>
              <span className="font-mono text-sm sm:text-base font-bold text-brand-sage">{formatCurrency(totalPaid)}</span>
            </div>
            <div>
              <span className="text-[10px] uppercase font-semibold tracking-wider text-muted block mb-0.5">Outstanding Balance</span>
              <span className="font-mono text-base sm:text-lg font-extrabold text-danger">{formatCurrency(balanceDue)}</span>
            </div>
          </div>
        </div>

        {errorMessage && (
          <div className="p-3 rounded-lg border border-danger/30 bg-danger/10 text-danger text-xs flex items-center gap-2">
            <AlertCircle size={14} className="shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        {successMessage && (
          <div className="p-3 rounded-lg border border-brand-sage/30 bg-brand-sage/10 text-brand-sage text-xs flex items-center gap-2">
            <CheckCircle2 size={14} className="shrink-0" />
            <span>{successMessage}</span>
          </div>
        )}

        {/* Amount Input */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label htmlFor="collect-amount" className="text-xs font-semibold text-text">
              Amount to Collect (₹)
            </label>
            <button
              type="button"
              onClick={() => setCollectAmount(balanceDue.toString())}
              className="text-[10px] text-brand-sage hover:underline cursor-pointer font-medium"
            >
              Collect Full ({formatCurrency(balanceDue)})
            </button>
          </div>
          <div className="relative">
            <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-xl font-bold font-mono text-muted select-none pointer-events-none">
              ₹
            </span>
            <Input
              id="collect-amount"
              formatCommas
              value={collectAmount}
              onChange={(e) => setCollectAmount(e.target.value)}
              className="font-mono text-2xl sm:text-3xl font-extrabold pl-9 py-2.5 min-h-14 tracking-tight text-text"
              required
              autoFocus
            />
          </div>
          {parsedCollect > 0 && parsedCollect < balanceDue && (
            <p className="text-[11px] text-amber-600 font-medium">
              Remaining balance after this collection: <strong>{formatCurrency(newBalance)}</strong>
            </p>
          )}
          {parsedCollect >= balanceDue && balanceDue > 0 && (
            <p className="text-[11px] text-brand-sage font-medium">
              This collection will completely clear the outstanding balance.
            </p>
          )}
        </div>

        {/* Payment Method Selector */}
        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-text block">Payment Collection Mode</label>
          <div className="grid grid-cols-2 gap-2">
            {PAYMENT_METHODS.map((m) => {
              const Icon = m.icon;
              const isSelected = paymentMethod === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setPaymentMethod(m.id)}
                  className={cn(
                    'p-2.5 rounded-lg border text-xs font-medium flex items-center gap-2 transition-all cursor-pointer',
                    isSelected
                      ? 'bg-accent text-accent-fg border-accent font-semibold shadow-2xs'
                      : 'border-border bg-surface text-muted hover:text-text hover:bg-surface-subtle'
                  )}
                >
                  <Icon size={14} className="shrink-0" />
                  <span>{m.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Reference / Transaction ID */}
        {paymentMethod !== 'cash' && (
          <div className="space-y-1.5">
            <Input
              id="payment-ref"
              label={`${paymentMethod.toUpperCase()} Transaction ID / UTR / Reference`}
              value={referenceNumber}
              onChange={(e) => setReferenceNumber(e.target.value)}
              placeholder="e.g. UTR-984029148 / AUTH-0294"
              required
            />
          </div>
        )}

        {/* Actions */}
        <div className="space-y-2.5 pt-3 border-t border-border">
          <ResponsiveSlideCommit
            label={`Slide to collect ${formatCurrency(parsedCollect)}`}
            doneLabel="Payment Recorded"
            errorLabel="Check details"
            disabled={parsedCollect <= 0}
            height={48}
            radius={24}
            onConfirm={handleSubmit}
            onDone={() => setTimeout(onClose, 700)}
          />
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            disabled={recordPaymentMutation.isPending}
            className="w-full justify-center text-xs rounded-lg cursor-pointer"
          >
            Cancel
          </Button>
        </div>
      </form>
    </Modal>
  );
}

