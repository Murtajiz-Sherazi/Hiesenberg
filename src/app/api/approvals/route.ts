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

export async function GET() {
  try {
    const approvals =
      await service.listPendingApprovals();

    return NextResponse.json(approvals);
  } catch (error) {
    console.error(
      "Failed to retrieve pending approvals:",
      error
    );

    return NextResponse.json(
      {
        error:
          "Failed to retrieve pending approvals.",
      },
      { status: 500 }
    );
  }
}

export async function POST(
  request: NextRequest
) {
  try {
    const body = await request.json();

    const approval =
      await service.createApproval({
        type: body.type,
        title: body.title,
        description: body.description,
        proposedChange:
          body.proposedChange,
        affectedObjects:
          body.affectedObjects,
        impact: body.impact,
        reversible: body.reversible,
      });

    return NextResponse.json(
      approval,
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
      "Failed to create approval request:",
      error
    );

    return NextResponse.json(
      {
        error:
          "Failed to create approval request.",
      },
      { status: 500 }
    );
  }
}