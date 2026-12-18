import { DatabaseSync } from 'node:sqlite';
import path from 'node:path';
import type {
  ActivityCategory,
  ActivityLog,
  AgentActivitySummary,
  AppSettings,
  Buyer,
  BuyerInput,
  DashboardStats,
  Invoice,
  InvoiceInput,
  InvoiceStatus,
  MemoryActivitySummary,
  MonthlyCollectionPoint,
  OverdueBucket,
  Payment,
  PaymentInput,
} from '../src/types/paymind.ts';

const DB_PATH = path.resolve(process.cwd(), process.env.SQLITE_DB_PATH || 'paymind.db');

export const db = new DatabaseSync(DB_PATH);

db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS buyers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    company_name TEXT NOT NULL DEFAULT '',
    email TEXT NOT NULL,
    phone TEXT NOT NULL DEFAULT '',
    address TEXT NOT NULL DEFAULT '',
    notes TEXT NOT NULL DEFAULT '',
    reliability_score INTEGER NOT NULL DEFAULT 85,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS invoices (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    invoice_number TEXT NOT NULL UNIQUE,
    buyer_id INTEGER NOT NULL,
    amount REAL NOT NULL CHECK (amount > 0),
    paid_amount REAL NOT NULL DEFAULT 0 CHECK (paid_amount >= 0),
    issue_date TEXT NOT NULL,
    due_date TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    notes TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'pending',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (buyer_id) REFERENCES buyers(id) ON DELETE RESTRICT
  );

  CREATE TABLE IF NOT EXISTS payments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    invoice_id INTEGER NOT NULL,
    buyer_id INTEGER NOT NULL,
    amount REAL NOT NULL CHECK (amount > 0),
    payment_method TEXT NOT NULL DEFAULT 'ACH',
    reference TEXT NOT NULL DEFAULT '',
    payment_date TEXT NOT NULL,
    notes TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    FOREIGN KEY (invoice_id) REFERENCES invoices(id) ON DELETE CASCADE,
    FOREIGN KEY (buyer_id) REFERENCES buyers(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS activity_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    event_type TEXT NOT NULL,
    category TEXT NOT NULL,
    title TEXT NOT NULL,
    description TEXT NOT NULL,
    buyer_id INTEGER,
    invoice_id INTEGER,
    status_label TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS agent_runs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    buyer_id INTEGER NOT NULL,
    invoice_ids_json TEXT NOT NULL,
    provider TEXT NOT NULL,
    model TEXT NOT NULL,
    hindsight_status TEXT NOT NULL,
    recalled_memories_json TEXT NOT NULL,
    understanding TEXT NOT NULL,
    strategy TEXT NOT NULL,
    urgency TEXT NOT NULL,
    reasoning TEXT NOT NULL,
    previous_commitments_json TEXT NOT NULL,
    missed_promises_json TEXT NOT NULL DEFAULT '[]',
    suggested_next_action TEXT NOT NULL,
    draft_message TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'awaiting_approval',
    approved_at TEXT,
    created_at TEXT NOT NULL,
    FOREIGN KEY (buyer_id) REFERENCES buyers(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );
`);

function runSchemaMigrations(): void {
  const cols = db.prepare('PRAGMA table_info(agent_runs)').all() as Array<{ name: string }>;
  if (!cols.some((c) => c.name === 'missed_promises_json')) {
    db.exec("ALTER TABLE agent_runs ADD COLUMN missed_promises_json TEXT NOT NULL DEFAULT '[]'");
  }
}

runSchemaMigrations();

export function getReferenceTodayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export function computeInvoiceDerived(
  amount: number,
  paidAmount: number,
  dueDate: string,
  todayIso: string = getReferenceTodayIso(),
): { status: InvoiceStatus; outstandingAmount: number; daysOverdue: number; isOverdue: boolean } {
  const safePaid = Math.min(amount, Math.max(0, Number(paidAmount) || 0));
  const outstandingAmount = Math.max(0, Math.round((amount - safePaid) * 100) / 100);

  if (outstandingAmount <= 0.009) {
    return { status: 'paid', outstandingAmount: 0, daysOverdue: 0, isOverdue: false };
  }

  const dueMs = Date.parse(`${dueDate}T00:00:00Z`);
  const todayMs = Date.parse(`${todayIso}T00:00:00Z`);
  const diffDays = Number.isFinite(dueMs) && Number.isFinite(todayMs)
    ? Math.floor((todayMs - dueMs) / (1000 * 60 * 60 * 24))
    : 0;
  const isOverdue = diffDays > 0;
  const daysOverdue = isOverdue ? diffDays : 0;

  if (safePaid > 0) {
    return { status: 'partial', outstandingAmount, daysOverdue, isOverdue };
  }

  return {
    status: isOverdue ? 'overdue' : 'pending',
    outstandingAmount,
    daysOverdue,
    isOverdue,
  };
}

function seedInitialData(): void {
  const row = db.prepare('SELECT COUNT(*) AS count FROM buyers').get() as { count: number };
  if (row.count > 0) {
    return;
  }

  db.exec('BEGIN');
  try {
    const insertBuyer = db.prepare(`
      INSERT INTO buyers (name, company_name, email, phone, address, notes, reliability_score, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const now = '2026-12-17T09:00:00.000Z';
    const b1 = Number(insertBuyer.run('Meridian Logistics', 'Meridian Logistics LLC', 'billing@meridianlogistics.com', '+1 (415) 555-0192', '500 Howard St, San Francisco, CA', 'Q4 warehouse audit paused ACH runs until Dec 18.', 68, now, now).lastInsertRowid);
    const b2 = Number(insertBuyer.run('Apex Industrial Supplies', 'Apex Industrial Supplies Inc.', 'ap@apexindustrial.io', '+1 (312) 555-0148', '210 N Carpenter St, Chicago, IL', 'Clears ACH batches on Fridays; responds fast on Thursday mornings.', 92, now, now).lastInsertRowid);
    const b3 = Number(insertBuyer.run('Veridian Packaging Co.', 'Veridian Packaging Co.', 'finance@veridianpack.io', '+1 (646) 555-0173', '88 Pine St, New York, NY', 'Controller David Kim requires PO reference on reminders.', 74, now, now).lastInsertRowid);
    const b4 = Number(insertBuyer.run('Solstice Retail Group', 'Solstice Retail Group', 'accounts@solsticeretail.com', '+1 (206) 555-0134', '1420 Fifth Ave, Seattle, WA', 'Low-touch reliable enterprise buyer.', 96, now, now).lastInsertRowid);
    const b5 = Number(insertBuyer.run('Northstar Fabrication', 'Northstar Fabrication Corp.', 'payables@northstarfab.io', '+1 (512) 555-0161', '701 Congress Ave, Austin, TX', 'Requires formal escalation after 21 days overdue.', 61, now, now).lastInsertRowid);
    const b6 = Number(insertBuyer.run('Cinder & Oak Hospitality', 'Cinder & Oak Hospitality', 'billing@cinderoak.com', '+1 (303) 555-0185', '1700 Lincoln St, Denver, CO', 'Prefers monthly consolidated statements.', 88, now, now).lastInsertRowid);

    const insertInv = db.prepare(`
      INSERT INTO invoices (invoice_number, buyer_id, amount, paid_amount, issue_date, due_date, description, notes, status, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const insertPay = db.prepare(`
      INSERT INTO payments (invoice_id, buyer_id, amount, payment_method, reference, payment_date, notes, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);

    // Active overdue invoices totaling $38,450.00
    const inv399 = Number(insertInv.run('INV-2026-0399', b5, 10600, 0, '2026-10-22', '2026-11-21', 'CNC milled structural brackets batch #44', 'Missed Dec 12 commitment', 'overdue', '2026-10-22T10:00:00.000Z', now).lastInsertRowid);
    const inv405 = Number(insertInv.run('INV-2026-0405', b3, 15200, 0, '2026-10-29', '2026-11-28', 'Corrugated shipping cartons & pallet wrap Q4', 'Wire queued for Dec 20', 'overdue', '2026-10-29T10:00:00.000Z', now).lastInsertRowid);
    const inv408 = Number(insertInv.run('INV-2026-0408', b1, 8450, 0, '2026-11-03', '2026-12-03', 'Freight consolidation & regional haulage', 'Q4 audit delay noted by CFO', 'overdue', '2026-11-03T10:00:00.000Z', now).lastInsertRowid);
    const inv411 = Number(insertInv.run('INV-2026-0411', b1, 4200, 0, '2026-11-12', '2026-12-12', 'Cold-chain warehouse docking fees', 'Bundled with INV-2026-0408', 'overdue', '2026-11-12T10:00:00.000Z', now).lastInsertRowid);

    // Active pending invoices totaling $104,400.00 (future due dates relative to 2026-12-18)
    const inv421 = Number(insertInv.run('INV-2026-0421', b4, 24800, 0, '2026-11-28', '2026-12-28', 'Holiday retail display fixtures & replenishment', 'Net-30 standard terms', 'pending', '2026-11-28T10:30:00.000Z', now).lastInsertRowid);
    insertInv.run('INV-2026-0422', b2, 18400, 0, '2026-12-06', '2027-01-05', 'Industrial fasteners & hydraulic valves Q4', 'Net-30 terms', 'pending', '2026-12-06T11:00:00.000Z', now);
    insertInv.run('INV-2026-0423', b6, 6200, 0, '2026-12-09', '2027-01-08', 'Hospitality linen & kitchen supply order', 'Net-30 terms', 'pending', '2026-12-09T11:00:00.000Z', now);
    insertInv.run('INV-2026-0424', b4, 55000, 0, '2026-12-15', '2027-01-14', 'Q1 regional distribution inventory allocation', 'Enterprise Net-30', 'pending', '2026-12-15T11:00:00.000Z', now);

    // Historical paid H2 2026 invoices totaling $284,900.00
    const settledInvoices: Array<[string, number, number, string, string, string, string]> = [
      ['INV-2026-0350', b4, 38200, '2026-06-20', '2026-07-20', '2026-07-18', 'July distribution cycle'],
      ['INV-2026-0362', b2, 41500, '2026-07-22', '2026-08-21', '2026-08-19', 'August tooling & bearings'],
      ['INV-2026-0375', b3, 44900, '2026-08-24', '2026-09-23', '2026-09-21', 'September packaging stock'],
      ['INV-2026-0388', b4, 49300, '2026-09-25', '2026-10-25', '2026-10-24', 'October store rollout'],
      ['INV-2026-0394', b1, 53800, '2026-10-18', '2026-11-17', '2026-11-18', 'November logistics fleet parts'],
      ['INV-2026-0414', b4, 9400, '2026-11-14', '2026-12-14', '2026-12-14', 'Seasonal merchandising kit'],
      ['INV-2026-0415', b2, 18400, '2026-11-02', '2026-12-02', '2026-12-02', 'Precision assembly parts'],
      ['INV-2026-0416', b6, 29400, '2026-11-10', '2026-12-10', '2026-12-10', 'Year-end hospitality supplies'],
    ];

    for (const [num, bId, amt, issue, due, payDate, desc] of settledInvoices) {
      const id = Number(insertInv.run(num, bId, amt, amt, issue, due, desc, 'Settled in full', 'paid', `${issue}T10:00:00.000Z`, `${payDate}T16:00:00.000Z`).lastInsertRowid);
      insertPay.run(id, bId, amt, 'ACH', `ACH-${num.slice(-4)}`, payDate, 'Full invoice settlement', `${payDate}T16:00:00.000Z`);
    }

    // Activity logs
    const insertAct = db.prepare(`
      INSERT INTO activity_logs (event_type, category, title, description, buyer_id, invoice_id, status_label, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);

    insertAct.run('reminder_approved', 'approval', 'Human Approval Recorded — Reminder Queued', 'Rohan Mehta approved edited draft for Apex Industrial Supplies (INV-2026-0415)', b2, null, 'Approved', '2026-12-17T04:08:00.000Z');
    insertAct.run('agent_executed', 'memory', 'AI Collections Agent Executed', 'Generated Collaborative Check-In strategy for Meridian Logistics ($12,650.00)', b1, inv408, 'Awaiting Approval', '2026-12-17T04:01:00.000Z');
    insertAct.run('memory_retained', 'memory', 'Promise-to-Pay Logged', 'Recorded Dec 20 wire commitment from Veridian Packaging Co. for INV-2026-0405', b3, inv405, 'Noted', '2026-12-16T14:40:00.000Z');
    insertAct.run('payment_recorded', 'ledger', 'Payment Recorded — $9,400.00 Settled', 'Solstice Retail Group settled INV-2026-0414 via ACH', b4, null, 'Paid', '2026-12-14T17:12:00.000Z');
    insertAct.run('invoice_created', 'ledger', 'Invoice Created — INV-2026-0421', 'Created for Solstice Retail Group ($24,800.00, due Dec 28, 2026)', b4, inv421, 'Created', '2026-11-28T10:30:00.000Z');
    insertAct.run('invoice_overdue', 'ledger', 'Invoice Escalated — INV-2026-0399', 'Northstar Fabrication invoice ($10,600.00) crossed 25 days overdue', b5, inv399, 'Overdue', '2026-12-16T09:00:00.000Z');
    insertAct.run('invoice_overdue', 'ledger', 'Invoice Past Due — INV-2026-0411', 'Meridian Logistics invoice ($4,200.00) entered overdue queue', b1, inv411, 'Overdue', '2026-12-13T09:00:00.000Z');

    // Default settings
    const insertSetting = db.prepare('INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)');
    insertSetting.run('operatorName', 'Rohan Mehta');
    insertSetting.run('businessName', 'Kinetix Supply Co.');
    insertSetting.run('replyToEmail', 'rohan@kinetixsupply.io');
    insertSetting.run('currency', 'INR');
    insertSetting.run('currencyMigratedToInr', 'true');
    insertSetting.run('mandatoryHumanApproval', 'true');
    insertSetting.run('autoRetainCommitments', 'true');

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

seedInitialData();

function ensureDefaultInrMigration(): void {
  const flag = db
    .prepare("SELECT value FROM settings WHERE key = 'currencyMigratedToInr'")
    .get() as { value: string } | undefined;
  if (!flag) {
    db.prepare(
      "INSERT INTO settings (key, value) VALUES ('currency', 'INR') ON CONFLICT(key) DO UPDATE SET value = 'INR'",
    ).run();
    db.prepare(
      "INSERT INTO settings (key, value) VALUES ('currencyMigratedToInr', 'true') ON CONFLICT(key) DO UPDATE SET value = 'true'",
    ).run();
  }
}

ensureDefaultInrMigration();

export function logActivity(params: {
  eventType: string;
  category: ActivityCategory;
  title: string;
  description: string;
  buyerId?: number | null;
  invoiceId?: number | null;
  statusLabel: string;
  createdAt?: string;
}): ActivityLog {
  const createdAt = params.createdAt || new Date().toISOString();
  const res = db
    .prepare(
      `INSERT INTO activity_logs (event_type, category, title, description, buyer_id, invoice_id, status_label, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      params.eventType,
      params.category,
      params.title,
      params.description,
      params.buyerId ?? null,
      params.invoiceId ?? null,
      params.statusLabel,
      createdAt,
    );

  return {
    id: Number(res.lastInsertRowid),
    eventType: params.eventType,
    category: params.category,
    title: params.title,
    description: params.description,
    buyerId: params.buyerId ?? null,
    invoiceId: params.invoiceId ?? null,
    statusLabel: params.statusLabel,
    createdAt,
  };
}

export function listInvoices(filters?: {
  search?: string;
  status?: string;
  buyerId?: number;
  fromDate?: string;
  toDate?: string;
}): Invoice[] {
  const rows = db
    .prepare(
      `SELECT i.*, b.name AS buyer_name, b.email AS buyer_email
       FROM invoices i
       JOIN buyers b ON b.id = i.buyer_id
       ORDER BY i.due_date ASC, i.id DESC`,
    )
    .all() as Array<Record<string, unknown>>;

  const todayIso = getReferenceTodayIso();

  let mapped: Invoice[] = rows.map((r) => {
    const amount = Number(r.amount);
    const paidAmount = Number(r.paid_amount);
    const dueDate = String(r.due_date);
    const derived = computeInvoiceDerived(amount, paidAmount, dueDate, todayIso);

    return {
      id: Number(r.id),
      invoiceNumber: String(r.invoice_number),
      buyerId: Number(r.buyer_id),
      buyerName: String(r.buyer_name),
      buyerEmail: String(r.buyer_email),
      amount,
      paidAmount,
      outstandingAmount: derived.outstandingAmount,
      issueDate: String(r.issue_date),
      dueDate,
      description: String(r.description || ''),
      notes: String(r.notes || ''),
      status: derived.status,
      daysOverdue: derived.daysOverdue,
      isOverdue: derived.isOverdue,
      createdAt: String(r.created_at),
      updatedAt: String(r.updated_at),
    };
  });

  if (filters?.buyerId) {
    mapped = mapped.filter((inv) => inv.buyerId === filters.buyerId);
  }

  if (filters?.status && filters.status !== 'all') {
    if (filters.status === 'overdue') {
      mapped = mapped.filter((inv) => inv.isOverdue && inv.status !== 'paid');
    } else {
      mapped = mapped.filter((inv) => inv.status === filters.status);
    }
  }

  if (filters?.fromDate) {
    mapped = mapped.filter((inv) => inv.dueDate >= filters.fromDate!);
  }

  if (filters?.toDate) {
    mapped = mapped.filter((inv) => inv.dueDate <= filters.toDate!);
  }

  if (filters?.search) {
    const q = filters.search.trim().toLowerCase();
    if (q) {
      mapped = mapped.filter(
        (inv) =>
          inv.invoiceNumber.toLowerCase().includes(q) ||
          inv.buyerName.toLowerCase().includes(q) ||
          inv.description.toLowerCase().includes(q),
      );
    }
  }

  return mapped;
}

export function getInvoiceById(id: number): Invoice | null {
  const rows = listInvoices();
  return rows.find((inv) => inv.id === id) || null;
}

export function listBuyers(search?: string): Buyer[] {
  const buyersRows = db
    .prepare('SELECT * FROM buyers ORDER BY id ASC')
    .all() as Array<Record<string, unknown>>;

  const invoices = listInvoices();
  const paymentsRows = db
    .prepare('SELECT buyer_id, MAX(payment_date) AS last_paid_date FROM payments GROUP BY buyer_id')
    .all() as Array<{ buyer_id: number; last_paid_date: string }>;

  const lastPaidMap = new Map<number, string>();
  for (const p of paymentsRows) {
    lastPaidMap.set(Number(p.buyer_id), String(p.last_paid_date));
  }

  let buyers: Buyer[] = buyersRows.map((b) => {
    const id = Number(b.id);
    const buyerInvoices = invoices.filter((inv) => inv.buyerId === id);
    const outstandingBalance =
      Math.round(buyerInvoices.reduce((acc, inv) => acc + inv.outstandingAmount, 0) * 100) / 100;
    const totalBilled =
      Math.round(buyerInvoices.reduce((acc, inv) => acc + inv.amount, 0) * 100) / 100;
    const totalPaid =
      Math.round(buyerInvoices.reduce((acc, inv) => acc + inv.paidAmount, 0) * 100) / 100;
    const overdueCount = buyerInvoices.filter((inv) => inv.isOverdue && inv.status !== 'paid').length;
    const pendingCount = buyerInvoices.filter((inv) => inv.status !== 'paid' && !inv.isOverdue).length;

    return {
      id,
      name: String(b.name),
      companyName: String(b.company_name || b.name),
      email: String(b.email),
      phone: String(b.phone || ''),
      address: String(b.address || ''),
      notes: String(b.notes || ''),
      reliabilityScore: Number(b.reliability_score ?? 85),
      createdAt: String(b.created_at),
      updatedAt: String(b.updated_at),
      outstandingBalance,
      totalBilled,
      totalPaid,
      invoiceCount: buyerInvoices.length,
      pendingCount,
      overdueCount,
      lastPaidDate: lastPaidMap.get(id) ?? null,
    };
  });

  if (search) {
    const q = search.trim().toLowerCase();
    if (q) {
      buyers = buyers.filter(
        (b) =>
          b.name.toLowerCase().includes(q) ||
          b.companyName.toLowerCase().includes(q) ||
          b.email.toLowerCase().includes(q) ||
          b.phone.toLowerCase().includes(q),
      );
    }
  }

  return buyers;
}

export function getBuyerById(id: number): Buyer | null {
  return listBuyers().find((b) => b.id === id) || null;
}

export function createBuyer(input: BuyerInput): Buyer {
  const now = new Date().toISOString();
  const res = db
    .prepare(
      `INSERT INTO buyers (name, company_name, email, phone, address, notes, reliability_score, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      input.name.trim(),
      (input.companyName || input.name).trim(),
      input.email.trim(),
      (input.phone || '').trim(),
      (input.address || '').trim(),
      (input.notes || '').trim(),
      85,
      now,
      now,
    );

  const buyerId = Number(res.lastInsertRowid);
  logActivity({
    eventType: 'buyer_created',
    category: 'ledger',
    title: `Buyer Added — ${input.name.trim()}`,
    description: `Created buyer profile (${input.email.trim()})`,
    buyerId,
    statusLabel: 'Created',
  });

  const created = getBuyerById(buyerId);
  if (!created) {
    throw new Error('Failed to load newly created buyer.');
  }
  return created;
}

export function updateBuyer(id: number, input: BuyerInput): Buyer | null {
  const existing = getBuyerById(id);
  if (!existing) return null;

  const now = new Date().toISOString();
  db.prepare(
    `UPDATE buyers
     SET name = ?, company_name = ?, email = ?, phone = ?, address = ?, notes = ?, updated_at = ?
     WHERE id = ?`,
  ).run(
    input.name.trim(),
    (input.companyName || input.name).trim(),
    input.email.trim(),
    (input.phone || '').trim(),
    (input.address || '').trim(),
    (input.notes || '').trim(),
    now,
    id,
  );

  logActivity({
    eventType: 'buyer_updated',
    category: 'ledger',
    title: `Buyer Updated — ${input.name.trim()}`,
    description: `Updated profile details for ${input.name.trim()}`,
    buyerId: id,
    statusLabel: 'Updated',
  });

  return getBuyerById(id);
}

export function deleteBuyer(id: number): { deleted: boolean; reason?: string } {
  const existing = getBuyerById(id);
  if (!existing) return { deleted: false, reason: 'not_found' };

  const invCount = db
    .prepare('SELECT COUNT(*) AS count FROM invoices WHERE buyer_id = ?')
    .get(id) as { count: number };

  if (invCount.count > 0) {
    return {
      deleted: false,
      reason: 'Cannot delete a buyer with existing invoices. Delete or reassign their invoices first.',
    };
  }

  db.prepare('DELETE FROM buyers WHERE id = ?').run(id);
  logActivity({
    eventType: 'buyer_deleted',
    category: 'ledger',
    title: `Buyer Removed — ${existing.name}`,
    description: `Deleted buyer profile ${existing.name}`,
    statusLabel: 'Deleted',
  });
  return { deleted: true };
}

export function createInvoice(input: InvoiceInput): Invoice {
  const buyer = getBuyerById(input.buyerId);
  if (!buyer) {
    throw new Error('BUYER_NOT_FOUND');
  }

  const now = new Date().toISOString();
  const derived = computeInvoiceDerived(input.amount, 0, input.dueDate);

  const res = db
    .prepare(
      `INSERT INTO invoices (invoice_number, buyer_id, amount, paid_amount, issue_date, due_date, description, notes, status, created_at, updated_at)
       VALUES (?, ?, ?, 0, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      input.invoiceNumber.trim(),
      input.buyerId,
      input.amount,
      input.issueDate,
      input.dueDate,
      (input.description || '').trim(),
      (input.notes || '').trim(),
      derived.status,
      now,
      now,
    );

  const invoiceId = Number(res.lastInsertRowid);
  logActivity({
    eventType: 'invoice_created',
    category: 'ledger',
    title: `Invoice Created — ${input.invoiceNumber.trim()}`,
    description: `Created for ${buyer.name} (${input.amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}, due ${input.dueDate})`,
    buyerId: buyer.id,
    invoiceId,
    statusLabel: 'Created',
  });

  const created = getInvoiceById(invoiceId);
  if (!created) {
    throw new Error('Failed to load newly created invoice.');
  }
  return created;
}

export function updateInvoice(id: number, input: InvoiceInput): Invoice | null {
  const existing = getInvoiceById(id);
  if (!existing) return null;

  const buyer = getBuyerById(input.buyerId);
  if (!buyer) {
    throw new Error('BUYER_NOT_FOUND');
  }

  if (input.amount < existing.paidAmount) {
    throw new Error('AMOUNT_BELOW_PAID');
  }

  const now = new Date().toISOString();
  const derived = computeInvoiceDerived(input.amount, existing.paidAmount, input.dueDate);

  db.prepare(
    `UPDATE invoices
     SET invoice_number = ?, buyer_id = ?, amount = ?, issue_date = ?, due_date = ?, description = ?, notes = ?, status = ?, updated_at = ?
     WHERE id = ?`,
  ).run(
    input.invoiceNumber.trim(),
    input.buyerId,
    input.amount,
    input.issueDate,
    input.dueDate,
    (input.description || '').trim(),
    (input.notes || '').trim(),
    derived.status,
    now,
    id,
  );

  logActivity({
    eventType: 'invoice_updated',
    category: 'ledger',
    title: `Invoice Updated — ${input.invoiceNumber.trim()}`,
    description: `Updated invoice details for ${buyer.name}`,
    buyerId: buyer.id,
    invoiceId: id,
    statusLabel: 'Updated',
  });

  return getInvoiceById(id);
}

export function deleteInvoice(id: number): boolean {
  const existing = getInvoiceById(id);
  if (!existing) return false;
  db.prepare('DELETE FROM invoices WHERE id = ?').run(id);
  logActivity({
    eventType: 'invoice_deleted',
    category: 'ledger',
    title: `Invoice Deleted — ${existing.invoiceNumber}`,
    description: `Removed invoice ${existing.invoiceNumber} for ${existing.buyerName}`,
    buyerId: existing.buyerId,
    statusLabel: 'Deleted',
  });
  return true;
}

export function recordPayment(input: PaymentInput): { payment: Payment; invoice: Invoice } {
  const invoice = getInvoiceById(input.invoiceId);
  if (!invoice) {
    throw new Error('INVOICE_NOT_FOUND');
  }
  if (invoice.status === 'paid' || invoice.outstandingAmount <= 0) {
    throw new Error('INVOICE_ALREADY_PAID');
  }
  if (input.amount > invoice.outstandingAmount + 0.009) {
    throw new Error('PAYMENT_EXCEEDS_OUTSTANDING');
  }

  const now = new Date().toISOString();
  const nextPaid = Math.min(
    invoice.amount,
    Math.round((invoice.paidAmount + input.amount) * 100) / 100,
  );
  const derived = computeInvoiceDerived(invoice.amount, nextPaid, invoice.dueDate);

  db.exec('BEGIN');
  try {
    const payRes = db
      .prepare(
        `INSERT INTO payments (invoice_id, buyer_id, amount, payment_method, reference, payment_date, notes, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        invoice.id,
        invoice.buyerId,
        input.amount,
        input.paymentMethod.trim() || 'ACH',
        (input.reference || '').trim(),
        input.paymentDate,
        (input.notes || '').trim(),
        now,
      );

    db.prepare('UPDATE invoices SET paid_amount = ?, status = ?, updated_at = ? WHERE id = ?').run(
      nextPaid,
      derived.status,
      now,
      invoice.id,
    );

    // Adjust buyer reliability slightly upward on payment
    const buyer = getBuyerById(invoice.buyerId);
    if (buyer && derived.status === 'paid') {
      const bonus = invoice.isOverdue ? 1 : 2;
      const nextScore = Math.min(99, buyer.reliabilityScore + bonus);
      db.prepare('UPDATE buyers SET reliability_score = ?, updated_at = ? WHERE id = ?').run(
        nextScore,
        now,
        buyer.id,
      );
    }

    logActivity({
      eventType: derived.status === 'paid' ? 'invoice_paid' : 'payment_recorded',
      category: 'ledger',
      title:
        derived.status === 'paid'
          ? `Payment Recorded — ${invoice.invoiceNumber} Paid in Full`
          : `Partial Payment Recorded — ${invoice.invoiceNumber}`,
      description: `${invoice.buyerName} paid ${input.amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} via ${input.paymentMethod || 'ACH'}${derived.outstandingAmount > 0 ? ` (${derived.outstandingAmount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} remaining)` : ''}`,
      buyerId: invoice.buyerId,
      invoiceId: invoice.id,
      statusLabel: derived.status === 'paid' ? 'Paid' : 'Partial',
    });

    db.exec('COMMIT');

    const updatedInvoice = getInvoiceById(invoice.id)!;
    const payment: Payment = {
      id: Number(payRes.lastInsertRowid),
      invoiceId: invoice.id,
      invoiceNumber: invoice.invoiceNumber,
      buyerId: invoice.buyerId,
      buyerName: invoice.buyerName,
      amount: input.amount,
      paymentMethod: input.paymentMethod.trim() || 'ACH',
      reference: (input.reference || '').trim(),
      paymentDate: input.paymentDate,
      notes: (input.notes || '').trim(),
      createdAt: now,
    };

    return { payment, invoice: updatedInvoice };
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

export function listPayments(invoiceId?: number): Payment[] {
  const query = invoiceId
    ? `SELECT p.*, i.invoice_number, b.name AS buyer_name
       FROM payments p
       JOIN invoices i ON i.id = p.invoice_id
       JOIN buyers b ON b.id = p.buyer_id
       WHERE p.invoice_id = ?
       ORDER BY p.payment_date DESC, p.id DESC`
    : `SELECT p.*, i.invoice_number, b.name AS buyer_name
       FROM payments p
       JOIN invoices i ON i.id = p.invoice_id
       JOIN buyers b ON b.id = p.buyer_id
       ORDER BY p.payment_date DESC, p.id DESC`;

  const rows = (invoiceId ? db.prepare(query).all(invoiceId) : db.prepare(query).all()) as Array<
    Record<string, unknown>
  >;

  return rows.map((r) => ({
    id: Number(r.id),
    invoiceId: Number(r.invoice_id),
    invoiceNumber: String(r.invoice_number),
    buyerId: Number(r.buyer_id),
    buyerName: String(r.buyer_name),
    amount: Number(r.amount),
    paymentMethod: String(r.payment_method),
    reference: String(r.reference || ''),
    paymentDate: String(r.payment_date),
    notes: String(r.notes || ''),
    createdAt: String(r.created_at),
  }));
}

export function listPaymentsByBuyer(buyerId: number): Payment[] {
  const rows = db
    .prepare(
      `SELECT p.*, i.invoice_number, b.name AS buyer_name
       FROM payments p
       JOIN invoices i ON i.id = p.invoice_id
       JOIN buyers b ON b.id = p.buyer_id
       WHERE p.buyer_id = ?
       ORDER BY p.payment_date DESC, p.id DESC`,
    )
    .all(buyerId) as Array<Record<string, unknown>>;

  return rows.map((r) => ({
    id: Number(r.id),
    invoiceId: Number(r.invoice_id),
    invoiceNumber: String(r.invoice_number),
    buyerId: Number(r.buyer_id),
    buyerName: String(r.buyer_name),
    amount: Number(r.amount),
    paymentMethod: String(r.payment_method),
    reference: String(r.reference || ''),
    paymentDate: String(r.payment_date),
    notes: String(r.notes || ''),
    createdAt: String(r.created_at),
  }));
}

export function listActivity(category?: string, limit = 100): ActivityLog[] {
  const rows = (
    category && category !== 'all'
      ? db
          .prepare('SELECT * FROM activity_logs WHERE category = ? ORDER BY created_at DESC, id DESC LIMIT ?')
          .all(category, limit)
      : db
          .prepare('SELECT * FROM activity_logs ORDER BY created_at DESC, id DESC LIMIT ?')
          .all(limit)
  ) as Array<Record<string, unknown>>;

  return rows.map((r) => ({
    id: Number(r.id),
    eventType: String(r.event_type),
    category: String(r.category) as ActivityCategory,
    title: String(r.title),
    description: String(r.description),
    buyerId: r.buyer_id != null ? Number(r.buyer_id) : null,
    invoiceId: r.invoice_id != null ? Number(r.invoice_id) : null,
    statusLabel: String(r.status_label || ''),
    createdAt: String(r.created_at),
  }));
}

export function getDashboardStats(): DashboardStats {
  const invoices = listInvoices();
  const buyers = listBuyers();
  const payments = listPayments();
  const recentActivity = listActivity('all', 8);

  const totalOutstanding =
    Math.round(invoices.reduce((sum, inv) => sum + inv.outstandingAmount, 0) * 100) / 100;
  const overdueInvoices = invoices
    .filter((inv) => inv.isOverdue && inv.status !== 'paid')
    .sort((a, b) => b.daysOverdue - a.daysOverdue);
  const overdueAmount =
    Math.round(overdueInvoices.reduce((sum, inv) => sum + inv.outstandingAmount, 0) * 100) / 100;
  const currentOpenAmount = Math.max(0, Math.round((totalOutstanding - overdueAmount) * 100) / 100);
  const totalCollected =
    Math.round(invoices.reduce((sum, inv) => sum + inv.paidAmount, 0) * 100) / 100;
  const totalBilled = Math.round((totalCollected + totalOutstanding) * 100) / 100;

  const openInvoiceCount = invoices.filter((inv) => inv.status !== 'paid').length;
  const overdueInvoiceCount = overdueInvoices.length;
  const paidInvoiceCount = invoices.filter((inv) => inv.status === 'paid').length;

  const collectionSuccessRate =
    totalBilled > 0
      ? Math.round(((totalCollected / (totalCollected + overdueAmount || 1)) * 100) * 10) / 10
      : 100;

  const collectedPct = totalBilled > 0 ? Math.round((totalCollected / totalBilled) * 1000) / 10 : 0;
  const currentOpenPct =
    totalBilled > 0 ? Math.round((currentOpenAmount / totalBilled) * 1000) / 10 : 0;
  const overduePct =
    totalBilled > 0 ? Math.max(0, Math.round((100 - collectedPct - currentOpenPct) * 10) / 10) : 0;

  // Build dynamic monthly series from actual invoices & payments (last 6 months)
  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const monthBuckets = new Map<string, { monthLabel: string; collected: number; outstanding: number }>();

  const seedKeys = ['2026-07', '2026-08', '2026-09', '2026-10', '2026-11', '2026-12'];
  for (const key of seedKeys) {
    const mIdx = Number(key.slice(5, 7)) - 1;
    monthBuckets.set(key, { monthLabel: monthNames[mIdx], collected: 0, outstanding: 0 });
  }

  for (const pay of payments) {
    const key = pay.paymentDate.slice(0, 7);
    if (!monthBuckets.has(key)) {
      const mIdx = Math.max(0, Math.min(11, Number(key.slice(5, 7)) - 1));
      monthBuckets.set(key, { monthLabel: `${monthNames[mIdx]} '${key.slice(2, 4)}`, collected: 0, outstanding: 0 });
    }
    const bucket = monthBuckets.get(key)!;
    bucket.collected = Math.round((bucket.collected + pay.amount) * 100) / 100;
  }

  for (const inv of invoices) {
    if (inv.outstandingAmount > 0) {
      const key = inv.issueDate.slice(0, 7);
      const targetKey = monthBuckets.has(key) ? key : '2026-12';
      const bucket = monthBuckets.get(targetKey)!;
      bucket.outstanding = Math.round((bucket.outstanding + inv.outstandingAmount) * 100) / 100;
    }
  }

  const monthlySeries: MonthlyCollectionPoint[] = Array.from(monthBuckets.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-6)
    .map(([monthKey, v]) => ({
      monthKey,
      monthLabel: v.monthLabel,
      collected: v.collected,
      outstanding: v.outstanding,
    }));

  const agingDefs = [
    { bucket: '1–7 days', min: 1, max: 7 },
    { bucket: '8–15 days', min: 8, max: 15 },
    { bucket: '16–30 days', min: 16, max: 30 },
    { bucket: '30+ days', min: 31, max: Infinity },
  ];
  const overdueDistribution: OverdueBucket[] = agingDefs.map((def) => {
    const matching = overdueInvoices.filter(
      (inv) => inv.daysOverdue >= def.min && inv.daysOverdue <= def.max,
    );
    return {
      bucket: def.bucket,
      count: matching.length,
      amount: Math.round(matching.reduce((s, inv) => s + inv.outstandingAmount, 0) * 100) / 100,
    };
  });

  const agentRow = db
    .prepare(
      `SELECT
        COUNT(*) AS total_runs,
        COALESCE(SUM(CASE WHEN status = 'awaiting_approval' THEN 1 ELSE 0 END), 0) AS awaiting_approval,
        COALESCE(SUM(CASE WHEN status = 'approved' THEN 1 ELSE 0 END), 0) AS approved_count,
        MAX(created_at) AS latest_run_at
       FROM agent_runs`,
    )
    .get() as {
    total_runs: number;
    awaiting_approval: number;
    approved_count: number;
    latest_run_at: string | null;
  };

  const agentSummary: AgentActivitySummary = {
    totalRuns: Number(agentRow.total_runs || 0),
    awaitingApproval: Number(agentRow.awaiting_approval || 0),
    approvedCount: Number(agentRow.approved_count || 0),
    latestRunAt: agentRow.latest_run_at ? String(agentRow.latest_run_at) : null,
  };

  const memRow = db
    .prepare(
      `SELECT
        COALESCE(SUM(CASE WHEN event_type = 'memory_retained' OR status_label = 'RETAIN' THEN 1 ELSE 0 END), 0) AS retain_count,
        COALESCE(SUM(CASE WHEN event_type = 'memory_recalled' OR status_label = 'RECALL' THEN 1 ELSE 0 END), 0) AS recall_count,
        COALESCE(SUM(CASE WHEN event_type = 'memory_reflected' OR status_label = 'REFLECT' THEN 1 ELSE 0 END), 0) AS reflect_count,
        COALESCE(SUM(CASE WHEN category = 'memory' THEN 1 ELSE 0 END), 0) AS total_memory_events
       FROM activity_logs`,
    )
    .get() as {
    retain_count: number;
    recall_count: number;
    reflect_count: number;
    total_memory_events: number;
  };

  const memorySummary: MemoryActivitySummary = {
    retainCount: Number(memRow.retain_count || 0),
    recallCount: Number(memRow.recall_count || 0),
    reflectCount: Number(memRow.reflect_count || 0),
    totalMemoryEvents: Number(memRow.total_memory_events || 0),
  };

  return {
    totalOutstanding,
    currentOpenAmount,
    overdueAmount,
    totalCollected,
    totalBilled,
    openInvoiceCount,
    overdueInvoiceCount,
    paidInvoiceCount,
    totalInvoiceCount: invoices.length,
    collectionSuccessRate,
    collectedPct,
    currentOpenPct,
    overduePct,
    monthlySeries,
    overdueDistribution,
    overdueInvoices,
    buyerReliability: [...buyers].sort((a, b) => b.reliabilityScore - a.reliabilityScore),
    recentActivity,
    agentSummary,
    memorySummary,
  };
}

export function getSettings(): AppSettings {
  const rows = db.prepare('SELECT key, value FROM settings').all() as Array<{ key: string; value: string }>;
  const map = new Map(rows.map((r) => [r.key, r.value]));
  return {
    operatorName: map.get('operatorName') || 'Rohan Mehta',
    businessName: map.get('businessName') || 'Kinetix Supply Co.',
    replyToEmail: map.get('replyToEmail') || 'rohan@kinetixsupply.io',
    currency: map.get('currency') === 'USD' ? 'USD' : 'INR',
    mandatoryHumanApproval: true,
    autoRetainCommitments: map.get('autoRetainCommitments') !== 'false',
  };
}

export function updateSettings(input: Partial<AppSettings>): AppSettings {
  const upsert = db.prepare(
    'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
  );
  if (typeof input.operatorName === 'string' && input.operatorName.trim()) {
    upsert.run('operatorName', input.operatorName.trim());
  }
  if (typeof input.businessName === 'string' && input.businessName.trim()) {
    upsert.run('businessName', input.businessName.trim());
  }
  if (typeof input.replyToEmail === 'string' && input.replyToEmail.trim()) {
    upsert.run('replyToEmail', input.replyToEmail.trim());
  }
  if (input.currency === 'USD' || input.currency === 'INR') {
    upsert.run('currency', input.currency);
  }
  if (typeof input.autoRetainCommitments === 'boolean') {
    upsert.run('autoRetainCommitments', String(input.autoRetainCommitments));
  }
  return getSettings();
}

export function getDatabaseCounts(): { buyersCount: number; invoicesCount: number; paymentsCount: number } {
  const b = db.prepare('SELECT COUNT(*) AS c FROM buyers').get() as { c: number };
  const i = db.prepare('SELECT COUNT(*) AS c FROM invoices').get() as { c: number };
  const p = db.prepare('SELECT COUNT(*) AS c FROM payments').get() as { c: number };
  return { buyersCount: b.c, invoicesCount: i.c, paymentsCount: p.c };
}
