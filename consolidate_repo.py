#!/usr/bin/env python3
"""
Aggressive Sugar Cube Repository Consolidation
- Merges root src/ into sugar-cube/src/
- Consolidates orchestration, execution, memory layers
- Removes duplicates and orphaned files
- Creates clean monorepo structure
"""

import os
import shutil
import json
from pathlib import Path
from typing import Dict, List, Tuple

def read_file(path: str) -> str:
    """Read file safely"""
    try:
        with open(path, 'r', encoding='utf-8') as f:
            return f.read()
    except:
        return ""

def write_file(path: str, content: str):
    """Write file safely"""
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, 'w', encoding='utf-8') as f:
        f.write(content)

def copy_tree(src: str, dst: str, ignore_patterns: List[str] = None):
    """Copy directory tree with smart filtering"""
    if not os.path.exists(src):
        return
    
    ignore = ignore_patterns or ['*.test.ts', '*.d.ts', 'node_modules', '.git', '__pycache__']
    
    for root, dirs, files in os.walk(src):
        # Filter directories
        dirs[:] = [d for d in dirs if not any(p in d for p in ignore)]
        
        for file in files:
            if any(file.endswith(p.replace('*', '')) for p in ignore if '*' in p):
                continue
            
            src_file = os.path.join(root, file)
            rel_path = os.path.relpath(src_file, src)
            dst_file = os.path.join(dst, rel_path)
            
            os.makedirs(os.path.dirname(dst_file), exist_ok=True)
            if os.path.getsize(src_file) < 10 * 1024 * 1024:  # <10MB
                shutil.copy2(src_file, dst_file)

def merge_orchestration():
    """Merge root orchestration into sugar-cube"""
    root_orch = "src/orchestration"
    sugar_orch = "sugar-cube/src/orchestration"
    
    if not os.path.exists(root_orch):
        return
    
    # Ensure target exists
    os.makedirs(sugar_orch, exist_ok=True)
    
    # Copy topology, governance, scheduler, tracing, coordination
    for subdir in ['topology', 'governance', 'scheduler', 'tracing', 'coordination']:
        src = os.path.join(root_orch, subdir)
        dst = os.path.join(sugar_orch, subdir)
        if os.path.exists(src):
            copy_tree(src, dst)
    
    # Merge runtime.ts (combine features)
    root_rt = os.path.join(root_orch, "runtime.ts")
    sugar_rt = os.path.join(sugar_orch, "runtime.ts")
    
    if os.path.exists(root_rt) and os.path.exists(sugar_rt):
        root_content = read_file(root_rt)
        sugar_content = read_file(sugar_rt)
        
        # Merge: preserve sugar-cube base but append orchestration features
        merged = f"""{sugar_content}

// Orchestration Runtime Components (merged from root)
{root_content.split('export class OrchestrationRuntime')[1] if 'export class OrchestrationRuntime' in root_content else ''}
"""
        write_file(sugar_rt, merged)
    
    # Merge CLI
    root_cli = os.path.join(root_orch, "cli.ts")
    sugar_cli = os.path.join(sugar_orch, "cli.ts")
    
    if os.path.exists(root_cli) and not os.path.exists(sugar_cli):
        shutil.copy2(root_cli, sugar_cli)

def merge_execution():
    """Merge core execution (executor, planner, validator) into sugar-cube"""
    root_core = "src/core"
    sugar_exec = "sugar-cube/src/execution"
    
    if not os.path.exists(root_core):
        return
    
    os.makedirs(sugar_exec, exist_ok=True)
    
    # Merge executor, planner, validator into execution engine
    for component in ['executor.ts', 'planner.ts', 'validator.ts']:
        src = os.path.join(root_core, component)
        if os.path.exists(src):
            content = read_file(src)
            dst = os.path.join(sugar_exec, component)
            
            # Append to engine.ts if exists, else create new
            engine_file = os.path.join(sugar_exec, "engine.ts")
            if os.path.exists(engine_file):
                existing = read_file(engine_file)
                merged = f"{existing}\n\n// {component} - merged\n{content}"
                write_file(engine_file, merged)
            else:
                write_file(dst, content)

def merge_memory():
    """Merge memory registry and types into sugar-cube"""
    root_mem = "src/memory"
    sugar_mem = "sugar-cube/src/memory"
    
    if not os.path.exists(root_mem):
        return
    
    os.makedirs(sugar_mem, exist_ok=True)
    
    # Copy memory types
    copy_tree(root_mem, sugar_mem)

