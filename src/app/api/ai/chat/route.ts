import { withAccount } from "@/lib/accounts/route";
import { NextResponse } from "next/server";
import { processProfessorMessage, type ProfessorMessageInput } from "@/application/professorConversation";
import { apiError, jsonBody } from "@/lib/api";
import { after } from "next/server";
import { wakeTelegram } from "@/omnipresence/wake";
export const runtime = "nodejs";
export const maxDuration = 60;

async function POSTHandler(request: Request) {
  try {
    const body = await jsonBody(request);
    const result = await processProfessorMessage(body as ProfessorMessageInput);
    after(wakeTelegram);
    return NextResponse.json(result);
  } catch (error) {
    return apiError(error);
  }
}

export const POST = withAccount(POSTHandler);
