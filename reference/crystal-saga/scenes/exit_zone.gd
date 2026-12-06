extends Area2D
## Transitions the player to another scene and target spawn point on contact.

@export_file("*.tscn") var target_scene: String = ""
@export var target_spawn_point: String = "default"


func _ready() -> void:
	body_entered.connect(_on_body_entered)


func _on_body_entered(body: Node2D) -> void:
	if body.is_in_group("player") and not target_scene.is_empty():
		SceneManager.change_scene(target_scene, target_spawn_point)
