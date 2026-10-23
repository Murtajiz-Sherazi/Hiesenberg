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

const service = new HeisenbergService(repository);

async function POSTHandler(
  request: NextRequest
) {
  try {
    const body = await request.json();

    const intervention =
      await service.createIntervention({
        type: body.type,
        title: body.title,
        message: body.message,
        reason: body.reason,
        goalId: body.goalId,
        taskId: body.taskId,
        pressure: body.pressure,
      });

    return NextResponse.json(
      intervention,
      { status: 201 }
    );
  } catch (error) {
    if (error instanceof ValidationError) {
      return NextResponse.json(
        { error: error.message },
        { status: 400 }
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
      "Failed to create intervention:",
      error
    );

    return NextResponse.json(
      {
        error:
          "Failed to create intervention.",
      },
      { status: 500 }
    );
  }
}
export const POST = withAccount(POSTHandler);
