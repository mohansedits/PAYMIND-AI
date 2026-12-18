import {
  AlertTriangle,
  ArrowUpRight,
  Bot,
  Brain,
  CheckCircle2,
  Clock,
  RefreshCw,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { NavPage } from '../components/AppShell';
import type { AppSettings, DashboardStats, HealthResponse, Invoice } from '../types/paymind';
import type { InvoiceStatusFilter } from './InvoicesPage';
import { formatCompactCurrency, formatCurrency, formatDateTime } from '../lib/format';

interface DashboardPageProps {
  stats: DashboardStats | null;
  loading: boolean;
  error: string | null;
  settings: AppSettings;
  health: HealthResponse | null;
  onRetry: () => void;
  onNavigate: (page: NavPage) => void;
  onNavigateInvoicesFilter: (status: InvoiceStatusFilter) => void;
  onSelectBuyer: (buyerId: number) => void;
  onOpenAgentForInvoice: (invoice: Invoice) => void;
}

export function DashboardPage({
  stats,
  loading,
  error,
  settings,
  health,
  onRetry,
  onNavigate,
  onNavigateInvoicesFilter,
  onSelectBuyer,
  onOpenAgentForInvoice,
}: DashboardPageProps) {
  if (loading && !stats) {
    return (
      <div className="flex flex-col gap-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="h-36 rounded-xl bg-surface-container border border-outline-variant p-6 animate-pulse"
            />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-5 h-80 rounded-xl bg-surface-container border border-outline-variant animate-pulse" />
          <div className="lg:col-span-4 h-80 rounded-xl bg-surface-container border border-outline-variant animate-pulse" />
          <div className="lg:col-span-3 h-80 rounded-xl bg-surface-container border border-outline-variant animate-pulse" />
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-7 h-72 rounded-xl bg-surface-container border border-outline-variant animate-pulse" />
          <div className="lg:col-span-5 h-72 rounded-xl bg-surface-container border border-outline-variant animate-pulse" />
        </div>
      </div>
    );
  }

  if (error && !stats) {
    return (
      <div className="fintech-card rounded-xl p-8 flex flex-col items-start gap-4">
        <div className="flex items-center gap-3 text-on-danger-container">
          <AlertTriangle className="w-6 h-6 shrink-0" aria-hidden="true" />
          <h2 className="font-headline text-headline-md">Failed to load receivables overview</h2>
        </div>
        <p className="text-body-md text-on-surface-variant">{error}</p>
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-primary text-on-primary hover:bg-brand-indigo font-label text-label-md transition-colors"
        >
          <RefreshCw className="w-4 h-4" aria-hidden="true" />
          <span>Retry</span>
        </button>
      </div>
    );
  }

  if (!stats) return null;

  const pieData = [
    { name: 'Collected', value: stats.totalCollected, color: '#10B981' },
    { name: 'Current Open', value: stats.currentOpenAmount, color: '#6366F1' },
    { name: 'Overdue', value: stats.overdueAmount, color: '#EF4444' },
  ].filter((d) => d.value > 0);

  const collectionActivities = stats.recentActivity
    .filter((a) => a.category === 'approval' || a.eventType.includes('payment') || a.eventType.includes('invoice'))
    .slice(0, 4);

  const buyerActivities = stats.recentActivity
    .filter((a) => a.buyerId !== null)
    .slice(0, 4);

  return (
    <div className="flex flex-col gap-6">
      {/* KPI Row — Clickable Cards */}
      <section aria-label="Key Financial Metrics" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 items-stretch">
        <button
          type="button"
          onClick={() => onNavigateInvoicesFilter('all')}
          className="fintech-card-interactive rounded-xl p-5 flex flex-col justify-between gap-3 text-left group"
        >
          <header className="flex items-center justify-between gap-2 w-full">
            <span className="font-label text-label-md text-on-surface-variant">Total Outstanding</span>
            <div className="w-8 h-8 rounded-lg bg-primary-container/80 text-brand-indigo flex items-center justify-center">
              <Wallet className="w-4 h-4" aria-hidden="true" />
            </div>
          </header>
          <div>
            <p className="font-headline text-display-lg-mobile lg:text-display-lg text-on-surface tabular-nums">
              {formatCurrency(stats.totalOutstanding, settings.currency)}
            </p>
            <div className="flex items-center justify-between mt-1.5">
              <span className="font-body text-body-sm text-on-surface-variant">
                Across {stats.openInvoiceCount} open {stats.openInvoiceCount === 1 ? 'invoice' : 'invoices'}
              </span>
              <ArrowUpRight className="w-4 h-4 text-on-surface-variant group-hover:text-brand-cyan transition-colors" aria-hidden="true" />
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigateInvoicesFilter('overdue')}
          className="fintech-card-interactive rounded-xl p-5 flex flex-col justify-between gap-3 text-left group"
        >
          <header className="flex items-center justify-between gap-2 w-full">
            <span className="font-label text-label-md text-on-surface-variant">Overdue Amount</span>
            <div className="w-8 h-8 rounded-lg bg-danger-container text-on-danger-container flex items-center justify-center">
              <AlertTriangle className="w-4 h-4" aria-hidden="true" />
            </div>
          </header>
          <div>
            <p className="font-headline text-display-lg-mobile lg:text-display-lg text-on-surface tabular-nums">
              {formatCurrency(stats.overdueAmount, settings.currency)}
            </p>
            <div className="flex items-center justify-between mt-1.5">
              <span className="font-body text-body-sm text-on-danger-container">
                {stats.overdueInvoiceCount}{' '}
                {stats.overdueInvoiceCount === 1 ? 'invoice' : 'invoices'} past due
              </span>
              <ArrowUpRight className="w-4 h-4 text-on-surface-variant group-hover:text-brand-cyan transition-colors" aria-hidden="true" />
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigateInvoicesFilter('paid')}
          className="fintech-card-interactive rounded-xl p-5 flex flex-col justify-between gap-3 text-left group"
        >
          <header className="flex items-center justify-between gap-2 w-full">
            <span className="font-label text-label-md text-on-surface-variant">Total Collected</span>
            <div className="w-8 h-8 rounded-lg bg-success-container text-success flex items-center justify-center">
              <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
            </div>
          </header>
          <div>
            <p className="font-headline text-display-lg-mobile lg:text-display-lg text-on-surface tabular-nums">
              {formatCurrency(stats.totalCollected, settings.currency)}
            </p>
            <div className="flex items-center justify-between mt-1.5">
              <span className="font-body text-body-sm text-success">
                {stats.paidInvoiceCount} settled {stats.paidInvoiceCount === 1 ? 'invoice' : 'invoices'}
              </span>
              <ArrowUpRight className="w-4 h-4 text-on-surface-variant group-hover:text-brand-cyan transition-colors" aria-hidden="true" />
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('buyers')}
          className="fintech-card-interactive rounded-xl p-5 flex flex-col justify-between gap-3 text-left group"
        >
          <header className="flex items-center justify-between gap-2 w-full">
            <span className="font-label text-label-md text-on-surface-variant">Collection Success Rate</span>
            <div className="w-8 h-8 rounded-lg bg-accent-container text-accent flex items-center justify-center">
              <TrendingUp className="w-4 h-4" aria-hidden="true" />
            </div>
          </header>
          <div>
            <p className="font-headline text-display-lg-mobile lg:text-display-lg text-on-surface tabular-nums">
              {stats.collectionSuccessRate.toFixed(1)}%
            </p>
            <div className="flex items-center justify-between mt-1.5">
              <span className="font-body text-body-sm text-on-accent-container">
                Collected vs. overdue exposure
              </span>
              <ArrowUpRight className="w-4 h-4 text-on-surface-variant group-hover:text-brand-cyan transition-colors" aria-hidden="true" />
            </div>
          </div>
        </button>
      </section>

      {/* Empty Ledger Prompt if zero invoices */}
      {stats.totalInvoiceCount === 0 && (
        <section className="fintech-card rounded-xl p-8 text-center flex flex-col items-center gap-3">
          <p className="font-title text-title-md text-on-surface">No invoices recorded yet</p>
          <p className="text-body-sm text-on-surface-variant max-w-md">
            Create buyers and invoices to start calculating live collection trends, overdue aging buckets, and AI collection strategies.
          </p>
          <button
            type="button"
            onClick={() => onNavigate('invoices')}
            className="px-4 py-2 rounded-lg bg-primary text-on-primary hover:bg-brand-indigo font-label text-label-md"
          >
            Go to Invoices
          </button>
        </section>
      )}

      {/* Charts Row: Monthly Collection Trends + Outstanding vs Collected + Overdue Distribution */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {/* Monthly Collection Trends */}
        <article className="lg:col-span-5 fintech-card rounded-xl p-5 flex flex-col justify-between gap-4">
          <header className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="font-headline text-headline-md text-on-surface">
                Monthly Collection Trends
              </h2>
              <p className="text-body-sm text-on-surface-variant">
                Collected payments vs. open receivables
              </p>
            </div>
            <div className="flex items-center gap-3 text-body-sm">
              <span className="inline-flex items-center gap-1.5 text-on-surface-variant">
                <span className="w-2.5 h-2.5 rounded-sm bg-brand-indigo" aria-hidden="true" />
                Collected
              </span>
              <span className="inline-flex items-center gap-1.5 text-on-surface-variant">
                <span className="w-2.5 h-2.5 rounded-sm bg-brand-cyan" aria-hidden="true" />
                Open
              </span>
            </div>
          </header>

          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={stats.monthlySeries} margin={{ top: 8, right: 8, left: -10, bottom: 0 }}>
                <defs>
                  <linearGradient id="collectedGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#6366F1" stopOpacity={0.4} />
                    <stop offset="95%" stopColor="#6366F1" stopOpacity={0.02} />
                  </linearGradient>
                  <linearGradient id="openGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#22D3EE" stopOpacity={0.32} />
                    <stop offset="95%" stopColor="#22D3EE" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#26334D" vertical={false} />
                <XAxis
                  dataKey="monthLabel"
                  tick={{ fill: '#94A3B8', fontSize: 11, fontFamily: 'Source Code Pro' }}
                  axisLine={{ stroke: '#26334D' }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: '#94A3B8', fontSize: 11, fontFamily: 'Source Code Pro' }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => formatCompactCurrency(Number(v), settings.currency)}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#151F35',
                    border: '1px solid #26334D',
                    borderRadius: '10px',
                    color: '#F8FAFC',
                    fontSize: '12px',
                  }}
                  formatter={(value, name) => [
                    formatCurrency(Number(value ?? 0), settings.currency),
                    name === 'collected' ? 'Collected' : 'Outstanding',
                  ]}
                />
                <Area
                  type="monotone"
                  dataKey="collected"
                  stroke="#6366F1"
                  strokeWidth={2}
                  fill="url(#collectedGrad)"
                />
                <Area
                  type="monotone"
                  dataKey="outstanding"
                  stroke="#22D3EE"
                  strokeWidth={2}
                  fill="url(#openGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </article>

        {/* Outstanding vs Collected Donut */}
        <article className="lg:col-span-4 fintech-card rounded-xl p-5 flex flex-col justify-between gap-4">
          <header className="flex items-start justify-between gap-2">
            <div>
              <h2 className="font-headline text-headline-md text-on-surface">
                Outstanding vs. Collected
              </h2>
              <p className="text-body-sm text-on-surface-variant">
                Billed: <span className="font-mono text-on-surface tabular-nums">{formatCurrency(stats.totalBilled, settings.currency)}</span>
              </p>
            </div>
          </header>

          <div className="h-44 w-full flex items-center justify-center">
            {pieData.length === 0 ? (
              <p className="text-body-sm text-on-surface-variant">No billed volume yet.</p>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={pieData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={48}
                    outerRadius={72}
                    paddingAngle={3}
                    stroke="none"
                  >
                    {pieData.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#151F35',
                      border: '1px solid #26334D',
                      borderRadius: '10px',
                      color: '#F8FAFC',
                      fontSize: '12px',
                    }}
                    formatter={(value) => formatCurrency(Number(value ?? 0), settings.currency)}
                  />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>

          <div className="flex flex-col gap-1.5 text-body-sm">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-2 text-on-surface-variant">
                <span className="w-2.5 h-2.5 rounded-full bg-success" aria-hidden="true" />
                Collected ({stats.collectedPct}%)
              </span>
              <span className="font-mono text-on-surface tabular-nums">
                {formatCurrency(stats.totalCollected, settings.currency)}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-2 text-on-surface-variant">
                <span className="w-2.5 h-2.5 rounded-full bg-brand-indigo" aria-hidden="true" />
                Current Open ({stats.currentOpenPct}%)
              </span>
              <span className="font-mono text-on-surface tabular-nums">
                {formatCurrency(stats.currentOpenAmount, settings.currency)}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-2 text-on-surface-variant">
                <span className="w-2.5 h-2.5 rounded-full bg-danger" aria-hidden="true" />
                Overdue ({stats.overduePct}%)
              </span>
              <span className="font-mono text-on-danger-container tabular-nums">
                {formatCurrency(stats.overdueAmount, settings.currency)}
              </span>
            </div>
          </div>
        </article>

        {/* Overdue Invoice Distribution by Aging Bucket */}
        <article className="lg:col-span-3 fintech-card rounded-xl p-5 flex flex-col justify-between gap-4">
          <header>
            <h2 className="font-headline text-headline-md text-on-surface">
              Overdue Aging
            </h2>
            <p className="text-body-sm text-on-surface-variant">
              Distribution by days past due
            </p>
          </header>

          <div className="h-44 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={stats.overdueDistribution} margin={{ top: 8, right: 4, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#26334D" vertical={false} />
                <XAxis
                  dataKey="bucket"
                  tick={{ fill: '#94A3B8', fontSize: 10, fontFamily: 'Source Code Pro' }}
                  axisLine={{ stroke: '#26334D' }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: '#94A3B8', fontSize: 10, fontFamily: 'Source Code Pro' }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => formatCompactCurrency(Number(v), settings.currency)}
                />
                <Tooltip
                  cursor={{ fill: 'rgba(239, 68, 68, 0.08)' }}
                  contentStyle={{
                    backgroundColor: '#151F35',
                    border: '1px solid #26334D',
                    borderRadius: '10px',
                    color: '#F8FAFC',
                    fontSize: '12px',
                  }}
                  formatter={(value) => [
                    formatCurrency(Number(value ?? 0), settings.currency),
                    'Overdue Exposure',
                  ]}
                />
                <Bar dataKey="amount" fill="#EF4444" radius={[4, 4, 0, 0]} maxBarSize={28} />
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="flex flex-col gap-1 text-body-sm">
            {stats.overdueDistribution.map((b) => (
              <div key={b.bucket} className="flex items-center justify-between text-on-surface-variant">
                <span>{b.bucket}</span>
                <span className="font-mono text-mono-sm text-on-surface tabular-nums">
                  {b.count} inv · {formatCompactCurrency(b.amount, settings.currency)}
                </span>
              </div>
            ))}
          </div>
        </article>
      </section>

      {/* AI Agent & Hindsight Memory Activity Summaries */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <button
          type="button"
          onClick={() => onNavigate('agent')}
          className="fintech-card-interactive rounded-xl p-5 flex flex-col gap-4 text-left group"
        >
          <header className="flex items-center justify-between gap-3 w-full">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-lg bg-primary-container text-brand-indigo flex items-center justify-center">
                <Bot className="w-5 h-5" aria-hidden="true" />
              </div>
              <div>
                <h2 className="font-headline text-headline-md text-on-surface">
                  AI Agent Activity Summary
                </h2>
                <p className="text-body-sm text-on-surface-variant">
                  Provider: {health?.activeAiProvider && health.activeAiProvider !== 'none'
                    ? health.activeAiProvider.toUpperCase()
                    : 'Not Configured'}
                </p>
              </div>
            </div>
            <ArrowUpRight className="w-4 h-4 text-on-surface-variant group-hover:text-brand-cyan shrink-0" aria-hidden="true" />
          </header>

          <div className="grid grid-cols-3 gap-3">
            <div className="p-3 rounded-lg bg-surface-container-low border border-outline-variant">
              <p className="text-body-sm text-on-surface-variant">Total Runs</p>
              <p className="font-mono text-title-md text-on-surface tabular-nums mt-0.5">
                {stats.agentSummary.totalRuns}
              </p>
            </div>
            <div className="p-3 rounded-lg bg-surface-container-low border border-outline-variant">
              <p className="text-body-sm text-on-surface-variant">Pending Sign-Off</p>
              <p className="font-mono text-title-md text-warning tabular-nums mt-0.5">
                {stats.agentSummary.awaitingApproval}
              </p>
            </div>
            <div className="p-3 rounded-lg bg-surface-container-low border border-outline-variant">
              <p className="text-body-sm text-on-surface-variant">Approved</p>
              <p className="font-mono text-title-md text-success tabular-nums mt-0.5">
                {stats.agentSummary.approvedCount}
              </p>
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('memory')}
          className="fintech-card-interactive rounded-xl p-5 flex flex-col gap-4 text-left group"
        >
          <header className="flex items-center justify-between gap-3 w-full">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-lg bg-accent-container text-accent flex items-center justify-center">
                <Brain className="w-5 h-5" aria-hidden="true" />
              </div>
              <div>
                <h2 className="font-headline text-headline-md text-on-surface">
                  Hindsight Memory Activity Summary
                </h2>
                <p className="text-body-sm text-on-surface-variant">
                  Server: {health?.hindsight.label || 'Checking...'}
                </p>
              </div>
            </div>
            <ArrowUpRight className="w-4 h-4 text-on-surface-variant group-hover:text-brand-cyan shrink-0" aria-hidden="true" />
          </header>

          <div className="grid grid-cols-3 gap-3">
            <div className="p-3 rounded-lg bg-surface-container-low border border-outline-variant">
              <p className="text-body-sm text-on-surface-variant">RETAIN</p>
              <p className="font-mono text-title-md text-success tabular-nums mt-0.5">
                {stats.memorySummary.retainCount}
              </p>
            </div>
            <div className="p-3 rounded-lg bg-surface-container-low border border-outline-variant">
              <p className="text-body-sm text-on-surface-variant">RECALL</p>
              <p className="font-mono text-title-md text-accent tabular-nums mt-0.5">
                {stats.memorySummary.recallCount}
              </p>
            </div>
            <div className="p-3 rounded-lg bg-surface-container-low border border-outline-variant">
              <p className="text-body-sm text-on-surface-variant">REFLECT</p>
              <p className="font-mono text-title-md text-brand-cyan tabular-nums mt-0.5">
                {stats.memorySummary.reflectCount}
              </p>
            </div>
          </div>
        </button>
      </section>

      {/* Bottom Grid: Overdue Queue + Activity Feeds + Buyer Reliability */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Overdue Invoices Table */}
        <article className="lg:col-span-7 fintech-card rounded-xl p-5 flex flex-col gap-4">
          <header className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-headline text-headline-md text-on-surface">
                Priority Overdue Queue
              </h2>
              <p className="text-body-sm text-on-surface-variant">
                Click any overdue invoice to launch the AI Collections Agent
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateInvoicesFilter('overdue')}
              className="font-label text-label-md text-on-primary-container hover:underline shrink-0"
            >
              View all overdue
            </button>
          </header>

          {stats.overdueInvoices.length === 0 ? (
            <div className="p-8 rounded-lg bg-surface-container-low border border-outline-variant text-center">
              <p className="font-title text-title-md text-on-surface">All invoices are current</p>
              <p className="text-body-sm text-on-surface-variant mt-1">
                No overdue balances found in the ledger.
              </p>
            </div>
          ) : (
            <div className="w-full overflow-x-auto border border-outline-variant rounded-lg">
              <table className="w-full text-left border-collapse">
                <thead className="bg-surface-container-low border-b border-outline-variant">
                  <tr>
                    <th scope="col" className="px-4 py-2.5 text-on-surface-variant font-label text-label-md">
                      Invoice
                    </th>
                    <th scope="col" className="px-4 py-2.5 text-on-surface-variant font-label text-label-md">
                      Buyer
                    </th>
                    <th scope="col" className="px-4 py-2.5 text-on-surface-variant font-label text-label-md">
                      Aging
                    </th>
                    <th scope="col" className="px-4 py-2.5 text-on-surface-variant font-label text-label-md text-right">
                      Outstanding
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant">
                  {stats.overdueInvoices.slice(0, 6).map((inv) => (
                    <tr
                      key={inv.id}
                      onClick={() => onOpenAgentForInvoice(inv)}
                      className="hover:bg-surface-container-high/80 transition-colors cursor-pointer"
                    >
                      <td className="px-4 py-3 font-mono text-mono-md text-on-surface tabular-nums whitespace-nowrap">
                        {inv.invoiceNumber}
                      </td>
                      <td className="px-4 py-3 font-body text-body-md text-on-surface">
                        {inv.buyerName}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full font-label text-label-sm ${
                            inv.daysOverdue >= 15
                              ? 'bg-danger-container text-on-danger-container'
                              : 'bg-warning-container text-on-warning-container'
                          }`}
                        >
                          <Clock className="w-3 h-3" aria-hidden="true" />
                          {inv.daysOverdue}d overdue
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-mono-md text-on-surface tabular-nums whitespace-nowrap">
                        {formatCurrency(inv.outstandingAmount, settings.currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </article>

        {/* Right Stack: Recent Collection & Buyer Activities + Buyer Reliability */}
        <div className="lg:col-span-5 flex flex-col gap-4">
          <article className="fintech-card rounded-xl p-5 flex flex-col gap-3">
            <header className="flex items-center justify-between gap-2">
              <h2 className="font-headline text-headline-md text-on-surface">
                Recent Collection &amp; Buyer Activity
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('activity')}
                className="font-label text-label-md text-on-primary-container hover:underline shrink-0"
              >
                Full log
              </button>
            </header>

            {collectionActivities.length === 0 && buyerActivities.length === 0 ? (
              <p className="p-3 rounded-lg bg-surface-container-low border border-outline-variant text-body-sm text-on-surface-variant">
                No recent collection or buyer events recorded yet.
              </p>
            ) : (
              <ul className="flex flex-col gap-2">
                {stats.recentActivity.slice(0, 4).map((ev) => (
                  <li
                    key={ev.id}
                    className="flex items-start justify-between gap-3 p-3 rounded-lg bg-surface-container-low border border-outline-variant"
                  >
                    <div className="min-w-0">
                      <p className="font-label text-label-md text-on-surface truncate">{ev.title}</p>
                      <p className="font-body text-body-sm text-on-surface-variant line-clamp-2 mt-0.5">
                        {ev.description}
                      </p>
                    </div>
                    <div className="flex flex-col items-end shrink-0 gap-1">
                      {ev.statusLabel && (
                        <span className="px-2 py-0.5 rounded-full bg-primary-container text-on-primary-container font-mono text-mono-sm">
                          {ev.statusLabel}
                        </span>
                      )}
                      <span className="font-mono text-mono-sm text-on-surface-variant tabular-nums">
                        {formatDateTime(ev.createdAt)}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </article>

          <article className="fintech-card rounded-xl p-5 flex flex-col gap-3">
            <header className="flex items-center justify-between">
              <h2 className="font-headline text-headline-md text-on-surface">
                Buyer Payment Reliability
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('buyers')}
                className="font-label text-label-md text-on-primary-container hover:underline"
              >
                Directory
              </button>
            </header>
            <div className="flex flex-col gap-2.5">
              {stats.buyerReliability.slice(0, 4).map((b) => {
                const barColor =
                  b.reliabilityScore >= 85
                    ? 'bg-success'
                    : b.reliabilityScore >= 70
                      ? 'bg-warning'
                      : 'bg-danger';
                const textColor =
                  b.reliabilityScore >= 85
                    ? 'text-success'
                    : b.reliabilityScore >= 70
                      ? 'text-warning'
                      : 'text-on-danger-container';
                return (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => onSelectBuyer(b.id)}
                    className="flex flex-col gap-1.5 text-left p-2 rounded-lg hover:bg-surface-container-high/60 transition-colors"
                  >
                    <div className="flex items-center justify-between text-body-sm w-full">
                      <span className="text-on-surface truncate">{b.name}</span>
                      <span className={`font-mono text-mono-sm tabular-nums ${textColor}`}>
                        {b.reliabilityScore}%
                      </span>
                    </div>
                    <div className="w-full h-1.5 rounded-full bg-surface-container-highest overflow-hidden">
                      <div
                        className={`h-full rounded-full ${barColor}`}
                        style={{ width: `${b.reliabilityScore}%` }}
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          </article>
        </div>
      </section>
    </div>
  );
}
