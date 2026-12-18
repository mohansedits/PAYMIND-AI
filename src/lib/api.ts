import type {
  ActivityLog,
  AgentRunResult,
  AppSettings,
  Buyer,
  BuyerInput,
  DashboardStats,
  HealthResponse,
  Invoice,
  InvoiceInput,
  MemoryActionResponse,
  Payment,
  PaymentInput,
} from '../types/paymind';
import { ApiRequestError } from './errors';

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers || {}),
    },
  });

  const text = await res.text();
  let parsed: unknown = null;
  if (text) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = null;
    }
  }

  if (!res.ok) {
    const obj = (parsed && typeof parsed === 'object' ? parsed : {}) as Record<string, unknown>;
    const errObj =
      obj.error && typeof obj.error === 'object' ? (obj.error as Record<string, unknown>) : null;
    const message =
      (errObj && typeof errObj.message === 'string' && errObj.message) ||
      (typeof obj.detail === 'string' && obj.detail) ||
      (typeof obj.message === 'string' && obj.message) ||
      `Request failed with HTTP ${res.status}`;
    const code =
      (errObj && typeof errObj.code === 'string' && errObj.code) || `HTTP_${res.status}`;
    const details =
      errObj && errObj.details && typeof errObj.details === 'object'
        ? (errObj.details as Record<string, string>)
        : {};

    throw new ApiRequestError(res.status, code, message, details);
  }

  return parsed as T;
}

export const api = {
  getHealth: () => requestJson<HealthResponse>('/api/health'),

  getDashboardStats: () => requestJson<DashboardStats>('/api/dashboard/stats'),

  getActivity: (category = 'all') =>
    requestJson<ActivityLog[]>(`/api/dashboard/activity?category=${encodeURIComponent(category)}`),

  // Buyers
  getBuyers: (search = '') =>
    requestJson<Buyer[]>(`/api/buyers${search ? `?search=${encodeURIComponent(search)}` : ''}`),

  getBuyerDetails: (id: number) =>
    requestJson<{ buyer: Buyer; invoices: Invoice[]; payments: Payment[] }>(`/api/buyers/${id}`),

  createBuyer: (input: BuyerInput) =>
    requestJson<Buyer>('/api/buyers', {
      method: 'POST',
      body: JSON.stringify(input),
    }),

  updateBuyer: (id: number, input: BuyerInput) =>
    requestJson<Buyer>(`/api/buyers/${id}`, {
      method: 'PUT',
      body: JSON.stringify(input),
    }),

  deleteBuyer: (id: number) =>
    requestJson<{ deleted: boolean; id: number }>(`/api/buyers/${id}`, {
      method: 'DELETE',
    }),

  // Invoices
  getInvoices: (filters?: {
    search?: string;
    status?: string;
    buyerId?: number;
    fromDate?: string;
    toDate?: string;
  }) => {
    const params = new URLSearchParams();
    if (filters?.search) params.set('search', filters.search);
    if (filters?.status && filters.status !== 'all') params.set('status', filters.status);
    if (filters?.buyerId) params.set('buyerId', String(filters.buyerId));
    if (filters?.fromDate) params.set('fromDate', filters.fromDate);
    if (filters?.toDate) params.set('toDate', filters.toDate);
    const qs = params.toString();
    return requestJson<Invoice[]>(`/api/invoices${qs ? `?${qs}` : ''}`);
  },

  getInvoiceDetails: (id: number) =>
    requestJson<{ invoice: Invoice; payments: Payment[] }>(`/api/invoices/${id}`),

  createInvoice: (input: InvoiceInput) =>
    requestJson<Invoice>('/api/invoices', {
      method: 'POST',
      body: JSON.stringify(input),
    }),

  updateInvoice: (id: number, input: InvoiceInput) =>
    requestJson<Invoice>(`/api/invoices/${id}`, {
      method: 'PUT',
      body: JSON.stringify(input),
    }),

  deleteInvoice: (id: number) =>
    requestJson<{ deleted: boolean; id: number }>(`/api/invoices/${id}`, {
      method: 'DELETE',
    }),

  // Payments
  getPayments: (invoiceId?: number) =>
    requestJson<Payment[]>(`/api/payments${invoiceId ? `?invoiceId=${invoiceId}` : ''}`),

  recordPayment: (input: PaymentInput) =>
    requestJson<{ payment: Payment; invoice: Invoice }>('/api/payments', {
      method: 'POST',
      body: JSON.stringify(input),
    }),

  // Hindsight Memory
  retainMemory: (input: { buyerId: number; content: string; context?: string }) =>
    requestJson<MemoryActionResponse>('/api/memory/retain', {
      method: 'POST',
      body: JSON.stringify(input),
    }),

  recallMemory: (input: { buyerId: number; query: string }) =>
    requestJson<MemoryActionResponse>('/api/memory/recall', {
      method: 'POST',
      body: JSON.stringify(input),
    }),

  reflectMemory: (input: { buyerId: number; query: string }) =>
    requestJson<MemoryActionResponse>('/api/memory/reflect', {
      method: 'POST',
      body: JSON.stringify(input),
    }),

  // AI Collections Agent
  runAgent: (input: { buyerId: number; invoiceId?: number }) =>
    requestJson<AgentRunResult>('/api/agent/run', {
      method: 'POST',
      body: JSON.stringify(input),
    }),

  approveAgent: (input: {
    buyerId: number;
    runId?: number | null;
    draftMessage: string;
    invoiceSummary?: string;
  }) =>
    requestJson<{
      approved: boolean;
      approvedAt: string;
      retainedInHindsight: boolean;
      hindsightWarning?: string;
    }>('/api/agent/approve', {
      method: 'POST',
      body: JSON.stringify(input),
    }),

  // Settings
  getSettings: () => requestJson<AppSettings>('/api/settings'),

  updateSettings: (input: Partial<AppSettings>) =>
    requestJson<AppSettings>('/api/settings', {
      method: 'PUT',
      body: JSON.stringify(input),
    }),
};
