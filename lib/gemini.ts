/**
 * Server-side Google Gemini API client.
 *
 * This module is only imported by server actions. Keep the API key and model
 * configuration here so they can never be part of a client bundle or an
 * action response.
 *
 * Gemini exposes the native generateContent endpoint:
 *   POST https://generativelanguage.googleapis.com/v1beta/models/<model>:generateContent
 *   x-goog-api-key: <api key>
 *
 * Gemini 3.5 Flash Lite is a thinking model. The chat generation config takes
 * a `thinkingConfig.thinkingLevel` (MINIMAL | LOW | MEDIUM | HIGH). Thinking
 * tokens are part of the output budget and come back as separate parts with
 * `thought: true`, so the visible answer stays clean JSON.
 *
 * Sampling parameters (temperature, top_p, top_k) are fixed by the model and
 * silently ignored, and non-zero penalty parameters are rejected with 400.
 * Do not send them.
 */

export type GeminiRequestErrorCode =
  | "configuration"
  | "timeout"
  | "incomplete"
  | "provider";

export class GeminiRequestError extends Error {
  readonly code: GeminiRequestErrorCode;
  readonly status?: number;

  constructor(code: GeminiRequestErrorCode, status?: number) {
    super("Gemini request failed");
    this.name = "GeminiRequestError";
    this.code = code;
    this.status = status;
  }
}

export type GeminiThinkingLevel = "MINIMAL" | "LOW" | "MEDIUM" | "HIGH";

export type GeminiTextOptions = {
  /** Abort the request after this many milliseconds. */
  timeoutMs?: number;
  /** System instruction. Holds the contract; the user message holds the data. */
  system?: string;
  /**
   * Thinking depth. Defaults to GEMINI_THINKING_LEVEL, or HIGH.
   */
  thinkingLevel?: GeminiThinkingLevel;
  /** Output budget, shared between thinking and the final answer. */
  maxTokens?: number;
  /** Ask the server to constrain the answer to JSON. */
  jsonMode?: boolean;
};

const DEFAULT_TIMEOUT_MS = 180_000;
const MAX_ATTEMPTS = 4;
const RETRY_DELAY_MS = 1_000;
// Gemini 3.5 Flash Lite outputs up to 65,536 tokens. Thinking tokens are
// billed against this budget, so the outline (up to 160 steps plus its
// reasoning) needs the full headroom.
const MAX_OUTPUT_TOKENS = 65_536;

const DEFAULT_BASE_URL = "https://generativelanguage.googleapis.com/v1beta";

/** finish_reason values that mean the answer completed normally. */
const SUCCESS_FINISH_REASONS = new Set(["STOP", "stop"]);

type GeminiResponse = {
  candidates?: Array<{
    content?: {
      parts?: Array<{
        text?: unknown;
        thought?: unknown;
      }>;
    };
    finishReason?: unknown;
  }>;
  usageMetadata?: {
    candidatesTokenCount?: number;
    thoughtsTokenCount?: number;
    promptTokenCount?: number;
  };
  error?: unknown;
};

type GeminiResponseContent = {
  text: string | null;
  finishReason: string | null;
  reasoningLength: number;
  completionTokens: number | null;
};

function responseContent(payload: unknown): GeminiResponseContent {
  if (!payload || typeof payload !== "object") {
    return {
      text: null,
      finishReason: null,
      reasoningLength: 0,
      completionTokens: null,
    };
  }

  const body = payload as GeminiResponse;
  const candidates = body.candidates;
  const completionTokens =
    typeof body.usageMetadata?.candidatesTokenCount === "number"
      ? body.usageMetadata.candidatesTokenCount +
        (typeof body.usageMetadata?.thoughtsTokenCount === "number"
          ? body.usageMetadata.thoughtsTokenCount
          : 0)
      : null;

  if (!Array.isArray(candidates)) {
    return {
      text: null,
      finishReason: null,
      reasoningLength: 0,
      completionTokens,
    };
  }

  let lastFinishReason: string | null = null;
  let reasoningLength = 0;

  for (const candidate of candidates) {
    const finishReason =
      typeof candidate?.finishReason === "string" ? candidate.finishReason : null;
    if (finishReason) lastFinishReason = finishReason;

    const parts = candidate?.content?.parts;
    if (!Array.isArray(parts)) continue;

    const texts: string[] = [];
    for (const part of parts) {
      if (typeof part?.text !== "string") continue;
      if (part.thought === true) {
        reasoningLength += part.text.length;
        continue;
      }
      texts.push(part.text);
    }

    const text = texts.join("").trim();
    if (text) {
      return {
        text,
        finishReason,
        reasoningLength,
        completionTokens,
      };
    }
  }

  return {
    text: null,
    finishReason: lastFinishReason,
    reasoningLength,
    completionTokens,
  };
}

