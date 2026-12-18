import { useEffect, useMemo, useState } from 'react';
import {
  Bot,
  Brain,
  LayoutGrid,
  Mail,
  MapPin,
  Pencil,
  Phone,
  Plus,
  Search,
  Sparkles,
  Table2,
  Trash2,
  X,
} from 'lucide-react';
import type { AppSettings, Buyer, Invoice, MemoryItem, Payment } from '../types/paymind';
import { api } from '../lib/api';
import { extractFieldErrors, formatErrorMessage } from '../lib/errors';
import { formatCurrency, formatDate } from '../lib/format';

interface BuyersPageProps {
  buyers: Buyer[];
  invoices: Invoice[];
  settings: AppSettings;
  loading: boolean;
  initialBuyerId?: number | null;
  onClearInitialBuyer?: () => void;
  onRefreshAll: () => Promise<void>;
  onToast: (msg: string) => void;
  onOpenAgentForBuyer: (buyerId: number) => void;
  onOpenMemoryForBuyer: (buyerId: number) => void;
}

type BuyerFilter = 'all' | 'overdue' | 'reliable' | 'attention';
type ViewMode = 'table' | 'grid';

export function BuyersPage({
  buyers,
  invoices,
  settings,
  loading,
  initialBuyerId,
  onClearInitialBuyer,
  onRefreshAll,
  onToast,
  onOpenAgentForBuyer,
  onOpenMemoryForBuyer,
}: BuyersPageProps) {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<BuyerFilter>('all');
  const [viewMode, setViewMode] = useState<ViewMode>('table');

  // Add / Edit drawer
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingBuyer, setEditingBuyer] = useState<Buyer | null>(null);
  const [name, setName] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [savingBuyer, setSavingBuyer] = useState(false);

  // Delete confirmation modal
  const [deleteTarget, setDeleteTarget] = useState<Buyer | null>(null);
  const [deletingBuyer, setDeletingBuyer] = useState(false);

  // Details drawer
  const [selectedBuyerId, setSelectedBuyerId] = useState<number | null>(initialBuyerId ?? null);
  const [detailPayments, setDetailPayments] = useState<Payment[]>([]);
  const [detailInvoices, setDetailInvoices] = useState<Invoice[]>([]);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [buyerMemories, setBuyerMemories] = useState<MemoryItem[]>([]);
  const [buyerReflection, setBuyerReflection] = useState<string | null>(null);
  const [memoryStatusMsg, setMemoryStatusMsg] = useState<string | null>(null);
  const [loadingMemories, setLoadingMemories] = useState(false);

  useEffect(() => {
    if (initialBuyerId) {
      setSelectedBuyerId(initialBuyerId);
    }
  }, [initialBuyerId]);

  const activeBuyerId = selectedBuyerId ?? initialBuyerId ?? null;

  const selectedBuyer = useMemo(
    () => buyers.find((b) => b.id === activeBuyerId) || null,
    [buyers, activeBuyerId],
  );

  useEffect(() => {
    if (!activeBuyerId) {
      setDetailPayments([]);
      setDetailInvoices([]);
      return;
    }
    let cancelled = false;
    setLoadingDetail(true);
    api
      .getBuyerDetails(activeBuyerId)
      .then((res) => {
        if (!cancelled) {
          setDetailInvoices(res.invoices);
          setDetailPayments(res.payments);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setDetailInvoices(invoices.filter((i) => i.buyerId === activeBuyerId));
          setDetailPayments([]);
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingDetail(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeBuyerId, invoices]);

  const filteredBuyers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return buyers.filter((b) => {
      const matchesFilter =
        filter === 'all'
          ? true
          : filter === 'overdue'
            ? b.overdueCount > 0
            : filter === 'reliable'
              ? b.reliabilityScore >= 85
              : b.reliabilityScore < 75 || b.overdueCount > 0;

      const matchesSearch =
        !q ||
        b.name.toLowerCase().includes(q) ||
        b.companyName.toLowerCase().includes(q) ||
        b.email.toLowerCase().includes(q) ||
        b.phone.toLowerCase().includes(q);

      return matchesFilter && matchesSearch;
    });
  }, [buyers, search, filter]);

  const openCreateDrawer = () => {
    setEditingBuyer(null);
    setName('');
    setCompanyName('');
    setEmail('');
    setPhone('');
    setAddress('');
    setNotes('');
    setFormError(null);
    setFieldErrors({});
    setDrawerOpen(true);
  };

  const openEditDrawer = (buyer: Buyer) => {
    setEditingBuyer(buyer);
    setName(buyer.name);
    setCompanyName(buyer.companyName);
    setEmail(buyer.email);
    setPhone(buyer.phone);
    setAddress(buyer.address);
    setNotes(buyer.notes);
    setFormError(null);
    setFieldErrors({});
    setDrawerOpen(true);
  };

  const handleSaveBuyer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingBuyer) return;
    setFormError(null);
    setFieldErrors({});

    const localErrors: Record<string, string> = {};
    if (!name.trim()) {
      localErrors.name = 'Buyer name is required.';
    }
    if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      localErrors.email = 'Please enter a valid business email address.';
    }
    if (phone.trim() && !/^[+\d\s().-]{7,24}$/.test(phone.trim())) {
      localErrors.phone = 'Phone number format is invalid.';
    }

    if (Object.keys(localErrors).length > 0) {
      setFieldErrors(localErrors);
      setFormError('Please fix the highlighted buyer fields.');
      return;
    }

    setSavingBuyer(true);
    try {
      const payload = {
        name: name.trim(),
        companyName: (companyName || name).trim(),
        email: email.trim(),
        phone: phone.trim(),
        address: address.trim(),
        notes: notes.trim(),
      };

      if (editingBuyer) {
        await api.updateBuyer(editingBuyer.id, payload);
        onToast(`Updated buyer profile for ${payload.name}.`);
      } else {
        await api.createBuyer(payload);
        onToast(`Buyer ${payload.name} saved to SQLite.`);
      }
      await onRefreshAll();
      setDrawerOpen(false);
    } catch (err) {
      setFormError(formatErrorMessage(err));
      setFieldErrors(extractFieldErrors(err));
    } finally {
      setSavingBuyer(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || deletingBuyer) return;
    setDeletingBuyer(true);
    try {
      await api.deleteBuyer(deleteTarget.id);
      if (selectedBuyer?.id === deleteTarget.id) {
        setSelectedBuyerId(null);
        onClearInitialBuyer?.();
      }
      await onRefreshAll();
      onToast(`Deleted buyer ${deleteTarget.name}.`);
      setDeleteTarget(null);
    } catch (err) {
      onToast(formatErrorMessage(err));
      setDeleteTarget(null);
    } finally {
      setDeletingBuyer(false);
    }
  };

  const handleLoadBuyerMemories = async (buyer: Buyer, mode: 'recall' | 'reflect') => {
    setLoadingMemories(true);
    setMemoryStatusMsg(null);
    if (mode === 'recall') {
      setBuyerMemories([]);
    } else {
      setBuyerReflection(null);
    }
    try {
      if (mode === 'recall') {
        const res = await api.recallMemory({
          buyerId: buyer.id,
          query: 'payment promises, overdue reasons, and communication preferences',
        });
        setBuyerMemories(res.items);
        if (res.items.length === 0) {
          setMemoryStatusMsg('No Hindsight memories stored for this buyer yet.');
        }
      } else {
        const res = await api.reflectMemory({
          buyerId: buyer.id,
          query: 'Summarize payment reliability, broken commitments, and best follow-up timing.',
        });
        setBuyerReflection(res.reflectionText || 'No reflection generated.');
        if (res.items.length > 0) setBuyerMemories(res.items);
      }
    } catch (err) {
      setMemoryStatusMsg(formatErrorMessage(err));
    } finally {
      setLoadingMemories(false);
    }
  };

  const openDetails = (buyer: Buyer) => {
    setSelectedBuyerId(buyer.id);
    setBuyerMemories([]);
    setBuyerReflection(null);
    setMemoryStatusMsg(null);
  };

  const closeDetails = () => {
    setSelectedBuyerId(null);
    onClearInitialBuyer?.();
  };

  const reliabilityBadge = (score: number) => {
    if (score >= 85) {
      return { cls: 'bg-success-container text-on-success-container', bar: 'bg-success' };
    }
    if (score >= 70) {
      return { cls: 'bg-warning-container text-on-warning-container', bar: 'bg-warning' };
    }
    return { cls: 'bg-danger-container text-on-danger-container', bar: 'bg-danger' };
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Toolbar */}
      <section className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-2 bg-surface-container border border-outline-variant rounded-lg px-3 py-2 w-72 focus-within:border-brand-indigo">
            <Search className="w-4 h-4 text-on-surface-variant shrink-0" aria-hidden="true" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search buyers by name, email, phone..."
              aria-label="Search buyers"
              className="bg-transparent border-none p-0 text-body-sm text-on-surface placeholder-on-surface-variant focus:outline-none focus:ring-0 w-full"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter buyers">
            {(
              [
                ['all', `All (${buyers.length})`],
                ['overdue', `Overdue (${buyers.filter((b) => b.overdueCount > 0).length})`],
                ['reliable', `Reliable 85%+`],
                ['attention', `Needs Attention`],
              ] as Array<[BuyerFilter, string]>
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setFilter(key)}
                className={`px-3 py-2 rounded-lg font-label text-label-md transition-colors whitespace-nowrap ${
                  filter === key
                    ? 'bg-primary-container text-on-primary-container border border-brand-indigo/40'
                    : 'bg-surface-container border border-outline-variant text-on-surface-variant hover:text-on-surface'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <div className="inline-flex rounded-lg bg-surface-container border border-outline-variant p-1">
            <button
              type="button"
              onClick={() => setViewMode('table')}
              aria-label="Table view"
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md font-label text-label-sm transition-colors ${
                viewMode === 'table'
                  ? 'bg-primary-container text-on-primary-container'
                  : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              <Table2 className="w-4 h-4" aria-hidden="true" />
              <span>Table</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              aria-label="Card view"
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md font-label text-label-sm transition-colors ${
                viewMode === 'grid'
                  ? 'bg-primary-container text-on-primary-container'
                  : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              <LayoutGrid className="w-4 h-4" aria-hidden="true" />
              <span>Cards</span>
            </button>
          </div>

          <button
            type="button"
            onClick={openCreateDrawer}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-primary text-on-primary hover:bg-brand-indigo transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span className="font-label text-label-lg">Add Buyer</span>
          </button>
        </div>
      </section>

      {/* Buyers List: Loading / Empty / Table or Grid */}
      {loading && buyers.length === 0 ? (
        <div className="fintech-card rounded-xl p-6 flex flex-col gap-3">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-14 rounded-lg bg-surface-container-low animate-pulse" />
          ))}
        </div>
      ) : filteredBuyers.length === 0 ? (
        <div className="fintech-card rounded-xl p-10 text-center flex flex-col items-center gap-2">
          <p className="font-title text-title-md text-on-surface">No matching buyers</p>
          <p className="font-body text-body-sm text-on-surface-variant">
            Adjust your search or filter, or add a new buyer profile.
          </p>
        </div>
      ) : viewMode === 'table' ? (
        <section className="fintech-card rounded-xl w-full overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="bg-surface-container-low border-b border-outline-variant">
              <tr>
                <th scope="col" className="px-4 py-3 text-on-surface-variant font-label text-label-md">
                  Buyer / Contact
                </th>
                <th scope="col" className="px-4 py-3 text-on-surface-variant font-label text-label-md text-right">
                  Outstanding
                </th>
                <th scope="col" className="px-4 py-3 text-on-surface-variant font-label text-label-md text-right">
                  Total Paid
                </th>
                <th scope="col" className="px-4 py-3 text-on-surface-variant font-label text-label-md">
                  Invoices
                </th>
                <th scope="col" className="px-4 py-3 text-on-surface-variant font-label text-label-md">
                  Reliability
                </th>
                <th scope="col" className="px-4 py-3 text-on-surface-variant font-label text-label-md">
                  Last Paid
                </th>
                <th scope="col" className="px-4 py-3 text-on-surface-variant font-label text-label-md text-right">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant">
              {filteredBuyers.map((buyer) => {
                const badge = reliabilityBadge(buyer.reliabilityScore);
                return (
                  <tr
                    key={buyer.id}
                    className="hover:bg-surface-container-high/70 transition-colors"
                  >
                    <td className="px-4 py-3.5">
                      <button
                        type="button"
                        onClick={() => openDetails(buyer)}
                        className="text-left group"
                      >
                        <div className="font-title text-body-md font-semibold text-on-surface group-hover:text-brand-cyan transition-colors">
                          {buyer.name}
                        </div>
                        <div className="text-body-sm text-on-surface-variant font-mono">
                          {buyer.email}
                          {buyer.phone ? ` · ${buyer.phone}` : ''}
                        </div>
                      </button>
                    </td>
                    <td
                      className={`px-4 py-3.5 text-right font-mono text-mono-md tabular-nums whitespace-nowrap ${
                        buyer.overdueCount > 0 ? 'text-on-danger-container' : 'text-on-surface'
                      }`}
                    >
                      {formatCurrency(buyer.outstandingBalance, settings.currency)}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono text-mono-md text-success tabular-nums whitespace-nowrap">
                      {formatCurrency(buyer.totalPaid, settings.currency)}
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      <div className="flex items-center gap-1.5 font-mono text-mono-sm tabular-nums">
                        {buyer.overdueCount > 0 && (
                          <span className="px-2 py-0.5 rounded-full bg-danger-container text-on-danger-container">
                            {buyer.overdueCount} overdue
                          </span>
                        )}
                        {buyer.pendingCount > 0 && (
                          <span className="px-2 py-0.5 rounded-full bg-primary-container text-on-primary-container">
                            {buyer.pendingCount} pending
                          </span>
                        )}
                        {buyer.overdueCount === 0 && buyer.pendingCount === 0 && (
                          <span className="text-on-surface-variant">{buyer.invoiceCount} total</span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      <div className="flex items-center gap-2 min-w-[110px]">
                        <div className="w-16 h-1.5 rounded-full bg-surface-container-highest overflow-hidden">
                          <div
                            className={`h-full rounded-full ${badge.bar}`}
                            style={{ width: `${buyer.reliabilityScore}%` }}
                          />
                        </div>
                        <span className="font-mono text-mono-sm text-on-surface tabular-nums">
                          {buyer.reliabilityScore}%
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-3.5 font-body text-body-sm text-on-surface-variant tabular-nums whitespace-nowrap">
                      {formatDate(buyer.lastPaidDate)}
                    </td>
                    <td className="px-4 py-3.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openDetails(buyer)}
                          className="px-2.5 py-1 rounded-md bg-surface-container-high border border-outline-variant text-on-surface hover:bg-surface-container-highest font-label text-label-sm"
                        >
                          Profile
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenMemoryForBuyer(buyer.id)}
                          aria-label={`Memory for ${buyer.name}`}
                          title="Open Buyer Memory"
                          className="p-1.5 rounded-md text-accent hover:bg-accent-container/60"
                        >
                          <Brain className="w-4 h-4" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditDrawer(buyer)}
                          aria-label={`Edit ${buyer.name}`}
                          className="p-1.5 rounded-md text-on-surface-variant hover:text-on-surface hover:bg-surface-container-highest"
                        >
                          <Pencil className="w-4 h-4" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(buyer)}
                          aria-label={`Delete ${buyer.name}`}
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
        </section>
      ) : (
        <section className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 items-stretch">
          {filteredBuyers.map((buyer) => {
            const badge = reliabilityBadge(buyer.reliabilityScore);
            return (
              <article
                key={buyer.id}
                className="fintech-card h-full rounded-xl p-6 flex flex-col justify-between gap-4"
              >
                <header className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h2 className="font-title text-title-md text-on-surface truncate">{buyer.name}</h2>
                    <p className="font-body text-body-sm text-on-surface-variant truncate">{buyer.email}</p>
                    {buyer.phone && (
                      <p className="font-mono text-mono-sm text-on-surface-variant mt-0.5 tabular-nums">
                        {buyer.phone}
                      </p>
                    )}
                  </div>
                  <span className={`px-2.5 py-1 rounded-full font-label text-label-sm shrink-0 ${badge.cls}`}>
                    {buyer.reliabilityScore}% Reliable
                  </span>
                </header>

                <div className="grid grid-cols-3 gap-2 border-t border-outline-variant pt-3">
                  <div>
                    <p className="font-body text-body-sm text-on-surface-variant">Outstanding</p>
                    <p
                      className={`font-mono text-mono-md tabular-nums ${
                        buyer.overdueCount > 0 ? 'text-on-danger-container' : 'text-on-surface'
                      }`}
                    >
                      {formatCurrency(buyer.outstandingBalance, settings.currency)}
                    </p>
                  </div>
                  <div>
                    <p className="font-body text-body-sm text-on-surface-variant">Total Paid</p>
                    <p className="font-mono text-mono-md text-success tabular-nums">
                      {formatCurrency(buyer.totalPaid, settings.currency)}
                    </p>
                  </div>
                  <div>
                    <p className="font-body text-body-sm text-on-surface-variant">Overdue / Open</p>
                    <p className="font-mono text-mono-md text-on-surface tabular-nums">
                      {buyer.overdueCount} / {buyer.pendingCount}
                    </p>
                  </div>
                </div>

                <footer className="flex items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => onOpenMemoryForBuyer(buyer.id)}
                    className="inline-flex items-center gap-1 font-label text-label-md text-on-accent-container hover:underline"
                  >
                    <Brain className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Buyer Memory</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openDetails(buyer)}
                    className="px-3 py-1.5 rounded-lg bg-surface-container-high border border-outline-variant text-on-surface font-label text-label-md hover:bg-surface-container-highest transition-colors"
                  >
                    View Profile
                  </button>
                </footer>
              </article>
            );
          })}
        </section>
      )}

      {/* Add / Edit Buyer Slide-Over Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div
            className="fixed inset-0 bg-surface/80 backdrop-blur-sm"
            onClick={() => setDrawerOpen(false)}
          />
          <form
            onSubmit={handleSaveBuyer}
            noValidate
            className="relative z-10 w-full max-w-md bg-surface-container text-on-surface border-l border-outline-variant min-h-screen flex flex-col justify-between overflow-y-auto"
          >
            <div>
              <header className="flex items-center justify-between px-6 py-4 border-b border-outline-variant">
                <div>
                  <h2 className="font-title text-title-md text-on-surface">
                    {editingBuyer ? `Edit ${editingBuyer.name}` : 'Add Buyer'}
                  </h2>
                  <p className="text-body-sm text-on-surface-variant">
                    Save buyer profile to SQLite database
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
                  <label htmlFor="buyer-name" className="block font-label text-label-md text-on-surface mb-1.5">
                    Buyer Name *
                  </label>
                  <input
                    id="buyer-name"
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Rahul Enterprises"
                    className="w-full rounded-lg bg-surface-container-low border border-outline-variant text-on-surface text-body-md px-3 py-2 focus:border-brand-indigo focus:outline-none"
                  />
                  {fieldErrors.name && (
                    <p className="text-body-sm text-on-danger-container mt-1">{fieldErrors.name}</p>
                  )}
                </div>

                <div>
                  <label htmlFor="buyer-company" className="block font-label text-label-md text-on-surface mb-1.5">
                    Company Name
                  </label>
                  <input
                    id="buyer-company"
                    type="text"
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    placeholder="e.g. Rahul Enterprises Pvt Ltd"
                    className="w-full rounded-lg bg-surface-container-low border border-outline-variant text-on-surface text-body-md px-3 py-2 focus:border-brand-indigo focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="buyer-email" className="block font-label text-label-md text-on-surface mb-1.5">
                    Business Email *
                  </label>
                  <input
                    id="buyer-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="accounts@rahulenterprises.in"
                    className="w-full rounded-lg bg-surface-container-low border border-outline-variant text-on-surface text-body-md px-3 py-2 focus:border-brand-indigo focus:outline-none"
                  />
                  {fieldErrors.email && (
                    <p className="text-body-sm text-on-danger-container mt-1">{fieldErrors.email}</p>
                  )}
                </div>

                <div>
                  <label htmlFor="buyer-phone" className="block font-label text-label-md text-on-surface mb-1.5">
                    Phone Number
                  </label>
                  <input
                    id="buyer-phone"
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 98200 11223"
                    className="w-full rounded-lg bg-surface-container-low border border-outline-variant text-on-surface font-mono text-mono-md px-3 py-2 focus:border-brand-indigo focus:outline-none"
                  />
                  {fieldErrors.phone && (
                    <p className="text-body-sm text-on-danger-container mt-1">{fieldErrors.phone}</p>
                  )}
                </div>

                <div>
                  <label htmlFor="buyer-address" className="block font-label text-label-md text-on-surface mb-1.5">
                    Business Address
                  </label>
                  <input
                    id="buyer-address"
                    type="text"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="Industrial Estate, Phase II"
                    className="w-full rounded-lg bg-surface-container-low border border-outline-variant text-on-surface text-body-md px-3 py-2 focus:border-brand-indigo focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="buyer-notes" className="block font-label text-label-md text-on-surface mb-1.5">
                    Payment Terms &amp; Notes
                  </label>
                  <textarea
                    id="buyer-notes"
                    rows={3}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Net-30 terms, prefers UPI or consolidated statements..."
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
                disabled={savingBuyer}
                className="px-4 py-2 rounded-lg bg-primary text-on-primary hover:bg-brand-indigo font-label text-label-md disabled:opacity-60"
              >
                {savingBuyer ? 'Saving...' : editingBuyer ? 'Update Buyer' : 'Save Buyer'}
              </button>
            </footer>
          </form>
        </div>
      )}

      {/* Buyer Details Slide-Over Drawer */}
      {selectedBuyer && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div className="fixed inset-0 bg-surface/80 backdrop-blur-sm" onClick={closeDetails} />
          <div className="relative z-10 w-full max-w-xl bg-surface-container text-on-surface border-l border-outline-variant min-h-screen flex flex-col justify-between overflow-y-auto">
            <div>
              <header className="flex items-center justify-between px-6 py-4 border-b border-outline-variant">
                <div>
                  <h2 className="font-title text-title-md text-on-surface">{selectedBuyer.name}</h2>
                  <p className="text-body-sm text-on-surface-variant">{selectedBuyer.companyName}</p>
                </div>
                <button
                  type="button"
                  onClick={closeDetails}
                  aria-label="Close buyer details"
                  className="inline-flex items-center justify-center w-8 h-8 rounded-md text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high"
                >
                  <X className="w-5 h-5" aria-hidden="true" />
                </button>
              </header>

              <div className="p-6 flex flex-col gap-6">
                {/* Summary Stats */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="p-3 rounded-lg bg-surface-container-low border border-outline-variant">
                    <p className="text-body-sm text-on-surface-variant">Outstanding</p>
                    <p className="font-mono text-mono-md text-on-surface tabular-nums mt-0.5">
                      {formatCurrency(selectedBuyer.outstandingBalance, settings.currency)}
                    </p>
                  </div>
                  <div className="p-3 rounded-lg bg-surface-container-low border border-outline-variant">
                    <p className="text-body-sm text-on-surface-variant">Total Paid</p>
                    <p className="font-mono text-mono-md text-success tabular-nums mt-0.5">
                      {formatCurrency(selectedBuyer.totalPaid, settings.currency)}
                    </p>
                  </div>
                  <div className="p-3 rounded-lg bg-surface-container-low border border-outline-variant">
                    <p className="text-body-sm text-on-surface-variant">Pending / Overdue</p>
                    <p className="font-mono text-mono-md text-on-surface tabular-nums mt-0.5">
                      {selectedBuyer.pendingCount} /{' '}
                      <span className={selectedBuyer.overdueCount > 0 ? 'text-on-danger-container' : ''}>
                        {selectedBuyer.overdueCount}
                      </span>
                    </p>
                  </div>
                  <div className="p-3 rounded-lg bg-surface-container-low border border-outline-variant">
                    <p className="text-body-sm text-on-surface-variant">Reliability</p>
                    <p className="font-mono text-mono-md text-on-surface tabular-nums mt-0.5">
                      {selectedBuyer.reliabilityScore}%
                    </p>
                  </div>
                </div>

                {/* Contact Info */}
                <div className="p-4 rounded-lg bg-surface-container-low border border-outline-variant flex flex-col gap-2.5 text-body-sm">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-on-surface-variant">
                      <Mail className="w-3.5 h-3.5" aria-hidden="true" />
                      Email
                    </span>
                    <span className="text-on-surface font-mono">{selectedBuyer.email}</span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-on-surface-variant">
                      <Phone className="w-3.5 h-3.5" aria-hidden="true" />
                      Phone
                    </span>
                    <span className="text-on-surface font-mono">{selectedBuyer.phone || '—'}</span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-on-surface-variant">
                      <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
                      Address
                    </span>
                    <span className="text-on-surface text-right">{selectedBuyer.address || '—'}</span>
                  </div>
                  {selectedBuyer.notes && (
                    <div className="pt-2 border-t border-outline-variant text-on-surface-variant">
                      {selectedBuyer.notes}
                    </div>
                  )}
                </div>

                {/* Invoice History */}
                <div>
                  <h3 className="font-label text-label-md text-on-surface mb-2">
                    Invoice History ({detailInvoices.length})
                  </h3>
                  {loadingDetail && detailInvoices.length === 0 ? (
                    <div className="h-16 rounded-lg bg-surface-container-low animate-pulse" />
                  ) : detailInvoices.length === 0 ? (
                    <p className="text-body-sm text-on-surface-variant p-3 rounded-lg bg-surface-container-low border border-outline-variant">
                      No invoices issued to this buyer yet.
                    </p>
                  ) : (
                    <div className="flex flex-col gap-2 max-h-48 overflow-y-auto pr-1">
                      {detailInvoices.map((inv) => (
                        <div
                          key={inv.id}
                          className="p-3 rounded-lg bg-surface-container-low border border-outline-variant flex items-center justify-between text-body-sm"
                        >
                          <div>
                            <span className="font-mono text-on-surface">{inv.invoiceNumber}</span>
                            <span className="text-on-surface-variant ml-2">
                              Due {formatDate(inv.dueDate)}
                            </span>
                          </div>
                          <div className="text-right">
                            <span className="font-mono text-on-surface tabular-nums">
                              {formatCurrency(
                                inv.status === 'paid' ? inv.amount : inv.outstandingAmount,
                                settings.currency,
                              )}
                            </span>
                            <span className="ml-2 text-label-sm uppercase text-on-surface-variant">
                              {inv.status}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Payment History */}
                <div>
                  <h3 className="font-label text-label-md text-on-surface mb-2">
                    Payment History ({detailPayments.length})
                  </h3>
                  {loadingDetail && detailPayments.length === 0 ? (
                    <div className="h-16 rounded-lg bg-surface-container-low animate-pulse" />
                  ) : detailPayments.length === 0 ? (
                    <p className="text-body-sm text-on-surface-variant p-3 rounded-lg bg-surface-container-low border border-outline-variant">
                      No payments recorded from this buyer yet.
                    </p>
                  ) : (
                    <div className="flex flex-col gap-2 max-h-48 overflow-y-auto pr-1">
                      {detailPayments.map((pay) => (
                        <div
                          key={pay.id}
                          className="p-3 rounded-lg bg-surface-container-low border border-outline-variant flex items-center justify-between text-body-sm"
                        >
                          <div>
                            <span className="font-mono text-success tabular-nums">
                              {formatCurrency(pay.amount, settings.currency)}
                            </span>
                            <span className="text-on-surface-variant ml-2">
                              {pay.invoiceNumber} · {pay.paymentMethod}
                              {pay.reference ? ` (${pay.reference})` : ''}
                            </span>
                          </div>
                          <span className="font-mono text-mono-sm text-on-surface-variant tabular-nums">
                            {formatDate(pay.paymentDate)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Hindsight Memory History */}
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                    <h3 className="font-label text-label-md text-on-surface">
                      Buyer-Specific Hindsight Memory
                    </h3>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => handleLoadBuyerMemories(selectedBuyer, 'recall')}
                        disabled={loadingMemories}
                        className="inline-flex items-center gap-1 text-label-sm text-on-accent-container hover:underline disabled:opacity-50"
                      >
                        <Brain className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{loadingMemories ? 'Working...' : 'RECALL'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleLoadBuyerMemories(selectedBuyer, 'reflect')}
                        disabled={loadingMemories}
                        className="inline-flex items-center gap-1 text-label-sm text-on-cyan-container hover:underline disabled:opacity-50"
                      >
                        <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>REFLECT</span>
                      </button>
                    </div>
                  </div>
                  {memoryStatusMsg && (
                    <p className="p-3 rounded-lg bg-surface-container-low border border-outline-variant text-body-sm text-on-surface-variant">
                      {memoryStatusMsg}
                    </p>
                  )}
                  {buyerReflection && (
                    <div className="p-3 rounded-lg bg-cyan-container/40 border border-brand-cyan/30 text-body-sm text-on-surface mb-2">
                      <p className="font-mono text-mono-sm text-on-cyan-container mb-1">
                        REFLECT INSIGHT
                      </p>
                      <p>{buyerReflection}</p>
                    </div>
                  )}
                  {buyerMemories.length > 0 && (
                    <div className="flex flex-col gap-2">
                      {buyerMemories.map((m) => (
                        <div
                          key={m.id}
                          className="p-3 rounded-lg bg-surface-container-low border border-outline-variant text-body-sm text-on-surface"
                        >
                          {m.content}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>

            <footer className="px-6 py-4 border-t border-outline-variant flex flex-wrap items-center justify-between gap-2 bg-surface-container-low">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const target = selectedBuyer;
                    closeDetails();
                    openEditDrawer(target);
                  }}
                  className="px-3 py-2 rounded-lg bg-surface-container-high border border-outline-variant text-on-surface font-label text-label-md hover:bg-surface-container-highest"
                >
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() => setDeleteTarget(selectedBuyer)}
                  className="px-3 py-2 rounded-lg bg-danger-container text-on-danger-container font-label text-label-md hover:opacity-90"
                >
                  Delete
                </button>
              </div>
              <button
                type="button"
                onClick={() => {
                  const id = selectedBuyer.id;
                  closeDetails();
                  onOpenAgentForBuyer(id);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-primary text-on-primary hover:bg-brand-indigo font-label text-label-md"
              >
                <Bot className="w-4 h-4" aria-hidden="true" />
                <span>Run AI Agent</span>
              </button>
            </footer>
          </div>
        </div>
      )}

      {/* Delete Buyer Confirmation Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-surface/80 backdrop-blur-sm"
            onClick={() => !deletingBuyer && setDeleteTarget(null)}
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-buyer-title"
            className="relative z-10 bg-surface-container text-on-surface border border-outline-variant rounded-xl p-6 max-w-md w-full shadow-2xl"
          >
            <h2 id="delete-buyer-title" className="font-headline text-headline-md text-on-surface">
              Delete Buyer Profile
            </h2>
            <p className="font-body text-body-md text-on-surface-variant mt-2">
              Are you sure you want to delete <strong className="text-on-surface">{deleteTarget.name}</strong>?
              {deleteTarget.invoiceCount > 0
                ? ' Buyers with existing invoices cannot be deleted until their invoices are removed.'
                : ' This action removes the buyer record from SQLite.'}
            </p>
            <div className="flex items-center justify-end gap-2 mt-6">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                disabled={deletingBuyer}
                className="px-4 py-2 rounded-lg bg-surface-container-high border border-outline-variant text-on-surface font-label text-label-md"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                disabled={deletingBuyer}
                className="px-4 py-2 rounded-lg bg-danger text-on-primary hover:opacity-90 font-label text-label-md disabled:opacity-60"
              >
                {deletingBuyer ? 'Deleting...' : 'Confirm Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
