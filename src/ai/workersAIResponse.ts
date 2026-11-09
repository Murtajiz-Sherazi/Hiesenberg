// Workers AI bindings can return either native response or chat-completion shapes.
// Tool calls are never interpreted as assistant text or executed here.
export function workersAIText(value: unknown): string | undefined {
  if (!value || typeof value !== "object") return;
  const data = value as { response?: unknown; choices?: Array<{ message?: { content?: unknown } }> };
  if (typeof data.response === "string" && data.response.trim()) return data.response;
  const content = data.choices?.[0]?.message?.content;
  if (typeof content === "string" && content.trim()) return content;
  if (Array.isArray(content)) {
    const text = content.filter(part => part?.type === "text" && typeof part.text === "string").map(part => part.text).join("");
    if (text.trim()) return text;
  }
}
