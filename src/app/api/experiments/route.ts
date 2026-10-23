import { withAccount } from "@/lib/accounts/route";
import {
  NextRequest,
  NextResponse,
} from "next/server";

import {
  HeisenbergService,
  NotFoundError,
  ValidationError,
} from "@/application/heisenbergService";

import { repository } from "@/infrastructure/jsonFileRepository";

const service =
  new HeisenbergService(repository);

async function POSTHandler(
  request: NextRequest
) {
  try {
    const body =
      await request.json();

    const experiment =
      await service.createExperiment({
        title: body.title,
        hypothesis:
          body.hypothesis,
        conditions:
          body.conditions,
        expectedOutcome:
          body.expectedOutcome,
        relatedPatternId:
          body.relatedPatternId,
        goalId: body.goalId,
      });

    return NextResponse.json(
      experiment,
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

    if (
      error instanceof NotFoundError
    ) {
      return NextResponse.json(
        { error: error.message },
        { status: 404 }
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
      "Failed to create experiment:",
      error
    );

    return NextResponse.json(
      {
        error:
          "Failed to create experiment.",
      },
      { status: 500 }
    );
  }
}
export const POST = withAccount(POSTHandler);
