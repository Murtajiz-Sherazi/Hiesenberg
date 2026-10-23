import { requireAccountContext } from "@/lib/accounts/context";
import { randomUUID } from "node:crypto";
import { HeisenbergService } from "@/application/heisenbergService";
import { repository } from "@/infrastructure/jsonFileRepository";
const service = new HeisenbergService(repository);
const JOBS_KEY = "heisenberg.autonomy.jobs";
export type AutonomousJob = {
  accountId?: string; id: string; type: "web_research" | "follow_up";
  status: "queued" | "running" | "completed" | "failed" | "waiting_for_user";
  title: string; researchId?: string; objective: string; createdAt: string; updatedAt: string;
  attempts: number; lastError?: string; leaseId?: string; nextAttemptAt?: string;
};
async function readJobs(): Promise<AutonomousJob[]> {
  const setting = await service.getSetting(JOBS_KEY);
  if (!setting?.value) return [];
  const jobs: unknown = JSON.parse(setting.value);
  if (!Array.isArray(jobs)) throw new Error("Invalid stored job queue; refusing to replace it.");
  const accountId=requireAccountContext().account.id;
  if(jobs.some(job=>job.accountId!==accountId && !(job.accountId===undefined && accountId==="owner")))throw new Error("Research job ownership mismatch.");
  return jobs;
}
async function writeJobs(jobs: AutonomousJob[]) { await service.setSetting(JOBS_KEY, JSON.stringify(jobs)); }
export async function enqueueResearchJob(input: { researchId: string; title: string; objective: string }) {
  return repository.runTransaction!(async () => {
    const jobs = await readJobs();
    const existing = jobs.find(job => job.researchId === input.researchId && (["queued", "running"].includes(job.status) || job.status === "failed" && job.attempts < 3));
    if (existing) return existing;
    if (jobs.filter(job=>job.status==="queued"||job.status==="running"||job.status==="failed"&&job.attempts<3).length >= 250) throw new Error("Research queue capacity reached; existing history has been preserved.");
    const now = new Date().toISOString();
    const job: AutonomousJob = { accountId: requireAccountContext().account.id, id: randomUUID(), type: "web_research", status: "queued", title: input.title,
      researchId: input.researchId, objective: input.objective.slice(0, 4000), createdAt: now, updatedAt: now, attempts: 0 };
    jobs.push(job); await writeJobs(jobs); return job;
  });
}
export async function listAutonomousJobs() { return readJobs(); }
export async function claimNextJob(researchId?: string): Promise<AutonomousJob | null> {
  return repository.runTransaction!(async () => {
    const jobs = await readJobs();
    const index = jobs.findIndex(job => (!researchId || job.researchId === researchId) && job.attempts < 3 && (job.status === "queued"
      || job.status === "failed" && Date.parse(job.nextAttemptAt || "") <= Date.now()
      || job.status === "running" && Date.parse(job.updatedAt) < Date.now() - 120000));
    if (index < 0) return null;
    jobs[index] = { ...jobs[index], status: "running", attempts: jobs[index].attempts + 1,
      updatedAt: new Date().toISOString(), leaseId: randomUUID() };
    await writeJobs(jobs); return jobs[index];
  });
}
export async function assertJobLease(id: string, leaseId?: string) {
  const job = (await readJobs()).find(job => job.id === id);
  if (!leaseId || job?.status !== "running" || job.leaseId !== leaseId) throw new Error("Research job lease is no longer valid.");
}
export async function finishJob(id: string, status: AutonomousJob["status"], lastError?: string, leaseId?: string) {
  return repository.runTransaction!(async () => {
    await assertJobLease(id, leaseId);
    const jobs = await readJobs();
    const index = jobs.findIndex(job => job.id === id);
    jobs[index] = { ...jobs[index], status, lastError, updatedAt: new Date().toISOString(),
      nextAttemptAt: status === "failed" ? new Date(Date.now() + 60000 * jobs[index].attempts).toISOString() : undefined };
    await writeJobs(jobs);
  });
}
