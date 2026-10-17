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

export async function GET() {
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

export async function POST(
  request: NextRequest
) {
  try {
    const body =
      await request.json();

    const memory =
      await service.createMemory({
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
      });

    return NextResponse.json(
      memory,
      { status: 201 }
    );
  } catch (error) {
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