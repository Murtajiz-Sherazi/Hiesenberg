
import { NextResponse } from "next/server";
import { repository } from "@/infrastructure/jsonFileRepository";

export async function GET(
  _request: Request,
  context: { params: Promise<{ researchId: string }> }
) {
  try {
    const { researchId } = await context.params;

    const project = await repository.getResearchProject(researchId);

    if (!project) {
      return NextResponse.json(
        { error: "Research project not found" },
        { status: 404 }
      );
    }

    const [findings, sources] = await Promise.all([
      repository.listResearchFindings(researchId),
      repository.listResearchSources(researchId),
    ]);

    return NextResponse.json(
      {
        project,
        findings,
        sources,
      },
      {
        headers: {
          "Cache-Control": "no-store",
        },
      }
    );
  } catch (error) {
    console.error("Unable to retrieve research report", error);

    return NextResponse.json(
      { error: "Unable to retrieve research report" },
      { status: 500 }
    );
  }
}
