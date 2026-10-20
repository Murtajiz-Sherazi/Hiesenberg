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

async function GETHandler() {
  try {
    const notifications =
      await service.listNotifications();

    return NextResponse.json(
      notifications
    );
  } catch (error) {
    console.error(
      "Failed to retrieve notifications:",
      error
    );

    return NextResponse.json(
      {
        error:
          "Failed to retrieve notifications.",
      },
      { status: 500 }
    );
  }
}

async function POSTHandler(
  request: NextRequest
) {
  try {
    const body = await request.json();

    const notification =
      await service.createNotification({
        title: body.title,
        message: body.message,
        channel: body.channel,
        priority: body.priority,
        scheduledAt:
          body.scheduledAt,
        goalId: body.goalId,
        taskId: body.taskId,
      });

    return NextResponse.json(
      notification,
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
      "Failed to create notification:",
      error
    );

    return NextResponse.json(
      {
        error:
          "Failed to create notification.",
      },
      { status: 500 }
    );
  }
}
export const GET = withAccount(GETHandler);

export const POST = withAccount(POSTHandler);
