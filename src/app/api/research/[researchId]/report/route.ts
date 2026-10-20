import { withAccount } from "@/lib/accounts/route";
import { NextResponse } from "next/server";
import { researchReport } from "@/application/researchReports";
import { apiError } from "@/lib/api";
type Context = { params: Promise<{ researchId: string }> };
async function GETHandler(_request: Request, context: Context) {
  try { return NextResponse.json(await researchReport((await context.params).researchId), { headers: { "Cache-Control": "no-store" } }); }
  catch (error) { return apiError(error); }
}
async function POSTHandler(_request: Request, context: Context) {
  try { return NextResponse.json(await researchReport((await context.params).researchId, true)); }
  catch (error) { return apiError(error); }
}

export const GET = withAccount(GETHandler);

export const POST = withAccount(POSTHandler);
