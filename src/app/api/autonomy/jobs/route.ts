import { NextResponse } from "next/server";
import { listAutonomousJobs } from "@/ai/autonomyJobs";
export const runtime = "nodejs";
export async function GET() { return NextResponse.json({ jobs: await listAutonomousJobs() }); }
