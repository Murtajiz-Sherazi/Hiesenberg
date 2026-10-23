import { withAccount } from "@/lib/accounts/route";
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

async function GETHandler() {
  try {
    const records = await repository.listDecisions();
    return NextResponse.json(records);
  } catch (error) {
    console.error("Failed to retrieve decisions:", error);
    return NextResponse.json(
      { error: "Failed to retrieve decisions." },
      { status: 500 }
    );
  }
}

async function POSTHandler(
  request: NextRequest
) {
  try {
    const body =
      await request.json();

    const decision =
      await service.createDecision({
        title: body.title,
        description:
          body.description,
        goalId: body.goalId,
        taskId: body.taskId,
        researchId:
          body.researchId,
        options: body.options,
        selectedOption:
          body.selectedOption,
        reasoning: body.reasoning,
        expectedOutcome:
          body.expectedOutcome,
        uncertainty:
          body.uncertainty,
      });

    return NextResponse.json(
      decision,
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
      "Failed to create decision:",
      error
    );

    return NextResponse.json(
      {
        error:
          "Failed to create decision.",
      },
      { status: 500 }
    );
  }
}
export const GET = withAccount(GETHandler);

export const POST = withAccount(POSTHandler);
