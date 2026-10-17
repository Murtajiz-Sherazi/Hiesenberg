import { NextRequest, NextResponse } from "next/server";
import { HeisenbergService } from "@/application/heisenbergService";
import { repository } from "@/infrastructure/jsonFileRepository";
export const runtime = "nodejs";
const service = new HeisenbergService(repository);
export async function GET(request: NextRequest) {
  const limit = Math.min(100, Math.max(1, Number(request.nextUrl.searchParams.get("limit") ?? 40)));
  const events = await service.listAuditEvents();
  const updates = events.filter((event) => event.actor === "professor_heisenberg").sort((a,b) => b.createdAt.localeCompare(a.createdAt)).slice(0, limit);
  return NextResponse.json({ updates });
}
