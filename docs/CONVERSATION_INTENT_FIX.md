# Conversation must not imply record creation

Confirmed cause: the autonomy prompt treated any objective as a request to create a goal hierarchy. The action engine checked account permissions but did not bind model-proposed writes to the current user's requested operation. A narrow read-only greeting/summary matcher missed natural wording such as “tell me the whole update of everything going on.”

The shared Professor service now defaults to conversation/read-only unless the current message clearly requests a supported record change. It filters advertised tools to the granted operation scope, states that scope explicitly in the prompt, and enforces it again in the action runtime. Stored history, model reasons and record content cannot grant new write scope. Saving an Inbox note does not authorize creating a goal, task or memory. Explicit deletion remains subject to the existing strong approval flow.

If a model proposes a write during a question, the service retries once with a read-only correction before any actions execute. A repeated invalid response fails without writing records. Conversation history remains saved in the conversation; it is not copied to Inbox. Existing records are preserved, including any earlier accidental entries, pending an explicit cleanup request.

Natural-language recognition is deliberately conservative. Unsupported or ambiguous wording should result in conversation or a brief clarification, rather than inferred authorization. It is not a general language-understanding guarantee. Explicit examples include “Create a goal…”, “Save a note to my inbox”, “Remember that…”, and “Update my goal deadline.” Questions such as “How do I create a goal?” and “Update me on my goal” grant no writes.

The production Cloudflare Worker must be rebuilt as well as the Vercel app because Telegram compiles the same shared Professor service into its own bundle. No database migration or Golden Key change is required. Existing user content is not deleted.
