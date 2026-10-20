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

interface RouteContext {
  params: Promise<{
    goalId: string;
  }>;
}

async function GETHandler(
  _request: NextRequest,
  context: RouteContext
) {
  try {
    const { goalId } =
      await context.params;

    const miniGoals =
      await service.listMiniGoals(
        goalId
      );

    return NextResponse.json(
      miniGoals
    );
  } catch (error) {
    if (
      error instanceof
      NotFoundError
    ) {
      return NextResponse.json(
        {
          error: error.message,
        },
        {
          status: 404,
        }
      );
    }

    console.error(
      "Failed to retrieve mini-goals:",
      error
    );

    return NextResponse.json(
      {
        error:
          "Failed to retrieve mini-goals.",
      },
      {
        status: 500,
      }
    );
  }
}

async function POSTHandler(
  request: NextRequest,
  context: RouteContext
) {
  try {
    const { goalId } =
      await context.params;

    const body =
      await request.json();

    const miniGoal =
      await service.createMiniGoal({
        goalId,
        name: body.name,
        description:
          body.description,
        targetDate:
          body.targetDate,
        expectedDurationDays:
          body.expectedDurationDays,
      });

    return NextResponse.json(
      miniGoal,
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
      error instanceof
      NotFoundError
    ) {
      return NextResponse.json(
        {
          error: error.message,
        },
        {
          status: 404,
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
      "Failed to create mini-goal:",
      error
    );

    return NextResponse.json(
      {
        error:
          "Failed to create mini-goal.",
      },
      {
        status: 500,
      }
    );
  }
}
export const GET = withAccount(GETHandler);

export const POST = withAccount(POSTHandler);
