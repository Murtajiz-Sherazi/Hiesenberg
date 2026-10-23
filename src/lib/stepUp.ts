import { NextRequest, NextResponse } from "next/server";
import { verificationRetryAfter } from "@/lib/loginRateLimit";
import { verifyGoldenKey } from "@/lib/session";

export async function requireStepUp(request: NextRequest, key: unknown): Promise<NextResponse | undefined> {
  try {
    const retry = await verificationRetryAfter(request);
    if (retry) return NextResponse.json({ error: "Too many verification attempts." }, { status: 429, headers: { "Retry-After": String(retry) } });
    if (typeof key !== "string" || key.length > 128 || !verifyGoldenKey(key)) return NextResponse.json({ error: "Owner verification failed." }, { status: 401 });
  } catch { return NextResponse.json({ error: "Owner verification is unavailable." }, { status: 503 }); }
}
