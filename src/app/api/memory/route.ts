import { withAccount } from "@/lib/accounts/route";
import { withMemoryOrigin } from "@/lib/accounts/memoryOrigin";
import { apiError } from "@/lib/api";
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
    const memories =
      await service.listMemories();

    return NextResponse.json(memories);
  } catch (error) {
    console.error(
      "Failed to retrieve AI memories:",
      error
    );

    return NextResponse.json(
      {
        error:
          "Failed to retrieve AI memories.",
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

    const memory =
      await withMemoryOrigin({kind:"manual"},()=>service.createMemory({
        scope: body.scope,
        goalId: body.goalId,
        title: body.title,
        content: body.content,
        strength: body.strength,
        confidence: body.confidence,
        evidenceCount:
          body.evidenceCount,
        sourcePatternIds:
          body.sourcePatternIds,
        neverLearn:
          body.neverLearn,
      }));

    return NextResponse.json(
      memory,
      { status: 201 }
    );
  } catch (error) {
    if (error instanceof Error && error.name === "MemoryPolicyError") return apiError(error);
    if (
      error instanceof ValidationError
    ) {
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
      "Failed to create AI memory:",
      error
    );

    return NextResponse.json(
      {
        error:
          "Failed to create AI memory.",
      },
      { status: 500 }
    );
  }
}
export const GET = withAccount(GETHandler);

export const POST = withAccount(POSTHandler);
