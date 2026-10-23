import { withAccount } from "@/lib/accounts/route";
import { NextResponse } from "next/server";
import { createConversation, listConversations } from "@/application/conversations";
import { apiError, jsonBody, optionalText } from "@/lib/api";
async function GETHandler() { try { return NextResponse.json(await listConversations()); } catch (error) { return apiError(error); } }
async function POSTHandler(request: Request) {
  try { const body = await jsonBody(request); return NextResponse.json(await createConversation(optionalText(body.title, 100)), { status: 201 }); }
  catch (error) { return apiError(error); }
}

export const GET = withAccount(GETHandler);

export const POST = withAccount(POSTHandler);
