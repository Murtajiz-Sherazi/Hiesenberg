import { withAccount } from "@/lib/accounts/route";
import { NextResponse } from "next/server";
import { getConversation } from "@/application/conversations";
import { apiError } from "@/lib/api";
async function GETHandler(_request: Request, context: { params: Promise<{ conversationId: string }> }) {
  try { return NextResponse.json(await getConversation((await context.params).conversationId)); }
  catch (error) { return apiError(error); }
}

export const GET = withAccount(GETHandler);