/**
 * Builds the generateContent payload.
 *
 * Exported so the exact request that goes over the wire can be inspected and
 * asserted in tests without reaching into the request path.
 */
export function buildGeminiRequestBody(
  messages: Array<{ role: string; content: string }>,
  options: {
    thinkingLevel?: GeminiThinkingLevel;
    maxTokens?: number;
    jsonMode?: boolean;
    /** Set false to drop the optional thinking config. */
    thinkingConfig?: boolean;
  } = {}
): Record<string, unknown> {
  const systemText = messages
    .filter((message) => message.role === "system")
    .map((message) => message.content)
    .join("\n\n");
  const contents = messages
    .filter((message) => message.role !== "system")
    .map((message) => ({
      role: message.role === "assistant" ? "model" : "user",
      parts: [{ text: message.content }],
    }));

  const generationConfig: Record<string, unknown> = {
    maxOutputTokens: options.maxTokens ?? MAX_OUTPUT_TOKENS,
  };

  if (options.jsonMode !== false) {
    // The prompt already demands JSON only, so this is belt and braces: if the
    // model or deployment rejects it, the request is retried without it.
    generationConfig.responseMimeType = "application/json";
  }

  if (options.thinkingConfig !== false) {
    generationConfig.thinkingConfig = {
      thinkingLevel: options.thinkingLevel ?? "HIGH",
    };
  }

  const body: Record<string, unknown> = {
    contents,
    generationConfig,
  };

  if (systemText.trim()) {
    body.systemInstruction = { parts: [{ text: systemText }] };
  }

  return body;
}

/** True when the error looks like a rejection of the JSON mime type. */
function isJsonModeRejection(text: string): boolean {
  return /responseMimeType|response_mime_type|application\/json/i.test(text);
}

/** True when the error looks like a rejection of the thinking config. */
function isThinkingRejection(text: string): boolean {
  return /thinkingConfig|thinkingLevel|thinking_level|thinking budget/i.test(text);
}

/**
 * The thinking level the deployment should use by default.
 *
 * GEMINI_THINKING_LEVEL lets a deployment dial the outline's reasoning to
 * MINIMAL, LOW, MEDIUM or HIGH without a code change.
 */
function configuredThinkingLevel(): GeminiThinkingLevel {
  const value = process.env.GEMINI_THINKING_LEVEL?.trim().toUpperCase();
  if (
    value === "MINIMAL" ||
    value === "LOW" ||
    value === "MEDIUM" ||
    value === "HIGH"
  ) {
    return value;
  }
  return "HIGH";
}

/** Upper bound on a Retry-After delay, so a provider cannot stall the action. */
const MAX_RETRY_AFTER_MS = 10_000;

/** Reads a Retry-After header (seconds or HTTP date) into milliseconds. */
function parseRetryAfterMs(response: Response): number | null {
  const raw = response.headers?.get?.("retry-after")?.trim();
  if (!raw) return null;
  if (/^\d+$/.test(raw)) return Number(raw) * 1000;
  const timestamp = Date.parse(raw);
  if (Number.isNaN(timestamp)) return null;
  return Math.max(0, timestamp - Date.now());
}

/** Sleeps for `ms` unless the signal aborts first; resolves false on abort. */
function abortableSleep(ms: number, signal: AbortSignal): Promise<boolean> {
  if (signal.aborted) return Promise.resolve(false);
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", onAbort);
      resolve(true);
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      resolve(false);
    };
    signal.addEventListener("abort", onAbort, { once: true });
  });
}

/**
 * Calls the configured Gemini model and returns only its visible text content.
 *
 * GEMINI_MODEL is intentionally required. This client does not select or
 * infer a provider model ID, which keeps deployment configuration explicit.
 */
