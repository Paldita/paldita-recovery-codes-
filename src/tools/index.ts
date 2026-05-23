import { ChatOpenAI } from "@langchain/openai";
import { Anthropic } from "@langchain/anthropic";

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

export async function runLLM(plan: string, request: string): Promise<ToolInvocation> {
  const provider = process.env.LLM_PROVIDER ?? "openai";
  const apiKey = process.env.OPENAI_API_KEY || process.env.ANTHROPIC_API_KEY;
  
  if (!apiKey) {
    throw new Error("No LLM API key configured (OPENAI_API_KEY or ANTHROPIC_API_KEY)");
  }

  let model;
  
  if (provider === "anthropic") {
    model = new Anthropic({ apiKey });
  } else {
    const modelName = process.env.LLM_MODEL ?? "gpt-4o-mini";
    model = new ChatOpenAI({ 
      apiKey,
      modelName,
      temperature: 0.7
    });
  }
  
  // Timeout after 30 seconds
  const timeoutMs = 30000;
  const timeoutPromise = new Promise<never>((_, reject) => 
    setTimeout(() => reject(new Error("LLM request timeout after 30s")), timeoutMs)
  );
  
  const output = await Promise.race([
    model.invoke(buildLLMPrompt(plan, request)),
    timeoutPromise
  ]);

  return {
    tool: "llm",
    output: typeof output === "string" ? output : JSON.stringify(output)
  };
}

export async function runTool(plan: string, request: string): Promise<ToolInvocation> {
  const normalized = normalizeRequest(plan);
  const forceLLM = process.env.FORCE_LLM === "true";
  const hasApiKey = Boolean(process.env.OPENAI_API_KEY || process.env.ANTHROPIC_API_KEY);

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
