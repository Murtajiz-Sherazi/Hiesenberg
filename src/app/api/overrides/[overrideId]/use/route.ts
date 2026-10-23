import { withAccount } from "@/lib/accounts/route";
import {
  NextRequest,
  NextResponse,
} from "next/server";

import {
  HeisenbergService,
  ConflictError,
  NotFoundError,
  ValidationError,
} from "@/application/heisenbergService";

import { repository } from "@/infrastructure/jsonFileRepository";
import { requireStepUp } from "@/lib/stepUp";

const service = new HeisenbergService(repository);

interface RouteContext {
  params: Promise<{
    overrideId: string;
  }>;
}

async function POSTHandler(
  request: NextRequest,
  context: RouteContext
) {
  try {
    const { overrideId } =
      await context.params;

    const body = await request.json();
    const denied = await requireStepUp(request, body?.key);
    if (denied) return denied;

    const override =
      await service.useOverride(
        overrideId,
        body.reason
      );

    return NextResponse.json(override);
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

    if (error instanceof ConflictError) {
      return NextResponse.json(
        { error: error.message },
        { status: 409 }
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
      "Failed to use override:",
      error
    );

    return NextResponse.json(
      {
        error:
          "Failed to use override.",
      },
      { status: 500 }
    );
  }
}

export const POST = withAccount(POSTHandler);
