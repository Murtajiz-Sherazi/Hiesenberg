import { NextResponse } from "next/server";
import { createConversation, listConversations } from "@/application/conversations";
import { apiError, jsonBody, optionalText } from "@/lib/api";
export async function GET() { try { return NextResponse.json(await listConversations()); } catch (error) { return apiError(error); } }
export async function POST(request: Request) {
  try { const body = await jsonBody(request); return NextResponse.json(await createConversation(optionalText(body.title, 100)), { status: 201 }); }
  catch (error) { return apiError(error); }
}
