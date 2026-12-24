import { useEffect, useRef, useState } from 'react';
import { Modal, Button } from '@/shared/ui';
import HoldButton from '@/components/ui/HoldButton';
import { useToast } from '@/components/ui/ToastProvider';
import { useDeleteProduct } from '../hooks/useInventory';
import { getErrorMessage } from '@/shared/lib/errors';
import { Trash2, AlertTriangle, Check } from 'lucide-react';

export function DeleteProductModal({ product, isOpen, onClose }) {
  const deleteMutation = useDeleteProduct();
  const toast = useToast();
  const [error, setError] = useState('');
  const [tapHint, setTapHint] = useState(false);
  const closeTimerRef = useRef(0);
  const hintTimerRef = useRef(0);

  useEffect(() => {
    return () => {
      clearTimeout(closeTimerRef.current);
      clearTimeout(hintTimerRef.current);
    };
  }, []);

  if (!product) return null;

  function handleTapHint() {
    setTapHint(true);
    clearTimeout(hintTimerRef.current);
    hintTimerRef.current = setTimeout(() => setTapHint(false), 2000);
  }

  async function handleDelete() {
    setError('');
    setTapHint(false);
    try {
      await deleteMutation.mutateAsync(product.id);
      toast.success('Product deleted', `${product.name} removed from catalog.`);
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = setTimeout(() => onClose(), 650);
    } catch (err) {
      const msg = getErrorMessage(err);
      setError(msg);
      toast.error('Delete failed', msg);
    }
  }

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Delete Product"
      size="md"
    >
      <div className="space-y-4 text-text min-w-0">
        {error && (
          <div className="rounded-xl border border-danger/30 bg-danger/10 p-3 text-xs text-danger font-medium">
            {error}
          </div>
        )}

        <div className="flex items-start gap-3 p-4 rounded-xl border border-danger/20 bg-danger/5">
          <div className="p-2 rounded-lg bg-danger/10 text-danger shrink-0">
            <AlertTriangle size={20} />
          </div>
          <div className="space-y-1 text-xs">
            <p className="font-medium text-text text-sm">
              Are you sure you want to delete this product?
            </p>
            <p className="text-muted leading-relaxed">
              You are about to remove <span className="font-medium text-text">&ldquo;{product.name}&rdquo;</span> (SKU: <span className="font-mono">{product.sku}</span>) from the active catalog.
            </p>
          </div>
        </div>

        {tapHint && (
          <p className="text-[11px] text-center font-medium text-danger">
            Press and hold the button to confirm deletion.
          </p>
        )}

        <div className="pt-3 border-t border-border flex flex-wrap items-center justify-end gap-2.5">
          <Button type="button" variant="outline" onClick={onClose} disabled={deleteMutation.isPending}>
            Cancel
          </Button>
          <HoldButton
            size="sm"
            radius={10}
            holdTime={1400}
            releaseTime={200}
            resetAfter={1200}
            backgroundColor="#FEE2E2" // banned-ok: light danger tint
            fillColor="#DC2626" // banned-ok: matches --danger token
            textColor="#991B1B" // banned-ok: matches --brand-crimson-text token
            fillTextColor="#FFFFFF" // banned-ok: contrast on crimson fill
            icon={<Trash2 size={14} />}
            doneIcon={<Check size={14} />}
            doneLabel="Deleted"
            disabled={deleteMutation.isPending}
            onHold={handleDelete}
            onTap={handleTapHint}
          >
            Hold to delete
          </HoldButton>
        </div>
      </div>
    </Modal>
  );
}