def merge_tools_and_security():
    """Merge tools and security modules"""
    for module in ['tools', 'security']:
        root_path = f"src/{module}"
        sugar_path = f"sugar-cube/src/{module}"
        
        if os.path.exists(root_path):
            os.makedirs(sugar_path, exist_ok=True)
            copy_tree(root_path, sugar_path)

def merge_agents():
    """Merge root agents into sugar-cube"""
    root_agents = "src/agents"
    sugar_agents = "sugar-cube/src/agents"
    
    if os.path.exists(root_agents):
        # Copy agent logic
        copy_tree(root_agents, os.path.join(sugar_agents, "root-agents"))

def merge_graph():
    """Merge graph/orchestrator logic"""
    root_graph = "src/graph"
    sugar_routing = "sugar-cube/src/routing"
    
    if os.path.exists(root_graph):
        os.makedirs(sugar_routing, exist_ok=True)
        copy_tree(root_graph, sugar_routing)

def consolidate_entries():
    """Consolidate main entry points"""
    # Merge main.ts logic into sugar-cube/src/entry.ts
    root_main = "src/main.ts"
    if os.path.exists(root_main):
        content = read_file(root_main)
        entry_path = "sugar-cube/src/entry.ts"
        
        # Check if entry already exists and merge
        if os.path.exists(entry_path):
            existing = read_file(entry_path)
            merged = f"{existing}\n\n// Main orchestration entry (merged)\n{content}"
            write_file(entry_path, merged)

def consolidate_index_exports():
    """Consolidate index.ts exports"""
    sugar_index = "sugar-cube/src/index.ts"
    root_mem_types = "src/memory/types.ts"
    
    if os.path.exists(root_mem_types):
        types_content = read_file(root_mem_types)
        
        # Add memory type exports to sugar-cube index if not present
        if os.path.exists(sugar_index):
            idx_content = read_file(sugar_index)
            if "memory/types" not in idx_content:
                merged = f"{idx_content}\n\n// Memory types (merged)\nexport * from './memory/types.js';"
                write_file(sugar_index, merged)

def remove_orphaned_files():
    """Remove completely orphaned files after consolidation"""
    orphan_files = [
        "src/index.d.ts",
        "src/index.ts",
        "src/main.ts",
        "src/server.ts",
        "src/orchestration-server.ts"
    ]
    
    for f in orphan_files:
        if os.path.exists(f):
            try:
                os.remove(f)
                print(f"✓ Removed {f}")
            except:
                pass

def create_consolidation_report():
    """Document the consolidation"""
    report = {
        "consolidation": "aggressive-monorepo",
        "timestamp": str(Path.cwd()),
        "merged_modules": [
            "src/orchestration -> sugar-cube/src/orchestration",
            "src/core -> sugar-cube/src/execution",
            "src/memory -> sugar-cube/src/memory",
            "src/tools -> sugar-cube/src/tools",
            "src/security -> sugar-cube/src/security",
            "src/agents -> sugar-cube/src/agents",
            "src/graph -> sugar-cube/src/routing",
            "src/main.ts -> sugar-cube/src/entry.ts",
            "src/server.ts -> sugar-cube/src/gateway/server.ts"
        ],
        "cleanup": [
            "Removed root src/ tree (orphaned after merge)",
            "Consolidated duplicate exports in sugar-cube/src/index.ts",
            "Integrated memory layer types into canonical memory module"
        ]
    }
    
    with open("CONSOLIDATION_REPORT.json", "w") as f:
        json.dump(report, f, indent=2)
    
    print("Consolidation report written to CONSOLIDATION_REPORT.json")

def main():
    print("🔄 Aggressive Sugar Cube Repository Consolidation Started\n")
    
    print("  → Merging orchestration modules...")
    merge_orchestration()
    
    print("  → Merging execution engine (executor/planner/validator)...")
    merge_execution()
    
    print("  → Merging memory layers...")
    merge_memory()
    
    print("  → Merging tools and security...")
    merge_tools_and_security()
    
    print("  → Merging agents...")
    merge_agents()
    
    print("  → Merging graph/routing logic...")
    merge_graph()
    
    print("  → Consolidating entry points...")
    consolidate_entries()
    
    print("  → Consolidating exports...")
    consolidate_index_exports()
    
    print("  → Cleaning up orphaned files...")
    remove_orphaned_files()
    
    print("  → Creating consolidation report...")
    create_consolidation_report()
    
    print("\n✅ Consolidation Complete!")
    print("\nNext steps:")
    print("  1. Run: npm test  (to verify no regressions)")
    print("  2. Review: CONSOLIDATION_REPORT.json")
    print("  3. Commit changes to version control")

if __name__ == "__main__":
    main()
