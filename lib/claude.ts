import Anthropic from "@anthropic-ai/sdk";
import type { ChatMessage } from "./assistant";
import { StoreError } from "./store";

let client: Anthropic | null = null;

function getClient(): Anthropic {
  try {
    // Reads ANTHROPIC_API_KEY (or another configured credential) from the environment.
    client ??= new Anthropic();
    return client;
  } catch {
    throw new StoreError("The AI assistant is not configured. Set ANTHROPIC_API_KEY on the server.", 503);
  }
}

/** False when no key is set on the server, so a screen can say so before the owner does any work. */
export const claudeConfigured = (): boolean => Boolean(process.env.ANTHROPIC_API_KEY?.trim() || process.env.ANTHROPIC_AUTH_TOKEN?.trim());

/** A chat turn; user turns may also carry images (e.g. a logo to review). */
export type ClaudeMessage = ChatMessage | { role: "user"; content: Anthropic.Beta.BetaContentBlockParam[] };

type AskOptions = {
  system: string;
  messages: ClaudeMessage[];
  effort: "low" | "medium" | "high";
  /** When set, Claude answers with JSON that follows this schema. */
  schema?: Record<string, unknown>;
};

const requestFor = ({ system, messages, effort, schema }: AskOptions, maxTokens: number) => ({
  model: "claude-opus-5-5",
  max_tokens: maxTokens,
  betas: ["server-side-fallback-2026-07-01" as const],
  fallbacks: "default" as const,
  output_config: { effort, ...(schema ? { format: { type: "json_schema" as const, schema } } : {}) },
  system: [{ type: "text" as const, text: system, cache_control: { type: "ephemeral" as const } }],
  messages,
});

/** Sends one assistant turn to Claude and returns the answer text. */
export async function askClaude(options: AskOptions): Promise<string> {
  const response = await send((client) => client.beta.messages.create({ ...requestFor(options, 16000), stream: false }));
  return textOf(response);
}

/**
 * For answers that can run long, such as a whole menu. Streams, so a reply that takes minutes does not time out,
 * and says when the answer was cut off so the caller never uses half of it.
 */
export async function askClaudeLong(options: AskOptions & { maxTokens: number; signal: AbortSignal }): Promise<{ text: string; cutOff: boolean }> {
  const response = await send((client) =>
    client.beta.messages.stream(requestFor(options, options.maxTokens), { signal: options.signal }).finalMessage(),
  );
  return { text: textOf(response), cutOff: response.stop_reason !== "end_turn" };
}

async function send(run: (client: Anthropic) => Promise<Anthropic.Beta.BetaMessage>): Promise<Anthropic.Beta.BetaMessage> {
  let response: Anthropic.Beta.BetaMessage;
  try {
    response = await run(getClient());
  } catch (error) {
    if (error instanceof Anthropic.AuthenticationError || error instanceof Anthropic.PermissionDeniedError) {
      throw new StoreError("The AI assistant is not configured correctly (check ANTHROPIC_API_KEY).", 503);
    }
    if (error instanceof Anthropic.RateLimitError) {
      throw new StoreError("The AI assistant is busy. Please try again in a moment.", 429);
    }
    if (error instanceof Anthropic.APIError) {
      throw new StoreError("The AI assistant could not answer. Please try again.", 502);
    }
    if (error instanceof Anthropic.AnthropicError) {
      throw new StoreError("The AI assistant is not configured. Set ANTHROPIC_API_KEY on the server.", 503);
    }
    throw error;
  }

  if (response.stop_reason === "refusal") {
    throw new StoreError("The assistant can't help with that request.", 422);
  }
  return response;
}

function textOf(response: Anthropic.Beta.BetaMessage): string {
  return response.content
    .filter((block): block is Anthropic.Beta.BetaTextBlock => block.type === "text")
    .map((block) => block.text)
    .join("")
    .trim();
}
