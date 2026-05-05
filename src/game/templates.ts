// filepath: src/game/templates.ts
/**
 * Game Project Templates
 * Supports: 2D, 2.5D, basic 3D
 */

export type GameTemplate = '2d' | '2.5d' | '3d';

export interface ProjectTemplate {
  name: string;
  template: GameTemplate;
  projectFile: string;
  scenes: SceneTemplate[];
}

export interface SceneTemplate {
  name: string;
  filename: string;
  nodes: NodeTemplate[];
}

export interface NodeTemplate {
  type: string;
  name: string;
  properties?: Record<string, unknown>;
  children?: NodeTemplate[];
}

export const templates: Record<GameTemplate, ProjectTemplate> = {
  '2d': {
    name: '2D Platformer',
    template: '2d',
    projectFile: `; Engine configuration file.
config_version=5

[application]
config/name=2D Game
run/main_scene="res://main.tscn"
config/features=PackedStringArray("4.2", "Forward Plus")
config/icon="res://icon.svg"

[display]
window/size/viewport_width=1280
window/size/viewport_height=720
window/stretch/mode="canvas_items"

[rendering]
renderer/rendering_method="gl_compatibility"
textures/canvas_textures/default_texture_filter/filter=0
`,
    scenes: [
      {
        name: 'main',
        filename: 'main.tscn',
        nodes: [
          { type: 'Node2D', name: 'Main', children: [
            { type: 'Node2D', name: 'Background' },
            { type: 'Node2D', name: 'Game' },
            { type: 'CanvasLayer', name: 'UI' }
          ]}
        ]
      },
      {
        name: 'player',
        filename: 'player.tscn',
        nodes: [
          { type: 'CharacterBody2D', name: 'Player', children: [
            { type: 'Sprite2D', name: 'Sprite', properties: { mod: { r: 1, g: 1, b: 1, a: 1 } } },
            { type: 'CollisionShape2D', name: 'Collision' }
          ]}
        ]
      }
    ]
  },
  '2.5d': {
    name: '2.5D Game',
    template: '2.5d',
    projectFile: `; Engine configuration file.
config_version=5

[application]
config/name=2.5D Game
run/main_scene="res://main.tscn"
config/features=PackedStringArray("4.2", "Forward Plus")
config/icon="res://icon.svg"

[display]
window/size/viewport_width=1280
window/size/viewport_height=720
window/stretch/mode="canvas_items"

[rendering]
renderer/rendering_method="gl_compatibility"
textures/canvas_textures/default_texture_filter/filter=0
`,
    scenes: [
      {
        name: 'main',
        filename: 'main.tscn',
        nodes: [
          { type: 'Node2D', name: 'Main', children: [
            { type: 'Node2D', name: 'Background' },
            { type: 'Node2D', name: 'Midground', properties: { z_index: 1 } },
            { type: 'Node2D', name: 'Foreground', properties: { z_index: 2 } },
            { type: 'Node2D', name: 'Game' },
            { type: 'CanvasLayer', name: 'UI' }
          ]}
        ]
      },
      {
        name: 'player',
        filename: 'player.tscn',
        nodes: [
          { type: 'CharacterBody2D', name: 'Player', children: [
            { type: 'Sprite2D', name: 'Sprite' },
            { type: 'CollisionShape2D', name: 'Collision' },
            { type: 'Node2D', name: 'Shadow', properties: { z_index: -1 } }
          ]}
        ]
      }
    ]
  },
  '3d': {
    name: '3D Game',
    template: '3d',
    projectFile: `; Engine configuration file.
config_version=5

[application]
config/name=3D Game
run/main_scene="res://main.tscn"
config/features=PackedStringArray("4.2", "Forward Plus")
config/icon="res://icon.svg"

[display]
window/size/viewport_width=1280
window/size/viewport_height=720

[rendering]
renderer/rendering_method="gl_compatibility"
textures/canvas_textures/default_texture_filter/filter=0
`,
    scenes: [
      {
        name: 'main',
        filename: 'main.tscn',
        nodes: [
          { type: 'Node3D', name: 'Main', children: [
            { type: 'WorldEnvironment', name: 'Environment' },
            { type: 'DirectionalLight3D', name: 'Light' },
            { type: 'Camera3D', name: 'Camera' },
            { type: 'Node3D', name: 'Game' }
          ]}
        ]
      },
      {
        name: 'player',
        filename: 'player.tscn',
        nodes: [
          { type: 'CharacterBody3D', name: 'Player', children: [
            { type: 'MeshInstance3D', name: 'Mesh' },
            { type: 'CollisionShape3D', name: 'Collision' },
            { type: 'Camera3D', name: 'Camera' }
          ]}
        ]
      }
    ]
  }
};

export function getTemplate(type: GameTemplate): ProjectTemplate {
  return templates[type];
}