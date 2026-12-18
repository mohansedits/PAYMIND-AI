import { useMemo, useState } from 'react';
import {
  Bell,
  Bot,
  Brain,
  Calendar,
  ChevronRight,
  History,
  LayoutDashboard,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  ReceiptText,
  Search,
  Settings,
  ShieldCheck,
  Users,
  X,
  type LucideIcon,
} from 'lucide-react';
import type { AppSettings, Buyer, HealthResponse, Invoice } from '../types/paymind';
import { formatCurrency, getInitials } from '../lib/format';

export type NavPage =
  | 'dashboard'
  | 'buyers'
  | 'invoices'
  | 'agent'
  | 'memory'
  | 'activity'
  | 'settings';

interface NavItem {
  id: NavPage;
  label: string;
  breadcrumb: string;
  headline: string;
  subtitle: string;
  Icon: LucideIcon;
}

export const NAV_ITEMS: NavItem[] = [
  {
    id: 'dashboard',
    label: 'Overview',
    breadcrumb: 'Overview',
    headline: 'Receivables Overview',
    subtitle: 'Live SQLite ledger, aging exposure, and collections momentum',
    Icon: LayoutDashboard,
  },
  {
    id: 'buyers',
    label: 'Buyers',
    breadcrumb: 'Buyers',
    headline: 'Buyer Directory',
    subtitle: 'Account reliability, outstanding exposure, payment history, and buyer memory',
    Icon: Users,
  },
  {
    id: 'invoices',
    label: 'Invoices',
    breadcrumb: 'Invoices',
    headline: 'Invoice Ledger',
    subtitle: 'Track receivables, partial settlements, due dates, and collection queues',
    Icon: ReceiptText,
  },
  {
    id: 'agent',
    label: 'AI Collections Agent',
    breadcrumb: 'AI Collections Agent',
    headline: 'AI Collections Agent',
    subtitle: '6-stage memory-aware collection strategy and human-approved reminder drafts',
    Icon: Bot,
  },
  {
    id: 'memory',
    label: 'Buyer Memory',
    breadcrumb: 'Buyer Memory',
    headline: 'Hindsight Persistent Memory',
    subtitle: 'RETAIN commitments, RECALL payment history, and REFLECT behavioral patterns',
    Icon: Brain,
  },
  {
    id: 'activity',
    label: 'Activity',
    breadcrumb: 'Activity',
    headline: 'Audit & Event Log',
    subtitle: 'Complete timeline of human approvals, memory calls, and ledger transactions',
    Icon: History,
  },
  {
    id: 'settings',
    label: 'Settings',
    breadcrumb: 'Settings',
    headline: 'System & Preferences',
    subtitle: 'Operator profile, currency formatting, safety rails, and live service health',
    Icon: Settings,
  },
];

interface AppShellProps {
  activePage: NavPage;
  onNavigate: (page: NavPage) => void;
  settings: AppSettings;
  health: HealthResponse | null;
  buyers: Buyer[];
  invoices: Invoice[];
  onQuickSelectBuyer: (buyerId: number) => void;
  onQuickOpenAgent: (buyerId: number, invoiceId?: number) => void;
  children: React.ReactNode;
}

