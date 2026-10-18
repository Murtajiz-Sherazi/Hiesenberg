import { repository } from "@/infrastructure/jsonFileRepository";
import { HeisenbergService, NotFoundError } from "@/application/heisenbergService";
const service = new HeisenbergService(repository);
export async function researchReport(id: string, save = false) {
  return repository.runTransaction!(async () => {
    const project = await repository.getResearchProject(id);
    if (!project) throw new NotFoundError("Research project not found.");
    const [findings, sources] = await Promise.all([repository.listResearchFindings(id), repository.listResearchSources(id)]);
    const saved = await service.getSetting(`private.research.report.${id}`);
    const report = { project, findings, sources, generatedAt: new Date().toISOString(),
      executiveSummary: project.conclusion || `Evidence digest: ${findings.length} recorded findings and ${sources.length} saved sources. No final conclusion has been recorded.`,
      objective: project.description || project.title,
      limitations: "This digest summarizes stored records. Findings retain their original evidence labels and confidence; sources have not been independently verified by this report.",
      openQuestions: project.uncertainty || "Open questions have not been recorded.",
      nextActions: sources.length ? "Check that the cited sources support each finding, resolve uncertainties, and record a conclusion." : "Collect supporting sources before treating findings as established facts.",
    };
    if (save) {
      await service.setSetting(`private.research.report.${id}`, JSON.stringify(report));
      return { ...report, saved: true };
    }
    return saved ? { ...JSON.parse(saved.value), saved: true } : { ...report, saved: false };
  });
}
