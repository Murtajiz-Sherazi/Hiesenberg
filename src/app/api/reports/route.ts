import { NextResponse } from "next/server";
import { listMonthlyReports, saveMonthlyReport } from "@/application/insights";
import { apiError, jsonBody } from "@/lib/api";
import { ValidationError } from "@/application/heisenbergService";
export async function GET() { try { return NextResponse.json(await listMonthlyReports()); } catch (error) { return apiError(error); } }
export async function POST(request: Request) {
  try { const body = await jsonBody(request); if (typeof body.period !== "string") throw new ValidationError("Choose a month."); return NextResponse.json(await saveMonthlyReport(body.period)); }
  catch (error) { return apiError(error); }
}
