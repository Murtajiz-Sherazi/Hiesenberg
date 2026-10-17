import { NextResponse } from "next/server";
import { researchReport } from "@/application/researchReports";
import { apiError } from "@/lib/api";
type Context = { params: Promise<{ researchId: string }> };
export async function GET(_request: Request, context: Context) {
  try { return NextResponse.json(await researchReport((await context.params).researchId), { headers: { "Cache-Control": "no-store" } }); }
  catch (error) { return apiError(error); }
}
export async function POST(_request: Request, context: Context) {
  try { return NextResponse.json(await researchReport((await context.params).researchId, true)); }
  catch (error) { return apiError(error); }
}
