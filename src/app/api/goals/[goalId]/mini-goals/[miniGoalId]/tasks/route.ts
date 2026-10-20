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
    miniGoalId: string;
  }>;
}

async function verifyRelationship(
  goalId: string,
  miniGoalId: string
) {
  const goal =
    await service.getGoal(goalId);

  const miniGoal =
    await service.getMiniGoal(
      miniGoalId
    );

  if (
    miniGoal.goalId !== goal.id
  ) {
    throw new ValidationError(
      "Mini-goal does not belong to this goal."
    );
  }

  return {
    goal,
    miniGoal,
  };
}

async function GETHandler(
  _request: NextRequest,
  context: RouteContext
) {
  try {
    const {
      goalId,
      miniGoalId,
    } = await context.params;

    await verifyRelationship(
      goalId,
      miniGoalId
    );

    const tasks =
      await service.listTasksByMiniGoal(
        miniGoalId
      );

    return NextResponse.json(tasks);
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

    console.error(
      "Failed to retrieve tasks:",
      error
    );

    return NextResponse.json(
      {
        error:
          "Failed to retrieve tasks.",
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
    const {
      goalId,
      miniGoalId,
    } = await context.params;

    await verifyRelationship(
      goalId,
      miniGoalId
    );

    const body =
      await request.json();

    const task =
      await service.createTask({
        miniGoalId,
        name: body.name,
        description:
          body.description,
        weight: body.weight,
        difficulty:
          body.difficulty,
        estimatedMinutes:
          body.estimatedMinutes,
        deadline: body.deadline,
      });

    return NextResponse.json(
      task,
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
      "Failed to create task:",
      error
    );

    return NextResponse.json(
      {
        error:
          "Failed to create task.",
      },
      {
        status: 500,
      }
    );
  }
}
export const GET = withAccount(GETHandler);

export const POST = withAccount(POSTHandler);
