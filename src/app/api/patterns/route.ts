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
    const patterns =
      await service.listPatterns();

    return NextResponse.json(
      patterns
    );
  } catch (error) {
    console.error(
      "Failed to retrieve patterns:",
      error
    );

    return NextResponse.json(
      {
        error:
          "Failed to retrieve patterns.",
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

    const pattern =
      await service.createPattern({
        title: body.title,
        description:
          body.description,
        polarity: body.polarity,
        evidenceLevel:
          body.evidenceLevel,
        confidence:
          body.confidence,
        evidenceCount:
          body.evidenceCount,
        domains: body.domains,
        relatedGoalIds:
          body.relatedGoalIds,
        relatedTaskIds:
          body.relatedTaskIds,
        countermeasures:
          body.countermeasures,
        earlyWarningSignals:
          body.earlyWarningSignals,
      });

    return NextResponse.json(
      pattern,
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
      "Failed to create pattern:",
      error
    );

    return NextResponse.json(
      {
        error:
          "Failed to create pattern.",
      },
      { status: 500 }
    );
  }
}
export const GET = withAccount(GETHandler);

export const POST = withAccount(POSTHandler);
