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

    const activities =
      await service.listGoalActivities(
        goalId
      );

    return NextResponse.json(
      activities
    );
  } catch (error) {
    if (error instanceof NotFoundError) {
      return NextResponse.json(
        { error: error.message },
        { status: 404 }
      );
    }

    console.error(
      "Failed to retrieve goal activities:",
      error
    );

    return NextResponse.json(
      {
        error:
          "Failed to retrieve goal activities.",
      },
      { status: 500 }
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

    const activity =
      await service.createActivity({
        goalId,
        taskId: body.taskId,
        type: body.type ?? "other",
        description:
          body.description,
        startedAt:
          body.startedAt,
        completedAt:
          body.completedAt,
        actualMinutes:
          body.actualMinutes,
      });

    return NextResponse.json(
      activity,
      { status: 201 }
    );
  } catch (error) {
    if (error instanceof ValidationError) {
      return NextResponse.json(
        { error: error.message },
        { status: 400 }
      );
    }

    if (error instanceof NotFoundError) {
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
      "Failed to create goal activity:",
      error
    );

    return NextResponse.json(
      {
        error:
          "Failed to create goal activity.",
      },
      { status: 500 }
    );
  }
}
export const GET = withAccount(GETHandler);

export const POST = withAccount(POSTHandler);
