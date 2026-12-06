extends StaticBody2D
## A locked boss room door that opens when the player carries the required key item.

@export var required_item_id: String = "crystal_key"
@export var unlock_message: String = "The door is sealed. You need the Crystal Key."
@export var open_message: String = "The Crystal Key unlocks the ancient seal!"
@export var scene_key: String = "crystal_cavern"
@export var door_id: String = "boss_door"

var is_unlocked: bool = false
var _player_in_range: bool = false

@onready var _sprite: Sprite2D = $Sprite
@onready var _collision: CollisionShape2D = $CollisionShape2D
@onready var _zone: Area2D = $InteractionZone
@onready var _prompt: Label = $InteractionPrompt


func _ready() -> void:
	_zone.body_entered.connect(_on_body_entered)
	_zone.body_exited.connect(_on_body_exited)
	_prompt.visible = false
	if GameManager.has_flag(GameManager.make_world_flag(scene_key, door_id, "unlocked")):
		_unlock_silent()


func _unhandled_input(event: InputEvent) -> void:
	if not _player_in_range or is_unlocked:
		return
	if event.is_action_pressed("interact"):
		_try_open()
		get_viewport().set_input_as_handled()


func _try_open() -> void:
	if required_item_id.is_empty() or InventoryManager.has_item(required_item_id):
		GameManager.set_flag(GameManager.make_world_flag(scene_key, door_id, "unlocked"))
		_unlock_silent()
		print(open_message)
	else:
		print(unlock_message)


func _unlock_silent() -> void:
	is_unlocked = true
	_sprite.visible = false
	_collision.set_deferred("disabled", true)
	_prompt.visible = false


func _on_body_entered(body: Node2D) -> void:
	if body.is_in_group("player") and not is_unlocked:
		_player_in_range = true
		_prompt.visible = true


func _on_body_exited(body: Node2D) -> void:
	if body.is_in_group("player"):
		_player_in_range = false
		_prompt.visible = false
