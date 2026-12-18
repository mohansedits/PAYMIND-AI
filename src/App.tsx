import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { AppShell, type NavPage } from './components/AppShell';
import { ErrorBoundary } from './components/ErrorBoundary';
import { api } from './lib/api';
import { formatErrorMessage } from './lib/errors';
import { ActivityPage } from './pages/ActivityPage';
import { AgentPage } from './pages/AgentPage';
import { BuyersPage } from './pages/BuyersPage';
import { DashboardPage } from './pages/DashboardPage';
import { InvoicesPage, type InvoiceStatusFilter } from './pages/InvoicesPage';
import { MemoryPage } from './pages/MemoryPage';
import { SettingsPage } from './pages/SettingsPage';
import type {
  ActivityLog,
  AppSettings,
  Buyer,
  DashboardStats,
  HealthResponse,
  Invoice,
} from './types/paymind';

const DEFAULT_SETTINGS: AppSettings = {
  operatorName: 'Rohan Mehta',
  businessName: 'Kinetix Supply Co.',
  replyToEmail: 'rohan@kinetixsupply.io',
  currency: 'INR',
  mandatoryHumanApproval: true,
  autoRetainCommitments: true,
};

export default function App() {
  const [activePage, setActivePage] = useState<NavPage>('dashboard');
  const [dashboardStats, setDashboardStats] = useState<DashboardStats | null>(null);
  const [buyers, setBuyers] = useState<Buyer[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [activity, setActivity] = useState<ActivityLog[]>([]);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [health, setHealth] = useState<HealthResponse | null>(null);

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Cross-page deep-link state
  const [selectedBuyerId, setSelectedBuyerId] = useState<number | null>(null);
  const [invoiceStatusFilter, setInvoiceStatusFilter] = useState<InvoiceStatusFilter>('all');
  const [agentTargetBuyerId, setAgentTargetBuyerId] = useState<number | null>(null);
  const [agentTargetInvoiceId, setAgentTargetInvoiceId] = useState<number | null>(null);
  const [memoryTargetBuyerId, setMemoryTargetBuyerId] = useState<number | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    setTimeout(() => {
      setToastMsg((curr) => (curr === msg ? null : curr));
    }, 3500);
  }, []);

  const refreshHealth = useCallback(async () => {
    try {
      const h = await api.getHealth();
      setHealth(h);
    } catch {
      // ignore background health failure
    }
  }, []);

  const refreshAll = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [statsRes, buyersRes, invoicesRes, activityRes, settingsRes, healthRes] =
        await Promise.all([
          api.getDashboardStats(),
          api.getBuyers(),
          api.getInvoices(),
          api.getActivity('all'),
          api.getSettings(),
          api.getHealth(),
        ]);

      setDashboardStats(statsRes);
      setBuyers(buyersRes);
      setInvoices(invoicesRes);
      setActivity(activityRes);
      setSettings(settingsRes);
      setHealth(healthRes);
    } catch (err) {
      setLoadError(formatErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshAll();
  }, [refreshAll]);

  const handleNavigate = (page: NavPage) => {
    if (page === 'invoices') {
      setInvoiceStatusFilter('all');
    }
    setActivePage(page);
  };

  const handleNavigateInvoicesWithFilter = (status: InvoiceStatusFilter) => {
    setInvoiceStatusFilter(status);
    setActivePage('invoices');
  };

  const handleOpenAgentForInvoice = (inv: Invoice) => {
    setAgentTargetBuyerId(inv.buyerId);
    setAgentTargetInvoiceId(inv.id);
    setActivePage('agent');
  };

  const handleOpenAgentForBuyer = (buyerId: number, invoiceId?: number) => {
    setAgentTargetBuyerId(buyerId);
    setAgentTargetInvoiceId(invoiceId ?? null);
    setActivePage('agent');
  };

  const handleOpenMemoryForBuyer = (buyerId: number) => {
    setMemoryTargetBuyerId(buyerId);
    setActivePage('memory');
  };

  const handleQuickSelectBuyer = (buyerId: number) => {
    setSelectedBuyerId(buyerId);
    setActivePage('buyers');
  };

  return (
    <ErrorBoundary>
      <AppShell
        activePage={activePage}
        onNavigate={handleNavigate}
        settings={settings}
        health={health}
        buyers={buyers}
        invoices={invoices}
        onQuickSelectBuyer={handleQuickSelectBuyer}
        onQuickOpenAgent={handleOpenAgentForBuyer}
      >
        {activePage === 'dashboard' && (
          <DashboardPage
            stats={dashboardStats}
            loading={loading}
            error={loadError}
            settings={settings}
            health={health}
            onRetry={refreshAll}
            onNavigate={handleNavigate}
            onNavigateInvoicesFilter={handleNavigateInvoicesWithFilter}
            onSelectBuyer={handleQuickSelectBuyer}
            onOpenAgentForInvoice={handleOpenAgentForInvoice}
          />
        )}

        {activePage === 'invoices' && (
          <InvoicesPage
            invoices={invoices}
            buyers={buyers}
            settings={settings}
            loading={loading}
            initialStatusFilter={invoiceStatusFilter}
            onRefreshAll={refreshAll}
            onToast={showToast}
            onOpenAgentForInvoice={handleOpenAgentForInvoice}
          />
        )}

        {activePage === 'buyers' && (
          <BuyersPage
            buyers={buyers}
            invoices={invoices}
            settings={settings}
            loading={loading}
            initialBuyerId={selectedBuyerId}
            onClearInitialBuyer={() => setSelectedBuyerId(null)}
            onRefreshAll={refreshAll}
            onToast={showToast}
            onOpenAgentForBuyer={(buyerId) => handleOpenAgentForBuyer(buyerId)}
            onOpenMemoryForBuyer={handleOpenMemoryForBuyer}
          />
        )}

        {activePage === 'agent' && (
          <AgentPage
            buyers={buyers}
            invoices={invoices}
            settings={settings}
            initialBuyerId={agentTargetBuyerId}
            initialInvoiceId={agentTargetInvoiceId}
            onRefreshAll={refreshAll}
            onToast={showToast}
          />
        )}

        {activePage === 'memory' && (
          <MemoryPage
            buyers={buyers}
            activity={activity}
            health={health}
            initialBuyerId={memoryTargetBuyerId}
            onRefreshAll={refreshAll}
            onToast={showToast}
          />
        )}

        {activePage === 'activity' && <ActivityPage activity={activity} loading={loading} />}

        {activePage === 'settings' && (
          <SettingsPage
            settings={settings}
            health={health}
            onRefreshHealth={refreshHealth}
            onSettingsUpdated={(updated) => setSettings(updated)}
            onToast={showToast}
          />
        )}
      </AppShell>

      {toastMsg && (
        <div
          role="status"
          className="fixed bottom-6 right-6 z-50 flex items-center gap-2.5 px-4 py-3 rounded-xl bg-success-container text-on-success-container border border-success/40 shadow-2xl"
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span className="font-label text-label-md">{toastMsg}</span>
        </div>
      )}
    </ErrorBoundary>
  );
}
