import { withAccount } from "@/lib/accounts/route";
import {
  NextResponse,
} from "next/server";

import {
  HeisenbergService,
  NotFoundError,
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
  _request: Request,
  context: RouteContext
) {
  try {
    const { goalId } =
      await context.params;

    const memories =
      await service.listGoalMemories(
        goalId
      );

    return NextResponse.json(
      memories
    );
  } catch (error) {
    if (
      error instanceof NotFoundError
    ) {
      return NextResponse.json(
        { error: error.message },
        { status: 404 }
      );
    }

    console.error(
      "Failed to retrieve goal memories:",
      error
    );

    return NextResponse.json(
      {
        error:
          "Failed to retrieve goal memories.",
      },
      { status: 500 }
    );
  }
}
export const GET = withAccount(GETHandler);
