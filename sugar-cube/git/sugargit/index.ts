/**
 * SugarGit Module
 * Git platform with AI-powered features
 */

export {
  generateCommitMessage,
  createAutoCommit,
  reviewPushForIssues,
  saveGhostWorkspaceAsBranch,
  rollbackToCommit,
  enableGitHubSync,
  type GitCommit,
  type GitBranch,
  type CodeReview,
} from './ai-commits.js';
