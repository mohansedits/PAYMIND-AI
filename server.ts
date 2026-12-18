import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import {
  createBuyer,
  createInvoice,
  db,
  deleteBuyer,
  deleteInvoice,
  getBuyerById,
  getDashboardStats,
  getDatabaseCounts,
  getInvoiceById,
  getSettings,
  listActivity,
  listBuyers,
  listInvoices,
  listPayments,
  listPaymentsByBuyer,
  logActivity,
  recordPayment,
  updateBuyer,
  updateInvoice,
  updateSettings,
} from './server/db.ts';
import {
  AiConfigurationError,
  generateCollectionPlan,
  getGeminiHealth,
  getGroqHealth,
} from './server/ai.ts';
import {
  HindsightError,
  checkHindsightHealth,
  recallHindsightMemories,
  reflectHindsightMemories,
  retainHindsightMemory,
} from './server/hindsight.ts';
import type { BuyerInput, InvoiceInput, PaymentInput } from './src/types/paymind.ts';

const PORT = Number(process.env.PORT || 3000);
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function sendError(
  res: express.Response,
  status: number,
  code: string,
  message: string,
  details?: Record<string, string>,
) {
  return res.status(status).json({
    error: {
      code,
      message,
      ...(details ? { details } : {}),
    },
  });
}

function validateBuyerInput(body: unknown): { data?: BuyerInput; errors?: Record<string, string> } {
  const b = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
  const errors: Record<string, string> = {};

  const name = typeof b.name === 'string' ? b.name.trim() : '';
  const companyName = typeof b.companyName === 'string' ? b.companyName.trim() : '';
  const email = typeof b.email === 'string' ? b.email.trim() : '';
  const phone = typeof b.phone === 'string' ? b.phone.trim() : '';
  const address = typeof b.address === 'string' ? b.address.trim() : '';
  const notes = typeof b.notes === 'string' ? b.notes.trim() : '';

  if (!name) {
    errors.name = 'Buyer name is required.';
  } else if (name.length > 160) {
    errors.name = 'Buyer name must be 160 characters or fewer.';
  }

  if (!email) {
    errors.email = 'Business email is required.';
  } else if (!EMAIL_REGEX.test(email)) {
    errors.email = 'Please provide a valid email address.';
  }

  if (phone && !/^[+\d\s().-]{7,24}$/.test(phone)) {
    errors.phone = 'Phone number format is invalid.';
  }

  if (Object.keys(errors).length > 0) {
    return { errors };
  }

  return {
    data: {
      name,
      companyName: companyName || name,
      email,
      phone,
      address,
      notes,
    },
  };
}

function isValidIsoDate(val: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(val)) return false;
  const parsed = Date.parse(`${val}T00:00:00Z`);
  return Number.isFinite(parsed);
}

function validateInvoiceInput(body: unknown): { data?: InvoiceInput; errors?: Record<string, string> } {
  const b = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
  const errors: Record<string, string> = {};

  const invoiceNumber = typeof b.invoiceNumber === 'string' ? b.invoiceNumber.trim() : '';
  const buyerId = Number(b.buyerId);
  const amount = Number(b.amount);
  const issueDate = typeof b.issueDate === 'string' ? b.issueDate.trim() : '';
  const dueDate = typeof b.dueDate === 'string' ? b.dueDate.trim() : '';
  const description = typeof b.description === 'string' ? b.description.trim() : '';
  const notes = typeof b.notes === 'string' ? b.notes.trim() : '';

  if (!invoiceNumber) {
    errors.invoiceNumber = 'Invoice number is required.';
  }
  if (!Number.isInteger(buyerId) || buyerId <= 0) {
    errors.buyerId = 'Please select a valid buyer.';
  }
  if (!Number.isFinite(amount) || amount <= 0) {
    errors.amount = 'Invoice amount must be greater than zero.';
  }
  if (!isValidIsoDate(issueDate)) {
    errors.issueDate = 'Valid issue date (YYYY-MM-DD) is required.';
  }
  if (!isValidIsoDate(dueDate)) {
    errors.dueDate = 'Valid due date (YYYY-MM-DD) is required.';
  } else if (isValidIsoDate(issueDate) && dueDate < issueDate) {
    errors.dueDate = 'Due date cannot be earlier than the issue date.';
  }

  if (Object.keys(errors).length > 0) {
    return { errors };
  }

  return {
    data: {
      invoiceNumber,
      buyerId,
      amount: Math.round(amount * 100) / 100,
      issueDate,
      dueDate,
      description,
      notes,
    },
  };
}

