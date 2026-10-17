import {
  NextRequest,
  NextResponse,
} from "next/server";

import {
  HeisenbergService,
  ValidationError,
} from "@/application/heisenbergService";

import { repository } from "@/infrastructure/jsonFileRepository";

const service =
  new HeisenbergService(repository);

export async function GET() {
  try {
    const records = await repository.listResearchProjects();
    return NextResponse.json(records);
  } catch (error) {
    console.error("Failed to retrieve research projects:", error);
    return NextResponse.json(
      { error: "Failed to retrieve research projects." },
      { status: 500 }
    );
  }
}

export async function POST(
  request: NextRequest
) {
  try {
    const body =
      await request.json();

    const research =
      await service.createResearchProject({
        title: body.title,
        description: body.description,
        goalId: body.goalId,
        taskId: body.taskId,
        ideaId: body.ideaId,
        problemId: body.problemId,
        decisionId: body.decisionId,
      });

    return NextResponse.json(
      research,
      { status: 201 }
    );
  } catch (error) {
    if (
      error instanceof ValidationError
    ) {
      return NextResponse.json(
        { error: error.message },
        { status: 400 }
      );
    }

    if (error instanceof SyntaxError) {
      return NextResponse.json(
        {
          error:
            "Request body must contain valid JSON.",
        },
        { status: 400 }
      );
    }

    console.error(
      "Failed to create research project:",
      error
    );

    return NextResponse.json(
      {
        error:
          "Failed to create research project.",
      },
      { status: 500 }
    );
  }
}