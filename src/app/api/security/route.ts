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
    const events =
      await service.listSecurityEvents();

    return NextResponse.json(events);
  } catch (error) {
    console.error(
      "Failed to retrieve security events:",
      error
    );

    return NextResponse.json(
      {
        error:
          "Failed to retrieve security events.",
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

    const event =
      await service.recordSecurityEvent({
        type: body.type,
        actor: body.actor,
        affectedObject:
          body.affectedObject,
        authorization:
          body.authorization,
        result: body.result,
        context: body.context,
      });

    return NextResponse.json(
      event,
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
      "Failed to record security event:",
      error
    );

    return NextResponse.json(
      {
        error:
          "Failed to record security event.",
      },
      { status: 500 }
    );
  }
}
export const GET = withAccount(GETHandler);

export const POST = withAccount(POSTHandler);
