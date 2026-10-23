import { withAccount } from "@/lib/accounts/route";
import { NextResponse } from "next/server";
import { dailyCheckIn } from "@/application/insights";
import { apiError } from "@/lib/api";
async function POSTHandler() { try { return NextResponse.json(await dailyCheckIn()); } catch (error) { return apiError(error); } }

export const POST = withAccount(POSTHandler);
