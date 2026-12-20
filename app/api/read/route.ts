import { NextResponse } from "next/server";
import { z } from "zod";
import {
  billSchema,
  finalizeBill,
  type BillDocument,
  type ReadProvider,
  type ReadResponse,
} from "@/lib/schema";
import {
  BILL_JSON_SCHEMA,
  GEMINI_RESPONSE_SCHEMA,
  READ_PROMPT,
  retryPrompt,
} from "@/lib/prompt";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

const GEMINI_BASE =
  process.env.GEMINI_API_BASE || "https://generativelanguage.googleapis.com/v1beta";
const GROQ_BASE =
  process.env.GROQ_API_BASE || "https://api.groq.com/openai/v1";

const GEMINI_MODEL = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
const GROQ_MODEL = process.env.GROQ_MODEL || "qwen/qwen3.8-27b";
const ATTEMPT_TIMEOUT_MS = 12_000;
// Leave headroom under maxDuration so the client always gets a JSON reply.
const OVERALL_BUDGET_MS = 26_000;
const MAX_IMAGE_BYTES = 4_000_000;
const MAX_BASE64_CHARS = 6_000_000;

const requestSchema = z
  .object({
    image: z
      .string()
      .min(64)
      .max(MAX_BASE64_CHARS)
      .regex(
        /^data:image\/(?:jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=\r\n]+$/,
        "Expected a base64 JPEG, PNG or WebP data URL.",
      ),
  })
  .strict();

type ImageInput = { mimeType: string; data: string; dataUrl: string };
type ParsedBill =
  | { ok: true; bill: BillDocument }
  | { ok: false; issue: string; raw: string };

class ProviderError extends Error {
  constructor(
    public readonly provider: ReadProvider,
    public readonly stage: "http" | "shape" | "empty",
    public readonly status?: number,
  ) {
    super(`${provider} ${stage}${status ? ` ${status}` : ""}`);
    this.name = "ProviderError";
  }
}

function reply(body: ReadResponse, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: {
      "Cache-Control": "no-store, max-age=0",
    },
  });
}

function parseDataUrl(value: string): ImageInput | null {
  const comma = value.indexOf(",");
  if (comma < 0) return null;
  const header = value.slice(0, comma);
  const data = value.slice(comma + 1).replace(/\s/g, "");
  const match = /^data:(image\/(?:jpeg|jpg|png|webp));base64$/.exec(header);
  if (!match) return null;
  const mimeType = match[1] === "image/jpg" ? "image/jpeg" : match[1];
  let bytes: number;
  try {
    bytes = Buffer.byteLength(data, "base64");
  } catch {
    return null;
  }
  if (bytes < 32 || bytes > MAX_IMAGE_BYTES) return null;
  return { mimeType, data, dataUrl: `data:${mimeType};base64,${data}` };
}

/** Read a JSON object from a model reply, tolerating fences or a stray prefix. */
function extractJsonText(raw: string): string {
  let text = raw.trim();
  text = text.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "");
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start >= 0 && end > start) text = text.slice(start, end + 1);
  return text.trim();
}

function validateBillText(raw: string): ParsedBill {
  if (!raw || raw.trim().length === 0) {
    return { ok: false, issue: "empty reply", raw: "" };
  }
  let json: unknown;
  try {
    json = JSON.parse(extractJsonText(raw));
  } catch {
    return { ok: false, issue: "reply was not valid JSON", raw };
  }
  const parsed = billSchema.safeParse(json);
  if (!parsed.success) {
    const issue = parsed.error.issues
      .slice(0, 4)
      .map((item) => `${item.path.join(".") || "root"}: ${item.message}`)
      .join("; ");
    return {
      ok: false,
      issue: issue || "reply did not match the bill schema",
      raw,
    };
  }
  return { ok: true, bill: finalizeBill(parsed.data) };
}

function timeoutSignal(deadline: number): AbortSignal {
  const remaining = Math.max(500, deadline - Date.now());
  return AbortSignal.timeout(Math.min(ATTEMPT_TIMEOUT_MS, remaining));
}

function outOfTime(deadline: number): boolean {
  return deadline - Date.now() < 1_000;
}

