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

const service = new HeisenbergService(repository);

interface RouteContext {
  params: Promise<{
    approvalId: string;
  }>;
}

export async function POST(
  request: NextRequest,
  context: RouteContext
) {
  try {
    const { approvalId } =
      await context.params;

    const body = await request.json();

    const approval =
      await service.decideApproval(
        approvalId,
        body.status,
        body.decisionReason
      );

    return NextResponse.json(approval);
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
      "Failed to decide approval:",
      error
    );

    return NextResponse.json(
      {
        error:
          "Failed to decide approval.",
      },
      { status: 500 }
    );
  }
}