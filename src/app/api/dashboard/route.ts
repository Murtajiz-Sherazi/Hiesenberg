import { NextResponse } from "next/server";
import { getDashboard } from "@/application/dashboard";
import { apiError } from "@/lib/api";
export async function GET() { try { return NextResponse.json(await getDashboard()); } catch (error) { return apiError(error); } }
