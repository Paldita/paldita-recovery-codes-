#!/usr/bin/env node

const { execSync } = require('child_process');
const path = require('path');
const fs = require('fs');

const baseDir = 'c:/Users/Dell/OneDrive/Desktop/New folder/sugar-cube';
const logFile = 'c:/Users/Dell/OneDrive/Desktop/New folder/clone-log.txt';

let log = '';

const writeLog = (msg) => {
  console.log(msg);
  log += msg + '\n';
};

const repos = [
  {
    url: 'https://github.com/chauncygu/collection-claude-code-source-code',
    target: path.join(baseDir, 'claude-code'),
    name: 'Claude Code'
  },
  {
    url: 'https://github.com/paperclipai/paperclip',
    target: path.join(baseDir, 'paperclip'),
    name: 'Paperclip'
  }
];

for (const repo of repos) {
  try {
    writeLog(`\n📦 Cloning ${repo.name}...`);
    writeLog(`   URL: ${repo.url}`);
    writeLog(`   Target: ${repo.target}`);
    
    // Remove target if empty
    if (fs.existsSync(repo.target)) {
      const files = fs.readdirSync(repo.target);
      if (files.length === 0) {
        fs.rmdirSync(repo.target);
        writeLog(`   Removed empty directory`);
      }
    }
    
    const cmd = `git clone ${repo.url} "${repo.target}"`;
    writeLog(`   Running: ${cmd}`);
    
    try {
      execSync(cmd, {
        cwd: baseDir,
        stdio: 'pipe',
        timeout: 300000
      });
      writeLog(`✅ ${repo.name} cloned successfully`);
    } catch (err) {
      writeLog(`⚠️ Git output: ${err.toString()}`);
    }
    
    // Verify
    if (fs.existsSync(repo.target)) {
      const files = fs.readdirSync(repo.target);
      writeLog(`   Folder contains ${files.length} items`);
    }
  } catch (err) {
    writeLog(`❌ Failed to clone ${repo.name}: ${err.message}`);
  }
}

writeLog('\n✅ Clone operations complete');
fs.writeFileSync(logFile, log, 'utf-8');
writeLog(`\n📄 Log saved to: ${logFile}`);
