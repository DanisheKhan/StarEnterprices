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

  // Clear pending timers whenever modal closes, switches unit, or unmounts
  useEffect(() => {
    clearTimeout(closeTimerRef.current);
    clearTimeout(hintTimerRef.current);
    return () => {
      clearTimeout(closeTimerRef.current);
      clearTimeout(hintTimerRef.current);
    };
  }, [isOpen, unit?.id]);

  function handleClose() {
    clearTimeout(closeTimerRef.current);
    clearTimeout(hintTimerRef.current);
    setError('');
    setTapHint(false);
    onClose();
  }

  function handleTapHint() {
    setTapHint(true);
    clearTimeout(hintTimerRef.current);
    hintTimerRef.current = setTimeout(() => setTapHint(false), 1800);
  }

  function handleDelete() {
    if (!unit) return;
    const targetUnit = unit;
    const serial = targetUnit.serial_number;

    setError('');
    setTapHint(false);

    // Optimistic 0ms removal — rolls back automatically on error
    removeMutation.mutate(
      {
        unitId: targetUnit.id,
        storeId,
        productId: targetUnit.product_id || targetUnit.products?.id,
        newStatus: 'retired',
        notes: 'Removed via serial numbers console',
      },
      {
        onError: (err) => {
          toast.error('Remove failed', getErrorMessage(err));
        },
      }
    );

    toast.success('Serial removed', serial);
    onDeleted?.(serial);

    clearTimeout(closeTimerRef.current);
    closeTimerRef.current = setTimeout(() => {
      onClose();
    }, 240);
  }

  const productName = unit?.products?.name || 'Selected product';
  const sku = unit?.products?.sku || '';
  const serial = unit?.serial_number || '';

  return (
    <Modal isOpen={Boolean(isOpen && unit)} onClose={handleClose} title="Remove Serial Number" size="sm">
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
            <p className="font-semibold text-danger">Remove this serial number?</p>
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
          <p className="text-[11px] text-center font-medium text-danger">
            Press and hold the button to confirm removal.
          </p>
        )}

        <div className="pt-3 border-t border-border flex flex-wrap items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={handleClose}
            className="h-9 px-4 text-xs font-semibold rounded-lg border border-border bg-surface text-text hover:bg-surface-subtle transition-all cursor-pointer"
          >
            Cancel
          </button>

          <HoldButton
            key={unit?.id || 'serial-delete'}
            size="sm"
            radius={10}
            holdTime={900}
            releaseTime={180}
            resetAfter={0}
            pressScale={0.97}
            wave
            waveAmplitude={5}
            glow
            backgroundColor="#FEE2E2" // banned-ok: light danger tint matching bg-danger/10
            fillColor="#DC2626" // banned-ok: matches --danger token
            textColor="#991B1B" // banned-ok: matches --brand-crimson-text token
            fillTextColor="#FFFFFF" // banned-ok: pure white contrast over danger fill
            icon={<Trash2 size={14} />}
            doneIcon={<Check size={14} />}
            doneLabel="Removed"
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
