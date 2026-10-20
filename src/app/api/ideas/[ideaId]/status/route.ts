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
    ideaId: string;
  }>;
}

async function POSTHandler(
  request: NextRequest,
  context: RouteContext
) {
  try {
    const { ideaId } =
      await context.params;

    const body =
      await request.json();

    const idea =
      await service.updateIdeaStatus(
        ideaId,
        body.status
      );

    return NextResponse.json(idea);
  } catch (error) {
    if (
      error instanceof
      ValidationError
    ) {
      return NextResponse.json(
        { error: error.message },
        { status: 400 }
      );
    }

    if (
      error instanceof
      NotFoundError
    ) {
      return NextResponse.json(
        { error: error.message },
        { status: 404 }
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
        { status: 400 }
      );
    }

    console.error(
      "Failed to update idea status:",
      error
    );

    return NextResponse.json(
      {
        error:
          "Failed to update idea status.",
      },
      { status: 500 }
    );
  }
}
export const POST = withAccount(POSTHandler);
