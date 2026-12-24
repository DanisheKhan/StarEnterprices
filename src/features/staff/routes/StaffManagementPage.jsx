import { useState } from 'react';
import {
  Card,
  Badge,
  Button,
  Table,
  TableHead,
  TableBody,
  TableRow,
  TableCell,
  TableHeaderCell,
  Modal,
  Input,
  Select,
} from '@/shared/ui';
import { Seo } from '@/shared/seo';
import { useStores } from '@/features/stores';
import {
  useStaffProfiles,
  useStaffLeaves,
  useStaffSalaries,
  useUpdateStaffStatus,
  useMarkSalaryPaid,
} from '../hooks/useStaff';
import { StaffModal } from '../components/StaffModal';
import { PayslipModal } from '../components/PayslipModal';
import { LeaveActionModal } from '../components/LeaveActionModal';
import { GrantLeaveModal } from '../components/GrantLeaveModal';
import { DeleteStaffModal } from '../components/DeleteStaffModal';
import { StaffProfileModal } from '../components/StaffProfileModal';
import ResponsiveSlideCommit from '@/components/ui/ResponsiveSlideCommit';
import { useToast } from '@/components/ui/ToastProvider';
import { formatCurrency } from '@/shared/lib/format';
import { cn } from '@/shared/lib/cn';
import {
  Users,
  Calendar,
  CreditCard,
  Plus,
  CheckCircle,
  Clock,
  Printer,
  FileCheck,
  Pencil,
  UserCheck,
  UserX,
  Search,
  RotateCcw,
  Trash2,
} from 'lucide-react';

