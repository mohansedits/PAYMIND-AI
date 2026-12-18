import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const TEST_DB = path.resolve(process.cwd(), 'tests', 'test-paymind.db');
for (const ext of ['', '-wal', '-shm']) {
  if (fs.existsSync(`${TEST_DB}${ext}`)) {
    fs.unlinkSync(`${TEST_DB}${ext}`);
  }
}

process.env.SQLITE_DB_PATH = TEST_DB;
process.env.NODE_ENV = 'production';

const { createApp } = await import('../server.ts');

const app = await createApp();
const server = app.listen(0, '127.0.0.1');
await new Promise<void>((resolve, reject) => {
  server.once('listening', () => resolve());
  server.once('error', (err) => reject(err));
});
const address = server.address();
if (!address || typeof address === 'string') {
  throw new Error('Failed to bind test server');
}
const BASE_URL = `http://127.0.0.1:${address.port}`;

async function jsonFetch(urlPath: string, init?: RequestInit) {
  const res = await fetch(`${BASE_URL}${urlPath}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...(init?.headers || {}) },
  });
  const data = await res.json();
  return { status: res.status, data };
}

test('PAYMIND AI Full-Stack API & SQLite Integration Suite', async (t) => {
  let createdBuyerId = 0;
  let createdInvoiceId = 0;

  await t.test('GET /api/health & GET /api/settings report INR default and connected SQLite', async () => {
    const { status, data } = await jsonFetch('/api/health');
    assert.equal(status, 200);
    assert.equal(data.ok, true);
    assert.equal(data.database.status, 'connected');
    assert.ok(data.database.buyersCount >= 6);
    assert.ok(data.database.invoicesCount >= 12);

    const settingsRes = await jsonFetch('/api/settings');
    assert.equal(settingsRes.status, 200);
    assert.equal(settingsRes.data.currency, 'INR');
  });

  await t.test('POST & PUT /api/buyers validates input and persists Rahul Enterprises to SQLite', async () => {
    const invalid = await jsonFetch('/api/buyers', {
      method: 'POST',
      body: JSON.stringify({ name: '', email: 'not-an-email' }),
    });
    assert.equal(invalid.status, 422);
    assert.equal(invalid.data.error.code, 'VALIDATION_ERROR');

    const created = await jsonFetch('/api/buyers', {
      method: 'POST',
      body: JSON.stringify({
        name: 'Rahul Enterprises',
        companyName: 'Rahul Enterprises Pvt Ltd',
        email: 'accounts@rahulenterprises.in',
        phone: '+91 98200 11223',
        address: 'Okhla Phase II, New Delhi',
        notes: 'Promised to pay via UPI',
      }),
    });
    assert.equal(created.status, 201);
    assert.equal(created.data.name, 'Rahul Enterprises');
    assert.equal(created.data.pendingCount, 0);
    createdBuyerId = created.data.id;

    const updated = await jsonFetch(`/api/buyers/${createdBuyerId}`, {
      method: 'PUT',
      body: JSON.stringify({
        name: 'Rahul Enterprises',
        companyName: 'Rahul Enterprises Pvt Ltd',
        email: 'finance@rahulenterprises.in',
        phone: '+91 98200 11223',
        address: 'Okhla Phase II, New Delhi',
        notes: 'Updated finance contact',
      }),
    });
    assert.equal(updated.status, 200);
    assert.equal(updated.data.email, 'finance@rahulenterprises.in');

    const list = await jsonFetch('/api/buyers?search=Rahul');
    assert.equal(list.status, 200);
    assert.equal(list.data.length, 1);
    assert.equal(list.data[0].id, createdBuyerId);
  });

  await t.test('POST /api/invoices, date-range query, and extended dashboard stats work dynamically', async () => {
    const beforeStats = await jsonFetch('/api/dashboard/stats');
    assert.equal(beforeStats.status, 200);
    assert.ok(Array.isArray(beforeStats.data.overdueDistribution));
    assert.equal(beforeStats.data.overdueDistribution.length, 4);
    assert.ok(beforeStats.data.agentSummary);
    assert.ok(beforeStats.data.memorySummary);

    const inv = await jsonFetch('/api/invoices', {
      method: 'POST',
      body: JSON.stringify({
        invoiceNumber: 'PM-TEST-001',
        buyerId: createdBuyerId,
        amount: 25000,
        issueDate: '2026-12-01',
        dueDate: '2026-12-10',
        description: 'Industrial packaging batch',
      }),
    });
    assert.equal(inv.status, 201);
    assert.equal(inv.data.invoiceNumber, 'PM-TEST-001');
    assert.equal(inv.data.amount, 25000);
    assert.equal(inv.data.outstandingAmount, 25000);
    assert.equal(inv.data.isOverdue, true);
    createdInvoiceId = inv.data.id;

    const dup = await jsonFetch('/api/invoices', {
      method: 'POST',
      body: JSON.stringify({
        invoiceNumber: 'PM-TEST-001',
        buyerId: createdBuyerId,
        amount: 25000,
        issueDate: '2026-12-01',
        dueDate: '2026-12-10',
      }),
    });
    assert.equal(dup.status, 409);

    const dateFiltered = await jsonFetch('/api/invoices?fromDate=2026-12-09&toDate=2026-12-11');
    assert.equal(dateFiltered.status, 200);
    assert.ok(dateFiltered.data.some((i: { invoiceNumber: string }) => i.invoiceNumber === 'PM-TEST-001'));

    const afterStats = await jsonFetch('/api/dashboard/stats');
    assert.equal(
      Math.round((afterStats.data.totalOutstanding - beforeStats.data.totalOutstanding) * 100) / 100,
      25000,
    );
  });

  await t.test('POST /api/payments supports partial then full payment and updates buyer payment history', async () => {
    const partial = await jsonFetch('/api/payments', {
      method: 'POST',
      body: JSON.stringify({
        invoiceId: createdInvoiceId,
        amount: 10000,
        paymentMethod: 'UPI',
        reference: 'UPI-1001',
        paymentDate: '2026-12-17',
      }),
    });
    assert.equal(partial.status, 201);
    assert.equal(partial.data.invoice.status, 'partial');
    assert.equal(partial.data.invoice.outstandingAmount, 15000);

    const overpay = await jsonFetch('/api/payments', {
      method: 'POST',
      body: JSON.stringify({
        invoiceId: createdInvoiceId,
        amount: 20000,
        paymentMethod: 'UPI',
        paymentDate: '2026-12-17',
      }),
    });
    assert.equal(overpay.status, 422);

    const full = await jsonFetch('/api/payments', {
      method: 'POST',
      body: JSON.stringify({
        invoiceId: createdInvoiceId,
        amount: 15000,
        paymentMethod: 'UPI',
        reference: 'UPI-1002',
        paymentDate: '2026-12-18',
      }),
    });
    assert.equal(full.status, 201);
    assert.equal(full.data.invoice.status, 'paid');
    assert.equal(full.data.invoice.outstandingAmount, 0);
    assert.equal(full.data.invoice.isOverdue, false);

    const buyerDetail = await jsonFetch(`/api/buyers/${createdBuyerId}`);
    assert.equal(buyerDetail.status, 200);
    assert.equal(buyerDetail.data.invoices.length, 1);
    assert.equal(buyerDetail.data.payments.length, 2);
  });

  await t.test('DELETE /api/invoices/:id and DELETE /api/buyers/:id enforce referential guard then delete cleanly', async () => {
    const guardedDelete = await jsonFetch(`/api/buyers/${createdBuyerId}`, { method: 'DELETE' });
    assert.equal(guardedDelete.status, 409);

    const delInv = await jsonFetch(`/api/invoices/${createdInvoiceId}`, { method: 'DELETE' });
    assert.equal(delInv.status, 200);
    assert.equal(delInv.data.deleted, true);

    const delBuyer = await jsonFetch(`/api/buyers/${createdBuyerId}`, { method: 'DELETE' });
    assert.equal(delBuyer.status, 200);
    assert.equal(delBuyer.data.deleted, true);
  });

  await t.test('Hindsight & AI endpoints report missing configuration honestly when unset', async () => {
    if (!process.env.HINDSIGHT_API_URL) {
      const mem = await jsonFetch('/api/memory/retain', {
        method: 'POST',
        body: JSON.stringify({
          buyerId: 1,
          content: 'Buyer promised to pay next Monday through UPI.',
        }),
      });
      assert.equal(mem.status, 503);
      assert.equal(mem.data.error.code, 'HINDSIGHT_NOT_CONFIGURED');
    }

    if (!process.env.GROQ_API_KEY && !process.env.GEMINI_API_KEY) {
      const agent = await jsonFetch('/api/agent/run', {
        method: 'POST',
        body: JSON.stringify({ buyerId: 1 }),
      });
      assert.equal(agent.status, 503);
      assert.equal(agent.data.error.code, 'AI_NOT_CONFIGURED');
    }
  });
});

test.after(() => {
  server.close();
  for (const ext of ['', '-wal', '-shm']) {
    if (fs.existsSync(`${TEST_DB}${ext}`)) {
      fs.unlinkSync(`${TEST_DB}${ext}`);
    }
  }
});
