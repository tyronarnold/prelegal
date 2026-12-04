/** A message in a chat with the AI assistant. */
export type ChatMessage = { role: "user" | "assistant"; content: string };

export type ChatTurn<Fields> = {
  /** The assistant's reply. */
  reply: string;
  /** The document's fields with the assistant's changes applied. */
  fields: Fields;
};

/** A chat request that failed; `message` is safe to show the user. */
export class ChatError extends Error {}

/** The longest message the backend accepts (MAX_MESSAGE_LENGTH in backend/app/routers/chat.py). */
export const MAX_MESSAGE_LENGTH = 4000;

/**
 * How many of the latest messages are sent: the backend accepts up to 100. Older details are not
 * lost, because the document's fields, sent with every message, already hold them.
 */
export const MAX_MESSAGES_SENT = 99;

const TIMEOUT_MS = 45_000;
const GENERIC_ERROR = "The assistant could not reply. Please try again.";

/** The backend's own explanation of a failure, when it gave one (its 502 and 503 do). */
async function errorMessage(response: Response): Promise<string> {
  const body: unknown = await response.json().catch(() => null);
  if (typeof body === "object" && body !== null && "detail" in body && typeof body.detail === "string") {
    return body.detail;
  }
  return GENERIC_ERROR;
}

/**
 * Sends the conversation (ending with the user's new message) and the document's current fields,
 * and returns the assistant's reply with the updated fields.
 */
export async function sendChat<Fields>(
  request: { messages: ChatMessage[]; fields: Fields; today: string },
  fetchImpl: typeof fetch = fetch,
): Promise<ChatTurn<Fields>> {
  let response: Response;
  try {
    response = await fetchImpl("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...request, messages: request.messages.slice(-MAX_MESSAGES_SENT) }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    throw new ChatError("Could not reach the assistant. Check your connection and try again.");
  }

  if (!response.ok) throw new ChatError(await errorMessage(response));

  const body: unknown = await response.json().catch(() => null);
  if (
    typeof body !== "object" ||
    body === null ||
    !("reply" in body) ||
    typeof body.reply !== "string" ||
    !("fields" in body)
  ) {
    throw new ChatError(GENERIC_ERROR);
  }
  return { reply: body.reply, fields: body.fields as Fields };
}
