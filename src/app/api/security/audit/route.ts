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
      await service.listAuditEvents();

    return NextResponse.json(events);
  } catch (error) {
    console.error(
      "Failed to retrieve audit events:",
      error
    );

    return NextResponse.json(
      {
        error:
          "Failed to retrieve audit events.",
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
      await service.recordAuditEvent({
        type: body.type,
        actor: body.actor,
        objectType: body.objectType,
        objectId: body.objectId,
        authorization:
          body.authorization,
        result: body.result,
        metadata: body.metadata,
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
      "Failed to record audit event:",
      error
    );

    return NextResponse.json(
      {
        error:
          "Failed to record audit event.",
      },
      { status: 500 }
    );
  }
}
export const GET = withAccount(GETHandler);

export const POST = withAccount(POSTHandler);
