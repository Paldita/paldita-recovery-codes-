import { v4 as uuid } from 'uuid';

export interface LangGraphNode {
  id: string;
  name: string;
  type: 'start' | 'process' | 'decision' | 'end';
  metadata?: Record<string, unknown>;
}

export interface LangGraphEdge {
  id: string;
  from: string;
  to: string;
  condition?: string;
}

export interface LangGraphPlan {
  id: string;
  nodes: LangGraphNode[];
  edges: LangGraphEdge[];
  startNode: string;
  endNode: string;
}

export class LangGraphPlanner {
  private plans: Map<string, LangGraphPlan> = new Map();

  createPlan(name: string, nodes: LangGraphNode[], edges: LangGraphEdge[], startNode: string, endNode: string): LangGraphPlan {
    const plan: LangGraphPlan = {
      id: uuid(),
      nodes,
      edges,
      startNode,
      endNode,
    };
    this.plans.set(plan.id, plan);
    return plan;
  }

  getPlan(planId: string): LangGraphPlan | undefined {
    return this.plans.get(planId);
  }

  executePlan(planId: string): { nodeSequence: string[]; success: boolean } {
    const plan = this.plans.get(planId);
    if (!plan) {
      throw new Error(`Plan not found: ${planId}`);
    }

    const sequence: string[] = [plan.startNode];
    let current = plan.startNode;

    while (current !== plan.endNode && sequence.length < 100) {
      const nextEdge = plan.edges.find((e) => e.from === current);
      if (!nextEdge) break;
      current = nextEdge.to;
      sequence.push(current);
    }

    return {
      nodeSequence: sequence,
      success: current === plan.endNode,
    };
  }

  listPlans(): LangGraphPlan[] {
    return Array.from(this.plans.values());
  }
}
