/**
 * Orchestration Server
 * 
 * REST API for orchestration management and execution.
 * Demonstrates integration with Express and shows all capabilities.
 */

import express, { Express, Request, Response } from "express";
import { OrchestrationRuntime } from "./orchestration/runtime.js";
import { OrchestrationCLI } from "./orchestration/cli.js";
import { runOrchestrationExample } from "./orchestration/example.js";

const app: Express = express();
app.use(express.json());

// Initialize runtime
const runtime = new OrchestrationRuntime();
const cli = new OrchestrationCLI(runtime, (msg: string) => {
  console.log(msg);
});

// ============= API ENDPOINTS =============

/**
 * Create a team
 * POST /teams
 * Body: { name, description?, leader_id, max_depth?, max_concurrent?, fuel_pool? }
 */
app.post("/teams", (req: Request, res: Response) => {
  try {
    const team = runtime.initializeTeam(req.body);
    res.status(201).json({ success: true, team });
  } catch (error) {
    res.status(400).json({ success: false, error: String(error) });
  }
});

/**
 * Get team details
 * GET /teams/:teamId
 */
app.get("/teams/:teamId", (req: Request, res: Response) => {
  try {
    const team = runtime.topology.getTeam(req.params.teamId);
    if (!team) return res.status(404).json({ success: false, error: "Team not found" });

    const validation = runtime.validateTeam(req.params.teamId);
    const metrics = runtime.getMetrics(req.params.teamId);

    res.json({ success: true, team, validation, metrics });
  } catch (error) {
    res.status(400).json({ success: false, error: String(error) });
  }
});

/**
 * Add agent to team
 * POST /teams/:teamId/agents
 * Body: { agent_id, role, parent_id? }
 */
app.post("/teams/:teamId/agents", (req: Request, res: Response) => {
  try {
    let agent;

    if (req.body.role === "subleader") {
      agent = runtime.topology.addSubleader(req.params.teamId, req.body.agent_id, {
        max_children: 3
      });
    } else {
      agent = runtime.topology.addExecutor(
        req.params.teamId,
        req.body.agent_id,
        req.body.parent_id
      );
    }

    if (!agent) {
      return res.status(400).json({ success: false, error: "Failed to add agent" });
    }

    res.status(201).json({ success: true, agent });
  } catch (error) {
    res.status(400).json({ success: false, error: String(error) });
  }
});

/**
 * Create task
 * POST /tasks
 * Body: { team_id, request, plan, fuel_required?, priority?, timeout_ms? }
 */
app.post("/tasks", async (req: Request, res: Response) => {
  try {
    const task = await runtime.createTask(req.body);

    if (!task) {
      return res.status(400).json({ success: false, error: "Failed to create task" });
    }

    res.status(201).json({ success: true, task });
  } catch (error) {
    res.status(400).json({ success: false, error: String(error) });
  }
});

/**
 * Execute task
 * POST /tasks/:taskId/execute
 * Body: { executor_code? }
 */
app.post("/tasks/:taskId/execute", async (req: Request, res: Response) => {
  try {
    const result = await runtime.executeTask(req.params.taskId, async (ctx) => {
      // Mock execution - can be extended with real handlers
      const task = runtime.getTaskStatus(req.params.taskId);
      return `Executed: ${task?.plan}`;
    });

    res.json({ success: true, result });
  } catch (error) {
    res.status(400).json({ success: false, error: String(error) });
  }
});

/**
 * Get task status
 * GET /tasks/:taskId
 */
app.get("/tasks/:taskId", (req: Request, res: Response) => {
  try {
    const task = runtime.getTaskStatus(req.params.taskId);

    if (!task) {
      return res.status(404).json({ success: false, error: "Task not found" });
    }

    const report = runtime.getExecutionReport(req.params.taskId);

    res.json({ success: true, task, report });
  } catch (error) {
    res.status(400).json({ success: false, error: String(error) });
  }
});

/**
 * Get team metrics
 * GET /teams/:teamId/metrics
 */
app.get("/teams/:teamId/metrics", (req: Request, res: Response) => {
  try {
    const metrics = runtime.getMetrics(req.params.teamId);
    res.json({ success: true, metrics });
  } catch (error) {
    res.status(400).json({ success: false, error: String(error) });
  }
});

/**
 * Get execution trace
 * GET /tasks/:taskId/trace
 */
app.get("/tasks/:taskId/trace", (req: Request, res: Response) => {
  try {
    const trace = runtime.tracing.getTraceTree(req.params.taskId);
    const replay = runtime.tracing.replay(req.params.taskId);
    const report = runtime.tracing.generateReport(req.params.taskId);

    res.json({ success: true, trace, replay, report });
  } catch (error) {
    res.status(400).json({ success: false, error: String(error) });
  }
});

/**
 * Get orchestration state
 * GET /state
 */
app.get("/state", (req: Request, res: Response) => {
  try {
    const state = runtime.getState();
    res.json({ success: true, state });
  } catch (error) {
    res.status(400).json({ success: false, error: String(error) });
  }
});

/**
 * Health check
 * GET /health
 */
app.get("/health", (req: Request, res: Response) => {
  res.json({ status: "ok", service: "orchestration" });
});

/**
 * Run demo (for testing)
 * GET /demo/run
 */
app.get("/demo/run", async (req: Request, res: Response) => {
  try {
    console.log("\n🚀 Running orchestration demo...\n");
    await runOrchestrationExample();
    res.json({
      success: true,
      message: "Demo completed - check console output"
    });
  } catch (error) {
    res.status(400).json({ success: false, error: String(error) });
  }
});

// ============= START SERVER =============

export function startOrchestrationServer(port: number = 3001) {
  app.listen(port, () => {
    console.log(`🚀 Orchestration Server listening on port ${port}`);
    console.log(`\nAvailable endpoints:`);
    console.log(`  POST   /teams`);
    console.log(`  GET    /teams/:teamId`);
    console.log(`  POST   /teams/:teamId/agents`);
    console.log(`  POST   /tasks`);
    console.log(`  POST   /tasks/:taskId/execute`);
    console.log(`  GET    /tasks/:taskId`);
    console.log(`  GET    /teams/:teamId/metrics`);
    console.log(`  GET    /tasks/:taskId/trace`);
    console.log(`  GET    /state`);
    console.log(`  GET    /health`);
    console.log(`  GET    /demo/run`);
  });
}

export { OrchestrationRuntime, OrchestrationCLI };
