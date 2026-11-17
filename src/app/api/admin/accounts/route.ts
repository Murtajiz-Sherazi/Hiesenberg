import { NextResponse } from "next/server";
import { withAccount } from "@/lib/accounts/route";
import { requireAccountContext } from "@/lib/accounts/context";
import { accountRPC, AccountDatabaseError } from "@/lib/accounts/database";
import { administrativePayload } from "@/lib/accounts/administration";
import { requireStepUp } from "@/lib/stepUp";
import { jsonBody } from "@/lib/api";
async function GETHandler() {
  const context = requireAccountContext();
  return NextResponse.json(
    await accountRPC("hb_admin_directory", {
      p_session: context.sessionId,
      p_digest: context.sessionDigest,
    }),
  );
}
async function perform(request: Request) {
  const body = await jsonBody(request);
  const context = requireAccountContext();
  const proof = {
    p_session: context.sessionId,
    p_digest: context.sessionDigest,
  };
  if (body.phase === "demo_create" || body.phase === "demo_reactivate") {
    if (context.account.account_type !== "ADMIN")
      return NextResponse.json({error:"Administrator access required."}, {status:403});
    const directory = await accountRPC<{accounts:Array<{id:string;account_type:string;status:string}>}>("hb_admin_directory", proof);
    const demo = directory.accounts.find(a => a.account_type === "DEMO");
    if (body.phase === "demo_create" && demo)
      return NextResponse.json({existing:true,accountId:demo.id,message:"A shared demo already exists. Its password and data were preserved; the entered password was not applied."});
    if (body.phase === "demo_reactivate" && (!demo || demo.status !== "suspended"))
      return NextResponse.json({error:"Only a suspended demo can be reactivated. A revoked demo needs a new password."},{status:400});
    try {
      const operation = body.phase === "demo_create" ? "create" : "reactivate";
      const payload = operation === "create" ? await administrativePayload("create", {...body,account_type:"DEMO"}) : {};
      const confirmation = await accountRPC<{id:string}>("hb_admin_prepare", {...proof,p_operation:operation,p_target:demo?.id ?? null,p_payload:payload});
      return NextResponse.json(await accountRPC("hb_admin_execute", {...proof,p_confirmation:confirmation.id,p_exact_target:demo?.id ?? ""}));
    } catch(error) {
      if (error instanceof AccountDatabaseError) throw error;
      return NextResponse.json({error:error instanceof Error ? error.message : "Demo creation failed."},{status:400});
    }
  }
  const denied = await requireStepUp(request, body.key);
  if (denied) return denied;
  if (body.phase === "execute") {
    if (
      typeof body.confirmationId !== "string" ||
      !/^[a-f0-9-]{36}$/i.test(body.confirmationId) ||
      typeof body.exactTarget !== "string"
    )
      return NextResponse.json(
        { error: "Confirm the exact account ID." },
        { status: 400 },
      );
    return NextResponse.json(
      await accountRPC("hb_admin_execute", {
        ...proof,
        p_confirmation: body.confirmationId,
        p_exact_target: body.exactTarget,
      }),
    );
  }
  if (
    body.phase !== "prepare" ||
    typeof body.operation !== "string" ||
    (body.target !== undefined && typeof body.target !== "string")
  )
    return NextResponse.json(
      { error: "Invalid administrative request" },
      { status: 400 },
    );
  let payload;
  try {
    let targetType: "USER" | "DEMO" | undefined;
    if(body.operation==="rotate") {
      const directory=await accountRPC<{accounts:Array<{id:string;account_type:string}>}>("hb_admin_directory",proof);
      const target=directory.accounts.find(a=>a.id===body.target);
      if(!target||target.account_type==="ADMIN")throw Error("Choose a USER or DEMO account to rotate.");
      targetType=target.account_type==="DEMO"?"DEMO":"USER";
    }
    payload = await administrativePayload(body.operation, body,targetType);
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Invalid account configuration",
      },
      { status: 400 },
    );
  }
  return NextResponse.json(
    await accountRPC("hb_admin_prepare", {
      ...proof,
      p_operation: body.operation,
      p_target: body.target ?? null,
      p_payload: payload,
    }),
  );
}
async function POSTHandler(request: Request) {
  try {
    return await perform(request);
  } catch (error) {
    if (error instanceof AccountDatabaseError && error.code === "23505")
      return NextResponse.json(
        {
          error:
            "That account class or Golden Key is already registered. Nothing was created or rotated.",
        },
        { status: 409 },
      );
    if (error instanceof AccountDatabaseError && error.code === "40001")
      return NextResponse.json(
        {
          error:
            "This confirmation expired, was already used, or its scope changed. Request a new preview.",
        },
        { status: 409 },
      );
    throw error;
  }
}
export const GET = withAccount(GETHandler);
export const POST = withAccount(POSTHandler);
