// filepath: src/game/script_generator.ts
/**
 * Script Generator - Creates minimal working GDScript
 */
export class ScriptGenerator {
  /**
   * Generate a main script
   */
  generateMainScript(): string {
    return `extends Node2D

# Game state
var score: int = 0
var game_over: bool = false

func _ready() -> void:
	print("Game initialized")
	$UI/ScoreLabel.text = "Score: 0"

func _process(delta: float) -> void:
	if not game_over:
		# Update game logic here
		pass

func _on_player_died() -> void:
	game_over = true
	print("Game Over!")
	$UI/GameOverPanel.visible = true

func add_score(points: int) -> void:
	score += points
	$UI/ScoreLabel.text = "Score: " + str(score)

func _on_restart_pressed() -> void:
	get_tree().reload_current_scene()
`;
  }

  /**
   * Generate a player script
   */
  generatePlayerScript(): string {
    return `extends CharacterBody2D

# Movement
@export var speed: float = 200.0
@export var jump_velocity: float = -400.0

# Physics
var gravity: float = 980.0
var is_on_floor_var: bool = false

func _physics_process(delta: float) -> void:
	# Apply gravity
	if not is_on_floor():
		velocity.y += gravity * delta
	
	# Get input direction
	var direction := Input.get_axis("ui_left", "ui_right")
	
	# Flip sprite
	if direction != 0:
		$Sprite.flip_h = direction < 0
	
	# Apply movement
	velocity.x = direction * speed
	
	# Jump
	if Input.is_action_just_pressed("ui_accept") and is_on_floor():
		velocity.y = jump_velocity
	
	move_and_slide()

func _on_hurtbox_area_entered(area: Area2D) -> void:
	# Handle damage
	queue_free()
	get_parent()._on_player_died()
`;
  }

  /**
   * Generate a simple game script
   */
  generateSimpleGameScript(): string {
    return `extends Node2D

var player: Node2D
var enemies: Array[Node] = []
var score: int = 0

func _ready() -> void:
	player = $Player
	print("Game ready")

func _process(delta: float) -> void:
	# Spawn enemies
	if randf() < 0.01:
		spawn_enemy()
	
	# Update enemies
	for enemy in enemies:
		enemy.position.x -= 100 * delta
		if enemy.position.x < -50:
			enemy.queue_free()
			enemies.erase(enemy)

func spawn_enemy() -> void:
	var enemy = Node2D.new()
	enemy.name = "Enemy"
	enemy.position = Vector2(700, randf() * 500)
	add_child(enemy)
	enemies.append(enemy)

func _on_player_hit() -> void:
	print("Player hit!")
	player.queue_free()
`;
  }

  /**
   * Validate script has no broken references
   */
  validateScript(script: string): { valid: boolean; errors: string[] } {
    const errors: string[] = [];
    
    // Check for undefined node references
    const nodeRefs = script.match(/\$([A-Z][a-zA-Z0-9_]+)/g);
    if (nodeRefs) {
      // In a real implementation, we'd check against the scene
      // For now, just warn about potential issues
      for (const ref of nodeRefs) {
        const nodeName = ref.slice(1);
        if (!script.includes(`name="${nodeName}"`)) {
          errors.push(`Potential broken reference: ${ref}`);
        }
      }
    }
    
    // Check for unclosed functions
    const funcMatches = script.match(/func\s+\w+\s*\(/g) || [];
    const endFuncMatches = script.match(/^func\s+/gm) || [];
    if (funcMatches.length !== endFuncMatches.length) {
      errors.push('Mismatched function definitions');
    }
    
    return {
      valid: errors.length === 0,
      errors
    };
  }
}