export function AppShell({
  activePage,
  onNavigate,
  settings,
  health,
  buyers,
  invoices,
  onQuickSelectBuyer,
  onQuickOpenAgent,
  children,
}: AppShellProps) {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [globalQuery, setGlobalQuery] = useState('');
  const [notifOpen, setNotifOpen] = useState(false);

  const currentNav = NAV_ITEMS.find((n) => n.id === activePage) || NAV_ITEMS[0];

  const overdueInvoices = useMemo(
    () =>
      invoices
        .filter((inv) => inv.isOverdue && inv.status !== 'paid')
        .sort((a, b) => b.daysOverdue - a.daysOverdue),
    [invoices],
  );

  const searchResults = useMemo(() => {
    const q = globalQuery.trim().toLowerCase();
    if (!q) return { buyers: [] as Buyer[], invoices: [] as Invoice[] };
    return {
      buyers: buyers
        .filter(
          (b) =>
            b.name.toLowerCase().includes(q) ||
            b.email.toLowerCase().includes(q) ||
            b.companyName.toLowerCase().includes(q),
        )
        .slice(0, 4),
      invoices: invoices
        .filter(
          (inv) =>
            inv.invoiceNumber.toLowerCase().includes(q) ||
            inv.buyerName.toLowerCase().includes(q),
        )
        .slice(0, 5),
    };
  }, [globalQuery, buyers, invoices]);

  const todayFormatted = useMemo(
    () =>
      new Date().toLocaleDateString('en-IN', {
        month: 'short',
        day: '2-digit',
        year: 'numeric',
      }),
    [],
  );

  const handleNavClick = (page: NavPage) => {
    onNavigate(page);
    setMobileMenuOpen(false);
  };

  const stackConnectedCount = useMemo(() => {
    if (!health) return 0;
    return [health.backend, health.database, health.groq, health.gemini, health.hindsight].filter(
      (s) => s.status === 'connected',
    ).length;
  }, [health]);

  return (
    <div className="min-h-screen flex bg-surface text-on-surface">
      {/* Desktop Collapsible Sidebar */}
      <aside
        className={`hidden lg:flex flex-col justify-between shrink-0 min-h-screen bg-surface-container-low/95 backdrop-blur-md border-r border-outline-variant transition-[width] duration-150 ${
          sidebarCollapsed ? 'w-[76px]' : 'w-64'
        }`}
      >
        <div className="flex flex-col">
          {/* Brand Header */}
          <div className="h-16 px-4 flex items-center justify-between border-b border-outline-variant">
            <button
              type="button"
              onClick={() => handleNavClick('dashboard')}
              className="flex items-center gap-2.5 min-w-0 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-indigo rounded"
            >
              <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-primary via-brand-indigo to-accent flex items-center justify-center shrink-0 shadow-sm">
                <Brain className="w-4 h-4 text-on-primary" aria-hidden="true" />
              </div>
              {!sidebarCollapsed && (
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="font-headline text-title-md text-on-surface tracking-tight whitespace-nowrap">
                    PAYMIND
                  </span>
                  <span className="px-1.5 py-0.5 rounded bg-cyan-container text-on-cyan-container border border-brand-cyan/30 font-mono text-mono-sm">
                    AI
                  </span>
                </div>
              )}
            </button>
            <button
              type="button"
              onClick={() => setSidebarCollapsed((c) => !c)}
              aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              aria-expanded={!sidebarCollapsed}
              className="inline-flex items-center justify-center w-8 h-8 rounded-md text-on-surface-variant hover:text-on-surface hover:bg-surface-container transition-colors"
            >
              {sidebarCollapsed ? (
                <PanelLeftOpen className="w-4 h-4" aria-hidden="true" />
              ) : (
                <PanelLeftClose className="w-4 h-4" aria-hidden="true" />
              )}
            </button>
          </div>

          {/* Navigation Links */}
          <nav aria-label="Primary Navigation" className="p-2.5 flex flex-col gap-1">
            {NAV_ITEMS.map((item) => {
              const active = item.id === activePage;
              const Icon = item.Icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavClick(item.id)}
                  aria-current={active ? 'page' : undefined}
                  title={item.label}
                  className={`group flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg text-left transition-all whitespace-nowrap ${
                    active
                      ? 'bg-gradient-to-r from-primary-container to-primary-container/60 text-on-primary-container border border-brand-indigo/40 shadow-sm'
                      : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-container border border-transparent'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Icon
                      className={`w-[18px] h-[18px] shrink-0 transition-colors ${
                        active ? 'text-brand-cyan' : 'text-on-surface-variant group-hover:text-on-surface'
                      }`}
                      aria-hidden="true"
                    />
                    {!sidebarCollapsed && (
                      <span className="font-label text-label-md truncate">{item.label}</span>
                    )}
                  </div>
                  {!sidebarCollapsed && item.id === 'invoices' && overdueInvoices.length > 0 && (
                    <span className="px-1.5 py-0.5 rounded bg-danger-container text-on-danger-container font-mono text-mono-sm tabular-nums">
                      {overdueInvoices.length}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Sidebar Footer */}
        {!sidebarCollapsed && (
          <div className="p-3 border-t border-outline-variant flex flex-col gap-2">
            <div className="px-3 py-2 rounded-lg bg-surface-container border border-outline-variant/80 flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-success shrink-0" aria-hidden="true" />
              <div className="min-w-0">
                <p className="font-label text-label-sm text-on-surface">Human Approval Lock</p>
                <p className="text-body-sm text-on-surface-variant truncate">Drafts require sign-off</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => handleNavClick('settings')}
              className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-surface-container border border-outline-variant hover:bg-surface-container-high transition-colors text-left"
            >
              <span className="font-body text-body-sm text-on-surface-variant truncate">
                Stack Health
              </span>
              <span className="font-mono text-mono-sm text-on-cyan-container tabular-nums shrink-0">
                {health ? `${stackConnectedCount}/5` : '...'}
              </span>
            </button>
          </div>
        )}
      </aside>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-surface/80 backdrop-blur-sm"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative z-10 w-72 max-w-full bg-surface-container-low border-r border-outline-variant min-h-screen flex flex-col">
            <header className="h-16 flex items-center justify-between px-4 border-b border-outline-variant">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-primary via-brand-indigo to-accent flex items-center justify-center">
                  <Brain className="w-4 h-4 text-on-primary" aria-hidden="true" />
                </div>
                <span className="font-headline text-title-md text-on-surface">PAYMIND AI</span>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close navigation"
                className="inline-flex items-center justify-center w-8 h-8 rounded-md text-on-surface-variant hover:text-on-surface hover:bg-surface-container"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </header>
            <nav aria-label="Mobile Navigation" className="p-2.5 flex flex-col gap-1">
              {NAV_ITEMS.map((item) => {
                const active = item.id === activePage;
                const Icon = item.Icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNavClick(item.id)}
                    aria-current={active ? 'page' : undefined}
                    className={`flex items-center gap-2.5 px-3 py-2.5 rounded-lg font-label text-label-md text-left ${
                      active
                        ? 'bg-primary-container text-on-primary-container border border-brand-indigo/40'
                        : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-container'
                    }`}
                  >
                    <Icon className="w-[18px] h-[18px] shrink-0" aria-hidden="true" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </div>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Navigation Bar */}
        <header className="sticky top-0 z-30 h-16 bg-surface-container-low/85 backdrop-blur-md border-b border-outline-variant px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation"
              className="lg:hidden inline-flex items-center justify-center w-9 h-9 rounded-lg bg-surface-container border border-outline-variant text-on-surface-variant hover:text-on-surface"
            >
              <Menu className="w-5 h-5" aria-hidden="true" />
            </button>
            <div className="flex flex-col min-w-0">
              <div className="flex items-center gap-1 text-body-sm text-on-surface-variant">
                <span>PAYMIND AI</span>
                <ChevronRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span className="text-on-surface truncate">{currentNav.breadcrumb}</span>
              </div>
              <h1 className="font-headline text-headline-md text-on-surface truncate">
                {currentNav.headline}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Global Search with Quick-Jump Popover */}
            <div className="relative hidden md:block">
              <div className="flex items-center gap-2 bg-surface-container border border-outline-variant rounded-lg px-3 py-1.5 w-64 focus-within:border-brand-indigo transition-colors">
                <Search className="w-4 h-4 text-on-surface-variant shrink-0" aria-hidden="true" />
                <input
                  type="search"
                  value={globalQuery}
                  onChange={(e) => setGlobalQuery(e.target.value)}
                  placeholder="Search invoices, buyers..."
                  aria-label="Global search"
                  className="bg-transparent border-none p-0 text-body-sm text-on-surface placeholder-on-surface-variant focus:outline-none focus:ring-0 w-full"
                />
              </div>

              {globalQuery.trim() && (
                <div className="absolute right-0 mt-2 w-80 bg-surface-container border border-outline-variant rounded-xl shadow-2xl p-3 z-50 flex flex-col gap-2">
                  {searchResults.buyers.length === 0 && searchResults.invoices.length === 0 ? (
                    <p className="text-body-sm text-on-surface-variant px-2 py-1">
                      No matching buyers or invoices.
                    </p>
                  ) : (
                    <>
                      {searchResults.buyers.length > 0 && (
                        <div>
                          <p className="text-label-sm text-on-surface-variant px-2 pb-1">Buyers</p>
                          {searchResults.buyers.map((b) => (
                            <button
                              key={b.id}
                              type="button"
                              onClick={() => {
                                setGlobalQuery('');
                                onQuickSelectBuyer(b.id);
                              }}
                              className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-surface-container-high flex items-center justify-between text-body-sm transition-colors"
                            >
                              <span className="text-on-surface truncate">{b.name}</span>
                              <span className="font-mono text-mono-sm text-on-surface-variant tabular-nums">
                                {formatCurrency(b.outstandingBalance, settings.currency)}
                              </span>
                            </button>
                          ))}
                        </div>
                      )}
                      {searchResults.invoices.length > 0 && (
                        <div>
                          <p className="text-label-sm text-on-surface-variant px-2 pb-1">Invoices</p>
                          {searchResults.invoices.map((inv) => (
                            <button
                              key={inv.id}
                              type="button"
                              onClick={() => {
                                setGlobalQuery('');
                                handleNavClick('invoices');
                              }}
                              className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-surface-container-high flex items-center justify-between text-body-sm transition-colors"
                            >
                              <span className="font-mono text-on-surface">{inv.invoiceNumber}</span>
                              <span className="text-on-surface-variant truncate ml-2">
                                {inv.buyerName}
                              </span>
                            </button>
                          ))}
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}
            </div>

            {/* Currency & Current Date */}
            <div className="hidden xl:flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-surface-container border border-outline-variant text-on-surface-variant">
              <span className="font-mono text-mono-sm text-on-cyan-container">{settings.currency}</span>
            </div>

            <div className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-surface-container border border-outline-variant text-on-surface-variant">
              <Calendar className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span className="font-mono text-mono-sm tabular-nums whitespace-nowrap">
                {todayFormatted}
              </span>
            </div>

            {/* Notifications Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((o) => !o)}
                aria-label={`Notifications (${overdueInvoices.length} overdue)`}
                className="relative inline-flex items-center justify-center w-9 h-9 rounded-lg bg-surface-container border border-outline-variant text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high transition-colors"
              >
                <Bell className="w-4 h-4" aria-hidden="true" />
                {overdueInvoices.length > 0 && (
                  <span className="absolute -top-1 -right-1 inline-flex items-center justify-center min-w-4 h-4 px-1 rounded-full bg-danger text-on-primary font-label text-label-sm tabular-nums">
                    {overdueInvoices.length}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 bg-surface-container border border-outline-variant rounded-xl shadow-2xl p-3 z-50">
                  <div className="flex items-center justify-between pb-2 mb-2 border-b border-outline-variant">
                    <span className="font-title text-title-md text-on-surface">
                      Overdue Alerts ({overdueInvoices.length})
                    </span>
                    <button
                      type="button"
                      onClick={() => setNotifOpen(false)}
                      className="text-body-sm text-on-surface-variant hover:text-on-surface"
                    >
                      Close
                    </button>
                  </div>
                  {overdueInvoices.length === 0 ? (
                    <p className="text-body-sm text-on-surface-variant py-2">
                      No overdue invoices require attention.
                    </p>
                  ) : (
                    <div className="flex flex-col gap-1.5 max-h-64 overflow-y-auto">
                      {overdueInvoices.map((inv) => (
                        <button
                          key={inv.id}
                          type="button"
                          onClick={() => {
                            setNotifOpen(false);
                            onQuickOpenAgent(inv.buyerId, inv.id);
                          }}
                          className="w-full text-left p-2.5 rounded-lg bg-surface-container-low border border-outline-variant hover:bg-surface-container-high transition-colors"
                        >
                          <div className="flex items-center justify-between text-body-sm">
                            <span className="font-mono text-on-surface">{inv.invoiceNumber}</span>
                            <span className="text-on-danger-container font-label text-label-sm">
                              {inv.daysOverdue}d overdue
                            </span>
                          </div>
                          <div className="flex items-center justify-between text-body-sm text-on-surface-variant mt-0.5">
                            <span className="truncate">{inv.buyerName}</span>
                            <span className="font-mono tabular-nums">
                              {formatCurrency(inv.outstandingAmount, settings.currency)}
                            </span>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* User Profile */}
            <button
              type="button"
              onClick={() => handleNavClick('settings')}
              className="flex items-center gap-2 pl-2 pr-3 py-1 rounded-lg bg-surface-container border border-outline-variant hover:bg-surface-container-high transition-colors whitespace-nowrap shrink-0"
            >
              <div className="w-7 h-7 rounded-full bg-gradient-to-br from-primary to-accent text-on-primary flex items-center justify-center font-label text-label-sm">
                {getInitials(settings.operatorName)}
              </div>
              <div className="hidden xl:flex flex-col text-left">
                <span className="font-label text-label-md text-on-surface">
                  {settings.operatorName}
                </span>
                <span className="font-body text-body-sm text-on-surface-variant">
                  {settings.businessName}
                </span>
              </div>
            </button>
          </div>
        </header>

        {/* Main Content */}
        <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto flex flex-col gap-6">
          {children}
        </main>
      </div>
    </div>
  );
}
