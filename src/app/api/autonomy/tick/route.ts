import { withAccount } from "@/lib/accounts/route";
import { NextResponse } from "next/server";
import { runOneAutonomyJob } from "@/ai/researchWorker";
import { apiError, jsonBody } from "@/lib/api";
import { ValidationError } from "@/application/heisenbergService";
export const runtime = "nodejs";
export const maxDuration = 60;
async function POSTHandler(request: Request) {
  try { const body = await jsonBody(request); if (typeof body.researchId !== "string") throw new ValidationError("Select the research objective to run."); return NextResponse.json(await runOneAutonomyJob(body.researchId)); }
  catch (error) { return apiError(error); }
}

export const POST = withAccount(POSTHandler);
