import { NextResponse } from "next/server";
import { runOneAutonomyJob } from "@/ai/researchWorker";
export const runtime = "nodejs";
export async function POST() {
  try { return NextResponse.json(await runOneAutonomyJob()); }
  catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : "Autonomy worker failed." }, { status: 500 }); }
}
