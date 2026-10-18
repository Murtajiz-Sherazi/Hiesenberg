import { NextResponse } from "next/server";
import { getInsights } from "@/application/insights";
import { apiError } from "@/lib/api";
export async function GET() { try { return NextResponse.json(await getInsights()); } catch (error) { return apiError(error); } }
