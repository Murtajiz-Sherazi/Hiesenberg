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

    const accountability =
      await service.getGoalAccountability(
        goalId
      );

    return NextResponse.json(
      accountability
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
      "Failed to evaluate goal accountability:",
      error
    );

    return NextResponse.json(
      {
        error:
          "Failed to evaluate goal accountability.",
      },
      {
        status: 500,
      }
    );
  }
}
export const GET = withAccount(GETHandler);