export function StaffManagementPage() {
  const [activeTab, setActiveTab] = useState('directory'); // 'directory' | 'leaves' | 'salaries'

  // Modals state
  const [isStaffModalOpen, setIsStaffModalOpen] = useState(false);
  const [staffToEdit, setStaffToEdit] = useState(null);
  const [staffToDelete, setStaffToDelete] = useState(null);
  const [staffToView, setStaffToView] = useState(null);
  const [selectedPayslip, setSelectedPayslip] = useState(null);
  const [selectedLeave, setSelectedLeave] = useState(null);
  const [isGrantLeaveOpen, setIsGrantLeaveOpen] = useState(false);
  const [grantStaffTarget, setGrantStaffTarget] = useState(null);

  // Pay Modal State
  const [salaryToPay, setSalaryToPay] = useState(null);
  const [payMethod, setPayMethod] = useState('upi');
  const [transRef, setTransRef] = useState('');

  // Filters State
  const [searchQuery, setSearchQuery] = useState('');
  const [storeFilter, setStoreFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');

  // Queries
  const { data: stores = [] } = useStores();
  const { data: staffList = [], isLoading: staffLoading } = useStaffProfiles();
  const { data: leaves = [], isLoading: leavesLoading } = useStaffLeaves();
  const [payrollMonth, setPayrollMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const { data: salaries = [], isLoading: salariesLoading } = useStaffSalaries(payrollMonth);

  const updateStatusMutation = useUpdateStaffStatus();
  const markPaidMutation = useMarkSalaryPaid();
  const toast = useToast();

  // Pending leaves count
  const pendingLeaves = leaves.filter((l) => l.status === 'pending');

  // Filtered staff list
  const filteredStaffList = staffList.filter((emp) => {
    const q = searchQuery.trim().toLowerCase();
    const matchesSearch =
      !q ||
      emp.full_name?.toLowerCase().includes(q) ||
      emp.employee_code?.toLowerCase().includes(q) ||
      emp.designation?.toLowerCase().includes(q) ||
      emp.department?.toLowerCase().includes(q) ||
      emp.phone?.includes(q) ||
      emp.email?.toLowerCase().includes(q);

    const matchesStore =
      storeFilter === 'all' ||
      emp.primary_store_id === storeFilter ||
      emp.stores?.code === storeFilter;

    const matchesStatus =
      statusFilter === 'all' || emp.status === statusFilter;

    return matchesSearch && matchesStore && matchesStatus;
  });

  // KPI Metrics
  const totalStaffCount = staffList.length;
  const activeStaffCount = staffList.filter((s) => s.status === 'active').length;
  const onLeaveStaffCount = staffList.filter((s) => s.status === 'on_leave').length;
  const totalPayrollAmount = staffList.reduce(
    (sum, s) => sum + (Number(s.base_salary) || 0),
    0
  );

  async function handleConfirmPayment(e) {
    e?.preventDefault?.();
    if (!salaryToPay) {
      throw new Error('No salary record selected.');
    }

    try {
      await markPaidMutation.mutateAsync({
        salaryId: salaryToPay.id,
        paymentMethod: payMethod,
        transactionRef: transRef.trim() || `TXN-${Date.now().toString().slice(-6)}`,
      });
      toast.success(
        'Salary disbursed',
        `${formatCurrency(salaryToPay.net_salary)} marked paid for ${salaryToPay.staff_profiles?.full_name || 'staff'}.`
      );
    } catch (err) {
      console.error('Error marking salary paid:', err);
      toast.error('Disbursement failed', err?.message || 'Could not update salary status.');
      throw err;
    }
  }

  return (
    <div className="w-full space-y-6 min-w-0">
      <Seo
        title="Staff Management System & Payroll | Star Enterprises"
        description="Comprehensive portal for staff directory, leave approvals, and monthly salary disbursement."
        path="/admin/staff"
        noindex
      />

      {/* Top Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-border">
        <div>
          <span className="text-[11px] font-bold uppercase tracking-wider text-muted block mb-1">
            HUMAN RESOURCES & PAYROLL
          </span>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-text">
            Staff Management System
          </h1>
          <p className="text-xs sm:text-sm text-muted mt-1 leading-relaxed">
            Manage employee directory, review leave requests, and disburse store payroll across branches.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto shrink-0">
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setGrantStaffTarget(null);
              setIsGrantLeaveOpen(true);
            }}
            className="text-xs gap-1.5 rounded-lg font-medium flex-1 sm:flex-initial justify-center whitespace-nowrap"
          >
            <Calendar size={13} /> Grant Leave
          </Button>
          <Button
            variant="solid"
            size="sm"
            onClick={() => {
              setStaffToEdit(null);
              setIsStaffModalOpen(true);
            }}
            className="text-xs gap-1.5 rounded-lg font-medium flex-1 sm:flex-initial justify-center whitespace-nowrap"
          >
            <Plus size={14} /> Onboard Staff
          </Button>
        </div>
      </div>

      {/* Navigation Sub-Tabs */}
      <div className="flex items-center gap-2 border-b border-border pb-3 overflow-x-auto max-w-full no-scrollbar">
        <button
          type="button"
          onClick={() => setActiveTab('directory')}
          className={cn(
            'px-3.5 py-1.5 text-xs rounded-lg border cursor-pointer font-medium transition-colors flex items-center gap-1.5 select-none whitespace-nowrap shrink-0',
            activeTab === 'directory'
              ? 'bg-accent text-accent-fg border-accent shadow-2xs'
              : 'bg-surface text-muted border-border hover:text-text hover:bg-bg'
          )}
        >
          <Users size={14} className="shrink-0" /> Staff Directory ({staffList.length})
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('leaves')}
          className={cn(
            'px-3.5 py-1.5 text-xs rounded-lg border cursor-pointer font-medium transition-colors flex items-center gap-1.5 select-none whitespace-nowrap shrink-0',
            activeTab === 'leaves'
              ? 'bg-accent text-accent-fg border-accent shadow-2xs'
              : 'bg-surface text-muted border-border hover:text-text hover:bg-bg'
          )}
        >
          <Calendar size={14} className="shrink-0" /> Leave Management
          {pendingLeaves.length > 0 && (
            <span className="bg-danger text-white text-[10px] px-1.5 py-0.5 rounded-md font-medium ml-1">
              {pendingLeaves.length} Pending
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('salaries')}
          className={cn(
            'px-3.5 py-1.5 text-xs rounded-lg border cursor-pointer font-medium transition-colors flex items-center gap-1.5 select-none whitespace-nowrap shrink-0',
            activeTab === 'salaries'
              ? 'bg-accent text-accent-fg border-accent shadow-2xs'
              : 'bg-surface text-muted border-border hover:text-text hover:bg-bg'
          )}
        >
          <CreditCard size={14} className="shrink-0" /> Salary & Payroll Register
        </button>
      </div>

      {/* TAB 1: STAFF DIRECTORY */}
      {activeTab === 'directory' && (
        <div className="space-y-4">
          {/* Quick Metrics Bar */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
            <Card className="p-4 bg-surface border-border rounded-xl flex items-center gap-3.5 shadow-2xs">
              <div className="w-10 h-10 rounded-xl bg-bg border border-border flex items-center justify-center text-text shrink-0">
                <Users size={18} />
              </div>
              <div className="min-w-0">
                <div className="text-[10px] font-medium text-muted uppercase tracking-wider">Total Staff</div>
                <div className="text-base font-semibold text-text leading-tight mt-0.5">{totalStaffCount} Registered</div>
              </div>
            </Card>

            <Card className="p-4 bg-surface border-border rounded-xl flex items-center gap-3.5 shadow-2xs">
              <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-600 dark:text-emerald-400 shrink-0">
                <UserCheck size={18} />
              </div>
              <div className="min-w-0">
                <div className="text-[10px] font-medium text-muted uppercase tracking-wider">Active on Duty</div>
                <div className="text-base font-semibold text-text leading-tight mt-0.5">{activeStaffCount} Active</div>
              </div>
            </Card>

            <Card className="p-4 bg-surface border-border rounded-xl flex items-center gap-3.5 shadow-2xs">
              <div className="w-10 h-10 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-600 dark:text-amber-400 shrink-0">
                <Clock size={18} />
              </div>
              <div className="min-w-0">
                <div className="text-[10px] font-medium text-muted uppercase tracking-wider">On Leave</div>
                <div className="text-base font-semibold text-text leading-tight mt-0.5">{onLeaveStaffCount} Staff</div>
              </div>
            </Card>

            <Card className="p-4 bg-surface border-border rounded-xl flex items-center gap-3.5 shadow-2xs">
              <div className="w-10 h-10 rounded-xl bg-brand-sage/10 border border-brand-sage/20 flex items-center justify-center text-brand-sage-text shrink-0">
                <CreditCard size={18} />
              </div>
              <div className="min-w-0">
                <div className="text-[10px] font-medium text-muted uppercase tracking-wider">Monthly Payroll</div>
                <div className="text-base font-semibold text-text leading-tight mt-0.5">{formatCurrency(totalPayrollAmount)}</div>
              </div>
            </Card>
          </div>

          {/* Search & Store Filters Bar */}
          <div className="flex flex-col xl:flex-row items-stretch xl:items-center justify-between gap-3 bg-surface p-3 rounded-xl border border-border shadow-2xs">
            <div className="flex-1 flex flex-col sm:flex-row sm:flex-wrap lg:flex-nowrap items-stretch sm:items-center gap-2.5 min-w-0">
              <div className="relative flex-1 min-w-0 sm:min-w-48">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search staff by name, code, designation, or phone..."
                  className="w-full h-9 pl-9 pr-3 text-base sm:text-xs bg-bg border border-border rounded-lg text-text placeholder:text-muted focus:outline-hidden focus:ring-1 focus:ring-accent transition-colors"
                />
              </div>

              <div className="grid grid-cols-2 sm:flex items-center gap-2.5 shrink-0">
                {/* Store Filter */}
                <select
                  value={storeFilter}
                  onChange={(e) => setStoreFilter(e.target.value)}
                  aria-label="Filter by store"
                  className="w-full sm:w-44 h-9 px-3 text-xs bg-bg border border-border rounded-lg text-text focus:outline-hidden focus:ring-1 focus:ring-accent cursor-pointer transition-colors"
                >
                  <option value="all">All Stores</option>
                  {stores.map((s) => (
                    <option key={s.id || s.code} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>

                {/* Status Filter */}
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  aria-label="Filter by status"
                  className="w-full sm:w-36 h-9 px-3 text-xs bg-bg border border-border rounded-lg text-text focus:outline-hidden focus:ring-1 focus:ring-accent cursor-pointer transition-colors"
                >
                  <option value="all">All Status</option>
                  <option value="active">Active</option>
                  <option value="on_leave">On Leave</option>
                  <option value="inactive">Inactive</option>
                </select>
              </div>

              {(searchQuery || storeFilter !== 'all' || statusFilter !== 'all') && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setStoreFilter('all');
                    setStatusFilter('all');
                  }}
                  className="h-9 px-2.5 text-muted hover:text-text rounded-lg border border-border bg-bg hover:bg-surface cursor-pointer text-xs flex items-center justify-center gap-1.5 shrink-0 transition-colors"
                  title="Reset filters"
                >
                  <RotateCcw size={13} />
                  <span>Reset</span>
                </button>
              )}
            </div>

            <div className="text-xs text-muted shrink-0 self-start xl:self-center font-medium bg-bg border border-border px-3 py-1.5 rounded-lg shadow-2xs whitespace-nowrap">
              Showing <span className="font-semibold text-text">{filteredStaffList.length}</span> of {staffList.length} staff
            </div>
          </div>

          {staffLoading ? (
            <div className="py-16 text-center text-muted text-xs">Loading staff profiles...</div>
          ) : filteredStaffList.length === 0 ? (
            <div className="py-14 text-center border border-border rounded-xl bg-surface space-y-2">
              <Users size={32} className="mx-auto text-muted" />
              <p className="text-sm font-semibold text-text">No staff profiles found</p>
              <p className="text-xs text-muted">Try adjusting your search query or store filter</p>
            </div>
          ) : (
            <>
              {/* Mobile Staff Cards (< md) */}
              <div className="md:hidden space-y-3">
                {filteredStaffList.map((emp) => (
                  <Card key={emp.id} className="p-4 bg-surface border-border rounded-xl shadow-2xs space-y-3">
                    <div className="flex items-start justify-between gap-2.5 min-w-0">
                      <button
                        type="button"
                        onClick={() => setStaffToView(emp)}
                        className="flex items-center gap-2.5 min-w-0 text-left group cursor-pointer focus:outline-none"
                        title={`View ${emp.full_name}'s profile`}
                      >
                        <div className="w-9 h-9 rounded-lg bg-text text-bg font-medium flex items-center justify-center text-xs shrink-0 select-none group-hover:bg-accent transition-colors">
                          {emp.full_name?.split(' ').map((n) => n[0]).join('').slice(0, 2).toUpperCase() || 'ST'}
                        </div>
                        <div className="min-w-0">
                          <div className="font-semibold text-text text-sm leading-tight truncate group-hover:text-brand-sage group-hover:underline">
                            {emp.full_name}
                          </div>
                          <div className="text-[11px] text-muted font-mono leading-tight mt-0.5 truncate">
                            {emp.employee_code}
                          </div>
                        </div>
                      </button>
                      <div className="shrink-0">
                        {emp.status === 'active' ? (
                          <Badge variant="success" className="text-xs py-0.5 px-2 font-medium">
                            Active
                          </Badge>
                        ) : emp.status === 'on_leave' ? (
                          <Badge variant="warning" className="text-xs py-0.5 px-2 font-medium">
                            On Leave
                          </Badge>
                        ) : (
                          <Badge variant="default" className="text-xs py-0.5 px-2 font-medium">
                            Inactive
                          </Badge>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5 pt-2.5 border-t border-border text-xs">
                      <div className="min-w-0">
                        <div className="text-[10px] uppercase tracking-wider text-muted font-medium">Role & Store</div>
                        <div className="font-medium text-text truncate mt-0.5">{emp.designation}</div>
                        <div className="text-[11px] text-muted truncate flex items-center gap-1 mt-0.5">
                          <span className="w-1.5 h-1.5 rounded-full bg-brand-sage shrink-0" />
                          <span className="truncate">{emp.stores?.name || 'All Stores'}</span>
                        </div>
                      </div>
                      <div className="min-w-0">
                        <div className="text-[10px] uppercase tracking-wider text-muted font-medium">Compensation</div>
                        <div className="font-semibold text-text mt-0.5">{formatCurrency(emp.base_salary)}</div>
                        <div className="text-[11px] text-muted font-mono mt-0.5">{emp.annual_leave_quota}d quota</div>
                      </div>
                      <div className="col-span-2 min-w-0">
                        <div className="text-[10px] uppercase tracking-wider text-muted font-medium">Contact</div>
                        <div className="font-mono text-text mt-0.5 truncate">{emp.phone}</div>
                      </div>
                    </div>

                    <div className="pt-2.5 border-t border-border flex flex-wrap items-center gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setGrantStaffTarget(emp);
                          setIsGrantLeaveOpen(true);
                        }}
                        className="h-9 px-3 text-xs font-medium gap-1.5 flex-1 justify-center text-text hover:bg-bg"
                      >
                        <Calendar size={13} className="shrink-0 text-brand-sage" />
                        <span>Leave</span>
                      </Button>

                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setStaffToEdit(emp);
                          setIsStaffModalOpen(true);
                        }}
                        className="h-9 px-3 text-xs font-medium gap-1.5 flex-1 justify-center text-text hover:bg-bg"
                      >
                        <Pencil size={13} className="shrink-0 text-muted" />
                        <span>Edit</span>
                      </Button>

                      <button
                        type="button"
                        onClick={() => {
                          const newStatus = emp.status === 'active' ? 'inactive' : 'active';
                          updateStatusMutation.mutate(
                            { staffId: emp.id, status: newStatus },
                            {
                              onSuccess: () =>
                                toast.success(
                                  newStatus === 'active' ? 'Staff activated' : 'Staff deactivated',
                                  emp.full_name
                                ),
                              onError: () => toast.error('Status update failed', emp.full_name),
                            }
                          );
                        }}
                        className={cn(
                          'h-9 w-9 inline-flex items-center justify-center rounded-lg border border-border bg-surface hover:bg-bg cursor-pointer transition-colors shrink-0',
                          emp.status === 'active'
                            ? 'text-danger/80 hover:text-danger hover:border-danger/30'
                            : 'text-brand-sage hover:border-brand-sage/30'
                        )}
                        title={emp.status === 'active' ? 'Deactivate staff profile' : 'Activate staff profile'}
                        aria-label={emp.status === 'active' ? `Deactivate ${emp.full_name}` : `Activate ${emp.full_name}`}
                      >
                        {emp.status === 'active' ? (
                          <UserX size={14} />
                        ) : (
                          <UserCheck size={14} />
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => setStaffToDelete(emp)}
                        className="h-9 w-9 inline-flex items-center justify-center rounded-lg border border-border bg-surface text-danger/80 hover:text-danger hover:bg-danger/10 hover:border-danger/30 cursor-pointer transition-colors shrink-0"
                        title="Delete staff profile"
                        aria-label={`Delete ${emp.full_name}`}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </Card>
                ))}
              </div>

              {/* Desktop Staff Table (md+) */}
              <div className="hidden md:block">
                <Table className="table-auto">
                  <TableHead>
                    <TableRow>
                      <TableHeaderCell className="px-3">Employee</TableHeaderCell>
                      <TableHeaderCell className="px-3">Role & Store</TableHeaderCell>
                      <TableHeaderCell className="hidden xl:table-cell px-3">Contact</TableHeaderCell>
                      <TableHeaderCell className="px-3">Compensation</TableHeaderCell>
                      <TableHeaderCell className="px-3">Status</TableHeaderCell>
                      <TableHeaderCell className="text-right px-3">Actions</TableHeaderCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {filteredStaffList.map((emp) => (
                      <TableRow key={emp.id}>
                        <TableCell className="px-3 py-3">
                          <button
                            type="button"
                            onClick={() => setStaffToView(emp)}
                            className="flex items-center gap-2.5 min-w-0 text-left group cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/30 rounded-lg"
                            title={`View ${emp.full_name}'s profile`}
                          >
                            <div className="w-8 h-8 rounded-lg bg-text text-bg font-medium flex items-center justify-center text-xs shrink-0 select-none group-hover:bg-accent transition-colors">
                              {emp.full_name?.split(' ').map((n) => n[0]).join('').slice(0, 2).toUpperCase() || 'ST'}
                            </div>
                            <div className="min-w-0">
                              <div className="font-medium text-text text-xs leading-tight truncate max-w-40 xl:max-w-none group-hover:text-brand-sage group-hover:underline">
                                {emp.full_name}
                              </div>
                              <div className="text-[10px] text-muted leading-tight mt-0.5 truncate font-mono">
                                {emp.employee_code} <span className="hidden 2xl:inline">• {emp.department}</span>
                              </div>
                            </div>
                          </button>
                        </TableCell>

                        <TableCell className="px-3 py-3">
                          <div className="font-medium text-text text-xs leading-tight truncate max-w-40 xl:max-w-none">
                            {emp.designation}
                          </div>
                          <div className="text-[11px] text-muted leading-tight mt-0.5 truncate flex items-center gap-1 max-w-40 xl:max-w-none" title={emp.stores?.name || 'All Stores'}>
                            <span className="w-1.5 h-1.5 rounded-full bg-brand-sage shrink-0" />
                            <span className="truncate">{emp.stores?.name || 'All Stores'}</span>
                          </div>
                        </TableCell>

                        <TableCell className="hidden xl:table-cell px-3 py-3 whitespace-nowrap">
                          <div className="text-xs font-medium text-text font-mono leading-tight">
                            {emp.phone}
                          </div>
                          <div className="text-[10px] text-muted font-mono leading-tight mt-0.5 truncate hidden 2xl:block max-w-52" title={emp.email}>
                            {emp.email}
                          </div>
                        </TableCell>

                        <TableCell className="px-3 py-3 whitespace-nowrap">
                          <div className="font-semibold text-xs text-text leading-tight">
                            {formatCurrency(emp.base_salary)}
                          </div>
                          <div className="text-[10px] text-muted leading-tight mt-0.5 font-mono">
                            {emp.annual_leave_quota}d quota <span className="hidden 2xl:inline">• {formatCurrency(Math.round(Number(emp.base_salary || 0) / 30))}/d</span>
                          </div>
                        </TableCell>

                        <TableCell className="px-3 py-3 whitespace-nowrap">
                          {emp.status === 'active' ? (
                            <Badge variant="success" className="text-xs py-0.5 px-2 font-medium">
                              Active
                            </Badge>
                          ) : emp.status === 'on_leave' ? (
                            <Badge variant="warning" className="text-xs py-0.5 px-2 font-medium">
                              On Leave
                            </Badge>
                          ) : (
                            <Badge variant="default" className="text-xs py-0.5 px-2 font-medium">
                              Inactive
                            </Badge>
                          )}
                        </TableCell>

                        <TableCell className="text-right px-3 py-3 whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-1 xl:gap-1.5">
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => {
                                setGrantStaffTarget(emp);
                                setIsGrantLeaveOpen(true);
                              }}
                              className="h-8 px-2 text-xs font-medium gap-1 shrink-0 text-text hover:bg-bg"
                              title="Grant Leave & Deduct Salary"
                              aria-label={`Grant leave for ${emp.full_name}`}
                            >
                              <Calendar size={13} className="shrink-0 text-brand-sage" />
                              <span className="hidden 2xl:inline">Leave</span>
                            </Button>

                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => {
                                setStaffToEdit(emp);
                                setIsStaffModalOpen(true);
                              }}
                              className="h-8 px-2 text-xs font-medium gap-1 shrink-0 text-text hover:bg-bg"
                              title="Edit Staff Profile"
                              aria-label={`Edit ${emp.full_name}`}
                            >
                              <Pencil size={13} className="shrink-0 text-muted" />
                              <span className="hidden 2xl:inline">Edit</span>
                            </Button>

                            <button
                              type="button"
                              onClick={() => {
                                const prevStatus = emp.status;
                                const newStatus = emp.status === 'active' ? 'inactive' : 'active';
                                updateStatusMutation.mutate(
                                  { staffId: emp.id, status: newStatus },
                                  {
                                    onSuccess: () =>
                                      toast.success(
                                        newStatus === 'active' ? 'Staff activated' : 'Staff deactivated',
                                        emp.full_name,
                                        {
                                          actionLabel: 'Undo',
                                          onAction: () =>
                                            updateStatusMutation.mutate({
                                              staffId: emp.id,
                                              status: prevStatus,
                                            }),
                                        }
                                      ),
                                    onError: () => toast.error('Status update failed', emp.full_name),
                                  }
                                );
                              }}
                              className={cn(
                                'h-8 w-8 inline-flex items-center justify-center rounded-lg border border-border bg-surface hover:bg-bg cursor-pointer transition-colors shrink-0',
                                emp.status === 'active'
                                  ? 'text-muted hover:text-danger hover:border-danger/30'
                                  : 'text-brand-sage hover:border-brand-sage/30'
                              )}
                              title={emp.status === 'active' ? 'Deactivate staff profile' : 'Activate staff profile'}
                              aria-label={emp.status === 'active' ? `Deactivate ${emp.full_name}` : `Activate ${emp.full_name}`}
                            >
                              {emp.status === 'active' ? (
                                <UserX size={13} className="text-danger/80" />
                              ) : (
                                <UserCheck size={13} className="text-brand-sage" />
                              )}
                            </button>

                            <button
                              type="button"
                              onClick={() => setStaffToDelete(emp)}
                              className="h-8 w-8 inline-flex items-center justify-center rounded-lg border border-border bg-surface text-danger/80 hover:text-danger hover:bg-danger/10 hover:border-danger/30 cursor-pointer transition-colors shrink-0"
                              title="Delete staff profile"
                              aria-label={`Delete ${emp.full_name}`}
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </>
          )}
        </div>
      )}

      {/* TAB 2: LEAVE MANAGEMENT & APPROVALS */}
      {activeTab === 'leaves' && (
        <div className="space-y-6">
          {/* Pending Leaves Callout */}
          {pendingLeaves.length > 0 && (
            <Card className="p-4 sm:p-5 border-border bg-surface space-y-3 rounded-xl">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Clock size={16} className="text-brand-sage shrink-0" />
                  <h3 className="font-semibold text-text text-sm truncate">
                    Pending Leave Requests ({pendingLeaves.length})
                  </h3>
                </div>
                <Badge variant="amber">Action Required</Badge>
              </div>

              <div className="divide-y divide-border border border-border rounded-xl bg-surface-subtle/50 overflow-hidden">
                {pendingLeaves.map((leave) => (
                  <div key={leave.id} className="p-4 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
                    <div className="space-y-1 text-xs min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-text text-sm">
                          {leave.staff_profiles?.full_name}
                        </span>
                        <Badge variant="default" className="text-[10px]">
                          {leave.staff_profiles?.designation}
                        </Badge>
                        <span className="text-muted capitalize">({leave.leave_type} Leave)</span>
                      </div>
                      <div className="text-muted">
                        Dates: <span className="font-medium text-text">{leave.start_date} to {leave.end_date}</span> ({leave.total_days} days)
                      </div>
                      <div className="italic text-text break-words">"{leave.reason}"</div>
                    </div>

                    <Button
                      variant="solid"
                      size="sm"
                      onClick={() => setSelectedLeave(leave)}
                      className="text-xs gap-1.5 shrink-0 w-full sm:w-auto justify-center"
                    >
                      <FileCheck size={14} /> Review & Decide
                    </Button>
                  </div>
                ))}
              </div>
            </Card>
          )}

          {/* Historical Leaves Table */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-text">Leave History & Decision Logs</h3>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setGrantStaffTarget(null);
                  setIsGrantLeaveOpen(true);
                }}
                className="text-xs gap-1.5 shrink-0"
              >
                <Plus size={13} /> Grant Staff Leave
              </Button>
            </div>
            {leavesLoading ? (
              <div className="py-12 text-center text-muted">Loading leave logs...</div>
            ) : leaves.length === 0 ? (
              <div className="py-12 text-center border border-border rounded-2xl bg-surface text-muted text-xs">
                No leave applications recorded.
              </div>
            ) : (
              <>
                {/* Mobile Leave Cards (< md) */}
                <div className="md:hidden space-y-3">
                  {leaves.map((l) => (
                    <Card key={l.id} className="p-4 bg-surface border-border rounded-xl shadow-2xs space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-semibold text-sm text-text leading-tight truncate">
                            {l.staff_profiles?.full_name}
                          </div>
                          <div className="text-[11px] text-muted leading-tight mt-0.5 truncate">
                            {l.staff_profiles?.designation}
                          </div>
                        </div>
                        <div className="shrink-0">
                          {l.status === 'approved' ? (
                            <Badge variant="success" className="text-xs py-0.5 px-2 font-medium">
                              Approved
                            </Badge>
                          ) : l.status === 'rejected' ? (
                            <Badge variant="danger" className="text-xs py-0.5 px-2 font-medium">
                              Rejected
                            </Badge>
                          ) : (
                            <Badge variant="warning" className="text-xs py-0.5 px-2 font-medium">
                              Pending
                            </Badge>
                          )}
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-2 pt-2 border-t border-border text-xs">
                        <div>
                          <div className="text-[10px] uppercase tracking-wider text-muted font-medium">Type</div>
                          <div className="capitalize font-medium text-text mt-0.5">{l.leave_type}</div>
                        </div>
                        <div>
                          <div className="text-[10px] uppercase tracking-wider text-muted font-medium">Duration</div>
                          <div className="font-semibold text-text mt-0.5">{l.total_days} days</div>
                        </div>
                        <div className="col-span-2">
                          <div className="text-[10px] uppercase tracking-wider text-muted font-medium">Dates</div>
                          <div className="text-text font-mono text-[11px] mt-0.5">{l.start_date} to {l.end_date}</div>
                        </div>
                        {l.reason && (
                          <div className="col-span-2">
                            <div className="text-[10px] uppercase tracking-wider text-muted font-medium">Reason</div>
                            <div className="italic text-muted mt-0.5 break-words">{l.reason}</div>
                          </div>
                        )}
                      </div>
                    </Card>
                  ))}
                </div>

                {/* Desktop Leave Table (md+) */}
                <div className="hidden md:block">
                  <Table className="table-auto">
                    <TableHead>
                      <TableRow>
                        <TableHeaderCell className="px-3">Staff Member</TableHeaderCell>
                        <TableHeaderCell className="px-3">Type</TableHeaderCell>
                        <TableHeaderCell className="px-3">Duration</TableHeaderCell>
                        <TableHeaderCell className="px-3">Days</TableHeaderCell>
                        <TableHeaderCell className="hidden xl:table-cell px-3">Reason</TableHeaderCell>
                        <TableHeaderCell className="px-3 text-right">Status</TableHeaderCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {leaves.map((l) => (
                        <TableRow key={l.id}>
                          <TableCell className="px-3 py-3">
                            <div className="font-semibold text-xs text-text leading-tight truncate max-w-44 xl:max-w-none">
                              {l.staff_profiles?.full_name}
                            </div>
                            <div className="text-[10px] text-muted leading-tight mt-0.5 truncate max-w-44 xl:max-w-none">
                              {l.staff_profiles?.designation}
                            </div>
                          </TableCell>
                          <TableCell className="capitalize text-xs px-3 py-3 whitespace-nowrap">{l.leave_type}</TableCell>
                          <TableCell className="text-xs text-muted px-3 py-3 whitespace-nowrap font-mono">
                            {l.start_date} to {l.end_date}
                          </TableCell>
                          <TableCell className="text-xs font-semibold px-3 py-3 whitespace-nowrap">{l.total_days} d</TableCell>
                          <TableCell className="hidden xl:table-cell text-xs italic text-muted truncate px-3 py-3 max-w-60" title={l.reason}>
                            {l.reason || '—'}
                          </TableCell>
                          <TableCell className="px-3 py-3 text-right whitespace-nowrap">
                            {l.status === 'approved' ? (
                              <Badge variant="success" className="text-xs py-0.5 px-2 font-medium">
                                Approved
                              </Badge>
                            ) : l.status === 'rejected' ? (
                              <Badge variant="danger" className="text-xs py-0.5 px-2 font-medium">
                                Rejected
                              </Badge>
                            ) : (
                              <Badge variant="warning" className="text-xs py-0.5 px-2 font-medium">
                                Pending
                              </Badge>
                            )}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: SALARY & PAYROLL REGISTER */}
      {activeTab === 'salaries' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
            <div>
              <h3 className="text-sm font-semibold text-text">
                {new Date(`${payrollMonth}-01T00:00:00`).toLocaleDateString('en-IN', {
                  month: 'long',
                  year: 'numeric',
                })}{' '}
                Monthly Payroll
              </h3>
              <p className="text-xs text-muted">Official salary disbursement register and printable GST payslips.</p>
            </div>
            <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
              <input
                type="month"
                value={payrollMonth}
                onChange={(e) => {
                  if (e.target.value) setPayrollMonth(e.target.value);
                }}
                aria-label="Select payroll month"
                className="h-9 sm:h-8 rounded-lg border border-border bg-surface px-2.5 text-base sm:text-xs font-medium text-text focus:outline-none focus:ring-2 focus:ring-accent/20"
              />
              <Badge variant="accent" className="whitespace-nowrap">Cycle: {payrollMonth}</Badge>
            </div>
          </div>

          {salariesLoading ? (
            <div className="py-16 text-center text-muted">Loading monthly payroll register...</div>
          ) : salaries.length === 0 ? (
            <div className="py-16 text-center border border-border rounded-2xl bg-surface text-muted text-xs">
              No salary entries for this cycle.
            </div>
          ) : (
            <>
              {/* Mobile Payroll Cards (< md) */}
              <div className="md:hidden space-y-3">
                {salaries.map((sal) => (
                  <Card key={sal.id} className="p-4 bg-surface border-border rounded-xl shadow-2xs space-y-3">
                    <div className="flex items-start justify-between gap-2 min-w-0">
                      <div className="min-w-0">
                        <div className="font-semibold text-sm text-text leading-tight truncate">
                          {sal.staff_profiles?.full_name}
                        </div>
                        <div className="text-[11px] text-muted leading-tight mt-0.5 truncate">
                          <span className="font-mono">{sal.staff_profiles?.employee_code}</span> • {sal.staff_profiles?.designation}
                        </div>
                      </div>
                      <div className="shrink-0">
                        {sal.payment_status === 'paid' ? (
                          <Badge variant="success" className="text-xs gap-1 py-0.5 px-2 font-medium">
                            <CheckCircle size={11} className="shrink-0" /> Paid
                          </Badge>
                        ) : (
                          <Badge variant="warning" className="text-xs gap-1 py-0.5 px-2 font-medium">
                            <Clock size={11} className="shrink-0" /> Unpaid
                          </Badge>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5 pt-2.5 border-t border-border text-xs">
                      <div>
                        <div className="text-[10px] uppercase tracking-wider text-muted font-medium">Basic Salary / Day</div>
                        <div className="font-medium text-text mt-0.5">{formatCurrency(sal.base_salary)}</div>
                        <div className="text-[11px] text-muted font-mono mt-0.5">
                          {formatCurrency(Math.round(Number(sal.base_salary || 0) / 30))}/day
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] uppercase tracking-wider text-muted font-medium">Net Payout</div>
                        <div className="font-semibold text-text mt-0.5">{formatCurrency(sal.net_salary)}</div>
                        <div className="text-[11px] text-muted mt-0.5">
                          +{formatCurrency(sal.allowances)} • -{formatCurrency(sal.deductions)}
                        </div>
                      </div>
                    </div>

                    <div className="pt-2.5 border-t border-border flex items-center gap-2">
                      {sal.payment_status !== 'paid' && (
                        <Button
                          variant="solid"
                          size="sm"
                          onClick={() => {
                            setSalaryToPay(sal);
                            setTransRef(`TXN-STAR-${Math.floor(1000 + Math.random() * 9000)}`);
                          }}
                          className="h-9 px-3 text-xs font-medium gap-1.5 flex-1 justify-center"
                        >
                          <CreditCard size={13} className="shrink-0" />
                          <span>Pay</span>
                        </Button>
                      )}
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setSelectedPayslip(sal)}
                        className="h-9 px-3 text-xs font-medium gap-1.5 flex-1 justify-center text-text hover:bg-bg"
                        title="Generate Official Payslip"
                      >
                        <Printer size={13} className="shrink-0 text-muted" />
                        <span>Payslip</span>
                      </Button>
                    </div>
                  </Card>
                ))}
              </div>

              {/* Desktop Payroll Table (md+) */}
              <div className="hidden md:block">
                <Table className="table-auto">
                  <TableHead>
                    <TableRow>
                      <TableHeaderCell className="px-3">Employee</TableHeaderCell>
                      <TableHeaderCell className="px-3">Role</TableHeaderCell>
                      <TableHeaderCell className="px-3">Basic Salary / Day</TableHeaderCell>
                      <TableHeaderCell className="px-3">Net Payout</TableHeaderCell>
                      <TableHeaderCell className="px-3">Status</TableHeaderCell>
                      <TableHeaderCell className="text-right px-3">Actions</TableHeaderCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {salaries.map((sal) => (
                      <TableRow key={sal.id}>
                        <TableCell className="px-3 py-3">
                          <div className="font-semibold text-xs text-text leading-tight truncate max-w-44 xl:max-w-none" title={sal.staff_profiles?.full_name}>
                            {sal.staff_profiles?.full_name}
                          </div>
                          <div className="text-[10px] text-muted font-mono leading-tight mt-0.5 truncate">
                            {sal.staff_profiles?.employee_code}
                          </div>
                        </TableCell>

                        <TableCell className="text-xs text-muted px-3 py-3 whitespace-nowrap">
                          {sal.staff_profiles?.designation}
                        </TableCell>

                        <TableCell className="px-3 py-3 whitespace-nowrap">
                          <div className="text-xs font-medium text-text leading-tight">{formatCurrency(sal.base_salary)}</div>
                          <div className="text-[10px] text-muted font-mono mt-0.5 leading-tight">{formatCurrency(Math.round(Number(sal.base_salary || 0) / 30))}/day</div>
                        </TableCell>

                        <TableCell className="px-3 py-3 whitespace-nowrap">
                          <div className="text-xs font-semibold text-text leading-tight">{formatCurrency(sal.net_salary)}</div>
                          <div className="text-[10px] text-muted leading-tight mt-0.5">
                            +{formatCurrency(sal.allowances)} • -{formatCurrency(sal.deductions)}
                          </div>
                        </TableCell>

                        <TableCell className="px-3 py-3 whitespace-nowrap">
                          {sal.payment_status === 'paid' ? (
                            <Badge variant="success" className="text-xs gap-1 shrink-0 py-0.5 px-2 font-medium">
                              <CheckCircle size={11} className="shrink-0" /> Paid
                            </Badge>
                          ) : (
                            <Badge variant="warning" className="text-xs gap-1 shrink-0 py-0.5 px-2 font-medium">
                              <Clock size={11} className="shrink-0" /> Unpaid
                            </Badge>
                          )}
                        </TableCell>

                        <TableCell className="text-right px-3 py-3 whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            {sal.payment_status !== 'paid' && (
                              <Button
                                variant="solid"
                                size="sm"
                                onClick={() => {
                                  setSalaryToPay(sal);
                                  setTransRef(`TXN-STAR-${Math.floor(1000 + Math.random() * 9000)}`);
                                }}
                                className="h-8 px-2.5 text-xs font-medium gap-1.5 shrink-0 whitespace-nowrap"
                                title="Disburse Salary"
                                aria-label={`Pay salary for ${sal.staff_profiles?.full_name}`}
                              >
                                <CreditCard size={13} className="shrink-0" />
                                <span className="hidden xl:inline">Pay</span>
                              </Button>
                            )}
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => setSelectedPayslip(sal)}
                              className="h-8 px-2.5 text-xs font-medium gap-1.5 shrink-0 whitespace-nowrap text-text hover:bg-bg"
                              title="Generate Official Payslip"
                              aria-label={`View payslip for ${sal.staff_profiles?.full_name}`}
                            >
                              <Printer size={13} className="shrink-0 text-muted" />
                              <span className="hidden xl:inline">Payslip</span>
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </>
          )}
        </div>
      )}

      {/* Staff Modal (Onboard / Edit) */}
      <StaffModal
        isOpen={isStaffModalOpen}
        onClose={() => setIsStaffModalOpen(false)}
        staffToEdit={staffToEdit}
      />

      {/* Staff Profile View Modal */}
      {staffToView && (
        <StaffProfileModal
          staff={staffToView}
          isOpen={Boolean(staffToView)}
          onClose={() => setStaffToView(null)}
          leaves={leaves}
          salaries={salaries}
          payrollMonth={payrollMonth}
          onEdit={(emp) => {
            setStaffToEdit(emp);
            setIsStaffModalOpen(true);
          }}
          onGrantLeave={(emp) => {
            setGrantStaffTarget(emp);
            setIsGrantLeaveOpen(true);
          }}
          onDelete={(emp) => setStaffToDelete(emp)}
          onViewPayslip={(sal) => setSelectedPayslip(sal)}
        />
      )}

      {/* Delete Staff Confirmation Modal */}
      {staffToDelete && (
        <DeleteStaffModal
          staff={staffToDelete}
          isOpen={Boolean(staffToDelete)}
          onClose={() => setStaffToDelete(null)}
        />
      )}

      {/* Payslip Modal */}
      {selectedPayslip && (
        <PayslipModal
          salaryRecord={selectedPayslip}
          isOpen={Boolean(selectedPayslip)}
          onClose={() => setSelectedPayslip(null)}
        />
      )}

      {/* Leave Decision Modal */}
      {selectedLeave && (
        <LeaveActionModal
          leave={selectedLeave}
          isOpen={Boolean(selectedLeave)}
          onClose={() => setSelectedLeave(null)}
        />
      )}

      {/* Owner Grant Leave Modal */}
      <GrantLeaveModal
        isOpen={isGrantLeaveOpen}
        onClose={() => {
          setIsGrantLeaveOpen(false);
          setGrantStaffTarget(null);
        }}
        staffList={staffList}
        defaultStaff={grantStaffTarget}
      />

      {/* Mark Salary Paid Modal */}
      {salaryToPay && (
        <Modal
          isOpen={Boolean(salaryToPay)}
          onClose={() => setSalaryToPay(null)}
          title={`Disburse Salary: ${salaryToPay.staff_profiles?.full_name}`}
          size="lg"
        >
          <form onSubmit={handleConfirmPayment} className="space-y-4 text-text min-w-0">
            <div className="p-3.5 rounded-lg border border-border bg-bg space-y-1 text-xs">
              <div className="flex justify-between">
                <span className="text-muted">Net Payable Amount:</span>
                <span className="text-base font-medium text-text">{formatCurrency(salaryToPay.net_salary)}</span>
              </div>
              <div className="flex justify-between text-muted">
                <span>Month Cycle:</span>
                <span>{salaryToPay.month_year}</span>
              </div>
            </div>

            <Select
              id="payment-mode"
              label="Disbursement Mode"
              value={payMethod}
              onChange={(e) => setPayMethod(e.target.value)}
              options={[
                { value: 'upi', label: 'UPI / Direct Instant Transfer' },
                { value: 'bank_transfer', label: 'NEFT / RTGS Bank Transfer' },
                { value: 'cash', label: 'Store Cash Drawer Register' },
                { value: 'cheque', label: 'Account Payee Cheque' },
              ]}
            />

            <Input
              id="trans-ref"
              label="Transaction / Voucher Reference"
              placeholder="e.g. UPI/20261015/STAR1234"
              value={transRef}
              onChange={(e) => setTransRef(e.target.value)}
              required
            />

            <div className="pt-2 border-t border-border space-y-2.5">
              <ResponsiveSlideCommit
                label={`Slide to disburse ${formatCurrency(salaryToPay.net_salary)}`}
                doneLabel="Salary Disbursed"
                errorLabel="Payout failed"
                height={48}
                radius={24}
                onConfirm={handleConfirmPayment}
                onDone={() => {
                  setTimeout(() => {
                    setSalaryToPay(null);
                    setTransRef('');
                  }, 700);
                }}
              />
              <Button
                type="button"
                variant="outline"
                onClick={() => setSalaryToPay(null)}
                className="w-full justify-center"
              >
                Cancel
              </Button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
