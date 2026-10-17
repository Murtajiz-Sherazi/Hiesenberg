import {
  NextRequest,
  NextResponse,
} from "next/server";

import {
  chatWithProfessorHeisenberg,
  type HeisenbergChatMessage,
} from "@/ai/openaiClient";

export const runtime = "nodejs";

interface ChatRequestBody {
  message?: string;
  history?: HeisenbergChatMessage[];
  goalId?: string;
}

export async function POST(
  request: NextRequest
) {
  try {
    const body =
      (await request.json()) as
        ChatRequestBody;

    const message =
      body.message?.trim();

    if (!message) {
      return NextResponse.json(
        {
          error:
            "A message is required.",
        },
        { status: 400 }
      );
    }

    const history =
      Array.isArray(body.history)
        ? body.history.filter(
            (
              item
            ): item is HeisenbergChatMessage =>
              Boolean(
                item &&
                  (item.role ===
                    "user" ||
                    item.role ===
                      "assistant") &&
                  typeof item.content ===
                    "string"
              )
          )
        : [];

    const result =
      await chatWithProfessorHeisenberg({
        message,
        history,
        goalId: body.goalId,
      });

    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof SyntaxError) {
      return NextResponse.json(
        {
          error:
            "Request body must contain valid JSON.",
        },
        { status: 400 }
      );
    }

    const message =
      error instanceof Error
        ? error.message
        : "Unknown AI error.";

    console.error(
      "Professor Heisenberg chat failed:",
      error
    );

    /*
     * Configuration errors are exposed clearly
     * during development so we know exactly
     * what still needs wiring.
     */
    if (
      message.includes(
        "GEMINI_API_KEY"
      )
    ) {
      return NextResponse.json(
        { error: message },
        { status: 503 }
      );
    }

    return NextResponse.json(
      {
        error:
          "Professor Heisenberg could not respond.",
        detail:
          process.env.NODE_ENV ===
          "development"
            ? message
            : undefined,
      },
      { status: 500 }
    );
  }
}