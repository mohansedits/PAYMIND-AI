import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Brain,
  CheckCircle2,
  Compass,
  FileText,
  Lightbulb,
  ReceiptText,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type { AgentRunResult, AppSettings, Buyer, Invoice } from '../types/paymind';
import { api } from '../lib/api';
import { formatErrorMessage } from '../lib/errors';
import { formatCurrency, formatDate } from '../lib/format';

interface AgentPageProps {
  buyers: Buyer[];
  invoices: Invoice[];
  settings: AppSettings;
  initialBuyerId?: number | null;
  initialInvoiceId?: number | null;
  onRefreshAll: () => Promise<void>;
  onToast: (msg: string) => void;
}

const PIPELINE_STEPS = [
  { id: 1, title: 'Retrieve Buyer Memories', tag: 'RECALL' },
  { id: 2, title: 'Understand Payment Behaviour', tag: 'REFLECT' },
  { id: 3, title: 'Analyze Outstanding Invoices', tag: 'LEDGER' },
  { id: 4, title: 'Generate Collection Strategy', tag: 'STRATEGY' },
  { id: 5, title: 'Draft Contextual Reminder', tag: 'DRAFT' },
  { id: 6, title: 'Request Human Approval', tag: 'APPROVAL' },
] as const;

export function AgentPage({
  buyers,
  invoices,
  settings,
  initialBuyerId,
  initialInvoiceId,
  onRefreshAll,
  onToast,
}: AgentPageProps) {
  const buyersWithOpenInvoices = useMemo(() => {
    const ids = new Set(invoices.filter((i) => i.status !== 'paid').map((i) => i.buyerId));
    return buyers.filter((b) => ids.has(b.id));
  }, [buyers, invoices]);

  const selectableBuyers = buyersWithOpenInvoices.length > 0 ? buyersWithOpenInvoices : buyers;

  const [selectedBuyerId, setSelectedBuyerId] = useState<number>(() => {
    if (initialBuyerId) return initialBuyerId;
    return selectableBuyers[0]?.id ?? 0;
  });

  const [selectedInvoiceId, setSelectedInvoiceId] = useState<string>(() =>
    initialInvoiceId ? String(initialInvoiceId) : 'all',
  );

  useEffect(() => {
    if (initialBuyerId) {
      setSelectedBuyerId(initialBuyerId);
      setSelectedInvoiceId(initialInvoiceId ? String(initialInvoiceId) : 'all');
    } else if (!selectedBuyerId && selectableBuyers[0]) {
      setSelectedBuyerId(selectableBuyers[0].id);
    }
  }, [initialBuyerId, initialInvoiceId, selectableBuyers, selectedBuyerId]);

  const selectedBuyer = useMemo(
    () => buyers.find((b) => b.id === selectedBuyerId) || selectableBuyers[0] || null,
    [buyers, selectableBuyers, selectedBuyerId],
  );

  const openInvoicesForBuyer = useMemo(() => {
    if (!selectedBuyer) return [];
    return invoices.filter((inv) => inv.buyerId === selectedBuyer.id && inv.status !== 'paid');
  }, [invoices, selectedBuyer]);

  const targetInvoices = useMemo(() => {
    if (selectedInvoiceId === 'all') return openInvoicesForBuyer;
    const id = Number(selectedInvoiceId);
    return openInvoicesForBuyer.filter((inv) => inv.id === id);
  }, [openInvoicesForBuyer, selectedInvoiceId]);

  const maxOverdueDays = useMemo(
    () => targetInvoices.reduce((max, inv) => Math.max(max, inv.daysOverdue), 0),
    [targetInvoices],
  );

  const computedUrgency =
    maxOverdueDays >= 20
      ? 'High Urgency'
      : maxOverdueDays >= 5
        ? 'Medium Urgency'
        : 'Standard';

  const [running, setRunning] = useState(false);
  const [focusedStep, setFocusedStep] = useState<number>(1);
  const [agentError, setAgentError] = useState<string | null>(null);
  const [runResult, setRunResult] = useState<AgentRunResult | null>(null);
  const [draftText, setDraftText] = useState('');
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [discardConfirmOpen, setDiscardConfirmOpen] = useState(false);
  const [approving, setApproving] = useState(false);

  const handleBuyerChange = (nextId: number) => {
    setSelectedBuyerId(nextId);
    setSelectedInvoiceId('all');
    setRunResult(null);
    setDraftText('');
    setAgentError(null);
    setFocusedStep(1);
  };

  const handleRunAgent = async () => {
    if (!selectedBuyer || running) return;
    setRunning(true);
    setAgentError(null);
    setFocusedStep(1);
    try {
      const res = await api.runAgent({
        buyerId: selectedBuyer.id,
        invoiceId: selectedInvoiceId !== 'all' ? Number(selectedInvoiceId) : undefined,
      });
      setRunResult(res);
      setDraftText(res.draftMessage);
      setFocusedStep(6);
      await onRefreshAll();
    } catch (err) {
      setAgentError(formatErrorMessage(err));
    } finally {
      setRunning(false);
    }
  };

  const handleConfirmDiscard = () => {
    setDraftText('');
    setRunResult(null);
    setDiscardConfirmOpen(false);
    setFocusedStep(1);
    onToast('Reminder draft discarded.');
  };

  const handleConfirmApprove = async () => {
    if (!selectedBuyer || !draftText.trim() || approving) return;
    setApproving(true);
    try {
      const invoiceSummary = targetInvoices
        .map((i) => `${i.invoiceNumber} (${formatCurrency(i.outstandingAmount, settings.currency)})`)
        .join(', ');
      const res = await api.approveAgent({
        buyerId: selectedBuyer.id,
        runId: runResult?.runId ?? null,
        draftMessage: draftText.trim(),
        invoiceSummary,
      });
      setConfirmOpen(false);
      if (runResult) {
        setRunResult({ ...runResult, status: 'approved', draftMessage: draftText.trim() });
      }
      await onRefreshAll();
      onToast(
        res.retainedInHindsight
          ? 'Human approval recorded and retained in Hindsight memory.'
          : 'Human approval recorded. Reminder queued for operator delivery.',
      );
    } catch (err) {
      setConfirmOpen(false);
      setAgentError(formatErrorMessage(err));
    } finally {
      setApproving(false);
    }
  };

  const getStepState = (stepId: number): 'completed' | 'active' | 'pending' => {
    if (running) {
      if (stepId <= 3) return 'active';
      return 'pending';
    }
    if (!runResult) {
      if (stepId === 3 && targetInvoices.length > 0) return 'active';
      return 'pending';
    }
    if (runResult.status === 'approved') return 'completed';
    if (stepId <= 5) return 'completed';
    return 'active';
  };

  return (
    <div className="flex flex-col gap-5">
      {/* Target Selection & Run Agent Bar */}
      <section className="fintech-card rounded-xl p-5 flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 flex-1">
          <div>
            <label htmlFor="agent-buyer-select" className="block font-label text-label-md text-on-surface-variant mb-1.5">
              Select Buyer
            </label>
            <select
              id="agent-buyer-select"
              value={selectedBuyer?.id ?? ''}
              onChange={(e) => handleBuyerChange(Number(e.target.value))}
              className="w-full rounded-lg bg-surface-container-low border border-outline-variant text-on-surface text-body-md px-3 py-2 focus:border-brand-indigo focus:outline-none"
            >
              {selectableBuyers.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name} ({formatCurrency(b.outstandingBalance, settings.currency)} open)
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="agent-invoice-select" className="block font-label text-label-md text-on-surface-variant mb-1.5">
              Target Invoice
            </label>
            <select
              id="agent-invoice-select"
              value={selectedInvoiceId}
              onChange={(e) => setSelectedInvoiceId(e.target.value)}
              className="w-full rounded-lg bg-surface-container-low border border-outline-variant text-on-surface text-body-md px-3 py-2 focus:border-brand-indigo focus:outline-none"
            >
              <option value="all">All Open Invoices ({openInvoicesForBuyer.length})</option>
              {openInvoicesForBuyer.map((inv) => (
                <option key={inv.id} value={inv.id}>
                  {inv.invoiceNumber} — {formatCurrency(inv.outstandingAmount, settings.currency)}
                  {inv.isOverdue ? ` (${inv.daysOverdue}d overdue)` : ''}
                </option>
              ))}
            </select>
          </div>

          <div className="bg-surface-container-low border border-outline-variant rounded-lg px-4 py-2 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="font-body text-body-sm text-on-surface-variant">Target Exposure</p>
              <p className="font-mono text-mono-md text-on-surface tabular-nums truncate">
                {formatCurrency(
                  targetInvoices.reduce((s, i) => s + i.outstandingAmount, 0),
                  settings.currency,
                )}
              </p>
            </div>
            <span
              className={`px-2.5 py-1 rounded-full font-label text-label-sm shrink-0 ${
                maxOverdueDays >= 20
                  ? 'bg-danger-container text-on-danger-container'
                  : maxOverdueDays >= 5
                    ? 'bg-warning-container text-on-warning-container'
                    : 'bg-primary-container text-on-primary-container'
              }`}
            >
              {runResult?.urgency ? `${runResult.urgency} Urgency` : computedUrgency}
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={handleRunAgent}
          disabled={running || targetInvoices.length === 0}
          className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-lg bg-gradient-to-r from-primary to-brand-indigo text-on-primary hover:opacity-95 transition-opacity shrink-0 disabled:opacity-60 shadow-sm"
        >
          <Sparkles className="w-4 h-4" aria-hidden="true" />
          <span className="font-label text-label-lg">
            {running ? 'Running 6-Step Pipeline...' : 'Run AI Agent'}
          </span>
        </button>
      </section>

      {/* Interactive 6-Step Pipeline Stepper */}
      <section aria-label="AI Collections 6-Step Pipeline" className="fintech-card rounded-xl p-4">
        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-2.5">
          {PIPELINE_STEPS.map((step) => {
            const state = getStepState(step.id);
            const isFocused = focusedStep === step.id;
            return (
              <button
                key={step.id}
                type="button"
                onClick={() => setFocusedStep(step.id)}
                className={`p-3 rounded-lg border text-left transition-all flex flex-col justify-between gap-2 ${
                  isFocused
                    ? 'border-brand-cyan/60 bg-surface-container-high/90'
                    : state === 'completed'
                      ? 'border-success/40 bg-success-container/20'
                      : state === 'active'
                        ? 'border-brand-indigo/50 bg-primary-container/30'
                        : 'border-outline-variant bg-surface-container-low/70'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span
                    className={`w-5 h-5 rounded-full inline-flex items-center justify-center font-mono text-[11px] tabular-nums ${
                      state === 'completed'
                        ? 'bg-success text-on-primary'
                        : state === 'active'
                          ? 'bg-brand-indigo text-on-primary'
                          : 'bg-surface-container-highest text-on-surface-variant'
                    }`}
                  >
                    {state === 'completed' ? '✓' : step.id}
                  </span>
                  <span className="font-mono text-[10px] tracking-wider text-on-surface-variant">
                    {step.tag}
                  </span>
                </div>
                <span className="font-label text-label-sm text-on-surface leading-snug">
                  {step.title}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {agentError && (
        <div
          role="alert"
          className="p-4 rounded-xl bg-danger-container text-on-danger-container border border-danger/40 flex items-start gap-3"
        >
          <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
          <div>
            <p className="font-title text-title-md">AI Collections Agent Unavailable</p>
            <p className="text-body-sm mt-0.5">{agentError}</p>
          </div>
        </div>
      )}

      {/* Split Workspace: Left (Context, Memories, Behaviour, Strategy) | Right (Draft & Human Approval) */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <div className="lg:col-span-6 flex flex-col gap-4">
          {/* Step 3: Outstanding Invoice Summary & Buyer History */}
          <article
            className={`fintech-card rounded-xl p-5 flex flex-col gap-3 transition-colors ${
              focusedStep === 3 ? 'border-brand-cyan/50' : ''
            }`}
          >
            <header className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ReceiptText className="w-5 h-5 text-brand-cyan" aria-hidden="true" />
                <h2 className="font-headline text-headline-md text-on-surface">
                  Outstanding Invoices &amp; Buyer History
                </h2>
              </div>
              <span className="px-2.5 py-0.5 rounded-full bg-cyan-container text-on-cyan-container font-mono text-mono-sm">
                STEP 3 · LEDGER
              </span>
            </header>

            {selectedBuyer && (
              <div className="grid grid-cols-3 gap-2 p-3 rounded-lg bg-surface-container-low border border-outline-variant text-body-sm">
                <div>
                  <p className="text-on-surface-variant">Reliability</p>
                  <p className="font-mono text-on-surface tabular-nums">{selectedBuyer.reliabilityScore}%</p>
                </div>
                <div>
                  <p className="text-on-surface-variant">Total Paid</p>
                  <p className="font-mono text-success tabular-nums">
                    {formatCurrency(selectedBuyer.totalPaid, settings.currency)}
                  </p>
                </div>
                <div>
                  <p className="text-on-surface-variant">Open Invoices</p>
                  <p className="font-mono text-on-surface tabular-nums">{targetInvoices.length}</p>
                </div>
              </div>
            )}

            {targetInvoices.length === 0 ? (
              <p className="text-body-sm text-on-surface-variant p-3 rounded-lg bg-surface-container-low border border-outline-variant">
                No open invoices selected for this buyer.
              </p>
            ) : (
              <div className="flex flex-col gap-2">
                {targetInvoices.map((inv) => (
                  <div
                    key={inv.id}
                    className="p-3 rounded-lg bg-surface-container-low border border-outline-variant flex items-center justify-between gap-2 text-body-sm"
                  >
                    <div className="min-w-0">
                      <span className="font-mono text-on-surface">{inv.invoiceNumber}</span>
                      <span className="text-on-surface-variant ml-2">
                        Due {formatDate(inv.dueDate)}
                        {inv.isOverdue ? ` (${inv.daysOverdue}d overdue)` : ''}
                      </span>
                    </div>
                    <span className="font-mono text-on-surface tabular-nums shrink-0">
                      {formatCurrency(inv.outstandingAmount, settings.currency)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </article>

          {/* Step 1: Recalled Hindsight Memories */}
          <article
            className={`fintech-card rounded-xl p-5 flex flex-col gap-3 transition-colors ${
              focusedStep === 1 ? 'border-brand-cyan/50' : ''
            }`}
          >
            <header className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Brain className="w-5 h-5 text-accent" aria-hidden="true" />
                <h2 className="font-headline text-headline-md text-on-surface">
                  1. Recalled Hindsight Memories
                </h2>
              </div>
              <span className="px-2.5 py-0.5 rounded-full bg-accent-container text-on-accent-container font-mono text-mono-sm">
                HINDSIGHT RECALL
              </span>
            </header>

            {!runResult ? (
              <p className="text-body-sm text-on-surface-variant p-3 rounded-lg bg-surface-container-low border border-outline-variant">
                Click <strong>Run AI Agent</strong> to query Hindsight for past payment promises, audit holds, and communication preferences.
              </p>
            ) : runResult.hindsightStatus !== 'connected' ? (
              <div className="p-3 rounded-lg bg-warning-container/60 border border-warning/30 text-body-sm text-on-warning-container flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>
                  Hindsight memory status: <strong>{runResult.hindsightStatus}</strong>.{' '}
                  {runResult.hindsightError || 'Set HINDSIGHT_API_URL to retrieve buyer memory history.'}
                </span>
              </div>
            ) : runResult.recalledMemories.length === 0 ? (
              <p className="text-body-sm text-on-surface-variant p-3 rounded-lg bg-surface-container-low border border-outline-variant">
                Hindsight connected, but no prior memories were stored for {runResult.buyerName}.
              </p>
            ) : (
              <ul className="flex flex-col gap-2">
                {runResult.recalledMemories.map((m) => (
                  <li
                    key={m.id}
                    className="p-3 rounded-lg bg-surface-container-low border border-outline-variant text-body-sm text-on-surface"
                  >
                    <span className="font-mono text-mono-sm text-on-accent-container mr-2">
                      [{m.timestamp.slice(0, 10)}]
                    </span>
                    {m.content}
                  </li>
                ))}
              </ul>
            )}
          </article>

          {/* Step 2: Payment Behaviour, Commitments & Missed Promises */}
          <article
            className={`fintech-card rounded-xl p-5 flex flex-col gap-3 transition-colors ${
              focusedStep === 2 ? 'border-brand-cyan/50' : ''
            }`}
          >
            <header className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Lightbulb className="w-5 h-5 text-brand-indigo" aria-hidden="true" />
                <h2 className="font-headline text-headline-md text-on-surface">
                  2. Payment Behaviour &amp; Commitments
                </h2>
              </div>
              <span className="px-2.5 py-0.5 rounded-full bg-primary-container text-on-primary-container font-mono text-mono-sm">
                HINDSIGHT REFLECT
              </span>
            </header>

            <p className="font-body text-body-md text-on-surface-variant">
              {runResult
                ? runResult.understanding
                : selectedBuyer
                  ? `${selectedBuyer.name} has a ${selectedBuyer.reliabilityScore}% reliability score with ${formatCurrency(selectedBuyer.outstandingBalance, settings.currency)} outstanding. Notes: ${selectedBuyer.notes || 'None'}`
                  : 'Select a buyer to begin.'}
            </p>

            {runResult && runResult.previousCommitments.length > 0 && (
              <div className="pt-2 border-t border-outline-variant">
                <p className="font-label text-label-sm text-on-surface-variant mb-1.5">
                  Previous Commitments Referenced
                </p>
                <ul className="list-disc list-inside text-body-sm text-on-surface space-y-1">
                  {runResult.previousCommitments.map((c, idx) => (
                    <li key={idx}>{c}</li>
                  ))}
                </ul>
              </div>
            )}

            {runResult && runResult.missedPromises && runResult.missedPromises.length > 0 && (
              <div className="p-3 rounded-lg bg-danger-container/50 border border-danger/30">
                <p className="font-label text-label-sm text-on-danger-container mb-1">
                  Missed Promises Detected
                </p>
                <ul className="list-disc list-inside text-body-sm text-on-danger-container space-y-1">
                  {runResult.missedPromises.map((m, idx) => (
                    <li key={idx}>{m}</li>
                  ))}
                </ul>
              </div>
            )}
          </article>

          {/* Step 4: Collection Strategy & AI Reasoning */}
          <article
            className={`fintech-card rounded-xl p-5 flex flex-col gap-3 transition-colors ${
              focusedStep === 4 ? 'border-brand-cyan/50' : ''
            }`}
          >
            <header className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Compass className="w-5 h-5 text-success" aria-hidden="true" />
                <h2 className="font-headline text-headline-md text-on-surface">
                  4. Collection Strategy &amp; Reasoning
                </h2>
              </div>
              <span className="px-2.5 py-0.5 rounded-full bg-success-container text-on-success-container font-mono text-mono-sm">
                {runResult ? `${runResult.provider.toUpperCase()} · ${runResult.urgency}` : 'AI STRATEGY'}
              </span>
            </header>

            <div className="p-3.5 rounded-lg bg-surface-container-low border border-outline-variant flex flex-col gap-2">
              <p className="font-title text-title-md text-on-surface">
                {runResult ? runResult.strategy : 'Awaiting Agent Execution'}
              </p>
              <p className="font-body text-body-sm text-on-surface-variant">
                {runResult
                  ? runResult.reasoning
                  : 'Collection strategy, urgency level, AI reasoning, and suggested next action will populate here once the agent executes.'}
              </p>
              {runResult?.suggestedNextAction && (
                <p className="font-body text-body-sm text-on-success-container pt-1 border-t border-outline-variant/60">
                  Suggested Next Action: {runResult.suggestedNextAction}
                </p>
              )}
            </div>
          </article>
        </div>

        {/* Right Column: Steps 5 & 6 — Editable Draft & Human Approval */}
        <article
          className={`lg:col-span-6 fintech-card border-brand-indigo/40 rounded-xl p-6 flex flex-col justify-between gap-4 sticky top-20 ${
            focusedStep === 5 || focusedStep === 6 ? 'ring-1 ring-brand-cyan/40' : ''
          }`}
        >
          <div className="flex flex-col gap-4">
            <header className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-warning" aria-hidden="true" />
                <h2 className="font-headline text-headline-md text-on-surface">
                  5 &amp; 6. Reminder Draft &amp; Human Approval
                </h2>
              </div>
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full font-label text-label-sm ${
                  runResult?.status === 'approved'
                    ? 'bg-success-container text-on-success-container'
                    : 'bg-warning-container text-on-warning-container'
                }`}
              >
                {runResult?.status === 'approved'
                  ? 'Approved & Queued — Not Sent'
                  : 'Awaiting Human Approval — Not Sent'}
              </span>
            </header>

            <div className="p-3 rounded-lg bg-surface-container-low border border-outline-variant flex flex-wrap items-center justify-between gap-2 text-body-sm">
              <span className="text-on-surface-variant">
                Recipient:{' '}
                <strong className="text-on-surface">{selectedBuyer?.email || '—'}</strong>
              </span>
              <span className="font-mono text-mono-sm text-on-surface-variant">
                {runResult ? `${runResult.provider} · ${runResult.model}` : 'Channel: Operator Review Draft'}
              </span>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor="reminder-draft" className="inline-flex items-center gap-1.5 font-label text-label-md text-on-surface-variant">
                  <FileText className="w-4 h-4" aria-hidden="true" />
                  <span>Editable Reminder Draft</span>
                </label>
                <span className="font-mono text-mono-sm text-on-surface-variant tabular-nums">
                  {draftText.length} chars
                </span>
              </div>
              <textarea
                id="reminder-draft"
                rows={14}
                value={draftText}
                onChange={(e) => setDraftText(e.target.value)}
                placeholder="Click 'Run AI Agent' to execute the 6-step pipeline and generate a personalized reminder draft based on real invoice history and buyer memory..."
                className="w-full rounded-lg bg-surface-container-low border border-outline-variant text-on-surface font-body text-body-md leading-relaxed p-3.5 focus:border-brand-indigo focus:outline-none"
              />
            </div>
          </div>

          <footer className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-outline-variant">
            <p className="font-body text-body-sm text-on-surface-variant">
              Drafts are queued in Activity after approval — PAYMIND AI never dispatches emails autonomously.
            </p>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setDiscardConfirmOpen(true)}
                disabled={!draftText.trim() || approving}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-lg bg-surface-container-high border border-outline-variant text-on-surface font-label text-label-md hover:bg-surface-container-highest disabled:opacity-50"
              >
                <Trash2 className="w-4 h-4" aria-hidden="true" />
                <span>Discard</span>
              </button>
              <button
                type="button"
                onClick={() => setConfirmOpen(true)}
                disabled={!draftText.trim() || runResult?.status === 'approved' || approving}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-primary text-on-primary hover:bg-brand-indigo font-label text-label-lg transition-colors disabled:opacity-50"
              >
                <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                <span>Approve &amp; Queue</span>
              </button>
            </div>
          </footer>
        </article>
      </section>

      {/* Human Approval Confirmation Modal */}
      {confirmOpen && selectedBuyer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-surface/80 backdrop-blur-sm"
            onClick={() => !approving && setConfirmOpen(false)}
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="confirm-approval-title"
            className="relative z-10 bg-surface-container text-on-surface border border-outline-variant rounded-xl p-6 max-w-md w-full shadow-2xl"
          >
            <h2 id="confirm-approval-title" className="font-headline text-headline-md text-on-surface">
              Confirm Human Approval
            </h2>
            <p className="font-body text-body-md text-on-surface-variant mt-2">
              Approve this edited reminder draft for{' '}
              <strong className="text-on-surface">{selectedBuyer.name}</strong> and record the
              human sign-off in the Activity audit trail? (No email is sent automatically.)
            </p>
            <div className="flex items-center justify-end gap-2 mt-6">
              <button
                type="button"
                onClick={() => setConfirmOpen(false)}
                disabled={approving}
                className="px-4 py-2 rounded-lg bg-surface-container-high border border-outline-variant text-on-surface font-label text-label-md"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmApprove}
                disabled={approving}
                className="px-4 py-2 rounded-lg bg-primary text-on-primary hover:bg-brand-indigo font-label text-label-md disabled:opacity-60"
              >
                {approving ? 'Recording...' : 'Confirm Approval'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Discard Draft Confirmation Modal */}
      {discardConfirmOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-surface/80 backdrop-blur-sm"
            onClick={() => setDiscardConfirmOpen(false)}
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="discard-draft-title"
            className="relative z-10 bg-surface-container text-on-surface border border-outline-variant rounded-xl p-6 max-w-md w-full shadow-2xl"
          >
            <h2 id="discard-draft-title" className="font-headline text-headline-md text-on-surface">
              Discard Reminder Draft
            </h2>
            <p className="font-body text-body-md text-on-surface-variant mt-2">
              Clear the current AI strategy analysis and edited reminder draft from the workspace?
            </p>
            <div className="flex items-center justify-end gap-2 mt-6">
              <button
                type="button"
                onClick={() => setDiscardConfirmOpen(false)}
                className="px-4 py-2 rounded-lg bg-surface-container-high border border-outline-variant text-on-surface font-label text-label-md"
              >
                Keep Draft
              </button>
              <button
                type="button"
                onClick={handleConfirmDiscard}
                className="px-4 py-2 rounded-lg bg-danger text-on-primary hover:opacity-90 font-label text-label-md"
              >
                Discard Draft
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