async function readWithGemini(
  image: ImageInput,
  apiKey: string,
  deadline: number,
): Promise<BillDocument> {
  type Part = { text: string } | { inline_data: { mime_type: string; data: string } };
  type Turn = { role: "user" | "model"; parts: Part[] };
  const turns: Turn[] = [
    {
      role: "user",
      parts: [
        { inline_data: { mime_type: image.mimeType, data: image.data } },
        { text: READ_PROMPT },
      ],
    },
  ];

  for (let attempt = 0; attempt < 2; attempt += 1) {
    if (outOfTime(deadline)) throw new ProviderError("gemini", "empty");
    const response = await fetch(
      `${GEMINI_BASE}/models/${encodeURIComponent(GEMINI_MODEL)}:generateContent`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey,
        },
        body: JSON.stringify({
          contents: turns,
          generationConfig: {
            temperature: 0,
            responseMimeType: "application/json",
            responseSchema: GEMINI_RESPONSE_SCHEMA,
          },
        }),
        signal: timeoutSignal(deadline),
        cache: "no-store",
      },
    );
    if (!response.ok) {
      throw new ProviderError("gemini", "http", response.status);
    }

    const payload = (await response.json()) as {
      candidates?: Array<{
        content?: { parts?: Array<{ text?: string; thought?: boolean }> };
        finishReason?: string;
      }>;
      promptFeedback?: { blockReason?: string };
    };
    const parts = payload.candidates?.[0]?.content?.parts ?? [];
    const raw = parts
      .filter((part) => part.thought !== true && typeof part.text === "string")
      .map((part) => part.text ?? "")
      .join("")
      .trim();

    const checked = validateBillText(raw);
    if (checked.ok) return checked.bill;
    if (attempt === 0 && raw.length <= 20_000) {
      turns.push(
        { role: "model", parts: [{ text: raw || "{}" }] },
        { role: "user", parts: [{ text: retryPrompt(checked.issue) }] },
      );
      continue;
    }
    throw new ProviderError("gemini", "shape");
  }
  throw new ProviderError("gemini", "empty");
}

async function readWithGroq(
  image: ImageInput,
  apiKey: string,
  deadline: number,
): Promise<BillDocument> {
  type Message =
    | { role: "system"; content: string }
    | {
        role: "user";
        content:
          | string
          | Array<
              | { type: "text"; text: string }
              | { type: "image_url"; image_url: { url: string } }
            >;
      }
    | { role: "assistant"; content: string };
  const messages: Message[] = [
    { role: "system", content: READ_PROMPT },
    {
      role: "user",
      content: [
        { type: "text", text: "Read this bill and return the JSON object." },
        { type: "image_url", image_url: { url: image.dataUrl } },
      ],
    },
  ];

  for (let attempt = 0; attempt < 2; attempt += 1) {
    if (outOfTime(deadline)) throw new ProviderError("groq", "empty");
    const response = await fetch(`${GROQ_BASE}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: GROQ_MODEL,
        messages,
        temperature: 0,
        reasoning_effort: "none",
        max_completion_tokens: 2048,
        response_format: {
          type: "json_schema",
          json_schema: {
            name: "bill_read",
            strict: true,
            schema: BILL_JSON_SCHEMA,
          },
        },
      }),
      signal: timeoutSignal(deadline),
      cache: "no-store",
    });
    if (!response.ok) {
      throw new ProviderError("groq", "http", response.status);
    }

    const payload = (await response.json()) as {
      choices?: Array<{ message?: { content?: string | null } }>;
    };
    const raw = (payload.choices?.[0]?.message?.content ?? "").trim();
    const checked = validateBillText(raw);
    if (checked.ok) return checked.bill;
    if (attempt === 0 && raw.length <= 20_000) {
      messages.push(
        { role: "assistant", content: raw || "{}" },
        { role: "user", content: retryPrompt(checked.issue) },
      );
      continue;
    }
    throw new ProviderError("groq", "shape");
  }
  throw new ProviderError("groq", "empty");
}

export async function POST(request: Request) {
  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return reply({ ok: false, code: "bad_request", bill: null }, 400);
  }

  const input = requestSchema.safeParse(payload);
  if (!input.success) {
    return reply({ ok: false, code: "bad_request", bill: null }, 400);
  }
  const image = parseDataUrl(input.data.image);
  if (!image) {
    return reply({ ok: false, code: "bad_request", bill: null }, 400);
  }

  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  const groqKey = process.env.GROQ_API_KEY?.trim();
  if (!geminiKey && !groqKey) {
    return reply({ ok: false, code: "not_configured", bill: null }, 503);
  }

  let geminiBill: BillDocument | null = null;
  let groqBill: BillDocument | null = null;
  let tried = false;
  const failures: string[] = [];
  const deadline = Date.now() + OVERALL_BUDGET_MS;

  if (geminiKey) {
    tried = true;
    try {
      geminiBill = await readWithGemini(image, geminiKey, deadline);
      if (geminiBill.confidence === "high") {
        return reply({ ok: true, bill: geminiBill, provider: "gemini" });
      }
    } catch (error) {
      geminiBill = null;
      failures.push(error instanceof ProviderError ? error.message : "gemini network");
    }
  }

  if (groqKey && !outOfTime(deadline)) {
    tried = true;
    try {
      groqBill = await readWithGroq(image, groqKey, deadline);
      if (groqBill.confidence === "high") {
        return reply({ ok: true, bill: groqBill, provider: "groq" });
      }
    } catch (error) {
      groqBill = null;
      failures.push(error instanceof ProviderError ? error.message : "groq network");
    }
  }

  if (geminiBill) {
    return reply({
      ok: false,
      code: "low_confidence",
      bill: geminiBill,
      provider: "gemini",
    });
  }
  if (groqBill) {
    return reply({
      ok: false,
      code: "low_confidence",
      bill: groqBill,
      provider: "groq",
    });
  }

  if (failures.length > 0) {
    console.error(`[read] provider failures: ${failures.join(" | ")}`);
  }
  return reply(
    { ok: false, code: tried ? "unreadable" : "not_configured", bill: null },
    tried ? 422 : 503,
  );
}
