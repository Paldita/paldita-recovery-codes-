/**
 * Execution Reporting System
 * 
 * Generates comprehensive audit trails and reports for every execution.
 * NO execution goes unreported.
 */

import { promises as fs } from 'node:fs';
import path from 'node:path';
import { WorkerResult } from './worker.js';
import { ExecutionTrace, MockDetectionEngine } from './mock-detection.js';

export interface ExecutionReport {
  reportId: string;
  timestamp: number;
  agentId: string;
  taskId: string;
  state: 'succeeded' | 'failed';
  success: boolean;
  executionTimeMs: number;
  output: unknown;
  error?: string;
  trace: ExecutionTrace;
  mockAnalysis: {
    isMock: boolean;
    patterns: string[];
    probability: number;
  };
  stateTransitions: Array<{ from: string; to: string; timestamp: number }>;
  stepCount: number;
  recommendations: string[];
}

export class ExecutionReportGenerator {
  private reportsDir: string;

  constructor(reportsDir: string = './reports') {
    this.reportsDir = reportsDir;
  }

  /**
   * Generate comprehensive report from worker result
   */
  generateReport(workerResult: WorkerResult): ExecutionReport {
    const mockReport = MockDetectionEngine.generateReport(workerResult.trace);

    return {
      reportId: `report-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      timestamp: workerResult.executedAt,
      agentId: workerResult.agentId,
      taskId: workerResult.taskId,
      state: workerResult.success ? 'succeeded' : 'failed',
      success: workerResult.success,
      executionTimeMs: workerResult.trace.totalDuration,
      output: workerResult.output,
      error: workerResult.error?.message,
      trace: workerResult.trace,
      mockAnalysis: {
        isMock: workerResult.mockAnalysis.isMock,
        patterns: workerResult.mockAnalysis.patterns,
        probability: mockReport.mockProbability,
      },
      stateTransitions: workerResult.trace.stateTransitions,
      stepCount: workerResult.trace.steps.length,
      recommendations: mockReport.recommendations,
    };
  }

  /**
   * Save report to disk
   */
  async saveReport(report: ExecutionReport): Promise<string> {
    try {
      await fs.mkdir(this.reportsDir, { recursive: true });

      const fileName = `execution-${report.agentId}-${report.taskId}-${Date.now()}.json`;
      const filePath = path.join(this.reportsDir, fileName);

      await fs.writeFile(filePath, JSON.stringify(report, null, 2), 'utf-8');

      return filePath;
    } catch (err) {
      console.error('Failed to save report:', err);
      throw err;
    }
  }

  /**
   * Generate execution summary
   */
  generateSummary(reports: ExecutionReport[]): {
    totalExecutions: number;
    successfulCount: number;
    failedCount: number;
    mockDetectedCount: number;
    averageExecutionTimeMs: number;
    successRate: number;
    report: string;
  } {
    const total = reports.length;
    const successful = reports.filter((r) => r.success).length;
    const failed = reports.filter((r) => !r.success).length;
    const mockDetected = reports.filter((r) => r.mockAnalysis.isMock).length;

    const avgTime = total > 0 ? reports.reduce((sum, r) => sum + r.executionTimeMs, 0) / total : 0;
    const successRate = total > 0 ? (successful / total) * 100 : 0;

    const summary = `
=== EXECUTION SUMMARY ===
Total Executions: ${total}
Successful: ${successful}
Failed: ${failed}
Mock Detected: ${mockDetected}
Success Rate: ${successRate.toFixed(2)}%
Average Execution Time: ${avgTime.toFixed(2)}ms

Risk Assessment:
- ${mockDetected > 0 ? `⚠️ CRITICAL: ${mockDetected} mock executions detected` : '✓ No mock executions detected'}
- ${failed > 0 ? `⚠️ ${failed} tasks failed` : '✓ No task failures'}
- ${successRate < 80 ? `⚠️ Success rate below 80%` : '✓ Success rate acceptable'}
`;

    return {
      totalExecutions: total,
      successfulCount: successful,
      failedCount: failed,
      mockDetectedCount: mockDetected,
      averageExecutionTimeMs: avgTime,
      successRate,
      report: summary,
    };
  }

  /**
   * Generate detailed trace visualization
   */
  visualizeTrace(trace: ExecutionTrace): string {
    let visualization = `\n=== EXECUTION TRACE ===\nAgent: ${trace.agentId}\nTask: ${trace.taskId}\nDuration: ${trace.totalDuration}ms\n\n`;

    visualization += 'State Transitions:\n';
    trace.stateTransitions.forEach((transition) => {
      const elapsed = transition.timestamp - trace.startTime;
      visualization += `  [${elapsed}ms] ${transition.from} → ${transition.to}\n`;
    });

    visualization += '\nExecution Steps:\n';
    trace.steps.forEach((step, index) => {
      const elapsed = step.timestamp - trace.startTime;
      const status = step.success ? '✓' : '✗';
      visualization += `  [${elapsed}ms] ${status} ${step.action} (${step.duration}ms)\n`;
      if (step.input) visualization += `      Input: ${JSON.stringify(step.input, null, 2)}\n`;
      if (step.output) visualization += `      Output: ${JSON.stringify(step.output, null, 2)}\n`;
      if (step.error) visualization += `      Error: ${step.error}\n`;
    });

    return visualization;
  }

  /**
   * Load and analyze reports from disk
   */
  async loadReports(filterAgentId?: string): Promise<ExecutionReport[]> {
    try {
      const files = await fs.readdir(this.reportsDir);
      const reportFiles = files.filter((f) => f.startsWith('execution-') && f.endsWith('.json'));

      const reports: ExecutionReport[] = [];
      for (const file of reportFiles) {
        try {
          const content = await fs.readFile(path.join(this.reportsDir, file), 'utf-8');
          const report = JSON.parse(content) as ExecutionReport;

          if (!filterAgentId || report.agentId === filterAgentId) {
            reports.push(report);
          }
        } catch (err) {
          console.error(`Failed to load report ${file}:`, err);
        }
      }

      return reports;
    } catch (err) {
      console.error('Failed to load reports:', err);
      return [];
    }
  }

  /**
   * Generate audit log entry
   */
  generateAuditLog(report: ExecutionReport): {
    timestamp: string;
    level: 'INFO' | 'WARN' | 'ERROR';
    message: string;
  } {
    let level: 'INFO' | 'WARN' | 'ERROR' = 'INFO';
    let message = `Task ${report.taskId} by agent ${report.agentId}: `;

    if (report.mockAnalysis.isMock) {
      level = 'ERROR';
      message += `MOCK DETECTED (${report.mockAnalysis.patterns.join(', ')})`;
    } else if (!report.success) {
      level = 'ERROR';
      message += `FAILED - ${report.error}`;
    } else {
      message += `SUCCESS (${report.executionTimeMs}ms)`;
    }

    return {
      timestamp: new Date(report.timestamp).toISOString(),
      level,
      message,
    };
  }

  /**
   * Export all reports as CSV
   */
  async exportAsCSV(reports: ExecutionReport[], filePath: string): Promise<void> {
    const headers = [
      'reportId',
      'timestamp',
      'agentId',
      'taskId',
      'state',
      'success',
      'executionTimeMs',
      'isMock',
      'mockPatterns',
      'stepCount',
      'error',
    ];

    const rows = reports.map((r) => [
      r.reportId,
      new Date(r.timestamp).toISOString(),
      r.agentId,
      r.taskId,
      r.state,
      r.success ? 'yes' : 'no',
      r.executionTimeMs,
      r.mockAnalysis.isMock ? 'yes' : 'no',
      r.mockAnalysis.patterns.join(';'),
      r.stepCount,
      r.error || '',
    ]);

    const csv =
      [headers, ...rows.map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))].join(
        '\n',
      ) + '\n';

    await fs.writeFile(filePath, csv, 'utf-8');
  }
}