function validatePaymentInput(body: unknown): { data?: PaymentInput; errors?: Record<string, string> } {
  const b = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
  const errors: Record<string, string> = {};

  const invoiceId = Number(b.invoiceId);
  const amount = Number(b.amount);
  const paymentMethod = typeof b.paymentMethod === 'string' ? b.paymentMethod.trim() : 'ACH';
  const reference = typeof b.reference === 'string' ? b.reference.trim() : '';
  const paymentDate =
    typeof b.paymentDate === 'string' && b.paymentDate.trim()
      ? b.paymentDate.trim()
      : new Date().toISOString().slice(0, 10);
  const notes = typeof b.notes === 'string' ? b.notes.trim() : '';

  if (!Number.isInteger(invoiceId) || invoiceId <= 0) {
    errors.invoiceId = 'Valid invoice ID is required.';
  }
  if (!Number.isFinite(amount) || amount <= 0) {
    errors.amount = 'Payment amount must be greater than zero.';
  }
  if (!isValidIsoDate(paymentDate)) {
    errors.paymentDate = 'Valid payment date (YYYY-MM-DD) is required.';
  }

  if (Object.keys(errors).length > 0) {
    return { errors };
  }

  return {
    data: {
      invoiceId,
      amount: Math.round(amount * 100) / 100,
      paymentMethod: paymentMethod || 'ACH',
      reference,
      paymentDate,
      notes,
    },
  };
}

