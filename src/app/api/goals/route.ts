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
    const goals =
      await service.listGoals();

    return NextResponse.json(goals);
  } catch (error) {
    console.error(
      "Failed to retrieve goals:",
      error
    );

    return NextResponse.json(
      {
        error:
          "Failed to retrieve goals.",
      },
      {
        status: 500,
      }
    );
  }
}

async function POSTHandler(
  request: NextRequest
) {
  try {
    const body = await request.json();

    const goal =
      await service.createGoal({
        name: body.name,
        description:
          body.description,
        why: body.why,
        category: body.category,
        priority:
          body.priority ??
          "medium",
        targetDate:
          body.targetDate,
        expectedPace:
          body.expectedPace,
        successCriteria:
          body.successCriteria,
        notes: body.notes,
      });

    return NextResponse.json(
      goal,
      {
        status: 201,
      }
    );
  } catch (error) {
    if (
      error instanceof
      ValidationError
    ) {
      return NextResponse.json(
        {
          error: error.message,
        },
        {
          status: 400,
        }
      );
    }

    if (
      error instanceof SyntaxError
    ) {
      return NextResponse.json(
        {
          error:
            "Request body must contain valid JSON.",
        },
        {
          status: 400,
        }
      );
    }

    console.error(
      "Failed to create goal:",
      error
    );

    return NextResponse.json(
      {
        error:
          "Failed to create goal.",
      },
      {
        status: 500,
      }
    );
  }
}
export const GET = withAccount(GETHandler);

export const POST = withAccount(POSTHandler);
