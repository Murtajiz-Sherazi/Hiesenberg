import { withAccount } from "@/lib/accounts/route";
import { NextRequest, NextResponse } from "next/server";
import { decideProtectedAction } from "@/application/protectedActions";
import { ValidationError } from "@/application/heisenbergService";
import { apiError, jsonBody, optionalText } from "@/lib/api";
import { requireStepUp } from "@/lib/stepUp";
async function POSTHandler(request: NextRequest, context: { params: Promise<{ approvalId: string }> }) {
  try {
    const body = await jsonBody(request);
    if (body.status !== "approved" && body.status !== "rejected") throw new ValidationError("Choose approve or reject.");
    const denied = await requireStepUp(request, body.key);
    if (denied) return denied;
    const approval = await decideProtectedAction((await context.params).approvalId, body.status, optionalText(body.decisionReason));
    return NextResponse.json(approval, { status: approval.status === "expired" ? 409 : 200 });
  } catch (error) { return apiError(error); }
}

export const POST = withAccount(POSTHandler);
