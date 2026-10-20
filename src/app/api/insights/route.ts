import { withAccount } from "@/lib/accounts/route";
import { NextResponse } from "next/server";
import { getInsights } from "@/application/insights";
import { apiError } from "@/lib/api";
async function GETHandler() { try { return NextResponse.json(await getInsights()); } catch (error) { return apiError(error); } }

export const GET = withAccount(GETHandler);
