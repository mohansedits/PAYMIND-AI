import { useEffect, useMemo, useState } from 'react';
import {
  Bot,
  CalendarRange,
  CheckCircle2,
  Pencil,
  Plus,
  Search,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import type { AppSettings, Buyer, Invoice, Payment } from '../types/paymind';
import { api } from '../lib/api';
import { extractFieldErrors, formatErrorMessage } from '../lib/errors';
import { formatCurrency, formatDate } from '../lib/format';

export type InvoiceStatusFilter = 'all' | 'overdue' | 'pending' | 'partial' | 'paid';

interface InvoicesPageProps {
  invoices: Invoice[];
  buyers: Buyer[];
  settings: AppSettings;
  loading: boolean;
  initialStatusFilter?: InvoiceStatusFilter;
  onRefreshAll: () => Promise<void>;
  onToast: (msg: string) => void;
  onOpenAgentForInvoice: (invoice: Invoice) => void;
}

export function InvoicesPage({
  invoices,
  buyers,
  settings,
  loading,
  initialStatusFilter = 'all',
  onRefreshAll,
  onToast,
  onOpenAgentForInvoice,
}: InvoicesPageProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<InvoiceStatusFilter>(initialStatusFilter);
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [backendFilteredInvoices, setBackendFilteredInvoices] = useState<Invoice[] | null>(null);
  const [filteringRemote, setFilteringRemote] = useState(false);

  useEffect(() => {
    setStatusFilter(initialStatusFilter);
  }, [initialStatusFilter]);

  // Query backend /api/invoices when date range filters are active
  useEffect(() => {
    if (!fromDate && !toDate) {
      setBackendFilteredInvoices(null);
      return;
    }
    let cancelled = false;
    setFilteringRemote(true);
    api
      .getInvoices({
        fromDate: fromDate || undefined,
        toDate: toDate || undefined,
      })
      .then((rows) => {
        if (!cancelled) setBackendFilteredInvoices(rows);
      })
      .catch(() => {
        if (!cancelled) setBackendFilteredInvoices(null);
      })
      .finally(() => {
        if (!cancelled) setFilteringRemote(false);
      });
    return () => {
      cancelled = true;
    };
  }, [fromDate, toDate, invoices]);

  // Create / Edit Drawer state
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingInvoice, setEditingInvoice] = useState<Invoice | null>(null);
  const [buyerId, setBuyerId] = useState<string>('');
  const [invoiceNumber, setInvoiceNumber] = useState('');
  const [amount, setAmount] = useState('');
  const [issueDate, setIssueDate] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [description, setDescription] = useState('');
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [savingInvoice, setSavingInvoice] = useState(false);

  // Payment Drawer state
  const [paymentDrawerInvoice, setPaymentDrawerInvoice] = useState<Invoice | null>(null);
  const [invoicePayments, setInvoicePayments] = useState<Payment[]>([]);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState('UPI');
  const [payRef, setPayRef] = useState('');
  const [payDate, setPayDate] = useState('');
  const [payNotes, setPayNotes] = useState('');
  const [payError, setPayError] = useState<string | null>(null);
  const [savingPayment, setSavingPayment] = useState(false);

  // Mark Paid quick confirmation modal
  const [markPaidTarget, setMarkPaidTarget] = useState<Invoice | null>(null);
  const [markingPaid, setMarkingPaid] = useState(false);

  // Delete confirmation modal
  const [deleteTarget, setDeleteTarget] = useState<Invoice | null>(null);
  const [deletingInvoice, setDeletingInvoice] = useState(false);

  const sourceInvoices = backendFilteredInvoices ?? invoices;

  const filteredInvoices = useMemo(() => {
    const q = search.trim().toLowerCase();
    return sourceInvoices.filter((inv) => {
      const matchesStatus =
        statusFilter === 'all'
          ? true
          : statusFilter === 'overdue'
            ? inv.isOverdue && inv.status !== 'paid'
            : inv.status === statusFilter;
      const matchesSearch =
        !q ||
        inv.invoiceNumber.toLowerCase().includes(q) ||
        inv.buyerName.toLowerCase().includes(q) ||
        inv.description.toLowerCase().includes(q);
      return matchesStatus && matchesSearch;
    });
  }, [sourceInvoices, search, statusFilter]);

  const counts = useMemo(() => {
    return {
      all: sourceInvoices.length,
      overdue: sourceInvoices.filter((i) => i.isOverdue && i.status !== 'paid').length,
      pending: sourceInvoices.filter((i) => i.status === 'pending').length,
      partial: sourceInvoices.filter((i) => i.status === 'partial').length,
      paid: sourceInvoices.filter((i) => i.status === 'paid').length,
    };
  }, [sourceInvoices]);

  const openCreateDrawer = () => {
    const today = new Date().toISOString().slice(0, 10);
    const due = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
    const nextNum = `INV-2026-${String(425 + invoices.length).padStart(4, '0')}`;
    setEditingInvoice(null);
    setBuyerId(buyers[0] ? String(buyers[0].id) : '');
    setInvoiceNumber(nextNum);
    setAmount('');
    setIssueDate(today);
    setDueDate(due);
    setDescription('');
    setNotes('');
    setFormError(null);
    setFieldErrors({});
    setDrawerOpen(true);
  };

  const openEditDrawer = (inv: Invoice) => {
    setEditingInvoice(inv);
    setBuyerId(String(inv.buyerId));
    setInvoiceNumber(inv.invoiceNumber);
    setAmount(String(inv.amount));
    setIssueDate(inv.issueDate);
    setDueDate(inv.dueDate);
    setDescription(inv.description);
    setNotes(inv.notes);
    setFormError(null);
    setFieldErrors({});
    setDrawerOpen(true);
  };

  const handleSaveInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingInvoice) return;
    setFormError(null);
    setFieldErrors({});

    const numBuyerId = Number(buyerId);
    const numAmount = Number(amount);

    const localErrors: Record<string, string> = {};
    if (!Number.isInteger(numBuyerId) || numBuyerId <= 0) {
      localErrors.buyerId = 'Please select a valid buyer.';
    }
    if (!invoiceNumber.trim()) {
      localErrors.invoiceNumber = 'Invoice number is required.';
    }
    if (!Number.isFinite(numAmount) || numAmount <= 0) {
      localErrors.amount = 'Amount must be greater than zero.';
    }
    if (!issueDate) {
      localErrors.issueDate = 'Issue date is required.';
    }
    if (!dueDate) {
      localErrors.dueDate = 'Due date is required.';
    } else if (issueDate && dueDate < issueDate) {
      localErrors.dueDate = 'Due date cannot be before issue date.';
    }

    if (Object.keys(localErrors).length > 0) {
      setFieldErrors(localErrors);
      setFormError('Please fix the highlighted fields before saving.');
      return;
    }

    setSavingInvoice(true);
    try {
      const payload = {
        buyerId: numBuyerId,
        invoiceNumber: invoiceNumber.trim(),
        amount: numAmount,
        issueDate,
        dueDate,
        description: description.trim(),
        notes: notes.trim(),
      };

      if (editingInvoice) {
        await api.updateInvoice(editingInvoice.id, payload);
        onToast(`Invoice ${payload.invoiceNumber} updated in SQLite.`);
      } else {
        await api.createInvoice(payload);
        onToast(`Invoice ${payload.invoiceNumber} saved to SQLite ledger.`);
      }
      await onRefreshAll();
      setDrawerOpen(false);
    } catch (err) {
      setFormError(formatErrorMessage(err));
      setFieldErrors(extractFieldErrors(err));
    } finally {
      setSavingInvoice(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || deletingInvoice) return;
    setDeletingInvoice(true);
    try {
      await api.deleteInvoice(deleteTarget.id);
      await onRefreshAll();
      onToast(`Invoice ${deleteTarget.invoiceNumber} deleted.`);
      setDeleteTarget(null);
    } catch (err) {
      onToast(formatErrorMessage(err));
      setDeleteTarget(null);
    } finally {
      setDeletingInvoice(false);
    }
  };

  const handleConfirmMarkPaid = async () => {
    if (!markPaidTarget || markingPaid) return;
    setMarkingPaid(true);
    try {
      await api.recordPayment({
        invoiceId: markPaidTarget.id,
        amount: markPaidTarget.outstandingAmount,
        paymentMethod: 'Bank Transfer',
        reference: `FULL-${markPaidTarget.invoiceNumber}`,
        paymentDate: new Date().toISOString().slice(0, 10),
        notes: 'Marked paid in full from Invoice Ledger',
      });
      await onRefreshAll();
      onToast(`${markPaidTarget.invoiceNumber} marked Paid in Full.`);
      setMarkPaidTarget(null);
    } catch (err) {
      onToast(formatErrorMessage(err));
      setMarkPaidTarget(null);
    } finally {
      setMarkingPaid(false);
    }
  };

  const openPaymentDrawer = async (inv: Invoice) => {
    setPaymentDrawerInvoice(inv);
    setPayAmount(String(inv.outstandingAmount));
    setPayMethod('UPI');
    setPayRef('');
    setPayDate(new Date().toISOString().slice(0, 10));
    setPayNotes('');
    setPayError(null);
    setInvoicePayments([]);
    try {
      const detail = await api.getInvoiceDetails(inv.id);
      setInvoicePayments(detail.payments);
    } catch {
      setInvoicePayments([]);
    }
  };

  const handleSubmitPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!paymentDrawerInvoice || savingPayment) return;
    setPayError(null);

    const numAmt = Number(payAmount);
    if (!Number.isFinite(numAmt) || numAmt <= 0) {
      setPayError('Payment amount must be greater than zero.');
      return;
    }
    if (numAmt > paymentDrawerInvoice.outstandingAmount + 0.009) {
      setPayError(
        `Payment cannot exceed the outstanding balance of ${formatCurrency(
          paymentDrawerInvoice.outstandingAmount,
          settings.currency,
        )}.`,
      );
      return;
    }

    setSavingPayment(true);
    try {
      const res = await api.recordPayment({
        invoiceId: paymentDrawerInvoice.id,
        amount: numAmt,
        paymentMethod: payMethod,
        reference: payRef.trim(),
        paymentDate: payDate,
        notes: payNotes.trim(),
      });
      await onRefreshAll();
      setPaymentDrawerInvoice(null);
      onToast(
        res.invoice.status === 'paid'
          ? `${res.invoice.invoiceNumber} marked Paid in Full.`
          : `Partial payment recorded. Remaining: ${formatCurrency(
              res.invoice.outstandingAmount,
              settings.currency,
            )}`,
      );
    } catch (err) {
      setPayError(formatErrorMessage(err));
    } finally {
      setSavingPayment(false);
    }
  };

  const renderStatusBadge = (inv: Invoice) => {
    if (inv.status === 'paid') {
      return (
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-success-container text-on-success-container font-label text-label-sm">
          Paid
        </span>
      );
    }
    if (inv.status === 'partial') {
      return (
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-warning-container text-on-warning-container font-label text-label-sm">
          {inv.isOverdue ? `Partial · ${inv.daysOverdue}d Overdue` : 'Partial'}
        </span>
      );
    }
    if (inv.isOverdue) {
      return (
        <span
          className={`inline-flex items-center px-2.5 py-0.5 rounded-full font-label text-label-sm ${
            inv.daysOverdue >= 15
              ? 'bg-danger-container text-on-danger-container'
              : 'bg-warning-container text-on-warning-container'
          }`}
        >
          {inv.daysOverdue}d Overdue
        </span>
      );
    }
    return (
      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-primary-container text-on-primary-container font-label text-label-sm">
        Pending
      </span>
    );
  };

  return (
    <div className="flex flex-col gap-5">
      {/* Action & Filter Toolbar */}
      <section className="fintech-card rounded-xl p-4 flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-2 bg-surface-container-low border border-outline-variant rounded-lg px-3 py-2 w-64 focus-within:border-brand-indigo">
              <Search className="w-4 h-4 text-on-surface-variant shrink-0" aria-hidden="true" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter by ID or buyer..."
                aria-label="Filter invoices"
                className="bg-transparent border-none p-0 text-body-sm text-on-surface placeholder-on-surface-variant focus:outline-none focus:ring-0 w-full"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter by status">
              {(
                [
                  ['all', `All (${counts.all})`],
                  ['overdue', `Overdue (${counts.overdue})`],
                  ['pending', `Pending (${counts.pending})`],
                  ['partial', `Partial (${counts.partial})`],
                  ['paid', `Paid (${counts.paid})`],
                ] as Array<[InvoiceStatusFilter, string]>
              ).map(([key, label]) => {
                const active = statusFilter === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setStatusFilter(key)}
                    className={`px-3 py-2 rounded-lg font-label text-label-md transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-primary-container text-on-primary-container border border-brand-indigo/40'
                        : 'bg-surface-container-low border border-outline-variant text-on-surface-variant hover:text-on-surface'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>

          <button
            type="button"
            onClick={openCreateDrawer}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-primary text-on-primary hover:bg-brand-indigo transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span className="font-label text-label-lg">Create Invoice</span>
          </button>
        </div>

        {/* Date Range Filters */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-outline-variant/70">
          <div className="flex flex-wrap items-center gap-3 text-body-sm">
            <span className="inline-flex items-center gap-1.5 text-on-surface-variant font-label text-label-sm">
              <CalendarRange className="w-4 h-4" aria-hidden="true" />
              Due Date Range
            </span>
            <label className="flex items-center gap-1.5 text-on-surface-variant">
              <span>From</span>
              <input
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                aria-label="Filter from due date"
                className="rounded-md bg-surface-container-low border border-outline-variant text-on-surface text-body-sm px-2.5 py-1 focus:border-brand-indigo focus:outline-none"
              />
            </label>
            <label className="flex items-center gap-1.5 text-on-surface-variant">
              <span>To</span>
              <input
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                aria-label="Filter to due date"
                className="rounded-md bg-surface-container-low border border-outline-variant text-on-surface text-body-sm px-2.5 py-1 focus:border-brand-indigo focus:outline-none"
              />
            </label>
            {(fromDate || toDate || statusFilter !== 'all' || search) && (
              <button
                type="button"
                onClick={() => {
                  setFromDate('');
                  setToDate('');
                  setStatusFilter('all');
                  setSearch('');
                }}
                className="text-label-sm text-on-cyan-container hover:underline"
              >
                Reset filters
              </button>
            )}
          </div>
          <span className="font-mono text-mono-sm text-on-surface-variant tabular-nums">
            {filteringRemote ? 'Filtering...' : `${filteredInvoices.length} shown`}
          </span>
        </div>
      </section>

      {/* Invoices Table */}
      <section className="fintech-card w-full overflow-x-auto rounded-xl">
        {loading && invoices.length === 0 ? (
          <div className="p-6 flex flex-col gap-3">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-12 rounded-lg bg-surface-container-low animate-pulse" />
            ))}
          </div>
        ) : filteredInvoices.length === 0 ? (
          <div className="p-10 text-center flex flex-col items-center gap-2">
            <p className="font-title text-title-md text-on-surface">No matching invoices</p>
            <p className="font-body text-body-sm text-on-surface-variant">
              Adjust your search, status filter, or due date range, or create a new invoice.
            </p>
          </div>
        ) : (
          <table className="w-full text-left border-collapse">
            <thead className="bg-surface-container-low border-b border-outline-variant">
              <tr>
                <th scope="col" className="px-4 py-3 text-on-surface-variant font-label text-label-md">
                  Invoice ID
                </th>
                <th scope="col" className="px-4 py-3 text-on-surface-variant font-label text-label-md">
                  Buyer
                </th>
                <th scope="col" className="px-4 py-3 text-on-surface-variant font-label text-label-md text-right">
                  Total Amount
                </th>
                <th scope="col" className="px-4 py-3 text-on-surface-variant font-label text-label-md">
                  Due Date
                </th>
                <th scope="col" className="px-4 py-3 text-on-surface-variant font-label text-label-md">
                  Payment Progress
                </th>
                <th scope="col" className="px-4 py-3 text-on-surface-variant font-label text-label-md">
                  Status
                </th>
                <th scope="col" className="px-4 py-3 text-on-surface-variant font-label text-label-md text-right">
                  Outstanding
                </th>
                <th scope="col" className="px-4 py-3 text-on-surface-variant font-label text-label-md text-right">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant">
              {filteredInvoices.map((inv) => {
                const paidPct = inv.amount > 0 ? Math.min(100, Math.round((inv.paidAmount / inv.amount) * 100)) : 0;
                return (
                  <tr key={inv.id} className="hover:bg-surface-container-high/70 transition-colors">
                    <td className="px-4 py-3.5 font-mono text-mono-md text-on-surface tabular-nums whitespace-nowrap">
                      {inv.invoiceNumber}
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="font-body text-body-md text-on-surface">{inv.buyerName}</div>
                      {inv.description && (
                        <div className="text-body-sm text-on-surface-variant truncate max-w-[210px]">
                          {inv.description}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono text-mono-md text-on-surface tabular-nums whitespace-nowrap">
                      {formatCurrency(inv.amount, settings.currency)}
                    </td>
                    <td className="px-4 py-3.5 text-on-surface-variant font-body text-body-sm tabular-nums whitespace-nowrap">
                      <div>{formatDate(inv.dueDate)}</div>
                      <div className="text-[11px] opacity-75">Issued {formatDate(inv.issueDate)}</div>
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      <div className="flex flex-col gap-1 min-w-[110px]">
                        <div className="flex items-center justify-between font-mono text-mono-sm text-on-surface-variant tabular-nums">
                          <span>{paidPct}%</span>
                          <span>{formatCurrency(inv.paidAmount, settings.currency)}</span>
                        </div>
                        <div className="w-full h-1.5 rounded-full bg-surface-container-highest overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              inv.status === 'paid' ? 'bg-success' : 'bg-brand-cyan'
                            }`}
                            style={{ width: `${paidPct}%` }}
                          />
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap">{renderStatusBadge(inv)}</td>
                    <td
                      className={`px-4 py-3.5 text-right font-mono text-mono-md tabular-nums whitespace-nowrap ${
                        inv.isOverdue && inv.status !== 'paid'
                          ? 'text-on-danger-container'
                          : inv.status === 'paid'
                            ? 'text-on-surface-variant'
                            : 'text-on-surface'
                      }`}
                    >
                      {formatCurrency(inv.outstandingAmount, settings.currency)}
                    </td>
                    <td className="px-4 py-3.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        {inv.status !== 'paid' && (
                          <>
                            <button
                              type="button"
                              onClick={() => setMarkPaidTarget(inv)}
                              title="Mark paid in full"
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-success-container text-on-success-container hover:opacity-90 font-label text-label-sm"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Mark Paid</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => openPaymentDrawer(inv)}
                              title="Record partial or full payment"
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-surface-container-high border border-outline-variant text-on-surface hover:bg-surface-container-highest font-label text-label-sm"
                            >
                              <Wallet className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Pay</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => onOpenAgentForInvoice(inv)}
                              title="Run AI Collections Agent for this invoice"
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-primary-container text-on-primary-container hover:opacity-90 font-label text-label-sm"
                            >
                              <Bot className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>AI Agent</span>
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => openEditDrawer(inv)}
                          aria-label={`Edit ${inv.invoiceNumber}`}
                          className="p-1.5 rounded-md text-on-surface-variant hover:text-on-surface hover:bg-surface-container-highest"
                        >
                          <Pencil className="w-4 h-4" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(inv)}
                          aria-label={`Delete ${inv.invoiceNumber}`}
                          className="p-1.5 rounded-md text-on-surface-variant hover:text-on-danger-container hover:bg-danger-container/50"
                        >
                          <Trash2 className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </section>

      {/* Create / Edit Invoice Slide-Over Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div
            className="fixed inset-0 bg-surface/80 backdrop-blur-sm"
            onClick={() => setDrawerOpen(false)}
          />
          <form
            onSubmit={handleSaveInvoice}
            noValidate
            className="relative z-10 w-full max-w-md bg-surface-container text-on-surface border-l border-outline-variant min-h-screen flex flex-col justify-between overflow-y-auto"
          >
            <div>
              <header className="flex items-center justify-between px-6 py-4 border-b border-outline-variant">
                <div>
                  <h2 className="font-title text-title-md text-on-surface">
                    {editingInvoice ? `Edit ${editingInvoice.invoiceNumber}` : 'Create Invoice'}
                  </h2>
                  <p className="text-body-sm text-on-surface-variant">
                    Record receivable in SQLite ledger
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  aria-label="Close drawer"
                  className="inline-flex items-center justify-center w-8 h-8 rounded-md text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high"
                >
                  <X className="w-5 h-5" aria-hidden="true" />
                </button>
              </header>

              <div className="p-6 flex flex-col gap-4">
                {formError && (
                  <div role="alert" className="p-3 rounded-lg bg-danger-container text-on-danger-container text-body-sm">
                    {formError}
                  </div>
                )}

                <div>
                  <label htmlFor="inv-buyer" className="block font-label text-label-md text-on-surface mb-1.5">
                    Buyer
                  </label>
                  <select
                    id="inv-buyer"
                    value={buyerId}
                    onChange={(e) => setBuyerId(e.target.value)}
                    className="w-full rounded-lg bg-surface-container-low border border-outline-variant text-on-surface text-body-md px-3 py-2 focus:border-brand-indigo focus:outline-none"
                  >
                    <option value="">Select a buyer...</option>
                    {buyers.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                  {fieldErrors.buyerId && (
                    <p className="text-body-sm text-on-danger-container mt-1">{fieldErrors.buyerId}</p>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="inv-number" className="block font-label text-label-md text-on-surface mb-1.5">
                      Invoice Number
                    </label>
                    <input
                      id="inv-number"
                      type="text"
                      value={invoiceNumber}
                      onChange={(e) => setInvoiceNumber(e.target.value)}
                      placeholder="PM-TEST-001"
                      className="w-full rounded-lg bg-surface-container-low border border-outline-variant text-on-surface font-mono text-mono-md px-3 py-2 focus:border-brand-indigo focus:outline-none"
                    />
                    {fieldErrors.invoiceNumber && (
                      <p className="text-body-sm text-on-danger-container mt-1">
                        {fieldErrors.invoiceNumber}
                      </p>
                    )}
                  </div>
                  <div>
                    <label htmlFor="inv-amount" className="block font-label text-label-md text-on-surface mb-1.5">
                      Amount ({settings.currency})
                    </label>
                    <input
                      id="inv-amount"
                      type="number"
                      step="0.01"
                      min="1"
                      value={amount}
                      onChange={(e) => setAmount(e.target.value)}
                      placeholder="25000.00"
                      className="w-full rounded-lg bg-surface-container-low border border-outline-variant text-on-surface font-mono text-mono-md px-3 py-2 focus:border-brand-indigo focus:outline-none"
                    />
                    {fieldErrors.amount && (
                      <p className="text-body-sm text-on-danger-container mt-1">{fieldErrors.amount}</p>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="inv-issue" className="block font-label text-label-md text-on-surface mb-1.5">
                      Issue Date
                    </label>
                    <input
                      id="inv-issue"
                      type="date"
                      value={issueDate}
                      onChange={(e) => setIssueDate(e.target.value)}
                      className="w-full rounded-lg bg-surface-container-low border border-outline-variant text-on-surface text-body-md px-3 py-2 focus:border-brand-indigo focus:outline-none"
                    />
                    {fieldErrors.issueDate && (
                      <p className="text-body-sm text-on-danger-container mt-1">{fieldErrors.issueDate}</p>
                    )}
                  </div>
                  <div>
                    <label htmlFor="inv-due" className="block font-label text-label-md text-on-surface mb-1.5">
                      Due Date
                    </label>
                    <input
                      id="inv-due"
                      type="date"
                      value={dueDate}
                      onChange={(e) => setDueDate(e.target.value)}
                      className="w-full rounded-lg bg-surface-container-low border border-outline-variant text-on-surface text-body-md px-3 py-2 focus:border-brand-indigo focus:outline-none"
                    />
                    {fieldErrors.dueDate && (
                      <p className="text-body-sm text-on-danger-container mt-1">{fieldErrors.dueDate}</p>
                    )}
                  </div>
                </div>

                <div>
                  <label htmlFor="inv-desc" className="block font-label text-label-md text-on-surface mb-1.5">
                    Description
                  </label>
                  <textarea
                    id="inv-desc"
                    rows={2}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Q4 industrial hardware batch & freight..."
                    className="w-full rounded-lg bg-surface-container-low border border-outline-variant text-on-surface text-body-md px-3 py-2 focus:border-brand-indigo focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="inv-notes" className="block font-label text-label-md text-on-surface mb-1.5">
                    Notes
                  </label>
                  <textarea
                    id="inv-notes"
                    rows={2}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Internal collection notes or PO reference..."
                    className="w-full rounded-lg bg-surface-container-low border border-outline-variant text-on-surface text-body-md px-3 py-2 focus:border-brand-indigo focus:outline-none"
                  />
                </div>
              </div>
            </div>

            <footer className="px-6 py-4 border-t border-outline-variant flex items-center justify-end gap-2 bg-surface-container-low">
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="px-4 py-2 rounded-lg bg-surface-container-high border border-outline-variant text-on-surface font-label text-label-md hover:bg-surface-container-highest"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingInvoice}
                className="px-4 py-2 rounded-lg bg-primary text-on-primary hover:bg-brand-indigo font-label text-label-md disabled:opacity-60"
              >
                {savingInvoice ? 'Saving...' : editingInvoice ? 'Update Invoice' : 'Save Invoice'}
              </button>
            </footer>
          </form>
        </div>
      )}

      {/* Record Payment Slide-Over Drawer */}
      {paymentDrawerInvoice && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div
            className="fixed inset-0 bg-surface/80 backdrop-blur-sm"
            onClick={() => setPaymentDrawerInvoice(null)}
          />
          <form
            onSubmit={handleSubmitPayment}
            noValidate
            className="relative z-10 w-full max-w-md bg-surface-container text-on-surface border-l border-outline-variant min-h-screen flex flex-col justify-between overflow-y-auto"
          >
            <div>
              <header className="flex items-center justify-between px-6 py-4 border-b border-outline-variant">
                <div>
                  <h2 className="font-title text-title-md text-on-surface">
                    Record Payment — {paymentDrawerInvoice.invoiceNumber}
                  </h2>
                  <p className="text-body-sm text-on-surface-variant">
                    {paymentDrawerInvoice.buyerName} · Outstanding:{' '}
                    <span className="font-mono text-on-surface tabular-nums">
                      {formatCurrency(paymentDrawerInvoice.outstandingAmount, settings.currency)}
                    </span>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setPaymentDrawerInvoice(null)}
                  aria-label="Close drawer"
                  className="inline-flex items-center justify-center w-8 h-8 rounded-md text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high"
                >
                  <X className="w-5 h-5" aria-hidden="true" />
                </button>
              </header>

              <div className="p-6 flex flex-col gap-4">
                {payError && (
                  <div role="alert" className="p-3 rounded-lg bg-danger-container text-on-danger-container text-body-sm">
                    {payError}
                  </div>
                )}

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label htmlFor="pay-amount" className="font-label text-label-md text-on-surface">
                      Payment Amount ({settings.currency})
                    </label>
                    <button
                      type="button"
                      onClick={() => setPayAmount(String(paymentDrawerInvoice.outstandingAmount))}
                      className="text-label-sm text-on-primary-container hover:underline"
                    >
                      Pay Full Balance
                    </button>
                  </div>
                  <input
                    id="pay-amount"
                    type="number"
                    step="0.01"
                    min="0.01"
                    value={payAmount}
                    onChange={(e) => setPayAmount(e.target.value)}
                    className="w-full rounded-lg bg-surface-container-low border border-outline-variant text-on-surface font-mono text-mono-md px-3 py-2 focus:border-brand-indigo focus:outline-none"
                  />
                  <p className="text-body-sm text-on-surface-variant mt-1">
                    Enter a partial amount or the full remaining balance.
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="pay-method" className="block font-label text-label-md text-on-surface mb-1.5">
                      Method
                    </label>
                    <select
                      id="pay-method"
                      value={payMethod}
                      onChange={(e) => setPayMethod(e.target.value)}
                      className="w-full rounded-lg bg-surface-container-low border border-outline-variant text-on-surface text-body-md px-3 py-2 focus:border-brand-indigo focus:outline-none"
                    >
                      <option value="UPI">UPI</option>
                      <option value="NEFT/RTGS">NEFT / RTGS</option>
                      <option value="ACH">ACH</option>
                      <option value="Wire">Wire Transfer</option>
                      <option value="Check">Check</option>
                      <option value="Card">Card</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="pay-date" className="block font-label text-label-md text-on-surface mb-1.5">
                      Payment Date
                    </label>
                    <input
                      id="pay-date"
                      type="date"
                      value={payDate}
                      onChange={(e) => setPayDate(e.target.value)}
                      className="w-full rounded-lg bg-surface-container-low border border-outline-variant text-on-surface text-body-md px-3 py-2 focus:border-brand-indigo focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="pay-ref" className="block font-label text-label-md text-on-surface mb-1.5">
                    Transaction Reference
                  </label>
                  <input
                    id="pay-ref"
                    type="text"
                    value={payRef}
                    onChange={(e) => setPayRef(e.target.value)}
                    placeholder="e.g. UTR / ACH-8841"
                    className="w-full rounded-lg bg-surface-container-low border border-outline-variant text-on-surface font-mono text-mono-md px-3 py-2 focus:border-brand-indigo focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="pay-notes" className="block font-label text-label-md text-on-surface mb-1.5">
                    Notes
                  </label>
                  <textarea
                    id="pay-notes"
                    rows={2}
                    value={payNotes}
                    onChange={(e) => setPayNotes(e.target.value)}
                    placeholder="Partial remittance note..."
                    className="w-full rounded-lg bg-surface-container-low border border-outline-variant text-on-surface text-body-md px-3 py-2 focus:border-brand-indigo focus:outline-none"
                  />
                </div>

                {invoicePayments.length > 0 && (
                  <div className="pt-2 border-t border-outline-variant">
                    <h3 className="font-label text-label-md text-on-surface mb-2">
                      Previous Payments ({invoicePayments.length})
                    </h3>
                    <div className="flex flex-col gap-2">
                      {invoicePayments.map((p) => (
                        <div
                          key={p.id}
                          className="p-2.5 rounded-lg bg-surface-container-low border border-outline-variant flex items-center justify-between text-body-sm"
                        >
                          <div>
                            <span className="font-mono text-on-surface tabular-nums">
                              {formatCurrency(p.amount, settings.currency)}
                            </span>
                            <span className="text-on-surface-variant ml-2">via {p.paymentMethod}</span>
                          </div>
                          <span className="font-mono text-mono-sm text-on-surface-variant tabular-nums">
                            {formatDate(p.paymentDate)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>

            <footer className="px-6 py-4 border-t border-outline-variant flex items-center justify-end gap-2 bg-surface-container-low">
              <button
                type="button"
                onClick={() => setPaymentDrawerInvoice(null)}
                className="px-4 py-2 rounded-lg bg-surface-container-high border border-outline-variant text-on-surface font-label text-label-md hover:bg-surface-container-highest"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingPayment}
                className="px-4 py-2 rounded-lg bg-primary text-on-primary hover:bg-brand-indigo font-label text-label-md disabled:opacity-60"
              >
                {savingPayment ? 'Recording...' : 'Record Payment'}
              </button>
            </footer>
          </form>
        </div>
      )}

      {/* Mark Paid Confirmation Modal */}
      {markPaidTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-surface/80 backdrop-blur-sm"
            onClick={() => !markingPaid && setMarkPaidTarget(null)}
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="mark-paid-title"
            className="relative z-10 bg-surface-container text-on-surface border border-outline-variant rounded-xl p-6 max-w-md w-full shadow-2xl"
          >
            <h2 id="mark-paid-title" className="font-headline text-headline-md text-on-surface">
              Mark Invoice Paid in Full
            </h2>
            <p className="font-body text-body-md text-on-surface-variant mt-2">
              Record full settlement of{' '}
              <strong className="font-mono text-on-surface tabular-nums">
                {formatCurrency(markPaidTarget.outstandingAmount, settings.currency)}
              </strong>{' '}
              for <strong className="text-on-surface">{markPaidTarget.invoiceNumber}</strong> (
              {markPaidTarget.buyerName})?
            </p>
            <div className="flex items-center justify-end gap-2 mt-6">
              <button
                type="button"
                onClick={() => setMarkPaidTarget(null)}
                disabled={markingPaid}
                className="px-4 py-2 rounded-lg bg-surface-container-high border border-outline-variant text-on-surface font-label text-label-md"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmMarkPaid}
                disabled={markingPaid}
                className="px-4 py-2 rounded-lg bg-success text-on-primary hover:opacity-90 font-label text-label-md disabled:opacity-60"
              >
                {markingPaid ? 'Settling...' : 'Confirm Full Payment'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Invoice Confirmation Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-surface/80 backdrop-blur-sm"
            onClick={() => !deletingInvoice && setDeleteTarget(null)}
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-inv-title"
            className="relative z-10 bg-surface-container text-on-surface border border-outline-variant rounded-xl p-6 max-w-md w-full shadow-2xl"
          >
            <h2 id="delete-inv-title" className="font-headline text-headline-md text-on-surface">
              Delete Invoice
            </h2>
            <p className="font-body text-body-md text-on-surface-variant mt-2">
              Are you sure you want to permanently remove{' '}
              <strong className="font-mono text-on-surface">{deleteTarget.invoiceNumber}</strong> for{' '}
              <strong className="text-on-surface">{deleteTarget.buyerName}</strong>? Associated payment records for this invoice will also be deleted.
            </p>
            <div className="flex items-center justify-end gap-2 mt-6">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                disabled={deletingInvoice}
                className="px-4 py-2 rounded-lg bg-surface-container-high border border-outline-variant text-on-surface font-label text-label-md"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                disabled={deletingInvoice}
                className="px-4 py-2 rounded-lg bg-danger text-on-primary hover:opacity-90 font-label text-label-md disabled:opacity-60"
              >
                {deletingInvoice ? 'Deleting...' : 'Confirm Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
