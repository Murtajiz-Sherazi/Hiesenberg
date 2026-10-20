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
    taskId: string;
  }>;
}

async function GETHandler(
  _request: NextRequest,
  context: RouteContext
) {
  try {
    const { taskId } =
      await context.params;

    const proof =
      await service.listTaskProof(
        taskId
      );

    return NextResponse.json(proof);
  } catch (error) {
    if (error instanceof NotFoundError) {
      return NextResponse.json(
        { error: error.message },
        { status: 404 }
      );
    }

    console.error(
      "Failed to retrieve proof:",
      error
    );

    return NextResponse.json(
      {
        error:
          "Failed to retrieve task proof.",
      },
      { status: 500 }
    );
  }
}

async function POSTHandler(
  request: NextRequest,
  context: RouteContext
) {
  try {
    const { taskId } =
      await context.params;

    const body =
      await request.json();

    const proof =
      await service.addProof({
        taskId,
        type: body.type,
        name: body.name,
        location: body.location,
        content: body.content,
        description:
          body.description,
      });

    return NextResponse.json(
      proof,
      { status: 201 }
    );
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
      "Failed to add proof:",
      error
    );

    return NextResponse.json(
      {
        error:
          "Failed to add task proof.",
      },
      { status: 500 }
    );
  }
}
export const GET = withAccount(GETHandler);

export const POST = withAccount(POSTHandler);
