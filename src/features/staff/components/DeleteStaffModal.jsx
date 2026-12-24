import { useEffect, useRef, useState } from 'react';
import { Modal, Button } from '@/shared/ui';
import HoldButton from '@/components/ui/HoldButton';
import { useToast } from '@/components/ui/ToastProvider';
import { useDeleteStaffProfile } from '../hooks/useStaff';
import { getErrorMessage } from '@/shared/lib/errors';
import { Trash2, AlertTriangle, Check } from 'lucide-react';

/**
 * Confirmation modal for permanently deleting a staff profile.
 * Also warns that linked leave and salary records are removed via cascade delete.
 *
 * @param {Object} props
 * @param {Object | null} props.staff
 * @param {boolean} props.isOpen
 * @param {() => void} props.onClose
 */
export function DeleteStaffModal({ staff, isOpen, onClose }) {
  const deleteMutation = useDeleteStaffProfile();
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

  if (!staff) return null;

  function handleClose() {
    setError('');
    setTapHint(false);
    onClose();
  }

  function handleTapHint() {
    setTapHint(true);
    clearTimeout(hintTimerRef.current);
    hintTimerRef.current = setTimeout(() => setTapHint(false), 2000);
  }

  async function handleDelete() {
    setError('');
    setTapHint(false);
    try {
      await deleteMutation.mutateAsync(staff.id);
      toast.success('Staff deleted', `${staff.full_name} has been removed.`);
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
      onClose={handleClose}
      title="Delete Staff Profile"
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
          <div className="space-y-1.5 text-xs min-w-0">
            <p className="font-semibold text-text text-sm">
              Are you sure you want to permanently delete this staff member?
            </p>
            <p className="text-muted leading-relaxed">
              You are about to remove{' '}
              <span className="font-semibold text-text">{staff.full_name}</span>{' '}
              (<span className="font-mono">{staff.employee_code}</span> • {staff.designation}).
            </p>
            <p className="text-muted leading-relaxed">
              This action cannot be undone and will also delete their associated leave history and payroll records. If you want to preserve history, deactivate the profile instead.
            </p>
          </div>
        </div>

        {tapHint && (
          <p className="text-[11px] text-center font-medium text-danger">
            Press and hold the button to permanently delete this profile.
          </p>
        )}

        <div className="pt-3 border-t border-border flex flex-wrap items-center justify-end gap-2.5">
          <Button type="button" variant="outline" onClick={handleClose} disabled={deleteMutation.isPending}>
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
