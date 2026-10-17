import crypto from "crypto";
import { HeisenbergService } from "@/application/heisenbergService";
import { repository } from "@/infrastructure/jsonFileRepository";

const service = new HeisenbergService(repository);
const JOBS_KEY = "heisenberg.autonomy.jobs";

export type AutonomousJob = {
  id: string;
  type: "web_research" | "follow_up";
  status: "queued" | "running" | "completed" | "failed" | "waiting_for_user";
  title: string;
  researchId?: string;
  objective: string;
  createdAt: string;
  updatedAt: string;
  attempts: number;
  lastError?: string;
};

async function readJobs(): Promise<AutonomousJob[]> {
  const setting = await service.getSetting(JOBS_KEY);
  if (!setting?.value) return [];
  try {
    const parsed = JSON.parse(setting.value);
    return Array.isArray(parsed) ? parsed : [];
  } catch { return []; }
}

async function writeJobs(jobs: AutonomousJob[]) {
  await service.setSetting(JOBS_KEY, JSON.stringify(jobs.slice(-250)));
}

export async function enqueueResearchJob(input: { researchId: string; title: string; objective: string }) {
  const jobs = await readJobs();
  const existing = jobs.find((job) => job.researchId === input.researchId && ["queued", "running"].includes(job.status));
  if (existing) return existing;
  const now = new Date().toISOString();
  const job: AutonomousJob = {
    id: crypto.randomUUID(), type: "web_research", status: "queued", title: input.title,
    researchId: input.researchId, objective: input.objective, createdAt: now, updatedAt: now, attempts: 0,
  };
  jobs.push(job); await writeJobs(jobs); return job;
}

export async function listAutonomousJobs() { return readJobs(); }

export async function claimNextJob(): Promise<AutonomousJob | null> {
  const jobs = await readJobs();
  const index = jobs.findIndex((job) => job.status === "queued");
  if (index < 0) return null;
  jobs[index] = { ...jobs[index], status: "running", attempts: jobs[index].attempts + 1, updatedAt: new Date().toISOString() };
  await writeJobs(jobs); return jobs[index];
}

export async function finishJob(id: string, status: AutonomousJob["status"], lastError?: string) {
  const jobs = await readJobs();
  const index = jobs.findIndex((job) => job.id === id);
  if (index < 0) return;
  jobs[index] = { ...jobs[index], status, lastError, updatedAt: new Date().toISOString() };
  await writeJobs(jobs);
}
