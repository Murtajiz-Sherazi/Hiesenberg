import { withAccount } from "@/lib/accounts/route";
import { NextResponse } from "next/server";
import { getDashboard } from "@/application/dashboard";
import { apiError } from "@/lib/api";
async function GETHandler() { try { return NextResponse.json(await getDashboard()); } catch (error) { return apiError(error); } }

export const GET = withAccount(GETHandler);
