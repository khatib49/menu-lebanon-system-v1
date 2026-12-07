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

/** A chat turn; user turns may also carry images (e.g. a logo to review). */
export type ClaudeMessage = ChatMessage | { role: "user"; content: Anthropic.Beta.BetaContentBlockParam[] };

type AskOptions = {
  system: string;
  messages: ClaudeMessage[];
  effort: "low" | "medium" | "high";
  /** When set, Claude answers with JSON that follows this schema. */
  schema?: Record<string, unknown>;
};

/** Sends one assistant turn to Claude and returns the answer text. */
export async function askClaude({ system, messages, effort, schema }: AskOptions): Promise<string> {
  let response: Anthropic.Beta.BetaMessage;
  try {
    response = await getClient().beta.messages.create({
      model: "claude-opus-5-5",
      max_tokens: 16000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort, ...(schema ? { format: { type: "json_schema", schema } } : {}) },
      system: [{ type: "text", text: system, cache_control: { type: "ephemeral" } }],
      messages,
    });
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

  return response.content
    .filter((block): block is Anthropic.Beta.BetaTextBlock => block.type === "text")
    .map((block) => block.text)
    .join("")
    .trim();
}
