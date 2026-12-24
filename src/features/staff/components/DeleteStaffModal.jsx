import { useState } from 'react';
import { Modal, Button } from '@/shared/ui';
import { useDeleteStaffProfile } from '../hooks/useStaff';
import { getErrorMessage } from '@/shared/lib/errors';
import { Trash2, AlertTriangle } from 'lucide-react';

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
  const [error, setError] = useState('');

  if (!staff) return null;

  function handleClose() {
    setError('');
    onClose();
  }

  async function handleDelete() {
    setError('');
    try {
      await deleteMutation.mutateAsync(staff.id);
      onClose();
    } catch (err) {
      setError(getErrorMessage(err));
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

        <div className="pt-3 border-t border-border flex flex-wrap items-center justify-end gap-2.5">
          <Button type="button" variant="outline" onClick={handleClose}>
            Cancel
          </Button>
          <Button
            type="button"
            variant="solid"
            pending={deleteMutation.isPending}
            onClick={handleDelete}
            className="gap-2 bg-danger hover:bg-danger/90 text-white"
          >
            <Trash2 size={14} /> Confirm Delete
          </Button>
        </div>
      </div>
    </Modal>
  );
}
