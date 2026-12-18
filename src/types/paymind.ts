export type InvoiceStatus = 'overdue' | 'pending' | 'partial' | 'paid';

export type CurrencyCode = 'USD' | 'INR';

export type ActivityCategory = 'approval' | 'memory' | 'ledger';

export type HindsightOperation = 'RETAIN' | 'RECALL' | 'REFLECT';

export interface Buyer {
  id: number;
  name: string;
  companyName: string;
  email: string;
  phone: string;
  address: string;
  notes: string;
  reliabilityScore: number;
  createdAt: string;
  updatedAt: string;
  // Computed aggregates from SQLite
  outstandingBalance: number;
  totalBilled: number;
  totalPaid: number;
  invoiceCount: number;
  pendingCount: number;
  overdueCount: number;
  lastPaidDate: string | null;
}

export interface BuyerInput {
  name: string;
  companyName?: string;
  email: string;
  phone?: string;
  address?: string;
  notes?: string;
}

export interface Invoice {
  id: number;
  invoiceNumber: string;
  buyerId: number;
  buyerName: string;
  buyerEmail: string;
  amount: number;
  paidAmount: number;
  outstandingAmount: number;
  issueDate: string;
  dueDate: string;
  description: string;
  notes: string;
  status: InvoiceStatus;
  daysOverdue: number;
  isOverdue: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface InvoiceInput {
  invoiceNumber: string;
  buyerId: number;
  amount: number;
  issueDate: string;
  dueDate: string;
  description?: string;
  notes?: string;
}

export interface Payment {
  id: number;
  invoiceId: number;
  invoiceNumber: string;
  buyerId: number;
  buyerName: string;
  amount: number;
  paymentMethod: string;
  reference: string;
  paymentDate: string;
  notes: string;
  createdAt: string;
}

export interface PaymentInput {
  invoiceId: number;
  amount: number;
  paymentMethod: string;
  reference?: string;
  paymentDate: string;
  notes?: string;
}

export interface ActivityLog {
  id: number;
  eventType: string;
  category: ActivityCategory;
  title: string;
  description: string;
  buyerId: number | null;
  invoiceId: number | null;
  statusLabel: string;
  createdAt: string;
}

export interface MonthlyCollectionPoint {
  monthKey: string;
  monthLabel: string;
  collected: number;
  outstanding: number;
}

export interface OverdueBucket {
  bucket: string;
  count: number;
  amount: number;
}

export interface AgentActivitySummary {
  totalRuns: number;
  awaitingApproval: number;
  approvedCount: number;
  latestRunAt: string | null;
}

export interface MemoryActivitySummary {
  retainCount: number;
  recallCount: number;
  reflectCount: number;
  totalMemoryEvents: number;
}

export interface DashboardStats {
  totalOutstanding: number;
  currentOpenAmount: number;
  overdueAmount: number;
  totalCollected: number;
  totalBilled: number;
  openInvoiceCount: number;
  overdueInvoiceCount: number;
  paidInvoiceCount: number;
  totalInvoiceCount: number;
  collectionSuccessRate: number;
  collectedPct: number;
  currentOpenPct: number;
  overduePct: number;
  monthlySeries: MonthlyCollectionPoint[];
  overdueDistribution: OverdueBucket[];
  overdueInvoices: Invoice[];
  buyerReliability: Buyer[];
  recentActivity: ActivityLog[];
  agentSummary: AgentActivitySummary;
  memorySummary: MemoryActivitySummary;
}

export interface MemoryItem {
  id: string;
  operation: HindsightOperation;
  buyerId: number | null;
  buyerName: string;
  content: string;
  context?: string;
  timestamp: string;
  score?: number;
}

export interface MemoryActionResponse {
  operation: HindsightOperation;
  buyerId: number | null;
  buyerName: string;
  items: MemoryItem[];
  reflectionText?: string;
  raw?: unknown;
}

export interface AgentRunResult {
  runId: number;
  buyerId: number;
  buyerName: string;
  buyerEmail: string;
  invoiceIds: number[];
  invoiceSummary: string;
  provider: 'groq' | 'gemini';
  model: string;
  hindsightStatus: 'connected' | 'unconfigured' | 'unreachable';
  hindsightError?: string;
  recalledMemories: MemoryItem[];
  understanding: string;
  strategy: string;
  urgency: 'Low' | 'Medium' | 'High' | 'Critical';
  reasoning: string;
  previousCommitments: string[];
  missedPromises: string[];
  suggestedNextAction: string;
  draftMessage: string;
  status: 'awaiting_approval' | 'approved' | 'discarded';
  createdAt: string;
}

export interface AppSettings {
  operatorName: string;
  businessName: string;
  replyToEmail: string;
  currency: CurrencyCode;
  mandatoryHumanApproval: boolean;
  autoRetainCommitments: boolean;
}

export interface ServiceHealth {
  status: 'connected' | 'unconfigured' | 'error';
  label: string;
  detail: string;
  configured: boolean;
  guidance?: string;
}

export interface HealthResponse {
  ok: boolean;
  timestamp: string;
  backend: ServiceHealth;
  database: ServiceHealth & {
    buyersCount: number;
    invoicesCount: number;
    paymentsCount: number;
  };
  groq: ServiceHealth;
  gemini: ServiceHealth;
  hindsight: ServiceHealth;
  activeAiProvider: 'groq' | 'gemini' | 'none';
}

export interface ApiErrorPayload {
  error: {
    code: string;
    message: string;
    details?: Record<string, string>;
  };
}
