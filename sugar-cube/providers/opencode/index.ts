export type OpencodeClientOptions = {
  apiKey?: string;
  baseUrl?: string;
  timeoutMs?: number;
};

export function createOpencodeClient(opts: OpencodeClientOptions = {}) {
  const apiKey = opts.apiKey ?? process.env.OPENCODE_API_KEY;
  if (!apiKey) throw new Error("OPENCODE_API_KEY is required to use OpenCode provider");

  const baseUrl = (opts.baseUrl ?? "https://api.opencode.com/v1").replace(/\/+$/g, "");
  const timeoutMs = typeof opts.timeoutMs === "number" ? opts.timeoutMs : 60_000;

  async function request(path: string, init: RequestInit = {}) {
    const url = `${baseUrl}${path}`;
    const headers: Record<string, string> = {
      Authorization: `Bearer ${apiKey}`,
      ...(init.headers as Record<string, string> | undefined),
    };

    const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    if (controller) timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const res = await fetch(url, { ...init, headers, signal: controller ? controller.signal : undefined });
      if (!res.ok) {
        const body = await res.text();
        throw new Error(`OpenCode API error ${res.status}: ${body}`);
      }
      const contentType = res.headers.get("content-type") || "";
      if (contentType.includes("application/json")) return res.json();
      return res.text();
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  return {
    listModels: async () => request("/models", { method: "GET" }),
    createCompletion: async (payload: unknown) =>
      request("/completions", { method: "POST", body: JSON.stringify(payload), headers: { "Content-Type": "application/json" } }),
    createChatCompletion: async (payload: unknown) =>
      request("/chat/completions", { method: "POST", body: JSON.stringify(payload), headers: { "Content-Type": "application/json" } }),
    rawRequest: request,
  };
}

export default createOpencodeClient;
