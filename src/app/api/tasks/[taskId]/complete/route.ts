import { withAccount } from "@/lib/accounts/route";
import {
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
    taskId: string;
  }>;
}

async function POSTHandler(
  _request: Request,
  context: RouteContext
) {
  try {
    const { taskId } =
      await context.params;

    const task =
      await service.completeTask(
        taskId
      );

    return NextResponse.json(task);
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
      "Failed to complete task:",
      error
    );

    return NextResponse.json(
      {
        error:
          "Failed to complete task.",
      },
      {
        status: 500,
      }
    );
  }
}
export const POST = withAccount(POSTHandler);
