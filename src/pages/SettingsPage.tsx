import { useEffect, useState } from 'react';
import {
  Bot,
  Brain,
  Database,
  RefreshCw,
  Server,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import type { AppSettings, CurrencyCode, HealthResponse, ServiceHealth } from '../types/paymind';
import { api } from '../lib/api';
import { formatErrorMessage } from '../lib/errors';

interface SettingsPageProps {
  settings: AppSettings;
  health: HealthResponse | null;
  onRefreshHealth: () => Promise<void>;
  onSettingsUpdated: (updated: AppSettings) => void;
  onToast: (msg: string) => void;
}

export function SettingsPage({
  settings,
  health,
  onRefreshHealth,
  onSettingsUpdated,
  onToast,
}: SettingsPageProps) {
  const [operatorName, setOperatorName] = useState(settings.operatorName);
  const [businessName, setBusinessName] = useState(settings.businessName);
  const [replyToEmail, setReplyToEmail] = useState(settings.replyToEmail);
  const [currency, setCurrency] = useState<CurrencyCode>(settings.currency);
  const [autoRetain, setAutoRetain] = useState(settings.autoRetainCommitments);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [probing, setProbing] = useState(false);

  useEffect(() => {
    setOperatorName(settings.operatorName);
    setBusinessName(settings.businessName);
    setReplyToEmail(settings.replyToEmail);
    setCurrency(settings.currency);
    setAutoRetain(settings.autoRetainCommitments);
  }, [settings]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setError(null);
    setSaving(true);
    try {
      const updated = await api.updateSettings({
        operatorName: operatorName.trim(),
        businessName: businessName.trim(),
        replyToEmail: replyToEmail.trim(),
        currency,
        autoRetainCommitments: autoRetain,
      });
      onSettingsUpdated(updated);
      onToast('Preferences saved to SQLite.');
    } catch (err) {
      setError(formatErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleVerifyStatus = async () => {
    if (probing) return;
    setProbing(true);
    try {
      await onRefreshHealth();
      onToast('Runtime integration probe completed.');
    } finally {
      setProbing(false);
    }
  };

  const badgeForService = (svc?: ServiceHealth) => {
    if (!svc) {
      return 'bg-surface-container-high text-on-surface-variant';
    }
    if (svc.status === 'connected') {
      return 'bg-success-container text-on-success-container';
    }
    if (svc.status === 'unconfigured') {
      return 'bg-warning-container text-on-warning-container';
    }
    return 'bg-danger-container text-on-danger-container';
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
      {/* Left Column: Profile & Application Preferences */}
      <form onSubmit={handleSave} className="lg:col-span-6 flex flex-col gap-4">
        <section className="fintech-card rounded-xl p-6 flex flex-col gap-4">
          <header>
            <h2 className="font-headline text-headline-md text-on-surface">Profile &amp; Currency</h2>
            <p className="text-body-sm text-on-surface-variant">
              Operator identity used for reminder sign-offs, audit logs, and ledger currency display
            </p>
          </header>

          {error && (
            <div role="alert" className="p-3 rounded-lg bg-danger-container text-on-danger-container text-body-sm">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="prof-name" className="block font-label text-label-md text-on-surface-variant mb-1.5">
                Full Name
              </label>
              <input
                id="prof-name"
                type="text"
                value={operatorName}
                onChange={(e) => setOperatorName(e.target.value)}
                className="w-full rounded-lg bg-surface-container-low border border-outline-variant text-on-surface text-body-md px-3 py-2 focus:border-brand-indigo focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="prof-company" className="block font-label text-label-md text-on-surface-variant mb-1.5">
                Business Name
              </label>
              <input
                id="prof-company"
                type="text"
                value={businessName}
                onChange={(e) => setBusinessName(e.target.value)}
                className="w-full rounded-lg bg-surface-container-low border border-outline-variant text-on-surface text-body-md px-3 py-2 focus:border-brand-indigo focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="prof-email" className="block font-label text-label-md text-on-surface-variant mb-1.5">
                Reply-To Email
              </label>
              <input
                id="prof-email"
                type="email"
                value={replyToEmail}
                onChange={(e) => setReplyToEmail(e.target.value)}
                className="w-full rounded-lg bg-surface-container-low border border-outline-variant text-on-surface text-body-md px-3 py-2 focus:border-brand-indigo focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="prof-currency" className="block font-label text-label-md text-on-surface-variant mb-1.5">
                Display Currency
              </label>
              <select
                id="prof-currency"
                value={currency}
                onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
                className="w-full rounded-lg bg-surface-container-low border border-outline-variant text-on-surface text-body-md px-3 py-2 focus:border-brand-indigo focus:outline-none"
              >
                <option value="INR">INR (₹)</option>
                <option value="USD">USD ($)</option>
              </select>
            </div>
          </div>
        </section>

        <section className="fintech-card rounded-xl p-6 flex flex-col gap-4">
          <header>
            <h2 className="font-headline text-headline-md text-on-surface">
              Safety Rails &amp; Memory Sync
            </h2>
            <p className="text-body-sm text-on-surface-variant">
              Human-in-the-loop protections and automatic Hindsight memory retention
            </p>
          </header>

          <label className="flex items-center justify-between gap-4 p-3.5 rounded-lg bg-surface-container-low border border-outline-variant">
            <div className="flex items-start gap-2.5">
              <ShieldCheck className="w-4 h-4 text-success mt-0.5 shrink-0" aria-hidden="true" />
              <div>
                <p className="font-label text-label-md text-on-surface">
                  Mandatory Human Approval Gate
                </p>
                <p className="font-body text-body-sm text-on-surface-variant">
                  Require explicit operator sign-off before queuing any AI-drafted reminder
                </p>
              </div>
            </div>
            <input
              type="checkbox"
              checked
              disabled
              className="rounded bg-surface-container border-outline-variant text-primary"
            />
          </label>

          <label className="flex items-center justify-between gap-4 p-3.5 rounded-lg bg-surface-container-low border border-outline-variant cursor-pointer">
            <div>
              <p className="font-label text-label-md text-on-surface">
                Auto-RETAIN Buyer Commitments
              </p>
              <p className="font-body text-body-sm text-on-surface-variant">
                Store approved reminder context in Hindsight memory when Hindsight is connected
              </p>
            </div>
            <input
              type="checkbox"
              checked={autoRetain}
              onChange={(e) => setAutoRetain(e.target.checked)}
              className="rounded bg-surface-container border-outline-variant text-primary"
            />
          </label>

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded-lg bg-primary text-on-primary hover:bg-brand-indigo font-label text-label-md disabled:opacity-60"
            >
              {saving ? 'Saving...' : 'Save Preferences'}
            </button>
          </div>
        </section>
      </form>

      {/* Right Column: Live Runtime & AI Connection Status */}
      <div className="lg:col-span-6 flex flex-col gap-4">
        <section className="fintech-card rounded-xl p-6 flex flex-col gap-4">
          <header className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-headline text-headline-md text-on-surface">
                Integration &amp; Runtime Health
              </h2>
              <p className="text-body-sm text-on-surface-variant">
                Live server probe from /api/health
              </p>
            </div>
            <button
              type="button"
              onClick={handleVerifyStatus}
              disabled={probing}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-surface-container-high border border-outline-variant text-on-surface font-label text-label-md hover:bg-surface-container-highest shrink-0"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${probing ? 'animate-spin' : ''}`} aria-hidden="true" />
              <span>{probing ? 'Probing...' : 'Verify Status'}</span>
            </button>
          </header>

          <div className="flex flex-col gap-3">
            {/* Backend */}
            <div className="p-3.5 rounded-lg bg-surface-container-low border border-outline-variant flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <Server className="w-4 h-4 text-brand-cyan shrink-0" aria-hidden="true" />
                <div className="min-w-0">
                  <p className="font-title text-title-md text-on-surface">Backend API Server</p>
                  <p className="font-mono text-mono-sm text-on-surface-variant truncate">
                    {health?.backend.detail || 'Checking /api/health...'}
                  </p>
                </div>
              </div>
              <span
                className={`px-2.5 py-1 rounded-full font-label text-label-sm shrink-0 ${badgeForService(
                  health?.backend,
                )}`}
              >
                {health?.backend.label || 'Checking'}
              </span>
            </div>

            {/* SQLite Database */}
            <div className="p-3.5 rounded-lg bg-surface-container-low border border-outline-variant flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <Database className="w-4 h-4 text-success shrink-0" aria-hidden="true" />
                <div className="min-w-0">
                  <p className="font-title text-title-md text-on-surface">SQLite Database</p>
                  <p className="font-mono text-mono-sm text-on-surface-variant truncate">
                    {health?.database
                      ? `${health.database.detail} · ${health.database.buyersCount} buyers, ${health.database.invoicesCount} invoices`
                      : 'Checking database...'}
                  </p>
                </div>
              </div>
              <span
                className={`px-2.5 py-1 rounded-full font-label text-label-sm shrink-0 ${badgeForService(
                  health?.database,
                )}`}
              >
                {health?.database.label || 'Checking'}
              </span>
            </div>

            {/* Groq AI */}
            <div className="p-3.5 rounded-lg bg-surface-container-low border border-outline-variant flex flex-col gap-1.5">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <Bot className="w-4 h-4 text-brand-indigo shrink-0" aria-hidden="true" />
                  <div className="min-w-0">
                    <p className="font-title text-title-md text-on-surface">Groq LLM Inference</p>
                    <p className="font-mono text-mono-sm text-on-surface-variant truncate">
                      {health?.groq.detail || 'GROQ_API_KEY'}
                    </p>
                  </div>
                </div>
                <span
                  className={`px-2.5 py-1 rounded-full font-label text-label-sm shrink-0 ${badgeForService(
                    health?.groq,
                  )}`}
                >
                  {health?.groq.label || 'Checking'}
                </span>
              </div>
              {health?.groq.guidance && (
                <p className="text-body-sm text-on-surface-variant pl-7">{health.groq.guidance}</p>
              )}
            </div>

            {/* Gemini AI */}
            <div className="p-3.5 rounded-lg bg-surface-container-low border border-outline-variant flex flex-col gap-1.5">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <Sparkles className="w-4 h-4 text-brand-cyan shrink-0" aria-hidden="true" />
                  <div className="min-w-0">
                    <p className="font-title text-title-md text-on-surface">Gemini AI Fallback</p>
                    <p className="font-mono text-mono-sm text-on-surface-variant truncate">
                      {health?.gemini.detail || 'GEMINI_API_KEY'}
                    </p>
                  </div>
                </div>
                <span
                  className={`px-2.5 py-1 rounded-full font-label text-label-sm shrink-0 ${badgeForService(
                    health?.gemini,
                  )}`}
                >
                  {health?.gemini.label || 'Checking'}
                </span>
              </div>
              {health?.gemini.guidance && (
                <p className="text-body-sm text-on-surface-variant pl-7">{health.gemini.guidance}</p>
              )}
            </div>

            {/* Hindsight Memory */}
            <div className="p-3.5 rounded-lg bg-surface-container-low border border-outline-variant flex flex-col gap-1.5">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <Brain className="w-4 h-4 text-accent shrink-0" aria-hidden="true" />
                  <div className="min-w-0">
                    <p className="font-title text-title-md text-on-surface">
                      Hindsight Persistent Memory
                    </p>
                    <p className="font-mono text-mono-sm text-on-surface-variant truncate">
                      {health?.hindsight.detail || 'Operations: RETAIN · RECALL · REFLECT'}
                    </p>
                  </div>
                </div>
                <span
                  className={`px-2.5 py-1 rounded-full font-label text-label-sm shrink-0 ${badgeForService(
                    health?.hindsight,
                  )}`}
                >
                  {health?.hindsight.label || 'Checking'}
                </span>
              </div>
              {health?.hindsight.guidance && (
                <p className="text-body-sm text-on-surface-variant pl-7">{health.hindsight.guidance}</p>
              )}
            </div>
          </div>

          <div className="p-3.5 rounded-lg bg-surface-container-low border border-outline-variant text-body-sm text-on-surface-variant">
            Credentials and API keys are managed strictly on the server (<span className="font-mono">.env</span> or Secrets). PAYMIND AI never exposes secret keys to the browser.
          </div>
        </section>
      </div>
    </div>
  );
}
