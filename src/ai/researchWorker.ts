import { HeisenbergService } from "@/application/heisenbergService";
import { repository } from "@/infrastructure/jsonFileRepository";
import { claimNextJob, finishJob, assertJobLease } from "@/ai/autonomyJobs";
import { reserveAICall } from "@/application/aiBudget";

const service = new HeisenbergService(repository);

type GeminiResearchResponse = {
  candidates?: Array<{
    content?: { parts?: Array<{ text?: string }> };
    groundingMetadata?: { groundingChunks?: Array<{ web?: { uri?: string; title?: string } }> };
  }>;
  error?: { message?: string };
};

export async function runOneAutonomyJob(researchId?: string) {
  const job = await claimNextJob(researchId);
  if (!job) return { ran: false, message: "No queued autonomy work." };

  try {
    await reserveAICall("research");
    if (job.type !== "web_research" || !job.researchId) throw new Error(`Unsupported autonomy job: ${job.type}`);
    const key = process.env.GEMINI_API_KEY;
    const model = process.env.GEMINI_MODEL ?? "gemini-3.8-flash";
    if (!key) throw new Error("GEMINI_API_KEY is not configured.");

    // Deliberately isolated from Heisenberg memory/context. Only the research objective leaves the app.
    const prompt = [
      "You are Heisenberg's privacy-isolated research worker.",
      "Research the objective using public web information. Do not infer or request private user data.",
      "Separate FACT, ESTIMATE, INTERPRETATION, ASSUMPTION, UNCERTAIN, and CONFLICTING EVIDENCE.",
      "Prefer primary/official sources and recent information where relevant.",
      "Return a concise but substantive research memo with actionable implications.",
      `OBJECTIVE: ${job.objective}`,
    ].join("\n\n");

    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: "POST",
      signal: AbortSignal.timeout(30000),
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({ contents: [{ role: "user", parts: [{ text: prompt }] }], tools: [{ google_search: {} }], generationConfig: { maxOutputTokens: 4096 } }),
    });
    const data = await response.json() as GeminiResearchResponse;
    if (!response.ok) throw new Error(data.error?.message ?? `Research provider failed with HTTP ${response.status}.`);

    const candidate = data.candidates?.[0];
    const memo = (candidate?.content?.parts ?? []).map((part) => part.text ?? "").join("\n").trim();
    if (!memo) throw new Error("Research worker returned no usable memo.");

    const researchId = job.researchId;
    await repository.runTransaction!(async () => {
    await assertJobLease(job.id, job.leaseId);
    await service.addResearchFinding({
      researchId,
      title: `Autonomous research: ${job.title}`,
      content: memo,
      evidenceType: "interpretation",
      confidence: 0.72,
    });

    const seen = new Set<string>();
    for (const chunk of candidate?.groundingMetadata?.groundingChunks ?? []) {
      const url = chunk.web?.uri; if (!url || seen.has(url)) continue; seen.add(url);
      await service.addResearchSource({
        researchId,
        title: chunk.web?.title ?? "Web source",
        url,
        notes: "Collected automatically by Heisenberg's privacy-isolated research worker.",
      });
    }

    await service.recordAuditEvent({
      type: "research_updated", actor: "professor_heisenberg", objectType: "research", objectId: job.researchId,
      result: "completed", metadata: { source: "autonomy_worker", jobId: job.id, title: job.title, navigation: { objectType: "research", objectId: job.researchId } },
    });
    await finishJob(job.id, "completed", undefined, job.leaseId);
    });
    return { ran: true, jobId: job.id, status: "completed", researchId: job.researchId };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown autonomy failure.";
    await finishJob(job.id, "failed", message, job.leaseId);
    return { ran: true, jobId: job.id, status: "failed", error: message };
  }
}
