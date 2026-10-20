import { withAccount } from "@/lib/accounts/route";
import {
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
    itemId: string;
  }>;
}

async function POSTHandler(
  _request: Request,
  context: RouteContext
) {
  try {
    const { itemId } =
      await context.params;

    const item =
      await service.markInboxItemProcessed(
        itemId
      );

    return NextResponse.json(item);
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

    console.error(
      "Failed to process inbox item:",
      error
    );

    return NextResponse.json(
      {
        error:
          "Failed to process inbox item.",
      },
      { status: 500 }
    );
  }
}
export const POST = withAccount(POSTHandler);
