import {NextResponse} from "next/server";
import {COOKIE_NAME} from "@/lib/session";
export async function POST(){const r=NextResponse.json({ok:true});r.cookies.delete(COOKIE_NAME);return r;}
