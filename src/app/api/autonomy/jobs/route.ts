import { withAccount } from "@/lib/accounts/route";
import { NextResponse } from "next/server";
import { enqueueResearchJob, listAutonomousJobs } from "@/ai/autonomyJobs";
import { repository } from "@/infrastructure/jsonFileRepository";
import { NotFoundError, ValidationError } from "@/application/heisenbergService";
import { apiError, jsonBody } from "@/lib/api";
async function GETHandler() { try { return NextResponse.json(await listAutonomousJobs()); } catch (error) { return apiError(error); } }
async function POSTHandler(request: Request) {
  try {
    const body = await jsonBody(request);
    if (typeof body.researchId !== "string") throw new ValidationError("Research ID required.");
    const project = await repository.getResearchProject(body.researchId);
    if (!project) throw new NotFoundError("Research project not found.");
    return NextResponse.json(await enqueueResearchJob({ researchId: project.id, title: project.title, objective: project.description || project.title }));
  } catch (error) { return apiError(error); }
}

export const GET = withAccount(GETHandler);

export const POST = withAccount(POSTHandler);
