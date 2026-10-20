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
    const ideas =
      await service.listIdeas();

    return NextResponse.json(ideas);
  } catch (error) {
    console.error(
      "Failed to retrieve ideas:",
      error
    );

    return NextResponse.json(
      {
        error:
          "Failed to retrieve ideas.",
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

    const idea =
      await service.createIdea({
        name: body.name,
        description:
          body.description,
        category: body.category,
        notes: body.notes,
      });

    return NextResponse.json(
      idea,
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
      "Failed to create idea:",
      error
    );

    return NextResponse.json(
      {
        error:
          "Failed to create idea.",
      },
      { status: 500 }
    );
  }
}
export const GET = withAccount(GETHandler);

export const POST = withAccount(POSTHandler);
