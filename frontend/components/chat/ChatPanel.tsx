"use client";

import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
  type SubmitEvent,
} from "react";
import { SparkIcon } from "@/components/ui/icons";
import { errorBox } from "@/components/ui/styles";
import { errorText } from "@/lib/api/http";
import { MAX_MESSAGE_LENGTH, type ChatMessage } from "@/lib/chat/api";

type ChatViewProps = {
  /** The assistant's opening message. It is shown but not part of the conversation sent on. */
  greeting: string;
  messages: ChatMessage[];
  input: string;
  /** Waiting for the assistant to reply. */
  pending: boolean;
  /** Why the last message could not be sent, if it could not. */
  error: string | null;
  onInputChange: (value: string) => void;
  onSubmit: () => void;
};

function Bubble({ role, children }: { role: ChatMessage["role"]; children: ReactNode }) {
  const isUser = role === "user";
  return (
    <div className={isUser ? "flex justify-end" : "flex justify-start"}>
      <p
        className={
          "max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed whitespace-pre-wrap " +
          (isUser ? "rounded-br-md bg-brand-blue text-white" : "rounded-bl-md bg-zinc-100 text-zinc-900")
        }
      >
        <span className="sr-only">{isUser ? "You: " : "Assistant: "}</span>
        {children}
      </p>
    </div>
  );
}

/** The chat's appearance for a given state. */
export function ChatView({
  greeting,
  messages,
  input,
  pending,
  error,
  onInputChange,
  onSubmit,
}: ChatViewProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  // Keep the newest message in view, scrolling only the conversation rather than the page.
  useEffect(() => {
    const conversation = scrollRef.current;
    if (conversation) conversation.scrollTop = conversation.scrollHeight;
  }, [messages.length, pending, error]);

  // Once a reply arrives or a send fails, put the cursor back in the message box.
  useEffect(() => {
    if (!pending && (messages.length > 0 || error)) inputRef.current?.focus();
  }, [pending, messages.length, error]);

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    onSubmit();
  }

  // Enter sends; Shift+Enter starts a new line.
  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      onSubmit();
    }
  }

  return (
    <section
      aria-label="Chat with the assistant"
      className="flex h-[32rem] flex-col overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-zinc-200 lg:h-[calc(100vh-9rem)]"
    >
      <div className="flex items-center gap-3 border-b border-zinc-100 px-4 py-3">
        <span className="flex size-9 items-center justify-center rounded-full bg-brand-navy text-brand-yellow">
          <SparkIcon className="size-5" />
        </span>
        <div>
          <h2 className="text-sm font-semibold text-brand-navy">Prelegal assistant</h2>
          <p className="flex items-center gap-1.5 text-xs text-zinc-500">
            <span className="size-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
            Drafts with you as you chat
          </p>
        </div>
      </div>

      <div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
        {/* Only the conversation is a live region, so each new message is announced once. */}
        <div className="space-y-3" aria-live="polite">
          <Bubble role="assistant">{greeting}</Bubble>
          {messages.map((message, index) => (
            <Bubble key={index} role={message.role}>
              {message.content}
            </Bubble>
          ))}
        </div>
        {pending && (
          <div className="flex justify-start" role="status">
            <span className="flex gap-1 rounded-2xl rounded-bl-md bg-zinc-100 px-3.5 py-3.5" aria-label="The assistant is typing">
              {[0, 150, 300].map((delay) => (
                <span
                  key={delay}
                  className="size-1.5 animate-bounce rounded-full bg-brand-gray"
                  style={{ animationDelay: `${delay}ms` }}
                />
              ))}
            </span>
          </div>
        )}
        {error && (
          <p role="alert" className={errorBox}>
            {error} Your message is back in the box below: edit it if needed and send it again.
          </p>
        )}
      </div>

      <form onSubmit={handleSubmit} className="flex items-end gap-2 border-t border-zinc-100 bg-zinc-50/60 p-3">
        <label className="flex-1">
          <span className="sr-only">Your message</span>
          <textarea
            ref={inputRef}
            rows={2}
            maxLength={MAX_MESSAGE_LENGTH}
            value={input}
            onChange={(event) => onInputChange(event.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Type your answer…"
            className="block w-full resize-none rounded-xl border-0 bg-white px-3 py-2 text-sm text-zinc-900 shadow-sm ring-1 ring-zinc-300 ring-inset placeholder:text-zinc-400 focus:ring-2 focus:ring-brand-blue focus:outline-none"
          />
        </label>
        <button
          type="submit"
          disabled={pending || !input.trim()}
          className="rounded-xl bg-brand-purple px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-brand-purple/90 disabled:cursor-not-allowed disabled:opacity-50"
        >
          Send
        </button>
      </form>
    </section>
  );
}

/**
 * A chat with the AI assistant. `onSend` receives the conversation, ending with the user's new
 * message, and resolves to the assistant's reply (or rejects with an Error to show the user).
 * `initialMessages` continues an earlier conversation; give the panel a new `key` to load another.
 */
export function ChatPanel({
  greeting,
  onSend,
  initialMessages = [],
}: {
  greeting: string;
  onSend: (messages: ChatMessage[]) => Promise<string>;
  initialMessages?: ChatMessage[];
}) {
  const [messages, setMessages] = useState<ChatMessage[]>(initialMessages);
  const [input, setInput] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    const content = input.trim();
    if (!content || pending) return;
    const earlier = messages;
    const conversation: ChatMessage[] = [...earlier, { role: "user", content }];
    setMessages(conversation);
    setInput("");
    setPending(true);
    setError(null);
    try {
      const reply = await onSend(conversation);
      setMessages([...conversation, { role: "assistant", content: reply }]);
    } catch (failure) {
      // Take the message back out of the conversation and return it to the box, so the user can
      // send it again, edited if the problem was the message itself.
      setMessages(earlier);
      setInput(content);
      setError(errorText(failure));
    } finally {
      setPending(false);
    }
  }

  return (
    <ChatView
      greeting={greeting}
      messages={messages}
      input={input}
      pending={pending}
      error={error}
      onInputChange={setInput}
      onSubmit={() => void submit()}
    />
  );
}
