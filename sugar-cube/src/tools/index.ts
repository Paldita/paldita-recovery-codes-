import { ChatAnthropic } from "@langchain/anthropic";
import { ChatOpenAI } from "@langchain/openai";

export interface ToolInvocation {
  tool: string;
  output: string;
}

export function normalizeRequest(request: string): string {
  return request
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase();
}

export function inferIntent(request: string): string {
  if (request.includes("summarize")) {
    return "summarization";
  }

  if (request.includes("translate") || request.includes("translation")) {
    return "translation";
  }

  if (request.includes("analyze")) {
    return "analysis";
  }

  return "execution";
}

function buildLLMPrompt(plan: string, request: string): string {
  return [
    "You are an executive agent responsible for completing a user request based on a provided plan.",
    "Only produce the requested result; do not include analysis or debugging text.",
    "",
    `Request: ${request}`,
    `Plan: ${plan}`,
    "",
    "Return the final result as plain text."
  ].join("\n");
}

function extractText(output: unknown): string {
  if (typeof output === "string") {
    return output;
  }

  if (output && typeof output === "object") {
    const record = output as { content?: unknown; text?: unknown };

    if (typeof record.content === "string") {
      return record.content;
    }

    if (typeof record.text === "string") {
      return record.text;
    }

    if (Array.isArray(record.content)) {
      return record.content
        .map((item) => (typeof item === "string" ? item : JSON.stringify(item)))
        .join("\n");
    }
  }

  return JSON.stringify(output);
}

function getProvider(): string {
  return (process.env.LLM_PROVIDER ?? "openai").toLowerCase();
}

function getApiKey(provider: string): string | undefined {
  if (provider === "groq") {
    return process.env.GROQ_API_KEY;
  }

  if (provider === "anthropic") {
    return process.env.ANTHROPIC_API_KEY;
  }

  return process.env.OPENAI_API_KEY;
}

export async function runLLM(plan: string, request: string): Promise<ToolInvocation> {
  const provider = getProvider();
  const apiKey = getApiKey(provider);

  if (!apiKey) {
    throw new Error("No LLM API key configured (OPENAI_API_KEY, ANTHROPIC_API_KEY, or GROQ_API_KEY)");
  }

  const modelName = process.env.LLM_MODEL ?? (provider === "groq" ? "llama-3.3-70b-versatile" : "gpt-4o-mini");
  const model = provider === "anthropic"
    ? new ChatAnthropic({
        apiKey,
        model: process.env.ANTHROPIC_MODEL ?? "claude-3-5-sonnet-latest",
        temperature: 0.7
      })
    : new ChatOpenAI({
        apiKey,
        model: modelName,
        temperature: 0.7,
        configuration: provider === "groq"
          ? { baseURL: "https://api.groq.com/openai/v1" }
          : undefined
      });

  const timeoutMs = 30000;
  const timeoutPromise = new Promise<never>((_, reject) =>
    setTimeout(() => reject(new Error("LLM request timeout after 30s")), timeoutMs)
  );

  const output = await Promise.race([
    (model as any).invoke(buildLLMPrompt(plan, request)),
    timeoutPromise
  ]);

  return {
    tool: "llm",
    output: extractText(output)
  };
}

export async function runTool(plan: string, request: string): Promise<ToolInvocation> {
  const normalized = normalizeRequest(plan);
  const forceLLM = process.env.FORCE_LLM === "true";
  const hasApiKey = Boolean(process.env.OPENAI_API_KEY || process.env.ANTHROPIC_API_KEY || process.env.GROQ_API_KEY);

  if ((normalized.includes("execute") || forceLLM) && hasApiKey) {
    return runLLM(plan, request);
  }

  if (normalized.includes("summarize")) {
    const trimmed = request
      .replace(/\s+/g, " ")
      .trim();
    const summary = trimmed.length <= 120
      ? trimmed
      : `${trimmed.slice(0, 100).trim()}...`;

    return {
      tool: "summarizer",
      output: `Summary: ${summary}`
    };
  }

  if (normalized.includes("translate") || normalized.includes("translation")) {
    return {
      tool: "translator",
      output: `Translated output: ${request.trim()} (translated)`
    };
  }

  if (normalized.includes("analyze")) {
    return {
      tool: "analyzer",
      output: `Analysis: ${request.trim().slice(0, 120)}`
    };
  }

  return {
    tool: "executor",
    output: `Executed plan: ${plan} for request: ${request.trim()}`
  };
}
