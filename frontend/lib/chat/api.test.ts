import { describe, expect, it, vi } from "vitest";
import { ChatError, MAX_MESSAGES_SENT, sendChat, type ChatMessage } from "./api";

const messages: ChatMessage[] = [{ role: "user", content: "Acme and Beta" }];
const request = { messages, fields: { governingLaw: "" }, today: "2026-12-04" };

function respond(status: number, body: unknown) {
  return vi.fn<typeof fetch>(async () => new Response(JSON.stringify(body), { status }));
}

describe("sendChat", () => {
  it("posts the conversation, fields and date to /api/chat", async () => {
    const fetchImpl = respond(200, { reply: "Thanks!", fields: { governingLaw: "Delaware" } });

    await sendChat(request, fetchImpl);

    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toBe("/api/chat");
    expect(init?.method).toBe("POST");
    expect(JSON.parse(String(init?.body))).toEqual(request);
  });

  it("returns the assistant's reply and the updated fields", async () => {
    const fetchImpl = respond(200, { reply: "Thanks!", fields: { governingLaw: "Delaware" } });

    await expect(sendChat(request, fetchImpl)).resolves.toEqual({
      reply: "Thanks!",
      fields: { governingLaw: "Delaware" },
    });
  });

  it("passes on the backend's explanation of a failure", async () => {
    const result = sendChat(request, respond(503, { detail: "The AI assistant is not set up yet." }));

    await expect(result).rejects.toThrow(ChatError);
    await expect(result).rejects.toThrow("The AI assistant is not set up yet.");
  });

  it("gives a general error when the backend gives no explanation", async () => {
    // FastAPI's validation errors (422) give a list of problems, not a message for the user.
    await expect(sendChat(request, respond(422, { detail: [{ msg: "too long" }] }))).rejects.toThrow(
      "The assistant could not reply. Please try again.",
    );
  });

  it("sends only the latest messages of a long conversation", async () => {
    const fetchImpl = respond(200, { reply: "OK", fields: {} });
    const long: ChatMessage[] = Array.from({ length: 151 }, (_, index) => ({
      role: index % 2 === 0 ? "user" : "assistant",
      content: `message ${index}`,
    }));

    await sendChat({ ...request, messages: long }, fetchImpl);

    const sent: ChatMessage[] = JSON.parse(String(fetchImpl.mock.calls[0][1]?.body)).messages;
    expect(sent).toHaveLength(MAX_MESSAGES_SENT);
    expect(sent[0]).toEqual({ role: "user", content: "message 52" });
    expect(sent.at(-1)).toEqual({ role: "user", content: "message 150" });
  });

  it("rejects a reply that is not in the expected shape", async () => {
    await expect(sendChat(request, respond(200, { text: "hi" }))).rejects.toThrow(ChatError);
  });

  it("explains when the server cannot be reached", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async () => {
      throw new TypeError("Failed to fetch");
    });

    await expect(sendChat(request, fetchImpl)).rejects.toThrow(/Could not reach the assistant/);
  });
});
