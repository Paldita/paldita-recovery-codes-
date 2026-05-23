/**
 * Orchestration System Example & Integration Test
 * 
 * Demonstrates:
 * - Creating teams with hierarchical structure
 * - Managing agent permissions and governance
 * - Executing coordinated tasks with tracing
 * - Monitoring fuel, events, and metrics
 */

import { OrchestrationRuntime } from "./runtime.js";
import { OrchestrationCLI } from "./cli.js";

export async function runOrchestrationExample() {
  console.log("🚀 Initializing Orchestration Runtime...\n");

  const runtime = new OrchestrationRuntime();
  const cli = new OrchestrationCLI(runtime);

  // Step 1: Create a team with leader
  console.log("📌 Step 1: Creating team 'DataProcessing'");
  const team = runtime.initializeTeam({
    name: "DataProcessing",
    description: "Team for parallel data processing tasks",
    leader_id: "agent-leader-001",
    max_depth: 3,
    max_concurrent: 5,
    fuel_pool: 50000
  });
  console.log(`   ✓ Team created: ${team.id}\n`);

  // Step 2: Add subleaders
  console.log("📌 Step 2: Adding subleaders");
  const subleader1 = runtime.topology.addSubleader(team.id, "agent-subleader-001", {
    max_children: 2
  });
  const subleader2 = runtime.topology.addSubleader(team.id, "agent-subleader-002", {
    max_children: 3
  });
  console.log(`   ✓ Added subleader-001\n`);
  console.log(`   ✓ Added subleader-002\n`);

  // Step 3: Add executor agents
  console.log("📌 Step 3: Adding executor agents");
  runtime.topology.addExecutor(team.id, "agent-executor-001", subleader1?.id);
  runtime.topology.addExecutor(team.id, "agent-executor-002", subleader1?.id);
  runtime.topology.addExecutor(team.id, "agent-executor-003", subleader2?.id);
  console.log(`   ✓ Added 3 executor agents\n`);

  // Step 4: Configure governance
  console.log("📌 Step 4: Configuring governance policies");
  runtime.governance.setAgentPermissions("agent-executor-001", {
    spawn_authority: { enabled: false, max_per_hour: 0 },
    tool_permissions: {
      allowed: ["process_data", "analyze"],
      blocked: ["delete_data", "export"]
    },
    filesystem_scope: {
      allowed_paths: ["/data/input", "/data/output"],
      readonly: false
    },
    memory_scope: {
      team_shared: true,
      leader_only: false,
      personal_limit: 512
    },
    fuel_allocation: {
      per_task: 500,
      per_hour: 5000
    }
  });
  console.log(`   ✓ Configured permissions\n`);

  // Step 5: Show team topology
  console.log("📌 Step 5: Team Topology");
  const graph = runtime.topology.getTeamGraph(team.id);
  console.log(`   ${JSON.stringify(graph.members?.length ?? 0)} agents in team\n`);

  // Step 6: Create and execute tasks
  console.log("📌 Step 6: Creating tasks");
  const task1 = await runtime.createTask({
    team_id: team.id,
    request: "Process dataset A",
    plan: "extract -> transform -> load",
    fuel_required: 1000,
    priority: "high",
    timeout_ms: 60000
  });

  if (task1) {
    console.log(`   ✓ Task created: ${task1.id}\n`);

    console.log("📌 Step 7: Executing task");
    const result = await runtime.executeTask(task1.id, async (ctx) => {
      console.log(`   Executing in context: ${ctx.agent_id}`);
      await new Promise((r) => setTimeout(r, 100));
      return "Dataset A processed successfully";
    });

    if (result.success) {
      console.log(`   ✓ Task execution successful\n`);
      console.log(`   Result: ${result.result}\n`);
    } else {
      console.log(`   ✗ Task failed: ${result.error}\n`);
    }
  }

  // Step 8: Show metrics
  console.log("📌 Step 8: Orchestration Metrics");
  const metrics = runtime.getMetrics(team.id);
  console.log(`   Fuel Used: ${metrics.fuel.total_consumed} / ${metrics.fuel.total_allocated}`);
  console.log(`   Tasks Completed: ${metrics.traces?.completed_tasks ?? 0}`);
  console.log(`   Events Recorded: ${metrics.events.total_events}\n`);

  // Step 9: Show execution report
  if (task1) {
    console.log("📌 Step 9: Execution Report");
    const report = runtime.getExecutionReport(task1.id);
    console.log(`   Task Status: ${report.task?.status}`);
    console.log(`   Success Rate: ${(report.trace_report.success_rate * 100).toFixed(1)}%`);
    console.log(`   Total Duration: ${report.trace_report.total_duration_ms}ms\n`);

    console.log("📌 Step 10: Execution Replay");
    console.log(`   ${report.replay.steps.length} execution steps recorded:`);
    for (const step of report.replay.steps.slice(0, 3)) {
      console.log(`   - ${step}`);
    }
    if (report.replay.steps.length > 3) {
      console.log(`   ... and ${report.replay.steps.length - 3} more steps\n`);
    }
  }

  // Step 11: Validate team structure
  console.log("📌 Step 11: Validating team structure");
  const validation = runtime.validateTeam(team.id);
  if (validation.valid) {
    console.log(`   ✓ Team structure is valid\n`);
  } else {
    console.log(`   ✗ Validation errors:`);
    for (const err of validation.errors) {
      console.log(`     - ${err}`);
    }
  }

  console.log("✅ Orchestration example completed!\n");
}

export async function runOrchestrationCLIDemo() {
  const runtime = new OrchestrationRuntime();
  const cli = new OrchestrationCLI(runtime);

  console.log("🎯 Orchestration CLI Demo\n");

  // Create team
  console.log("> team create --name Analytics --leader agent-001 --fuel 20000");
  await cli.createTeam({
    name: "Analytics",
    leader: "agent-001",
    fuel: 20000,
    depth: 4,
    concurrent: 8
  });
  console.log();

  // Note: In real CLI, we would parse arguments properly
  // This demo just shows the structure
  console.log("✅ CLI demo completed!");
}

// Export for use in tests
export { OrchestrationRuntime, OrchestrationCLI };
