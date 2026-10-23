import { NextResponse } from "next/server";
import { withAccount } from "@/lib/accounts/route";
import { requireAccountContext } from "@/lib/accounts/context";
export const GET=withAccount(async function GET(_request: Request) {
 return NextResponse.json({authenticated:true,accountId:requireAccountContext().account.id},{headers:{"Cache-Control":"private, no-store"}});
});
