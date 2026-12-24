import { useEffect, useRef, useState } from 'react';
import { Modal, Button, Input } from '@/shared/ui';
import HoldButton from '@/components/ui/HoldButton';
import { useToast } from '@/components/ui/ToastProvider';
import { useReviewLeaveRequest } from '../hooks/useStaff';
import { getErrorMessage } from '@/shared/lib/errors';
import { Check, CheckCircle, XCircle } from 'lucide-react';

export function LeaveActionModal({ leave, isOpen, onClose }) {
  const reviewMutation = useReviewLeaveRequest();
  const toast = useToast();
  const [reviewNotes, setReviewNotes] = useState('');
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

  if (!leave) return null;

  const staff = leave.staff_profiles;

  function handleTapHint() {
    setTapHint(true);
    clearTimeout(hintTimerRef.current);
    hintTimerRef.current = setTimeout(() => setTapHint(false), 2000);
  }

  async function handleAction(status) {
    setError('');
    setTapHint(false);
    try {
      await reviewMutation.mutateAsync({
        leaveId: leave.id,
        status,
        reviewNotes: reviewNotes.trim() || (status === 'approved' ? 'Leave approved by Store Owner' : 'Leave request declined due to store scheduling'),
      });
      if (status === 'approved') {
        toast.success('Leave approved', `${staff?.full_name || 'Staff'} (${leave.total_days}d)`);
        onClose();
      } else {
        toast.info('Leave rejected', `${staff?.full_name || 'Staff'} request declined.`);
        clearTimeout(closeTimerRef.current);
        closeTimerRef.current = setTimeout(() => onClose(), 650);
      }
    } catch (err) {
      const msg = getErrorMessage(err);
      setError(msg);
      toast.error('Action failed', msg);
    }
  }

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`Review Leave: ${staff?.full_name}`}
      size="lg"
    >
      <div className="space-y-5 text-text min-w-0">
        {error && (
          <div className="rounded-2xl border border-danger/30 bg-danger/10 p-3 text-xs text-danger">
            {error}
          </div>
        )}

        <div className="p-4 rounded-2xl border border-border bg-bg space-y-2 text-xs">
          <div className="flex justify-between">
            <span className="text-muted">Staff Member:</span>
            <span className="font-semibold text-text">{staff?.full_name} ({staff?.employee_code})</span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted">Leave Type:</span>
            <span className="font-semibold text-text capitalize">{leave.leave_type} Leave</span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted">Requested Duration:</span>
            <span className="font-semibold text-text">{leave.start_date} to {leave.end_date} ({leave.total_days} days)</span>
          </div>
          <div className="pt-2 border-t border-border">
            <span className="text-muted block mb-1">Reason provided by employee:</span>
            <p className="italic text-text bg-surface p-2.5 rounded-xl border border-border">
              &ldquo;{leave.reason}&rdquo;
            </p>
          </div>
        </div>

        <Input
          id="review-notes"
          label="Owner Decision Notes (Optional)"
          titleCase
          placeholder="e.g. Approved. Please ensure handover to Imran before leaving."
          value={reviewNotes}
          onChange={(e) => setReviewNotes(e.target.value)}
        />

        {tapHint && (
          <p className="text-[11px] text-center font-medium text-danger">
            Press and hold Reject to decline this request.
          </p>
        )}

        <div className="pt-3 border-t border-border flex flex-wrap justify-end gap-2">
          <Button variant="outline" onClick={onClose} disabled={reviewMutation.isPending}>
            Cancel
          </Button>
          <HoldButton
            size="sm"
            radius={10}
            holdTime={1200}
            releaseTime={200}
            resetAfter={1200}
            backgroundColor="#FEE2E2" // banned-ok: light danger tint
            fillColor="#DC2626" // banned-ok: matches --danger token
            textColor="#991B1B" // banned-ok: matches --brand-crimson-text token
            fillTextColor="#FFFFFF" // banned-ok: contrast on crimson fill
            icon={<XCircle size={14} />}
            doneIcon={<Check size={14} />}
            doneLabel="Rejected"
            disabled={reviewMutation.isPending}
            onHold={() => handleAction('rejected')}
            onTap={handleTapHint}
          >
            Hold to reject
          </HoldButton>
          <Button
            variant="solid"
            onClick={() => handleAction('approved')}
            pending={reviewMutation.isPending}
            className="gap-1.5"
          >
            <CheckCircle size={15} /> Approve Leave
          </Button>
        </div>
      </div>
    </Modal>
  );
}
