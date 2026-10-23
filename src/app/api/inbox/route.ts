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

const service =
  new HeisenbergService(repository);

async function GETHandler() {
  try {
    const items =
      await service.listInboxItems();

    return NextResponse.json(items);
  } catch (error) {
    console.error(
      "Failed to retrieve inbox:",
      error
    );

    return NextResponse.json(
      {
        error:
          "Failed to retrieve inbox.",
      },
      { status: 500 }
    );
  }
}

async function POSTHandler(
  request: NextRequest
) {
  try {
    const body =
      await request.json();

    const item =
      await service.captureInboxItem({
        type: body.type,
        title: body.title,
        content: body.content,
        source: body.source,
      });

    return NextResponse.json(
      item,
      { status: 201 }
    );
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
      "Failed to capture inbox item:",
      error
    );

    return NextResponse.json(
      {
        error:
          "Failed to capture inbox item.",
      },
      { status: 500 }
    );
  }
}
export const GET = withAccount(GETHandler);

export const POST = withAccount(POSTHandler);
