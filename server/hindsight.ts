import type { MemoryItem, ServiceHealth } from '../src/types/paymind.ts';

export class HindsightError extends Error {
  code: string;
  statusCode: number;

  constructor(code: string, message: string, statusCode = 503) {
    super(message);
    this.code = code;
    this.statusCode = statusCode;
  }
}

function getHindsightConfig() {
  const baseUrl = (process.env.HINDSIGHT_API_URL || '').trim().replace(/\/+$/, '');
  const apiKey = (process.env.HINDSIGHT_API_KEY || '').trim();
  const bankId = (process.env.HINDSIGHT_BANK_ID || 'paymind-collections').trim();
  return { baseUrl, apiKey, bankId };
}

function buildHeaders(apiKey: string): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (apiKey) {
    headers['Authorization'] = `Bearer ${apiKey}`;
  }
  return headers;
}

export async function checkHindsightHealth(): Promise<ServiceHealth> {
  const { baseUrl, apiKey, bankId } = getHindsightConfig();
  if (!baseUrl) {
    return {
      status: 'unconfigured',
      label: 'Not Configured',
      detail: 'HINDSIGHT_API_URL is not set',
      configured: false,
      guidance:
        'Set HINDSIGHT_API_URL (e.g. http://localhost:8888) and optional HINDSIGHT_API_KEY / HINDSIGHT_BANK_ID to enable persistent Hindsight RETAIN, RECALL, and REFLECT.',
    };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 3000);
  try {
    const res = await fetch(`${baseUrl}/health`, {
      method: 'GET',
      headers: buildHeaders(apiKey),
      signal: controller.signal,
    });
    if (!res.ok) {
      return {
        status: 'error',
        label: `HTTP ${res.status}`,
        detail: `${baseUrl}/health returned ${res.status} (bank: ${bankId})`,
        configured: true,
        guidance: 'Verify your Hindsight service is running and accepting requests on HINDSIGHT_API_URL.',
      };
    }
    return {
      status: 'connected',
      label: 'Connected',
      detail: `${baseUrl} · bank: ${bankId}`,
      configured: true,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Connection failed';
    return {
      status: 'error',
      label: 'Unreachable',
      detail: `${baseUrl} (${msg})`,
      configured: true,
      guidance: 'Ensure the Hindsight memory server is started and reachable from this backend.',
    };
  } finally {
    clearTimeout(timeout);
  }
}

export async function retainHindsightMemory(params: {
  buyerId: number;
  buyerName: string;
  content: string;
  context?: string;
}): Promise<{ items: MemoryItem[]; raw: unknown }> {
  const { baseUrl, apiKey, bankId } = getHindsightConfig();
  if (!baseUrl) {
    throw new HindsightError(
      'HINDSIGHT_NOT_CONFIGURED',
      'Hindsight persistent memory is not configured. Set HINDSIGHT_API_URL in your server environment to execute RETAIN.',
      503,
    );
  }

  const documentId = `buyer-${params.buyerId}-${Date.now()}`;
  const payload = {
    items: [
      {
        content: `[Buyer: ${params.buyerName} | BuyerID: ${params.buyerId}] ${params.content}`,
        context: params.context || `buyer_${params.buyerId}_collections`,
        timestamp: new Date().toISOString(),
        document_id: documentId,
        metadata: {
          buyer_id: String(params.buyerId),
          buyer_name: params.buyerName,
          source: 'paymind-ai',
        },
      },
    ],
  };

  let res: Response;
  try {
    res = await fetch(`${baseUrl}/v1/default/banks/${encodeURIComponent(bankId)}/memories`, {
      method: 'POST',
      headers: buildHeaders(apiKey),
      body: JSON.stringify(payload),
    });
  } catch (err) {
    const reason = err instanceof Error ? err.message : 'Network error';
    throw new HindsightError(
      'HINDSIGHT_UNREACHABLE',
      `Unable to reach Hindsight server at ${baseUrl}: ${reason}`,
      503,
    );
  }

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new HindsightError(
      'HINDSIGHT_API_ERROR',
      `Hindsight RETAIN failed with HTTP ${res.status}${text ? `: ${text.slice(0, 200)}` : ''}`,
      res.status >= 500 ? 503 : res.status,
    );
  }

  const raw = await res.json().catch(() => ({}));
  return {
    items: [
      {
        id: documentId,
        operation: 'RETAIN',
        buyerId: params.buyerId,
        buyerName: params.buyerName,
        content: params.content,
        context: params.context,
        timestamp: new Date().toISOString(),
      },
    ],
    raw,
  };
}

