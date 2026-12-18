import { useEffect, useMemo, useState } from 'react';
import {
  BookmarkPlus,
  Brain,
  CheckCircle2,
  Database,
  Info,
  Search,
  Sparkles,
} from 'lucide-react';
import type { ActivityLog, Buyer, HealthResponse, HindsightOperation, MemoryItem } from '../types/paymind';
import { api } from '../lib/api';
import { formatErrorMessage } from '../lib/errors';
import { formatDateTime } from '../lib/format';

interface MemoryPageProps {
  buyers: Buyer[];
  activity: ActivityLog[];
  health: HealthResponse | null;
  initialBuyerId?: number | null;
  onRefreshAll: () => Promise<void>;
  onToast: (msg: string) => void;
}

export function MemoryPage({
  buyers,
  activity,
  health,
  initialBuyerId,
  onRefreshAll,
  onToast,
}: MemoryPageProps) {
  const [selectedBuyerId, setSelectedBuyerId] = useState<number>(
    initialBuyerId || buyers[0]?.id || 0,
  );
  const [activeOp, setActiveOp] = useState<HindsightOperation>('RETAIN');
  const [inputText, setInputText] = useState('');
  const [runningOp, setRunningOp] = useState(false);
  const [opError, setOpError] = useState<string | null>(null);
  const [storedMemories, setStoredMemories] = useState<MemoryItem[]>([]);
  const [reflectionOutput, setReflectionOutput] = useState<string | null>(null);
  const [timelineFilter, setTimelineFilter] = useState<'all' | HindsightOperation>('all');
  const [scopeToBuyer, setScopeToBuyer] = useState(false);

  useEffect(() => {
    if (initialBuyerId) {
      setSelectedBuyerId(initialBuyerId);
    } else if (!selectedBuyerId && buyers[0]) {
      setSelectedBuyerId(buyers[0].id);
    }
  }, [initialBuyerId, buyers, selectedBuyerId]);

  const selectedBuyer = useMemo(
    () => buyers.find((b) => b.id === selectedBuyerId) || null,
    [buyers, selectedBuyerId],
  );

  const memoryEvents = useMemo(() => {
    return activity.filter((a) => {
      if (a.category !== 'memory') return false;
      if (scopeToBuyer && selectedBuyerId && a.buyerId !== selectedBuyerId) return false;
      if (timelineFilter !== 'all' && a.statusLabel.toUpperCase() !== timelineFilter) return false;
      return true;
    });
  }, [activity, scopeToBuyer, selectedBuyerId, timelineFilter]);

  const handleExecuteOperation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (runningOp) return;
    if (!selectedBuyerId) {
      setOpError('Please select a buyer.');
      return;
    }
    setOpError(null);
    setRunningOp(true);

    try {
      if (activeOp === 'RETAIN') {
        if (!inputText.trim()) {
          setOpError('Enter a payment commitment or interaction note to RETAIN.');
          setRunningOp(false);
          return;
        }
        const res = await api.retainMemory({
          buyerId: selectedBuyerId,
          content: inputText.trim(),
        });
        setStoredMemories((prev) => [...res.items, ...prev]);
        setInputText('');
        await onRefreshAll();
        onToast(`Stored memory in Hindsight for ${res.buyerName}.`);
      } else if (activeOp === 'RECALL') {
        const res = await api.recallMemory({
          buyerId: selectedBuyerId,
          query:
            inputText.trim() || 'payment commitments, overdue history, and communication preferences',
        });
        setStoredMemories(res.items);
        await onRefreshAll();
        onToast(`Recalled ${res.items.length} memory record(s) from Hindsight.`);
      } else {
        const res = await api.reflectMemory({
          buyerId: selectedBuyerId,
          query:
            inputText.trim() || 'Summarize buyer payment timing and optimal collection approach.',
        });
        setReflectionOutput(res.reflectionText || 'No reflection generated.');
        if (res.items.length > 0) {
          setStoredMemories(res.items);
        }
        await onRefreshAll();
        onToast(`Generated Hindsight reflection for ${res.buyerName}.`);
      }
    } catch (err) {
      setOpError(formatErrorMessage(err));
    } finally {
      setRunningOp(false);
    }
  };

  const hindsightConnected = health?.hindsight.status === 'connected';

  return (
    <div className="flex flex-col gap-6">
      {/* Hindsight Connection Status Banner */}
      <section
        className={`rounded-xl border p-4 flex flex-wrap items-center justify-between gap-3 ${
          hindsightConnected
            ? 'bg-success-container/30 border-success/40 text-on-success-container'
            : 'bg-warning-container/40 border-warning/40 text-on-warning-container'
        }`}
      >
        <div className="flex items-start gap-3">
          {hindsightConnected ? (
            <CheckCircle2 className="w-5 h-5 mt-0.5 shrink-0" aria-hidden="true" />
          ) : (
            <Info className="w-5 h-5 mt-0.5 shrink-0" aria-hidden="true" />
          )}
          <div>
            <p className="font-title text-title-md">
              Hindsight Server: {health?.hindsight.label || 'Checking...'}
            </p>
            <p className="text-body-sm opacity-90">
              {health?.hindsight.detail}
              {health?.hindsight.guidance ? ` — ${health.hindsight.guidance}` : ''}
            </p>
          </div>
        </div>
      </section>

      {/* Hindsight 3 Operations Overview */}
      <section aria-label="Hindsight Operations" className="grid grid-cols-1 md:grid-cols-3 gap-4 items-stretch">
        <button
          type="button"
          onClick={() => {
            setActiveOp('RETAIN');
            setOpError(null);
          }}
          className={`fintech-card-interactive h-full rounded-xl p-5 flex flex-col gap-2 text-left ${
            activeOp === 'RETAIN' ? 'border-success/60' : ''
          }`}
        >
          <div className="flex items-center justify-between w-full">
            <span className="px-2.5 py-1 rounded-full bg-success-container text-on-success-container font-mono text-mono-sm">
              RETAIN
            </span>
            <BookmarkPlus className="w-5 h-5 text-success" aria-hidden="true" />
          </div>
          <h2 className="font-title text-title-md text-on-surface">Store Commitments</h2>
          <p className="font-body text-body-sm text-on-surface-variant">
            Persists buyer payment promises, audit freezes, and channel preferences into Hindsight.
          </p>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveOp('RECALL');
            setOpError(null);
          }}
          className={`fintech-card-interactive h-full rounded-xl p-5 flex flex-col gap-2 text-left ${
            activeOp === 'RECALL' ? 'border-accent/60' : ''
          }`}
        >
          <div className="flex items-center justify-between w-full">
            <span className="px-2.5 py-1 rounded-full bg-accent-container text-on-accent-container font-mono text-mono-sm">
              RECALL
            </span>
            <Search className="w-5 h-5 text-accent" aria-hidden="true" />
          </div>
          <h2 className="font-title text-title-md text-on-surface">Retrieve History</h2>
          <p className="font-body text-body-sm text-on-surface-variant">
            Fetches stored memory facts and prior commitments for the selected buyer bank.
          </p>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveOp('REFLECT');
            setOpError(null);
          }}
          className={`fintech-card-interactive h-full rounded-xl p-5 flex flex-col gap-2 text-left ${
            activeOp === 'REFLECT' ? 'border-brand-cyan/60' : ''
          }`}
        >
          <div className="flex items-center justify-between w-full">
            <span className="px-2.5 py-1 rounded-full bg-cyan-container text-on-cyan-container font-mono text-mono-sm">
              REFLECT
            </span>
            <Sparkles className="w-5 h-5 text-brand-cyan" aria-hidden="true" />
          </div>
          <h2 className="font-title text-title-md text-on-surface">Synthesize Insights</h2>
          <p className="font-body text-body-sm text-on-surface-variant">
            Generates AI behavioral reflections over accumulated buyer memories without altering stored facts.
          </p>
        </button>
      </section>

      {/* Interactive Hindsight Operations Workbench */}
      <section className="fintech-card rounded-xl p-6 flex flex-col gap-4">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-headline text-headline-md text-on-surface">
              Execute Hindsight Operation ({activeOp})
            </h2>
            <p className="text-body-sm text-on-surface-variant">
              Calls real /api/memory/{activeOp.toLowerCase()} for{' '}
              <strong className="text-on-surface">{selectedBuyer?.name || 'selected buyer'}</strong>
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            {(['RETAIN', 'RECALL', 'REFLECT'] as HindsightOperation[]).map((op) => (
              <button
                key={op}
                type="button"
                onClick={() => {
                  setActiveOp(op);
                  setOpError(null);
                }}
                className={`px-3 py-1.5 rounded-lg font-mono text-mono-sm transition-colors ${
                  activeOp === op
                    ? 'bg-primary-container text-on-primary-container border border-brand-indigo/40'
                    : 'bg-surface-container-low border border-outline-variant text-on-surface-variant hover:text-on-surface'
                }`}
              >
                {op}
              </button>
            ))}
          </div>
        </header>

        <form onSubmit={handleExecuteOperation} className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-end">
          <div className="lg:col-span-4">
            <label htmlFor="mem-buyer-select" className="block font-label text-label-md text-on-surface-variant mb-1.5">
              Buyer Memory Bank
            </label>
            <select
              id="mem-buyer-select"
              value={selectedBuyerId}
              onChange={(e) => setSelectedBuyerId(Number(e.target.value))}
              className="w-full rounded-lg bg-surface-container-low border border-outline-variant text-on-surface text-body-md px-3 py-2 focus:border-brand-indigo focus:outline-none"
            >
              {buyers.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-6">
            <label htmlFor="mem-input" className="block font-label text-label-md text-on-surface-variant mb-1.5">
              {activeOp === 'RETAIN'
                ? 'Commitment / Interaction Fact to Store'
                : activeOp === 'RECALL'
                  ? 'Recall Search Query'
                  : 'Reflection Synthesis Query'}
            </label>
            <input
              id="mem-input"
              type="text"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              placeholder={
                activeOp === 'RETAIN'
                  ? 'e.g. Buyer promised to pay via UPI by Monday 5 PM.'
                  : activeOp === 'RECALL'
                    ? 'e.g. payment promises and preferred channel'
                    : 'e.g. Summarize payment reliability and best follow-up timing'
              }
              className="w-full rounded-lg bg-surface-container-low border border-outline-variant text-on-surface text-body-md px-3 py-2 focus:border-brand-indigo focus:outline-none"
            />
          </div>

          <div className="lg:col-span-2">
            <button
              type="submit"
              disabled={runningOp}
              className="w-full px-4 py-2.5 rounded-lg bg-primary text-on-primary hover:bg-brand-indigo font-label text-label-md disabled:opacity-60"
            >
              {runningOp ? 'Running...' : `Run ${activeOp}`}
            </button>
          </div>
        </form>

        {opError && (
          <div role="alert" className="p-3 rounded-lg bg-danger-container text-on-danger-container text-body-sm">
            {opError}
          </div>
        )}
      </section>

      {/* Explicitly Separated Output Panels: Stored Memories vs AI Reflection Insights */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <article className="lg:col-span-7 fintech-card rounded-xl p-5 flex flex-col gap-3">
          <header className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Database className="w-4 h-4 text-accent" aria-hidden="true" />
              <h3 className="font-headline text-headline-md text-on-surface">
                Actual Stored / Recalled Memories
              </h3>
            </div>
            <span className="px-2.5 py-0.5 rounded-full bg-accent-container text-on-accent-container font-mono text-mono-sm">
              RETAIN / RECALL
            </span>
          </header>

          {storedMemories.length === 0 ? (
            <p className="p-4 rounded-lg bg-surface-container-low border border-outline-variant text-body-sm text-on-surface-variant">
              Run <strong>RETAIN</strong> to store a buyer commitment or <strong>RECALL</strong> to inspect factual memories retrieved from Hindsight.
            </p>
          ) : (
            <div className="flex flex-col gap-2">
              {storedMemories.map((item) => (
                <div
                  key={item.id}
                  className="p-3 rounded-lg bg-surface-container-low border border-outline-variant flex items-start justify-between gap-3"
                >
                  <div>
                    <span className="font-mono text-mono-sm text-on-accent-container mr-2">
                      [{item.operation}]
                    </span>
                    <span className="text-body-sm text-on-surface">{item.content}</span>
                  </div>
                  <span className="font-mono text-mono-sm text-on-surface-variant shrink-0 tabular-nums">
                    {formatDateTime(item.timestamp)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </article>

        <article className="lg:col-span-5 fintech-card rounded-xl p-5 flex flex-col gap-3">
          <header className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Brain className="w-4 h-4 text-brand-cyan" aria-hidden="true" />
              <h3 className="font-headline text-headline-md text-on-surface">
                Generated AI Reflection Insight
              </h3>
            </div>
            <span className="px-2.5 py-0.5 rounded-full bg-cyan-container text-on-cyan-container font-mono text-mono-sm">
              REFLECT
            </span>
          </header>

          {reflectionOutput ? (
            <div className="p-4 rounded-lg bg-cyan-container/30 border border-brand-cyan/30 text-body-md text-on-surface leading-relaxed">
              {reflectionOutput}
            </div>
          ) : (
            <p className="p-4 rounded-lg bg-surface-container-low border border-outline-variant text-body-sm text-on-surface-variant">
              Run <strong>REFLECT</strong> to synthesize behavioral patterns and recommended follow-up cadence from stored buyer memories.
            </p>
          )}
        </article>
      </section>

      {/* Filter Bar for Logged Memory Events */}
      <section className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2">
          {(['all', 'RETAIN', 'RECALL', 'REFLECT'] as const).map((op) => {
            const active = timelineFilter === op;
            return (
              <button
                key={op}
                type="button"
                onClick={() => setTimelineFilter(op)}
                className={`px-3 py-1.5 rounded-lg font-label text-label-md transition-colors ${
                  active
                    ? 'bg-primary-container text-on-primary-container border border-brand-indigo/40'
                    : 'bg-surface-container border border-outline-variant text-on-surface-variant hover:text-on-surface'
                }`}
              >
                {op === 'all' ? 'All Events' : op}
              </button>
            );
          })}
          <label className="inline-flex items-center gap-2 ml-2 text-body-sm text-on-surface-variant cursor-pointer">
            <input
              type="checkbox"
              checked={scopeToBuyer}
              onChange={(e) => setScopeToBuyer(e.target.checked)}
              className="rounded bg-surface-container border-outline-variant text-primary"
            />
            <span>Filter to {selectedBuyer?.name || 'selected buyer'}</span>
          </label>
        </div>
        <span className="font-mono text-mono-sm text-on-surface-variant tabular-nums">
          {memoryEvents.length} logged events
        </span>
      </section>

      {/* Memory Timeline */}
      <section aria-label="Memory Activity Timeline" className="flex flex-col gap-3">
        {memoryEvents.length === 0 ? (
          <div className="fintech-card rounded-xl p-8 text-center">
            <p className="font-title text-title-md text-on-surface">No memory events match this filter</p>
            <p className="text-body-sm text-on-surface-variant mt-1">
              Execute RETAIN, RECALL, or REFLECT above once Hindsight is connected.
            </p>
          </div>
        ) : (
          memoryEvents.map((ev) => (
            <article
              key={ev.id}
              className="fintech-card rounded-xl p-5 flex flex-col gap-2"
            >
              <header className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded-full bg-accent-container text-on-accent-container font-mono text-mono-sm">
                    {ev.statusLabel || 'MEMORY'}
                  </span>
                  <h3 className="font-title text-title-md text-on-surface">{ev.title}</h3>
                </div>
                <span className="font-mono text-mono-sm text-on-surface-variant tabular-nums">
                  {formatDateTime(ev.createdAt)}
                </span>
              </header>
              <p className="font-body text-body-md text-on-surface-variant">{ev.description}</p>
            </article>
          ))
        )}
      </section>
    </div>
  );
}
