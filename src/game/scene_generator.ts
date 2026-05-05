// filepath: src/game/scene_generator.ts
import type { NodeTemplate } from './templates.js';

/**
 * Scene Generator - Creates valid .tscn files
 */
export class SceneGenerator {
  /**
   * Generate a .tscn file from node template
   */
  generateScene(rootNode: NodeTemplate): string {
    const lines: string[] = [
      `[gd_scene load_steps=2 format=3]`,
      '',
      `[ext_resource type="Script" path="res://scripts/main.gd" id="1"]`,
      ''
    ];

    // Generate node definitions
    this.generateNode(rootNode, lines, 0, []);
    
    return lines.join('\n');
  }

  private generateNode(node: NodeTemplate, lines: string[], depth: number, path: string[]): void {
    const indent = '  '.repeat(depth);
    const nodePath = [...path, node.name].join('/');
    
    // Node header
    lines.push(`${indent}[node name="${node.name}" type="${node.type}"]`);
    
    // Properties
    if (node.properties) {
      for (const [key, value] of Object.entries(node.properties)) {
        if (value instanceof Color) {
          lines.push(`${indent}${key} = Color(${value.r}, ${value.g}, ${value.b}, ${value.a})`);
        } else if (typeof value === 'number') {
          lines.push(`${indent}${key} = ${value}`);
        } else if (typeof value === 'string') {
          lines.push(`${indent}${key} = "${value}"`);
        } else if (typeof value === 'boolean') {
          lines.push(`${indent}${key} = ${value}`);
        } else if (typeof value === 'object' && value !== null) {
          lines.push(`${indent}${key} = ${JSON.stringify(value)}`);
        }
      }
    }
    
    lines.push('');
    
    // Children
    if (node.children) {
      for (const child of node.children) {
        this.generateNode(child, lines, depth + 1, [...path, node.name]);
      }
    }
  }

  /**
   * Validate scene structure
   */
  validateScene(scene: string): { valid: boolean; errors: string[] } {
    const errors: string[] = [];
    
    // Check required format
    if (!scene.includes('[gd_scene')) {
      errors.push('Missing [gd_scene] header');
    }
    
    // Check for node definitions
    const nodeMatches = scene.match(/\[node name="([^"]+)" type="([^"]+)"\]/g);
    if (!nodeMatches || nodeMatches.length === 0) {
      errors.push('No node definitions found');
    }
    
    // Check for balanced brackets
    const openBrackets = (scene.match(/\[/g) || []).length;
    const closeBrackets = (scene.match(/\]/g) || []).length;
    if (openBrackets !== closeBrackets) {
      errors.push('Unbalanced brackets');
    }
    
    return {
      valid: errors.length === 0,
      errors
    };
  }
}

// Simple Color class for Godot exports
class Color {
  constructor(
    public readonly r: number,
    public readonly g: number,
    public readonly b: number,
    public readonly a: number = 1.0
  ) {}
}

export { Color };