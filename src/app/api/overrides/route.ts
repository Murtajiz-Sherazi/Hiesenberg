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

    const override =
      await service.createOverride({
        type: body.type,
        name: body.name,
        remainingUses:
          body.remainingUses,
      });

    return NextResponse.json(
      override,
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
      "Failed to create override:",
      error
    );

    return NextResponse.json(
      {
        error:
          "Failed to create override.",
      },
      { status: 500 }
    );
  }
}
export const POST = withAccount(POSTHandler);
