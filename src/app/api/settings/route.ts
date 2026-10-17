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

export async function GET(
  request: NextRequest
) {
  try {
    const key =
      request.nextUrl.searchParams.get(
        "key"
      );

    if (key) {
      const setting =
        await service.getSetting(key);

      if (!setting) {
        return NextResponse.json(
          {
            error:
              "Setting not found.",
          },
          { status: 404 }
        );
      }

      return NextResponse.json(
        setting
      );
    }

    const settings =
      await service.listSettings();

    return NextResponse.json(
      settings
    );
  } catch (error) {
    console.error(
      "Failed to retrieve settings:",
      error
    );

    return NextResponse.json(
      {
        error:
          "Failed to retrieve settings.",
      },
      { status: 500 }
    );
  }
}

export async function PUT(
  request: NextRequest
) {
  try {
    const body =
      await request.json();

    if (
      typeof body.key !== "string" ||
      !body.key.trim()
    ) {
      return NextResponse.json(
        {
          error:
            "Setting key is required.",
        },
        { status: 400 }
      );
    }

    if (
      typeof body.value !== "string"
    ) {
      return NextResponse.json(
        {
          error:
            "Setting value must be a string.",
        },
        { status: 400 }
      );
    }

    const setting =
      await service.setSetting(
        body.key,
        body.value
      );

    return NextResponse.json(
      setting
    );
  } catch (error) {
    if (
      error instanceof
      ValidationError
    ) {
      return NextResponse.json(
        {
          error: error.message,
        },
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
      "Failed to update setting:",
      error
    );

    return NextResponse.json(
      {
        error:
          "Failed to update setting.",
      },
      { status: 500 }
    );
  }
}