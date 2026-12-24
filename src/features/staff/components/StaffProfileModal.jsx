import { Modal, Badge, Button } from '@/shared/ui';
import { formatCurrency, formatDate } from '@/shared/lib/format';
import {
  Phone,
  Mail,
  Building2,
  Calendar,
  CreditCard,
  ShieldAlert,
  Pencil,
  Trash2,
  Printer,
  Clock,
  CheckCircle,
  Landmark,
} from 'lucide-react';

/**
 * Displays a full read-only staff profile modal with contact info, compensation,
 * bank details, recent leave logs, and current-cycle payroll status.
 *
 * @param {Object} props
 * @param {Object | null} props.staff
 * @param {boolean} props.isOpen
 * @param {() => void} props.onClose
 * @param {Array} [props.leaves]
 * @param {Array} [props.salaries]
 * @param {string} [props.payrollMonth]
 * @param {(staff: Object) => void} [props.onEdit]
 * @param {(staff: Object) => void} [props.onGrantLeave]
 * @param {(staff: Object) => void} [props.onDelete]
 * @param {(salaryRecord: Object) => void} [props.onViewPayslip]
 */
export function StaffProfileModal({
  staff,
  isOpen,
  onClose,
  leaves = [],
  salaries = [],
  payrollMonth,
  onEdit,
  onGrantLeave,
  onDelete,
  onViewPayslip,
}) {
  if (!staff) return null;

  const initials =
    staff.full_name
      ?.split(' ')
      .map((n) => n[0])
      .join('')
      .slice(0, 2)
      .toUpperCase() || 'ST';

  const dailyRate = Math.round(Number(staff.base_salary || 0) / 30);
  const staffLeaves = leaves.filter((l) => l.staff_id === staff.id);
  const approvedDays = staffLeaves
    .filter((l) => l.status === 'approved')
    .reduce((sum, l) => sum + (Number(l.total_days) || 0), 0);
  const staffSalaries = salaries.filter((s) => s.staff_id === staff.id);

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Staff Profile"
      className="max-w-2xl"
    >
      <div className="space-y-5 text-text min-w-0">
        {/* Identity Header */}
        <div className="p-4 rounded-xl border border-border bg-bg flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-12 h-12 rounded-xl bg-text text-bg font-semibold flex items-center justify-center text-base shrink-0 select-none">
              {initials}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-base font-bold text-text leading-tight truncate">
                  {staff.full_name}
                </h3>
                {staff.status === 'active' ? (
                  <Badge variant="success" className="text-[11px] py-0.5 px-2 font-medium">
                    Active
                  </Badge>
                ) : staff.status === 'on_leave' ? (
                  <Badge variant="warning" className="text-[11px] py-0.5 px-2 font-medium">
                    On Leave
                  </Badge>
                ) : (
                  <Badge variant="default" className="text-[11px] py-0.5 px-2 font-medium">
                    Inactive
                  </Badge>
                )}
              </div>
              <div className="text-xs text-muted mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                <span className="font-medium text-text">{staff.designation}</span>
                <span aria-hidden="true">•</span>
                <span className="font-mono">{staff.employee_code}</span>
                {staff.department && (
                  <>
                    <span aria-hidden="true">•</span>
                    <span>{staff.department}</span>
                  </>
                )}
              </div>
              <div className="text-[11px] text-muted mt-1 flex items-center gap-1.5">
                <Building2 size={12} className="text-brand-sage shrink-0" />
                <span className="truncate">{staff.stores?.name || 'All Stores'}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Key Compensation & Leave Stats */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <div className="p-3 rounded-xl border border-border bg-surface">
            <div className="text-[10px] font-medium uppercase tracking-wider text-muted">
              Monthly Base
            </div>
            <div className="text-sm font-bold text-text mt-1 font-mono">
              {formatCurrency(staff.base_salary)}
            </div>
          </div>

          <div className="p-3 rounded-xl border border-border bg-surface">
            <div className="text-[10px] font-medium uppercase tracking-wider text-muted">
              Per Day Rate
            </div>
            <div className="text-sm font-bold text-text mt-1 font-mono">
              {formatCurrency(dailyRate)}
            </div>
          </div>

          <div className="p-3 rounded-xl border border-border bg-surface">
            <div className="text-[10px] font-medium uppercase tracking-wider text-muted">
              Leave Quota
            </div>
            <div className="text-sm font-bold text-text mt-1 font-mono">
              {staff.annual_leave_quota || 0}d / yr
            </div>
          </div>

          <div className="p-3 rounded-xl border border-border bg-surface">
            <div className="text-[10px] font-medium uppercase tracking-wider text-muted">
              Approved Used
            </div>
            <div className="text-sm font-bold text-text mt-1 font-mono">
              {approvedDays}d
            </div>
          </div>
        </div>

        {/* Contact & Bank Details */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div className="p-4 rounded-xl border border-border bg-surface space-y-2.5 text-xs min-w-0">
            <div className="text-[11px] font-bold uppercase tracking-wider text-muted">
              Contact & Employment
            </div>

            <div className="flex items-center gap-2 min-w-0">
              <Phone size={13} className="text-muted shrink-0" />
              <span className="text-muted shrink-0">Phone:</span>
              <a
                href={`tel:${staff.phone}`}
                className="font-mono font-medium text-text hover:text-brand-sage truncate"
              >
                {staff.phone || '—'}
              </a>
            </div>

            <div className="flex items-center gap-2 min-w-0">
              <Mail size={13} className="text-muted shrink-0" />
              <span className="text-muted shrink-0">Email:</span>
              <a
                href={`mailto:${staff.email}`}
                className="font-mono text-text hover:text-brand-sage truncate"
                title={staff.email}
              >
                {staff.email || '—'}
              </a>
            </div>

            <div className="flex items-center gap-2 min-w-0">
              <ShieldAlert size={13} className="text-muted shrink-0" />
              <span className="text-muted shrink-0">Emergency:</span>
              <span className="font-mono text-text truncate">
                {staff.emergency_phone || 'Not provided'}
              </span>
            </div>

            <div className="flex items-center gap-2 min-w-0">
              <Calendar size={13} className="text-muted shrink-0" />
              <span className="text-muted shrink-0">Joined:</span>
              <span className="text-text font-medium truncate">
                {staff.joining_date ? formatDate(staff.joining_date, false) : '—'}
              </span>
            </div>
          </div>

          <div className="p-4 rounded-xl border border-border bg-surface space-y-2.5 text-xs min-w-0">
            <div className="text-[11px] font-bold uppercase tracking-wider text-muted flex items-center gap-1.5">
              <Landmark size={13} className="text-muted shrink-0" />
              <span>Bank & Disbursal</span>
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="text-muted">Bank Name:</span>
              <span className="font-medium text-text truncate">
                {staff.bank_name || 'Not added'}
              </span>
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="text-muted">Account No:</span>
              <span className="font-mono font-medium text-text truncate">
                {staff.account_number || 'Not added'}
              </span>
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="text-muted">IFSC Code:</span>
              <span className="font-mono font-medium text-text truncate uppercase">
                {staff.ifsc_code || 'Not added'}
              </span>
            </div>
          </div>
        </div>

        {/* Current Cycle Payroll */}
        <div className="space-y-2">
          <div className="text-[11px] font-bold uppercase tracking-wider text-muted flex items-center gap-1.5">
            <CreditCard size={13} />
            <span>Payroll {payrollMonth ? `(${payrollMonth})` : 'Summary'}</span>
          </div>

          {staffSalaries.length === 0 ? (
            <div className="p-3.5 rounded-xl border border-dashed border-border bg-bg text-xs text-muted">
              No payroll entry recorded for {payrollMonth || 'the selected cycle'}.
            </div>
          ) : (
            <div className="space-y-2">
              {staffSalaries.map((sal) => (
                <div
                  key={sal.id}
                  className="p-3.5 rounded-xl border border-border bg-surface flex flex-wrap items-center justify-between gap-3 text-xs"
                >
                  <div className="space-y-0.5 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-semibold text-text font-mono">
                        Net: {formatCurrency(sal.net_salary)}
                      </span>
                      {sal.payment_status === 'paid' ? (
                        <Badge variant="success" className="text-[10px] py-0.5 px-2 gap-1">
                          <CheckCircle size={10} /> Paid
                        </Badge>
                      ) : (
                        <Badge variant="warning" className="text-[10px] py-0.5 px-2 gap-1">
                          <Clock size={10} /> Unpaid
                        </Badge>
                      )}
                    </div>
                    <div className="text-[11px] text-muted font-mono">
                      Base {formatCurrency(sal.base_salary)} • +{formatCurrency(sal.allowances)} • -{formatCurrency(sal.deductions)}
                    </div>
                  </div>
                  {onViewPayslip && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        onClose();
                        onViewPayslip(sal);
                      }}
                      className="text-xs gap-1.5 shrink-0"
                    >
                      <Printer size={12} /> Payslip
                    </Button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Recent Leave History */}
        <div className="space-y-2">
          <div className="text-[11px] font-bold uppercase tracking-wider text-muted flex items-center gap-1.5">
            <Calendar size={13} />
            <span>Recent Leaves ({staffLeaves.length})</span>
          </div>

          {staffLeaves.length === 0 ? (
            <div className="p-3.5 rounded-xl border border-dashed border-border bg-bg text-xs text-muted">
              No leave history recorded for this staff member.
            </div>
          ) : (
            <div className="divide-y divide-border rounded-xl border border-border bg-surface overflow-hidden">
              {staffLeaves.slice(0, 5).map((leave) => (
                <div
                  key={leave.id}
                  className="p-3 flex flex-wrap items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-medium text-text capitalize">
                      {leave.leave_type} Leave •{' '}
                      <span className="font-mono text-[11px] text-muted">
                        {leave.start_date} to {leave.end_date} ({leave.total_days}d)
                      </span>
                    </div>
                    {leave.reason && (
                      <div className="text-[11px] text-muted italic truncate max-w-md mt-0.5">
                        {leave.reason}
                      </div>
                    )}
                  </div>
                  {leave.status === 'approved' ? (
                    <Badge variant="success" className="text-[10px] py-0.5 px-2">
                      Approved
                    </Badge>
                  ) : leave.status === 'rejected' ? (
                    <Badge variant="danger" className="text-[10px] py-0.5 px-2">
                      Rejected
                    </Badge>
                  ) : (
                    <Badge variant="warning" className="text-[10px] py-0.5 px-2">
                      Pending
                    </Badge>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Action Footer */}
        <div className="pt-3 border-t border-border flex flex-wrap items-center justify-between gap-2">
          <div>
            {onDelete && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  onClose();
                  onDelete(staff);
                }}
                className="text-xs gap-1.5 text-danger hover:bg-danger/10 hover:border-danger/30"
              >
                <Trash2 size={13} /> Delete
              </Button>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2">
            <Button type="button" variant="outline" size="sm" onClick={onClose}>
              Close
            </Button>
            {onGrantLeave && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  onClose();
                  onGrantLeave(staff);
                }}
                className="text-xs gap-1.5"
              >
                <Calendar size={13} className="text-brand-sage" /> Grant Leave
              </Button>
            )}
            {onEdit && (
              <Button
                type="button"
                variant="solid"
                size="sm"
                onClick={() => {
                  onClose();
                  onEdit(staff);
                }}
                className="text-xs gap-1.5"
              >
                <Pencil size={13} /> Edit Profile
              </Button>
            )}
          </div>
        </div>
      </div>
    </Modal>
  );
}
