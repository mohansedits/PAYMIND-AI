import { useMemo, useState } from 'react';
import {
  Brain,
  CheckCircle2,
  ReceiptText,
  Search,
  ShieldCheck,
} from 'lucide-react';
import type { ActivityCategory, ActivityLog } from '../types/paymind';
import { formatDateTime } from '../lib/format';

interface ActivityPageProps {
  activity: ActivityLog[];
  loading: boolean;
}

export function ActivityPage({ activity, loading }: ActivityPageProps) {
  const [category, setCategory] = useState<'all' | ActivityCategory>('all');
  const [search, setSearch] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return activity.filter((ev) => {
      const matchesCat = category === 'all' || ev.category === category;
      const matchesSearch =
        !q ||
        ev.title.toLowerCase().includes(q) ||
        ev.description.toLowerCase().includes(q) ||
        ev.statusLabel.toLowerCase().includes(q);
      return matchesCat && matchesSearch;
    });
  }, [activity, category, search]);

  const styleForEvent = (ev: ActivityLog) => {
    if (ev.category === 'approval') {
      return {
        Icon: ShieldCheck,
        bg: 'bg-success-container text-on-success-container',
        badge: 'bg-success-container text-on-success-container',
      };
    }
    if (ev.category === 'memory') {
      return {
        Icon: Brain,
        bg: 'bg-accent-container text-on-accent-container',
        badge: 'bg-accent-container text-on-accent-container',
      };
    }
    if (ev.eventType === 'invoice_paid' || ev.eventType === 'payment_recorded') {
      return {
        Icon: CheckCircle2,
        bg: 'bg-success-container text-on-success-container',
        badge: 'bg-success-container text-on-success-container',
      };
    }
    return {
      Icon: ReceiptText,
      bg: 'bg-surface-container-high text-on-surface',
      badge: 'bg-primary-container text-on-primary-container',
    };
  };

  return (
    <div className="flex flex-col gap-5">
      {/* Search & Filter Chips */}
      <section className="fintech-card rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-2 bg-surface-container-low border border-outline-variant rounded-lg px-3 py-2 w-64 focus-within:border-brand-indigo">
            <Search className="w-4 h-4 text-on-surface-variant shrink-0" aria-hidden="true" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search audit events..."
              aria-label="Search activity log"
              className="bg-transparent border-none p-0 text-body-sm text-on-surface placeholder-on-surface-variant focus:outline-none focus:ring-0 w-full"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                ['all', 'All Events'],
                ['approval', 'Human Approvals'],
                ['memory', 'Memory & AI Events'],
                ['ledger', 'Invoices, Buyers & Payments'],
              ] as Array<['all' | ActivityCategory, string]>
            ).map(([key, label]) => {
              const active = category === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setCategory(key)}
                  className={`px-3 py-2 rounded-lg font-label text-label-md transition-colors ${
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
        <span className="font-mono text-mono-sm text-on-surface-variant tabular-nums">
          {filtered.length} {filtered.length === 1 ? 'event' : 'events'}
        </span>
      </section>

      {/* Activity Event Feed */}
      <section className="fintech-card rounded-xl divide-y divide-outline-variant">
        {loading && activity.length === 0 ? (
          <div className="p-6 flex flex-col gap-3">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-14 rounded-lg bg-surface-container-low animate-pulse" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-10 text-center">
            <p className="font-title text-title-md text-on-surface">No activity events found</p>
            <p className="text-body-sm text-on-surface-variant mt-1">
              Events appear here automatically as buyers, invoices, payments, and AI actions occur.
            </p>
          </div>
        ) : (
          filtered.map((ev) => {
            const style = styleForEvent(ev);
            const Icon = style.Icon;
            return (
              <div
                key={ev.id}
                className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-surface-container-high/50 transition-colors"
              >
                <div className="flex items-start gap-3.5 min-w-0">
                  <div
                    className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${style.bg}`}
                  >
                    <Icon className="w-4 h-4" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <p className="font-title text-title-md text-on-surface">{ev.title}</p>
                    <p className="font-body text-body-sm text-on-surface-variant mt-0.5">
                      {ev.description}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  {ev.statusLabel && (
                    <span
                      className={`px-2.5 py-0.5 rounded-full font-label text-label-sm ${style.badge}`}
                    >
                      {ev.statusLabel}
                    </span>
                  )}
                  <span className="font-mono text-mono-sm text-on-surface-variant tabular-nums">
                    {formatDateTime(ev.createdAt)}
                  </span>
                </div>
              </div>
            );
          })
        )}
      </section>
    </div>
  );
}
