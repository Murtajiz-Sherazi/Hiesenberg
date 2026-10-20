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

const service = new HeisenbergService(repository);

async function GETHandler() {
  try {
    const records =
      await service.listRecoveryRecords();

    return NextResponse.json(records);
  } catch (error) {
    console.error(
      "Failed to retrieve recovery records:",
      error
    );

    return NextResponse.json(
      {
        error:
          "Failed to retrieve recovery records.",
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

    const record =
      await service.createRecoveryRecord({
        source: body.source,
        checkpoint: body.checkpoint,
        affectedObjects:
          body.affectedObjects,
        reason: body.reason,
      });

    return NextResponse.json(
      record,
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
      "Failed to create recovery record:",
      error
    );

    return NextResponse.json(
      {
        error:
          "Failed to create recovery record.",
      },
      { status: 500 }
    );
  }
}

async function PATCHHandler(
  request: NextRequest
) {
  try {
    const body = await request.json();

    if (
      typeof body.id !== "string" ||
      !body.id.trim()
    ) {
      return NextResponse.json(
        {
          error:
            "Recovery record id is required.",
        },
        { status: 400 }
      );
    }

    const record =
      await service.updateRecoveryRecord(
        body.id,
        {
          status: body.status,
          recoveredObjects:
            body.recoveredObjects,
          corruptedObjects:
            body.corruptedObjects,
          destroyedObjects:
            body.destroyedObjects,
          reason: body.reason,
        }
      );

    return NextResponse.json(record);
  } catch (error) {
    if (error instanceof NotFoundError) {
      return NextResponse.json(
        { error: error.message },
        { status: 404 }
      );
    }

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
      "Failed to update recovery record:",
      error
    );

    return NextResponse.json(
      {
        error:
          "Failed to update recovery record.",
      },
      { status: 500 }
    );
  }
}
export const GET = withAccount(GETHandler);

export const POST = withAccount(POSTHandler);

export const PATCH = withAccount(PATCHHandler);
