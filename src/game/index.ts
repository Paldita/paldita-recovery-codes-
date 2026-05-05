// filepath: src/game/index.ts
/**
 * Game Building Pipeline
 * 
 * Templates → Scene Generator → Script Generator → Godot Integration
 */

export * from './templates.js';
export { SceneGenerator, Color } from './scene_generator.js';
export { ScriptGenerator } from './script_generator.js';

import { getTemplate, type GameTemplate, type ProjectTemplate } from './templates.js';
import { SceneGenerator } from './scene_generator.js';
import { ScriptGenerator } from './script_generator.js';
import { GodotAdapter } from '../tools/adapters/godot.js';

/**
 * GameProjectBuilder - Full game project generation
 */
export class GameProjectBuilder {
  private sceneGen: SceneGenerator;
  private scriptGen: ScriptGenerator;
  private godot: GodotAdapter;

  constructor() {
    this.sceneGen = new SceneGenerator();
    this.scriptGen = new ScriptGenerator();
    this.godot = new GodotAdapter();
  }

  /**
   * Build a complete game project
   */
  async buildProject(
    outputPath: string,
    template: GameTemplate,
    options?: { runHeadless?: boolean }
  ): Promise<{ success: boolean; errors: string[]; output?: string }> {
    const errors: string[] = [];
    
    try {
      // 1. Get template
      const projectTemplate = getTemplate(template);
      
      // 2. Create project structure
      await this.createProjectStructure(outputPath, projectTemplate);
      
      // 3. Generate scenes
      for (const scene of projectTemplate.scenes) {
        const sceneContent = this.sceneGen.generateScene(scene.nodes[0]);
        await this.writeFile(`${outputPath}/${scene.filename}`, sceneContent);
        
        // Validate
        const validation = this.sceneGen.validateScene(sceneContent);
        if (!validation.valid) {
          errors.push(...validation.errors);
        }
      }
      
      // 4. Generate scripts
      await this.writeFile(`${outputPath}/scripts/main.gd`, this.scriptGen.generateMainScript());
      await this.writeFile(`${outputPath}/scripts/player.gd`, this.scriptGen.generatePlayerScript());
      
      // 5. Run Godot headless if requested
      if (options?.runHeadless) {
        const output = await this.godot.runHeadless(outputPath);
        const parsedErrors = this.godot.checkErrors(output);
        
        if (parsedErrors.length > 0) {
          errors.push(...parsedErrors.map(e => `${e.severity}: ${e.message}`));
        }
      }
      
      return {
        success: errors.length === 0,
        errors,
        output: outputPath
      };
    } catch (error) {
      return {
        success: false,
        errors: [error instanceof Error ? error.message : 'Build failed']
      };
    }
  }

  private async createProjectStructure(path: string, template: ProjectTemplate): Promise<void> {
    const fs = await import('fs');
    const pathModule = await import('path');
    
    // Create directories
    const dirs = [
      path,
      pathModule.join(path, 'scripts'),
      pathModule.join(path, 'assets'),
      pathModule.join(path, 'scenes')
    ];
    
    for (const dir of dirs) {
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
    }
    
    // Write project.godot
    await this.writeFile(pathModule.join(path, 'project.godot'), template.projectFile);
  }

  private async writeFile(path: string, content: string): Promise<void> {
    const fs = await import('fs');
    fs.writeFileSync(path, content, 'utf-8');
  }
}

/**
 * Create a game project builder
 */
export function createGameBuilder(): GameProjectBuilder {
  return new GameProjectBuilder();
}