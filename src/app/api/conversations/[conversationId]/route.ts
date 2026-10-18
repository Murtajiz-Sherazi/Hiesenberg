import { NextResponse } from "next/server";
import { getConversation } from "@/application/conversations";
import { apiError } from "@/lib/api";
export async function GET(_request: Request, context: { params: Promise<{ conversationId: string }> }) {
  try { return NextResponse.json(await getConversation((await context.params).conversationId)); }
  catch (error) { return apiError(error); }
}
