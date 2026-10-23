import { NextResponse } from "next/server";
// The proxy validates the session and handles sliding expiry without database work.
export async function GET() { return NextResponse.json({ authenticated: true },{headers:{"Cache-Control":"private, no-store"}}); }
