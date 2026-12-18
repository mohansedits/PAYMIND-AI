import { GoogleGenAI } from '@google/genai';
import type { AppSettings, Buyer, Invoice, MemoryItem, ServiceHealth } from '../src/types/paymind.ts';

export class AiConfigurationError extends Error {
  code: string;
  statusCode: number;

  constructor(code: string, message: string, statusCode = 503) {
    super(message);
    this.code = code;
    this.statusCode = statusCode;
  }
}

export interface GeneratedCollectionPlan {
  provider: 'groq' | 'gemini';
  model: string;
  understanding: string;
  strategy: string;
  urgency: 'Low' | 'Medium' | 'High' | 'Critical';
  reasoning: string;
  previousCommitments: string[];
  missedPromises: string[];
  suggestedNextAction: string;
  draftMessage: string;
}

export function getGroqHealth(): ServiceHealth {
  const key = (process.env.GROQ_API_KEY || '').trim();
  const model = (process.env.GROQ_MODEL || 'llama-3.3-70b-versatile').trim();
  if (!key) {
    return {
      status: 'unconfigured',
      label: 'Not Configured',
      detail: `GROQ_API_KEY not set (model: ${model})`,
      configured: false,
      guidance: 'Set GROQ_API_KEY and optional GROQ_MODEL in your server environment to run Groq LLM inference.',
    };
  }
  return {
    status: 'connected',
    label: 'Configured',
    detail: `GROQ_API_KEY active · ${model}`,
    configured: true,
  };
}

export function getGeminiHealth(): ServiceHealth {
  const key = (process.env.GEMINI_API_KEY || '').trim();
  if (!key || key === 'MY_GEMINI_API_KEY') {
    return {
      status: 'unconfigured',
      label: 'Not Configured',
      detail: 'GEMINI_API_KEY not set',
      configured: false,
      guidance: 'Configure GEMINI_API_KEY in Settings > Secrets to enable Gemini AI inference.',
    };
  }
  return {
    status: 'connected',
    label: 'Configured',
    detail: 'GEMINI_API_KEY active · gemini-4-hydrogen',
    configured: true,
  };
}

function buildCollectionsPrompt(params: {
  buyer: Buyer;
  targetInvoices: Invoice[];
  recalledMemories: MemoryItem[];
  reflectionSummary?: string;
  settings: AppSettings;
}): string {
  const currencySymbol = params.settings.currency === 'INR' ? '₹' : '$';
  const invoiceLines = params.targetInvoices
    .map(
      (inv) =>
        `- ${inv.invoiceNumber}: total ${currencySymbol}${inv.amount.toFixed(2)}, paid ${currencySymbol}${inv.paidAmount.toFixed(2)}, outstanding ${currencySymbol}${inv.outstandingAmount.toFixed(2)}, due ${inv.dueDate}, status ${inv.status}${inv.isOverdue ? ` (${inv.daysOverdue} days overdue)` : ''}, description: "${inv.description || 'N/A'}"`,
    )
    .join('\n');

  const memoryLines =
    params.recalledMemories.length > 0
      ? params.recalledMemories.map((m) => `- [${m.timestamp.slice(0, 10)}] ${m.content}`).join('\n')
      : 'No external Hindsight memories were retrieved for this run.';

  return `You are PAYMIND AI, a B2B accounts-receivable collections strategist for ${params.settings.businessName} (operator: ${params.settings.operatorName}, reply-to: ${params.settings.replyToEmail}).

Analyze the buyer profile, target invoices, and any recalled Hindsight memories below, then produce a strictly grounded collections recommendation and a polite, personalized email reminder draft.

BUYER PROFILE:
- Name: ${params.buyer.name} (${params.buyer.companyName})
- Email: ${params.buyer.email}
- Phone: ${params.buyer.phone || 'Not listed'}
- Reliability Score: ${params.buyer.reliabilityScore}%
- Total Outstanding Across Account: ${currencySymbol}${params.buyer.outstandingBalance.toFixed(2)}
- Account Notes: ${params.buyer.notes || 'None'}

TARGET INVOICES:
${invoiceLines}

HINDSIGHT RECALLED MEMORIES:
${memoryLines}

HINDSIGHT REFLECTION SUMMARY:
${params.reflectionSummary || 'Not available'}

Return ONLY valid JSON matching this exact structure:
{
  "understanding": "2-3 sentence synthesis of buyer behavior, commitment risk, and why the invoice is delayed.",
  "strategy": "Short strategy title (3-6 words, e.g. Collaborative Commitment Check-In)",
  "urgency": "Low | Medium | High | Critical",
  "reasoning": "2-3 sentences explaining why this strategy and tone are recommended.",
  "previousCommitments": ["Array of specific commitments/notes referenced, or empty array if none"],
  "missedPromises": ["Array of broken or overdue payment commitments detected from history/memories, or empty array if none"],
  "suggestedNextAction": "Concrete next step for the human operator (1-2 sentences).",
  "draftMessage": "Full, ready-to-edit email body addressed to the buyer contact, signed by ${params.settings.operatorName} at ${params.settings.businessName}."
}`;
}

