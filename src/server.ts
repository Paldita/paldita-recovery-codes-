import express from "express";
import { orchestrator } from "./graph/index.js";

const app = express();
app.use(express.json({ limit: "1mb" })); // Limit request size

// Simple rate limiting (in-memory)
const requestCounts = new Map<string, number[]>();
const RATE_LIMIT = 100; // requests per minute
const RATE_WINDOW = 60000;

function isRateLimited(ip: string): boolean {
  const now = Date.now();
  const times = requestCounts.get(ip) || [];
  const recent = times.filter(t => now - t < RATE_WINDOW);
  requestCounts.set(ip, recent);
  return recent.length >= RATE_LIMIT;
}

// API Key for authentication
const API_KEY = process.env.API_KEY || "demo-key-123";

// Health check
app.get("/health", (_req, res) => {
  res.json({ status: "ok", timestamp: Date.now() });
});

// Main orchestrator endpoint
app.post("/api/orchestrate", async (req, res) => {
  try {
    // Rate limiting
    const clientIp = req.ip || req.socket.remoteAddress || "unknown";
    if (isRateLimited(clientIp)) {
      res.status(429).json({ error: "Rate limit exceeded. Try again later." });
      return;
    }

    // API Key check
    const apiKey = req.headers["x-api-key"] as string;
    if (apiKey !== API_KEY) {
      res.status(401).json({ error: "Invalid or missing API key" });
      return;
    }

    const { request } = req.body;
    
    if (!request) {
      res.status(400).json({ error: "Missing 'request' in body" });
      return;
    }

    const result = await orchestrator.invoke(request, {
      configurable: { thread_id: `thread-${Date.now()}` }
    });
    res.json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    res.status(500).json({ error: message });
  }
});

// Memory query endpoint
app.get("/api/memory", async (req, res) => {
  try {
    // Rate limiting
    const clientIp = req.ip || req.socket.remoteAddress || "unknown";
    if (isRateLimited(clientIp)) {
      res.status(429).json({ error: "Rate limit exceeded. Try again later." });
      return;
    }

    // API Key check
    const apiKey = req.headers["x-api-key"] as string;
    if (apiKey !== API_KEY) {
      res.status(401).json({ error: "Invalid or missing API key" });
      return;
    }

    const { query } = req.query;
    
    if (!query || typeof query !== "string") {
      res.status(400).json({ error: "Missing 'query' parameter" });
      return;
    }

    const { router } = await import("./graph/index.js");
    const memoryResults = await router.retrieve(query, { 
      requestId: `req-${Date.now()}`,
      timestamp: Date.now()
    }, { limit: 20 });

    res.json({ results: memoryResults });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    res.status(500).json({ error: message });
  }
});

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
  console.log(`🚀 OpenClaw orchestrator running at http://localhost:${PORT}`);
  console.log(`   POST /api/orchestrate - Invoke the orchestrator`);
  console.log(`   GET  /api/memory?query=... - Query memory`);
  console.log(`   GET  /health - Health check`);
});