export async function generateGeminiText(
  prompt: string,
  options: GeminiTextOptions = {}
): Promise<string> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  const configuredModel = process.env.GEMINI_MODEL?.trim();
  const baseUrl =
    process.env.GEMINI_BASE_URL?.trim().replace(/\/+$/, "") || DEFAULT_BASE_URL;

  if (!apiKey || !configuredModel) {
    throw new GeminiRequestError("configuration");
  }

  const modelId = configuredModel.replace(/^models\//, "");
  const endpoint = `${baseUrl}/models/${encodeURIComponent(modelId)}:generateContent`;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const maxTokens = options.maxTokens ?? MAX_OUTPUT_TOKENS;
  const thinkingLevel = options.thinkingLevel ?? configuredThinkingLevel();

  const messages: Array<{ role: string; content: string }> = [];
  if (options.system?.trim()) {
    messages.push({ role: "system", content: options.system });
  }
  messages.push({ role: "user", content: prompt });

  const controller = new AbortController();
  const startedAt = Date.now();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  try {
    // A deployment that rejects the JSON mime type or the thinking config
    // rejects the request instead of ignoring it. The payload is downgraded
    // one step at a time and retried, so the generation survives a stricter
    // deployment.
    let jsonMode = options.jsonMode !== false;
    let thinkingConfig = true;
    let downgrades = 0;
    const MAX_DOWNGRADES = 2;

    for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt += 1) {
      const body = buildGeminiRequestBody(messages, {
        thinkingLevel,
        maxTokens,
        jsonMode,
        thinkingConfig,
      });

      const response = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
          "x-goog-api-key": apiKey,
        },
        body: JSON.stringify(body),
        cache: "no-store",
        signal: controller.signal,
      });

      if (response.ok) {
        let payload: unknown;
        try {
          payload = await response.json();
        } catch {
          throw new GeminiRequestError("provider");
        }

        const { text, finishReason, reasoningLength, completionTokens } =
          responseContent(payload);
        // MAX_TOKENS means the output budget was exhausted, which is the
        // truncation case the compact retry path handles.
        if (finishReason && /max_tokens/i.test(finishReason)) {
          throw new GeminiRequestError("incomplete", response.status);
        }
        if (finishReason && !SUCCESS_FINISH_REASONS.has(finishReason)) {
          throw new GeminiRequestError("provider", response.status);
        }
        // An empty visible answer after a successful finish usually means the
        // thinking phase consumed the output budget. Treat it like a
        // truncation so the compact retry can recover.
        if (!text) throw new GeminiRequestError("incomplete", response.status);

        const durationMs = Date.now() - startedAt;
        if (durationMs >= 30_000) {
          console.info("Gemini generation completed slowly", {
            modelId,
            durationMs,
            finishReason,
            thinkingLevel,
            reasoningLength,
            completionTokens,
            responseLength: text.length,
          });
        }
        return text;
      }

      // A rejected key is a deployment problem, not a transient provider
      // failure, so it must never be retried.
      if (response.status === 401 || response.status === 403) {
        throw new GeminiRequestError("configuration", response.status);
      }

      if (response.status === 400) {
        const detail = await response.text().catch(() => "");
        const downgradeJson = jsonMode && isJsonModeRejection(detail);
        const downgradeThinking = thinkingConfig && isThinkingRejection(detail);
        if ((downgradeJson || downgradeThinking) && downgrades < MAX_DOWNGRADES) {
          downgrades += 1;
          if (downgradeThinking) thinkingConfig = false;
          else jsonMode = false;
          // A downgrade is not a provider failure: give the attempt back so
          // transient-retry budget isn't spent on adapting the payload.
          attempt -= 1;
          console.warn("Gemini rejected a request option; retrying with a simpler payload", {
            modelId,
            dropped: downgradeThinking ? "thinkingConfig" : "responseMimeType",
          });
          continue;
        }
        throw new GeminiRequestError("provider", response.status);
      }

      const retryable = response.status === 429 || response.status >= 500;
      if (!retryable || attempt === MAX_ATTEMPTS - 1) {
        throw new GeminiRequestError("provider", response.status);
      }

      // A 429 often carries Retry-After. Honour it when it is sensible, and
      // cap it so a long suggestion cannot outlive the request's own timeout.
      const retryAfterMs = parseRetryAfterMs(response);
      const delayMs =
        retryAfterMs !== null
          ? Math.min(retryAfterMs, MAX_RETRY_AFTER_MS)
          : RETRY_DELAY_MS * 2 ** attempt;
      if (!(await abortableSleep(delayMs, controller.signal))) {
        throw new GeminiRequestError("timeout");
      }
    }

    throw new GeminiRequestError("provider");
  } catch (error) {
    const requestError = error instanceof GeminiRequestError
      ? error
      : new GeminiRequestError(
          controller.signal.aborted ? "timeout" : "provider"
        );
    console.error("Gemini generation request failed", {
      code: requestError.code,
      status: requestError.status,
      modelId,
      durationMs: Date.now() - startedAt,
    });
    throw requestError;
  } finally {
    clearTimeout(timeout);
  }
}