export async function createApp() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  const api = express.Router();

  // Health & system status
  api.get('/health', async (_req, res) => {
    try {
      const counts = getDatabaseCounts();
      const groq = getGroqHealth();
      const gemini = getGeminiHealth();
      const hindsight = await checkHindsightHealth();

      const activeAiProvider = groq.configured
        ? 'groq'
        : gemini.configured
          ? 'gemini'
          : 'none';

      res.json({
        ok: true,
        timestamp: new Date().toISOString(),
        backend: {
          status: 'connected',
          label: 'Running',
          detail: `Express + TypeScript Server (port ${PORT})`,
          configured: true,
        },
        database: {
          status: 'connected',
          label: 'Connected',
          detail: `SQLite (${process.env.SQLITE_DB_PATH || 'paymind.db'})`,
          configured: true,
          ...counts,
        },
        groq,
        gemini,
        hindsight,
        activeAiProvider,
      });
    } catch (err) {
      console.error('Health check failed:', err);
      sendError(res, 500, 'HEALTH_CHECK_FAILED', 'Unable to inspect system health.');
    }
  });

  // Dashboard
  api.get('/dashboard/stats', (_req, res) => {
    try {
      res.json(getDashboardStats());
    } catch (err) {
      console.error('Dashboard stats error:', err);
      sendError(res, 500, 'DASHBOARD_ERROR', 'Failed to calculate dashboard statistics.');
    }
  });

  api.get('/dashboard/activity', (req, res) => {
    try {
      const category = typeof req.query.category === 'string' ? req.query.category : 'all';
      res.json(listActivity(category));
    } catch (err) {
      console.error('Activity list error:', err);
      sendError(res, 500, 'ACTIVITY_ERROR', 'Failed to load activity log.');
    }
  });

  // Buyers CRUD
  api.get('/buyers', (req, res) => {
    try {
      const search = typeof req.query.search === 'string' ? req.query.search : '';
      res.json(listBuyers(search));
    } catch (err) {
      console.error('List buyers error:', err);
      sendError(res, 500, 'BUYERS_LIST_ERROR', 'Failed to load buyers.');
    }
  });

  api.get('/buyers/:id', (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return sendError(res, 400, 'INVALID_ID', 'Invalid buyer ID.');
    }
    const buyer = getBuyerById(id);
    if (!buyer) {
      return sendError(res, 404, 'BUYER_NOT_FOUND', 'Buyer not found.');
    }
    const invoices = listInvoices({ buyerId: id });
    const payments = listPaymentsByBuyer(id);
    return res.json({ buyer, invoices, payments });
  });

  api.post('/buyers', (req, res) => {
    const { data, errors } = validateBuyerInput(req.body);
    if (errors || !data) {
      return sendError(res, 422, 'VALIDATION_ERROR', 'Please fix the highlighted buyer fields.', errors);
    }
    try {
      const buyer = createBuyer(data);
      return res.status(201).json(buyer);
    } catch (err) {
      console.error('Create buyer error:', err);
      return sendError(res, 500, 'BUYER_CREATE_ERROR', 'Unable to save buyer to SQLite.');
    }
  });

  api.put('/buyers/:id', (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return sendError(res, 400, 'INVALID_ID', 'Invalid buyer ID.');
    }
    const { data, errors } = validateBuyerInput(req.body);
    if (errors || !data) {
      return sendError(res, 422, 'VALIDATION_ERROR', 'Please fix the highlighted buyer fields.', errors);
    }
    try {
      const updated = updateBuyer(id, data);
      if (!updated) {
        return sendError(res, 404, 'BUYER_NOT_FOUND', 'Buyer not found.');
      }
      return res.json(updated);
    } catch (err) {
      console.error('Update buyer error:', err);
      return sendError(res, 500, 'BUYER_UPDATE_ERROR', 'Unable to update buyer.');
    }
  });

  api.delete('/buyers/:id', (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return sendError(res, 400, 'INVALID_ID', 'Invalid buyer ID.');
    }
    const result = deleteBuyer(id);
    if (!result.deleted) {
      if (result.reason === 'not_found') {
        return sendError(res, 404, 'BUYER_NOT_FOUND', 'Buyer not found.');
      }
      return sendError(res, 409, 'BUYER_HAS_INVOICES', result.reason || 'Cannot delete buyer.');
    }
    return res.json({ deleted: true, id });
  });

  // Invoices CRUD
  api.get('/invoices', (req, res) => {
    try {
      const search = typeof req.query.search === 'string' ? req.query.search : undefined;
      const status = typeof req.query.status === 'string' ? req.query.status : undefined;
      const buyerId = req.query.buyerId ? Number(req.query.buyerId) : undefined;
      const fromDate = typeof req.query.fromDate === 'string' && req.query.fromDate ? req.query.fromDate : undefined;
      const toDate = typeof req.query.toDate === 'string' && req.query.toDate ? req.query.toDate : undefined;
      res.json(listInvoices({ search, status, buyerId, fromDate, toDate }));
    } catch (err) {
      console.error('List invoices error:', err);
      sendError(res, 500, 'INVOICES_LIST_ERROR', 'Failed to load invoices.');
    }
  });

  api.get('/invoices/:id', (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return sendError(res, 400, 'INVALID_ID', 'Invalid invoice ID.');
    }
    const invoice = getInvoiceById(id);
    if (!invoice) {
      return sendError(res, 404, 'INVOICE_NOT_FOUND', 'Invoice not found.');
    }
    const payments = listPayments(id);
    return res.json({ invoice, payments });
  });

  api.post('/invoices', (req, res) => {
    const { data, errors } = validateInvoiceInput(req.body);
    if (errors || !data) {
      return sendError(res, 422, 'VALIDATION_ERROR', 'Please fix the highlighted invoice fields.', errors);
    }
    try {
      const created = createInvoice(data);
      return res.status(201).json(created);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg === 'BUYER_NOT_FOUND') {
        return sendError(res, 404, 'BUYER_NOT_FOUND', 'Selected buyer does not exist.');
      }
      if (msg.includes('UNIQUE constraint failed')) {
        return sendError(
          res,
          409,
          'DUPLICATE_INVOICE_NUMBER',
          `Invoice number "${data.invoiceNumber}" already exists.`,
          { invoiceNumber: 'This invoice number is already in use.' },
        );
      }
      console.error('Create invoice error:', err);
      return sendError(res, 500, 'INVOICE_CREATE_ERROR', 'Unable to save invoice to SQLite.');
    }
  });

  api.put('/invoices/:id', (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return sendError(res, 400, 'INVALID_ID', 'Invalid invoice ID.');
    }
    const { data, errors } = validateInvoiceInput(req.body);
    if (errors || !data) {
      return sendError(res, 422, 'VALIDATION_ERROR', 'Please fix the highlighted invoice fields.', errors);
    }
    try {
      const updated = updateInvoice(id, data);
      if (!updated) {
        return sendError(res, 404, 'INVOICE_NOT_FOUND', 'Invoice not found.');
      }
      return res.json(updated);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg === 'BUYER_NOT_FOUND') {
        return sendError(res, 404, 'BUYER_NOT_FOUND', 'Selected buyer does not exist.');
      }
      if (msg === 'AMOUNT_BELOW_PAID') {
        return sendError(
          res,
          422,
          'AMOUNT_BELOW_PAID',
          'Invoice amount cannot be less than the amount already paid.',
          { amount: 'Must be greater than or equal to paid amount.' },
        );
      }
      if (msg.includes('UNIQUE constraint failed')) {
        return sendError(res, 409, 'DUPLICATE_INVOICE_NUMBER', 'Invoice number already exists.');
      }
      console.error('Update invoice error:', err);
      return sendError(res, 500, 'INVOICE_UPDATE_ERROR', 'Unable to update invoice.');
    }
  });

  api.delete('/invoices/:id', (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return sendError(res, 400, 'INVALID_ID', 'Invalid invoice ID.');
    }
    const deleted = deleteInvoice(id);
    if (!deleted) {
      return sendError(res, 404, 'INVOICE_NOT_FOUND', 'Invoice not found.');
    }
    return res.json({ deleted: true, id });
  });

  // Payments
  api.get('/payments', (req, res) => {
    try {
      const invoiceId = req.query.invoiceId ? Number(req.query.invoiceId) : undefined;
      res.json(listPayments(invoiceId));
    } catch (err) {
      console.error('List payments error:', err);
      sendError(res, 500, 'PAYMENTS_LIST_ERROR', 'Failed to load payments.');
    }
  });

  api.post('/payments', (req, res) => {
    const { data, errors } = validatePaymentInput(req.body);
    if (errors || !data) {
      return sendError(res, 422, 'VALIDATION_ERROR', 'Please fix the highlighted payment fields.', errors);
    }
    try {
      const result = recordPayment(data);
      return res.status(201).json(result);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg === 'INVOICE_NOT_FOUND') {
        return sendError(res, 404, 'INVOICE_NOT_FOUND', 'Invoice not found.');
      }
      if (msg === 'INVOICE_ALREADY_PAID') {
        return sendError(res, 400, 'INVOICE_ALREADY_PAID', 'This invoice is already paid in full.');
      }
      if (msg === 'PAYMENT_EXCEEDS_OUTSTANDING') {
        return sendError(
          res,
          422,
          'PAYMENT_EXCEEDS_OUTSTANDING',
          'Payment amount exceeds the remaining outstanding balance.',
          { amount: 'Cannot exceed remaining outstanding balance.' },
        );
      }
      console.error('Record payment error:', err);
      return sendError(res, 500, 'PAYMENT_ERROR', 'Failed to record payment.');
    }
  });

  // Hindsight Memory Endpoints (strict real Hindsight server integration)
  api.post('/memory/retain', async (req, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const buyerId = Number(body.buyerId);
    const content = typeof body.content === 'string' ? body.content.trim() : '';
    const context = typeof body.context === 'string' ? body.context.trim() : undefined;

    if (!Number.isInteger(buyerId) || buyerId <= 0) {
      return sendError(res, 422, 'VALIDATION_ERROR', 'Please select a valid buyer.', {
        buyerId: 'Valid buyer is required.',
      });
    }
    if (!content) {
      return sendError(res, 422, 'VALIDATION_ERROR', 'Memory commitment text is required.', {
        content: 'Memory content cannot be empty.',
      });
    }

    const buyer = getBuyerById(buyerId);
    if (!buyer) {
      return sendError(res, 404, 'BUYER_NOT_FOUND', 'Buyer not found.');
    }

    try {
      const result = await retainHindsightMemory({
        buyerId,
        buyerName: buyer.name,
        content,
        context,
      });

      logActivity({
        eventType: 'memory_retained',
        category: 'memory',
        title: `Hindsight RETAIN — ${buyer.name}`,
        description: content,
        buyerId: buyer.id,
        statusLabel: 'RETAIN',
      });

      return res.json({
        operation: 'RETAIN',
        buyerId: buyer.id,
        buyerName: buyer.name,
        items: result.items,
        raw: result.raw,
      });
    } catch (err) {
      if (err instanceof HindsightError) {
        return sendError(res, err.statusCode, err.code, err.message);
      }
      console.error('Hindsight RETAIN error:', err);
      return sendError(res, 500, 'HINDSIGHT_ERROR', 'Unexpected error executing Hindsight RETAIN.');
    }
  });

  api.post('/memory/recall', async (req, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const buyerId = Number(body.buyerId);
    const query =
      typeof body.query === 'string' && body.query.trim()
        ? body.query.trim()
        : 'payment commitments, overdue history, and preferred communication channel';

    if (!Number.isInteger(buyerId) || buyerId <= 0) {
      return sendError(res, 422, 'VALIDATION_ERROR', 'Please select a valid buyer.', {
        buyerId: 'Valid buyer is required.',
      });
    }

    const buyer = getBuyerById(buyerId);
    if (!buyer) {
      return sendError(res, 404, 'BUYER_NOT_FOUND', 'Buyer not found.');
    }

    try {
      const result = await recallHindsightMemories({
        buyerId,
        buyerName: buyer.name,
        query,
      });

      logActivity({
        eventType: 'memory_recalled',
        category: 'memory',
        title: `Hindsight RECALL — ${buyer.name}`,
        description: `Retrieved ${result.items.length} memory record(s) for query "${query}"`,
        buyerId: buyer.id,
        statusLabel: 'RECALL',
      });

      return res.json({
        operation: 'RECALL',
        buyerId: buyer.id,
        buyerName: buyer.name,
        items: result.items,
        raw: result.raw,
      });
    } catch (err) {
      if (err instanceof HindsightError) {
        return sendError(res, err.statusCode, err.code, err.message);
      }
      console.error('Hindsight RECALL error:', err);
      return sendError(res, 500, 'HINDSIGHT_ERROR', 'Unexpected error executing Hindsight RECALL.');
    }
  });

  api.post('/memory/reflect', async (req, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const buyerId = Number(body.buyerId);
    const query =
      typeof body.query === 'string' && body.query.trim()
        ? body.query.trim()
        : 'Summarize payment patterns, responsiveness, and optimal collection tone.';

    if (!Number.isInteger(buyerId) || buyerId <= 0) {
      return sendError(res, 422, 'VALIDATION_ERROR', 'Please select a valid buyer.', {
        buyerId: 'Valid buyer is required.',
      });
    }

    const buyer = getBuyerById(buyerId);
    if (!buyer) {
      return sendError(res, 404, 'BUYER_NOT_FOUND', 'Buyer not found.');
    }

    try {
      const result = await reflectHindsightMemories({
        buyerId,
        buyerName: buyer.name,
        query,
      });

      logActivity({
        eventType: 'memory_reflected',
        category: 'memory',
        title: `Hindsight REFLECT — ${buyer.name}`,
        description: result.reflectionText.slice(0, 180) || 'Generated behavioral reflection.',
        buyerId: buyer.id,
        statusLabel: 'REFLECT',
      });

      return res.json({
        operation: 'REFLECT',
        buyerId: buyer.id,
        buyerName: buyer.name,
        items: result.items,
        reflectionText: result.reflectionText,
        raw: result.raw,
      });
    } catch (err) {
      if (err instanceof HindsightError) {
        return sendError(res, err.statusCode, err.code, err.message);
      }
      console.error('Hindsight REFLECT error:', err);
      return sendError(res, 500, 'HINDSIGHT_ERROR', 'Unexpected error executing Hindsight REFLECT.');
    }
  });

  // AI Collections Agent
  api.post('/agent/run', async (req, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const buyerId = Number(body.buyerId);
    const invoiceId = body.invoiceId ? Number(body.invoiceId) : undefined;

    if (!Number.isInteger(buyerId) || buyerId <= 0) {
      return sendError(res, 422, 'VALIDATION_ERROR', 'Please select a buyer before running the agent.');
    }

    const buyer = getBuyerById(buyerId);
    if (!buyer) {
      return sendError(res, 404, 'BUYER_NOT_FOUND', 'Selected buyer was not found.');
    }

    const buyerInvoices = listInvoices({ buyerId }).filter((inv) => inv.status !== 'paid');
    const targetInvoices = invoiceId
      ? buyerInvoices.filter((inv) => inv.id === invoiceId)
      : buyerInvoices;

    if (targetInvoices.length === 0) {
      return sendError(
        res,
        400,
        'NO_OPEN_INVOICES',
        `No open or overdue invoices found for ${buyer.name}.`,
      );
    }

    // Attempt real Hindsight RECALL & REFLECT
    const hindsightHealth = await checkHindsightHealth();
    let hindsightStatus: 'connected' | 'unconfigured' | 'unreachable' =
      hindsightHealth.status === 'connected'
        ? 'connected'
        : hindsightHealth.configured
          ? 'unreachable'
          : 'unconfigured';
    let hindsightError: string | undefined =
      hindsightHealth.status === 'connected' ? undefined : hindsightHealth.detail;
    let recalledMemories = [] as Awaited<ReturnType<typeof recallHindsightMemories>>['items'];
    let reflectionSummary: string | undefined;

    if (hindsightHealth.status === 'connected') {
      try {
        const recallRes = await recallHindsightMemories({
          buyerId: buyer.id,
          buyerName: buyer.name,
          query: `Commitments, payment delays, and communication history for ${targetInvoices.map((i) => i.invoiceNumber).join(', ')}`,
          limit: 6,
        });
        recalledMemories = recallRes.items;

        const reflectRes = await reflectHindsightMemories({
          buyerId: buyer.id,
          buyerName: buyer.name,
          query: `Payment behavior and collection sensitivity for ${buyer.name}`,
        });
        reflectionSummary = reflectRes.reflectionText;
      } catch (err) {
        hindsightStatus = 'unreachable';
        hindsightError = err instanceof Error ? err.message : 'Hindsight call failed';
      }
    }

    try {
      const settings = getSettings();
      const plan = await generateCollectionPlan({
        buyer,
        targetInvoices,
        recalledMemories,
        reflectionSummary,
        settings,
      });

      const now = new Date().toISOString();
      const runRes = db
        .prepare(
          `INSERT INTO agent_runs (
            buyer_id, invoice_ids_json, provider, model, hindsight_status,
            recalled_memories_json, understanding, strategy, urgency, reasoning,
            previous_commitments_json, missed_promises_json, suggested_next_action, draft_message, status, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'awaiting_approval', ?)`,
        )
        .run(
          buyer.id,
          JSON.stringify(targetInvoices.map((i) => i.id)),
          plan.provider,
          plan.model,
          hindsightStatus,
          JSON.stringify(recalledMemories),
          plan.understanding,
          plan.strategy,
          plan.urgency,
          plan.reasoning,
          JSON.stringify(plan.previousCommitments),
          JSON.stringify(plan.missedPromises),
          plan.suggestedNextAction,
          plan.draftMessage,
          now,
        );

      const runId = Number(runRes.lastInsertRowid);
      const currencySymbol = settings.currency === 'INR' ? '₹' : '$';
      const locale = settings.currency === 'INR' ? 'en-IN' : 'en-US';
      const totalTarget = targetInvoices.reduce((s, i) => s + i.outstandingAmount, 0);

      logActivity({
        eventType: 'agent_executed',
        category: 'memory',
        title: `AI Collections Agent Executed (${plan.provider.toUpperCase()})`,
        description: `Generated "${plan.strategy}" for ${buyer.name} (${currencySymbol}${totalTarget.toLocaleString(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 })})`,
        buyerId: buyer.id,
        invoiceId: targetInvoices[0]?.id ?? null,
        statusLabel: 'Awaiting Approval',
      });

      return res.json({
        runId,
        buyerId: buyer.id,
        buyerName: buyer.name,
        buyerEmail: buyer.email,
        invoiceIds: targetInvoices.map((i) => i.id),
        invoiceSummary: targetInvoices
          .map((i) => `${i.invoiceNumber} (${currencySymbol}${i.outstandingAmount.toLocaleString(locale)})`)
          .join(' + '),
        provider: plan.provider,
        model: plan.model,
        hindsightStatus,
        hindsightError,
        recalledMemories,
        understanding: plan.understanding,
        strategy: plan.strategy,
        urgency: plan.urgency,
        reasoning: plan.reasoning,
        previousCommitments: plan.previousCommitments,
        missedPromises: plan.missedPromises,
        suggestedNextAction: plan.suggestedNextAction,
        draftMessage: plan.draftMessage,
        status: 'awaiting_approval',
        createdAt: now,
      });
    } catch (err) {
      if (err instanceof AiConfigurationError) {
        return sendError(res, err.statusCode, err.code, err.message);
      }
      console.error('AI agent run error:', err);
      return sendError(res, 500, 'AGENT_RUN_ERROR', 'Failed to run AI Collections Agent.');
    }
  });

  api.post('/agent/approve', async (req, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const buyerId = Number(body.buyerId);
    const runId = body.runId ? Number(body.runId) : null;
    const draftMessage = typeof body.draftMessage === 'string' ? body.draftMessage.trim() : '';
    const invoiceSummary = typeof body.invoiceSummary === 'string' ? body.invoiceSummary.trim() : '';

    if (!Number.isInteger(buyerId) || buyerId <= 0) {
      return sendError(res, 422, 'VALIDATION_ERROR', 'Valid buyer ID is required.');
    }
    if (!draftMessage) {
      return sendError(res, 422, 'VALIDATION_ERROR', 'Reminder draft cannot be empty.');
    }

    const buyer = getBuyerById(buyerId);
    if (!buyer) {
      return sendError(res, 404, 'BUYER_NOT_FOUND', 'Buyer not found.');
    }

    const settings = getSettings();
    const now = new Date().toISOString();

    if (runId) {
      db.prepare(
        "UPDATE agent_runs SET draft_message = ?, status = 'approved', approved_at = ? WHERE id = ?",
      ).run(draftMessage, now, runId);
    }

    logActivity({
      eventType: 'reminder_approved',
      category: 'approval',
      title: 'Human Approval Recorded — Reminder Queued',
      description: `${settings.operatorName} approved edited draft for ${buyer.name}${invoiceSummary ? ` (${invoiceSummary})` : ''}`,
      buyerId: buyer.id,
      statusLabel: 'Approved',
    });

    let retainedInHindsight = false;
    let hindsightWarning: string | undefined;

    if (settings.autoRetainCommitments) {
      const hindsightHealth = await checkHindsightHealth();
      if (hindsightHealth.status === 'connected') {
        try {
          await retainHindsightMemory({
            buyerId: buyer.id,
            buyerName: buyer.name,
            content: `Human operator (${settings.operatorName}) approved collection reminder for ${invoiceSummary || buyer.name}: "${draftMessage.slice(0, 280)}"`,
            context: 'approved_collection_reminder',
          });
          retainedInHindsight = true;
        } catch (err) {
          hindsightWarning = err instanceof Error ? err.message : 'Hindsight retain warning';
        }
      }
    }

    return res.json({
      approved: true,
      approvedAt: now,
      retainedInHindsight,
      hindsightWarning,
    });
  });

  // Settings
  api.get('/settings', (_req, res) => {
    try {
      res.json(getSettings());
    } catch (err) {
      console.error('Get settings error:', err);
      sendError(res, 500, 'SETTINGS_ERROR', 'Failed to load settings.');
    }
  });

  api.put('/settings', (req, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    if (typeof body.replyToEmail === 'string' && body.replyToEmail.trim() && !EMAIL_REGEX.test(body.replyToEmail.trim())) {
      return sendError(res, 422, 'VALIDATION_ERROR', 'Reply-To email is invalid.', {
        replyToEmail: 'Please enter a valid email address.',
      });
    }
    try {
      const updated = updateSettings(body);
      return res.json(updated);
    } catch (err) {
      console.error('Update settings error:', err);
      return sendError(res, 500, 'SETTINGS_UPDATE_ERROR', 'Failed to save settings.');
    }
  });

  app.use('/api', api);

  // Unknown API route handler
  app.use('/api', (_req, res) => {
    sendError(res, 404, 'API_NOT_FOUND', 'The requested API endpoint does not exist.');
  });

  // Vite / Static serving
  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  // Global error safety net
  app.use(
    (
      err: unknown,
      _req: express.Request,
      res: express.Response,
      _next: express.NextFunction,
    ) => {
      console.error('Unhandled server error:', err);
      if (res.headersSent) return;
      sendError(res, 500, 'INTERNAL_ERROR', 'An unexpected server error occurred.');
    },
  );

  return app;
}

const isMainModule =
  typeof process !== 'undefined' &&
  Array.isArray(process.argv) &&
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(import.meta.filename);

if (isMainModule) {
  const app = await createApp();
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`PAYMIND AI server running on http://0.0.0.0:${PORT}`);
  });
}
