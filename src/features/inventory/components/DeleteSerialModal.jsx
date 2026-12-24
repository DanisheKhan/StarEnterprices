import { useEffect, useRef, useState } from 'react';
import { Modal } from '@/shared/ui';
import HoldButton from '@/components/ui/HoldButton';
import { useToast } from '@/components/ui/ToastProvider';
import { useRemoveSerializedUnit } from '../hooks/useInventory';
import { getErrorMessage } from '@/shared/lib/errors';
import { AlertCircle, AlertTriangle, Barcode, Check, Trash2 } from 'lucide-react';

export function DeleteSerialModal({ isOpen, onClose, unit, storeId, onDeleted }) {
  const [error, setError] = useState('');
  const [tapHint, setTapHint] = useState(false);
  const removeMutation = useRemoveSerializedUnit();
  const toast = useToast();
  const closeTimerRef = useRef(0);
  const hintTimerRef = useRef(0);

  useEffect(() => {
    return () => {
      clearTimeout(closeTimerRef.current);
      clearTimeout(hintTimerRef.current);
    };
  }, []);

  if (!isOpen || !unit) return null;

  const productName = unit.products?.name || 'Selected product';
  const sku = unit.products?.sku || '';
  const serial = unit.serial_number;

  function handleTapHint() {
    setTapHint(true);
    clearTimeout(hintTimerRef.current);
    hintTimerRef.current = setTimeout(() => setTapHint(false), 2000);
  }

  async function handleDelete() {
    setError('');
    setTapHint(false);
    try {
      await removeMutation.mutateAsync({
        unitId: unit.id,
        storeId,
        productId: unit.product_id || unit.products?.id,
        newStatus: 'retired',
        notes: 'Removed via serial numbers console',
      });
      clearTimeout(closeTimerRef.current);
      toast.success('Serial removed', `${serial} retired from active stock.`);
      closeTimerRef.current = setTimeout(() => {
        onDeleted?.(serial);
        onClose();
      }, 650);
    } catch (err) {
      const msg = getErrorMessage(err);
      setError(msg);
      toast.error('Could not remove serial', msg);
    }
  }

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Remove Serial Number" size="sm">
      <div className="space-y-4 text-text">
        {error && (
          <div className="rounded-xl border border-danger/30 bg-danger/10 p-3 text-xs text-danger font-medium flex items-center gap-2">
            <AlertCircle size={15} className="shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div className="p-3.5 rounded-xl border border-danger/20 bg-danger/5 flex items-start gap-3">
          <AlertTriangle size={18} className="text-danger shrink-0 mt-0.5" />
          <div className="text-xs space-y-1">
            <p className="font-semibold text-danger">Void this serial number?</p>
            <p className="text-muted leading-relaxed">
              This unit will be removed from active stock and your available inventory count will decrease by 1.
            </p>
          </div>
        </div>

        <div className="rounded-xl border border-border bg-surface-subtle p-3 space-y-2">
          <div className="text-[11px] font-mono font-semibold text-text flex items-center gap-2">
            <Barcode size={15} className="text-muted shrink-0" />
            <span className="bg-surface px-2 py-0.5 rounded border border-border">{serial}</span>
          </div>
          <div className="text-xs text-muted">
            <span className="font-medium text-text">{productName}</span>
            {sku && <span className="font-mono text-[11px] block mt-0.5">SKU: {sku}</span>}
          </div>
        </div>

        {tapHint && (
          <p className="text-[11px] text-center font-medium text-danger animate-in fade-in duration-150">
            Press and hold the button to confirm removal.
          </p>
        )}

        <div className="pt-3 border-t border-border flex flex-wrap items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            disabled={removeMutation.isPending}
            className="h-9 px-4 text-xs font-semibold rounded-lg border border-border bg-surface text-text hover:bg-surface-subtle transition-all cursor-pointer disabled:opacity-50"
          >
            Cancel
          </button>

          <HoldButton
            size="sm"
            radius={10}
            holdTime={1400}
            releaseTime={200}
            resetAfter={1200}
            pressScale={0.97}
            wave
            waveAmplitude={6}
            glow
            backgroundColor="#FEE2E2" // banned-ok: light danger tint matching bg-danger/10
            fillColor="#DC2626" // banned-ok: matches --danger token
            textColor="#991B1B" // banned-ok: matches --brand-crimson-text token
            fillTextColor="#FFFFFF" // banned-ok: pure white contrast over danger fill
            icon={<Trash2 size={14} />}
            doneIcon={<Check size={14} />}
            doneLabel="Removed"
            disabled={removeMutation.isPending}
            onHold={handleDelete}
            onTap={handleTapHint}
          >
            Hold to remove
          </HoldButton>
        </div>
      </div>
    </Modal>
  );
}
