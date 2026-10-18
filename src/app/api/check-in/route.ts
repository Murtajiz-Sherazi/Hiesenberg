import { NextResponse } from "next/server";
import { dailyCheckIn } from "@/application/insights";
import { apiError } from "@/lib/api";
export async function POST() { try { return NextResponse.json(await dailyCheckIn()); } catch (error) { return apiError(error); } }