export async function recallHindsightMemories(params: {
  buyerId: number;
  buyerName: string;
  query: string;
  limit?: number;
}): Promise<{ items: MemoryItem[]; raw: unknown }> {
  const { baseUrl, apiKey, bankId } = getHindsightConfig();
  if (!baseUrl) {
    throw new HindsightError(
      'HINDSIGHT_NOT_CONFIGURED',
      'Hindsight persistent memory is not configured. Set HINDSIGHT_API_URL in your server environment to execute RECALL.',
      503,
    );
  }

  const payload = {
    query: `Buyer ${params.buyerName} (ID ${params.buyerId}): ${params.query}`,
    max_tokens: 1500,
    budget: 'mid',
  };

  let res: Response;
  try {
    res = await fetch(`${baseUrl}/v1/default/banks/${encodeURIComponent(bankId)}/memories/recall`, {
      method: 'POST',
      headers: buildHeaders(apiKey),
      body: JSON.stringify(payload),
    });
  } catch (err) {
    const reason = err instanceof Error ? err.message : 'Network error';
    throw new HindsightError(
      'HINDSIGHT_UNREACHABLE',
      `Unable to reach Hindsight server at ${baseUrl}: ${reason}`,
      503,
    );
  }

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new HindsightError(
      'HINDSIGHT_API_ERROR',
      `Hindsight RECALL failed with HTTP ${res.status}${text ? `: ${text.slice(0, 200)}` : ''}`,
      res.status >= 500 ? 503 : res.status,
    );
  }

  const raw = (await res.json().catch(() => ({}))) as {
    results?: Array<Record<string, unknown>>;
    memories?: Array<Record<string, unknown>>;
  };

  const list = Array.isArray(raw.results)
    ? raw.results
    : Array.isArray(raw.memories)
      ? raw.memories
      : [];

  const items: MemoryItem[] = list.slice(0, params.limit || 10).map((entry, idx) => ({
    id: String(entry.id || `recall-${idx}-${Date.now()}`),
    operation: 'RECALL',
    buyerId: params.buyerId,
    buyerName: params.buyerName,
    content: String(entry.text || entry.content || entry.summary || ''),
    context: entry.context ? String(entry.context) : undefined,
    timestamp: String(entry.occurred_start || entry.created_at || new Date().toISOString()),
    score: typeof entry.score === 'number' ? entry.score : undefined,
  }));

  return { items, raw };
}

export async function reflectHindsightMemories(params: {
  buyerId: number;
  buyerName: string;
  query: string;
}): Promise<{ reflectionText: string; items: MemoryItem[]; raw: unknown }> {
  const { baseUrl, apiKey, bankId } = getHindsightConfig();
  if (!baseUrl) {
    throw new HindsightError(
      'HINDSIGHT_NOT_CONFIGURED',
      'Hindsight persistent memory is not configured. Set HINDSIGHT_API_URL in your server environment to execute REFLECT.',
      503,
    );
  }

  const payload = {
    query: `Synthesize payment behavior, commitments, and collection strategy insights for buyer ${params.buyerName} (BuyerID ${params.buyerId}): ${params.query}`,
    budget: 'mid',
  };

  let res: Response;
  try {
    res = await fetch(`${baseUrl}/v1/default/banks/${encodeURIComponent(bankId)}/reflect`, {
      method: 'POST',
      headers: buildHeaders(apiKey),
      body: JSON.stringify(payload),
    });
  } catch (err) {
    const reason = err instanceof Error ? err.message : 'Network error';
    throw new HindsightError(
      'HINDSIGHT_UNREACHABLE',
      `Unable to reach Hindsight server at ${baseUrl}: ${reason}`,
      503,
    );
  }

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new HindsightError(
      'HINDSIGHT_API_ERROR',
      `Hindsight REFLECT failed with HTTP ${res.status}${text ? `: ${text.slice(0, 200)}` : ''}`,
      res.status >= 500 ? 503 : res.status,
    );
  }

  const raw = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  const reflectionText = String(raw.text || raw.reflection || raw.answer || '');

  return {
    reflectionText,
    items: reflectionText
      ? [
          {
            id: `reflect-${Date.now()}`,
            operation: 'REFLECT',
            buyerId: params.buyerId,
            buyerName: params.buyerName,
            content: reflectionText,
            timestamp: new Date().toISOString(),
          },
        ]
      : [],
    raw,
  };
}
