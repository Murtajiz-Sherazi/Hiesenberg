import { withAccount } from "@/lib/accounts/route";
import { NextResponse } from "next/server";
import { listMonthlyReports, saveMonthlyReport } from "@/application/insights";
import { apiError, jsonBody } from "@/lib/api";
import { ValidationError } from "@/application/heisenbergService";
async function GETHandler() { try { return NextResponse.json(await listMonthlyReports()); } catch (error) { return apiError(error); } }
async function POSTHandler(request: Request) {
  try { const body = await jsonBody(request); if (typeof body.period !== "string") throw new ValidationError("Choose a month."); return NextResponse.json(await saveMonthlyReport(body.period)); }
  catch (error) { return apiError(error); }
}

export const GET = withAccount(GETHandler);

export const POST = withAccount(POSTHandler);