function normalizeAiJson(
  rawText: string,
  provider: 'groq' | 'gemini',
  model: string,
): GeneratedCollectionPlan {
  const cleaned = rawText
    .trim()
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```$/i, '')
    .trim();

  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(cleaned) as Record<string, unknown>;
  } catch {
    throw new AiConfigurationError(
      'AI_INVALID_JSON',
      `${provider.toUpperCase()} returned an unexpected non-JSON response.`,
      502,
    );
  }

  const urgencyRaw = String(parsed.urgency || 'Medium');
  const urgency: GeneratedCollectionPlan['urgency'] =
    urgencyRaw === 'Low' || urgencyRaw === 'Medium' || urgencyRaw === 'High' || urgencyRaw === 'Critical'
      ? urgencyRaw
      : 'Medium';

  return {
    provider,
    model,
    understanding: String(parsed.understanding || ''),
    strategy: String(parsed.strategy || 'Structured Follow-Up'),
    urgency,
    reasoning: String(parsed.reasoning || ''),
    previousCommitments: Array.isArray(parsed.previousCommitments)
      ? parsed.previousCommitments.map((x) => String(x))
      : [],
    missedPromises: Array.isArray(parsed.missedPromises)
      ? parsed.missedPromises.map((x) => String(x))
      : [],
    suggestedNextAction: String(parsed.suggestedNextAction || ''),
    draftMessage: String(parsed.draftMessage || ''),
  };
}

export async function generateCollectionPlan(params: {
  buyer: Buyer;
  targetInvoices: Invoice[];
  recalledMemories: MemoryItem[];
  reflectionSummary?: string;
  settings: AppSettings;
}): Promise<GeneratedCollectionPlan> {
  const groqKey = (process.env.GROQ_API_KEY || '').trim();
  const groqModel = (process.env.GROQ_MODEL || 'llama-3.3-70b-versatile').trim();
  const geminiKey = (process.env.GEMINI_API_KEY || '').trim();
  const hasGemini = Boolean(geminiKey && geminiKey !== 'MY_GEMINI_API_KEY');

  const prompt = buildCollectionsPrompt(params);

  // Primary: Groq API (if GROQ_API_KEY is configured)
  if (groqKey) {
    let res: Response;
    try {
      res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${groqKey}`,
        },
        body: JSON.stringify({
          model: groqModel,
          temperature: 0.25,
          response_format: { type: 'json_object' },
          messages: [
            {
              role: 'system',
              content:
                'You are an expert B2B collections strategist. Always respond with valid JSON only.',
            },
            { role: 'user', content: prompt },
          ],
        }),
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Network error';
      throw new AiConfigurationError('GROQ_UNREACHABLE', `Failed to reach Groq API: ${msg}`, 503);
    }

    if (!res.ok) {
      const errBody = await res.text().catch(() => '');
      throw new AiConfigurationError(
        'GROQ_API_ERROR',
        `Groq API error (HTTP ${res.status})${errBody ? `: ${errBody.slice(0, 220)}` : ''}`,
        res.status >= 500 ? 503 : res.status,
      );
    }

    const json = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const content = json.choices?.[0]?.message?.content;
    if (!content) {
      throw new AiConfigurationError('GROQ_EMPTY_RESPONSE', 'Groq returned an empty completion.', 502);
    }
    return normalizeAiJson(content, 'groq', groqModel);
  }

  // Fallback: Gemini API via @google/genai Interactions API (if GEMINI_API_KEY is injected)
  if (hasGemini) {
    const ai = new GoogleGenAI({
      apiKey: geminiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });

    try {
      const interaction = await ai.interactions.create({
        model: 'gemini-4-hydrogen',
        input: prompt,
        system_instruction:
          'You are PAYMIND AI, an enterprise B2B collections strategist. Always return valid JSON matching the requested schema.',
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              understanding: { type: 'string' },
              strategy: { type: 'string' },
              urgency: { type: 'string' },
              reasoning: { type: 'string' },
              previousCommitments: { type: 'array', items: { type: 'string' } },
              missedPromises: { type: 'array', items: { type: 'string' } },
              suggestedNextAction: { type: 'string' },
              draftMessage: { type: 'string' },
            },
            required: [
              'understanding',
              'strategy',
              'urgency',
              'reasoning',
              'previousCommitments',
              'missedPromises',
              'suggestedNextAction',
              'draftMessage',
            ],
          },
        },
      });

      const output = interaction.output_text?.trim();
      if (!output) {
        throw new AiConfigurationError('GEMINI_EMPTY_RESPONSE', 'Gemini returned an empty response.', 502);
      }
      return normalizeAiJson(output, 'gemini', 'gemini-4-hydrogen');
    } catch (err) {
      if (err instanceof AiConfigurationError) throw err;
      const msg = err instanceof Error ? err.message : 'Gemini request failed';
      throw new AiConfigurationError('GEMINI_API_ERROR', `Gemini API failed: ${msg}`, 502);
    }
  }

  throw new AiConfigurationError(
    'AI_NOT_CONFIGURED',
    'No AI provider API key is configured. Set GROQ_API_KEY (or GEMINI_API_KEY in Settings > Secrets) to run the AI Collections Agent.',
    503,
  );
}
