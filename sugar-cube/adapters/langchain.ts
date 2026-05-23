import { AIGenerationRequest, AIGenerationResponse } from '../execution/providers.js';

export interface LangChainAgent {
  name: string;
  tools: string[];
  systemPrompt: string;
}

export class LangChainAdapter {
  private agents: Map<string, LangChainAgent> = new Map();

  registerAgent(agent: LangChainAgent): void {
    this.agents.set(agent.name, agent);
  }

  getAgent(name: string): LangChainAgent | undefined {
    return this.agents.get(name);
  }

  async executeWithChain(agentName: string, request: AIGenerationRequest): Promise<AIGenerationResponse> {
    const agent = this.agents.get(agentName);
    if (!agent) {
      throw new Error(`LangChain agent not found: ${agentName}`);
    }

    const systemPrompt = request.systemPrompt || agent.systemPrompt;
    const fullPrompt = `System: ${systemPrompt}\n\nTools available: ${agent.tools.join(', ')}\n\nUser: ${request.prompt}`;

    return {
      provider: 'langchain',
      model: agentName,
      output: `LangChain response via agent ${agentName}`,
      tokensUsed: fullPrompt.length,
      duration: 0,
      cached: false,
    };
  }

  listAgents(): LangChainAgent[] {
    return Array.from(this.agents.values());
  }
}
