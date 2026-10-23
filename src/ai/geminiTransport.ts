export interface GeminiAPIResponse {
  candidates?: Array<{ content?: { parts?: Array<{ text?: string }>; role?: string }; finishReason?: string;
    groundingMetadata?: { groundingChunks?: Array<{web?:{uri?:string;title?:string}}> } }>;
  promptFeedback?: { blockReason?: string };
}

export class GeminiServiceError extends Error {
  constructor(public readonly status = 503, message = "The AI provider is temporarily unavailable. Your chat history is preserved. Please retry shortly.") {
    super(message);
  }
}

// At most three provider requests, including fallback, before any actions run.
// Never retry authentication/billing/input errors or expose provider error bodies.
export async function requestGemini(model: string, apiKey: string, body: unknown): Promise<{ data: GeminiAPIResponse; model: string }> {
  const serialized = JSON.stringify(body);
  if (Buffer.byteLength(serialized, "utf8") > 131072) {
    throw new GeminiServiceError(400, "AI context is too large. Start a new conversation or narrow the selected goal. Existing chats are preserved.");
  }
  const fallback = process.env.GEMINI_FALLBACK_MODEL?.trim() || "gemini-3.5-flash";
  let selected = model;
  let status = 503;
  for (let attempt = 0; attempt < 3; attempt++) {
    let response: Response | undefined;
    try {
      response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(selected)}:generateContent`, {
        method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
        body: serialized, signal: AbortSignal.timeout(15000),
      });
    } catch { /* Network failure: bounded retry/fallback, no credentials in logs. */ }
    if (response?.ok) {
      try {
        const data = await response.json();
        if (!data || typeof data !== "object" || Array.isArray(data)) throw new GeminiServiceError();
        return { data: data as GeminiAPIResponse, model: selected };
      }
      catch { throw new GeminiServiceError(); }
    }
    const providerStatus = response?.status ?? 503;
    if (providerStatus === 429) status = 429;
    else status = 503;
    if (![408, 429, 500, 502, 503, 504, 404].includes(providerStatus)) {
      throw new GeminiServiceError(503, "The AI provider rejected the configuration or request. Your chat history is preserved. Please contact the administrator.");
    }
    // A shared quota error must not trigger model hopping.
    if (providerStatus !== 429) selected = fallback;
    if (attempt < 2) await new Promise(resolve => setTimeout(resolve, 1000 * 2 ** attempt));
  }
  throw new GeminiServiceError(status, status === 429
    ? "The AI provider's usage limit has been reached. Your chats are preserved. Please retry later."
    : undefined);
}
