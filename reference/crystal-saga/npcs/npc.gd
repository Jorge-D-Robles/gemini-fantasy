extends CharacterBody2D
class_name NPC
## An overworld NPC that emits interacted(npc) when the player presses interact nearby.

signal interacted(npc: NPC)

@export var npc_data: NPCData

var _player_in_range: bool = false

@onready var _sprite: Sprite2D = $Sprite
@onready var _prompt: Label = $InteractionPrompt
@onready var _zone: Area2D = $InteractionZone


func _ready() -> void:
	add_to_group("npcs")
	_zone.body_entered.connect(_on_body_entered)
	_zone.body_exited.connect(_on_body_exited)
	_prompt.visible = false
	if npc_data and npc_data.sprite:
		_sprite.texture = npc_data.sprite
	elif not npc_data:
		push_warning("NPC '%s' has no NPCData assigned; interaction disabled." % name)


func _unhandled_input(event: InputEvent) -> void:
	if not npc_data or not _player_in_range:
		return
	if event.is_action_pressed("interact"):
		interacted.emit(self)
		get_viewport().set_input_as_handled()


func _on_body_entered(body: Node2D) -> void:
	if not npc_data:
		return
	if body.is_in_group("player"):
		_player_in_range = true
		_prompt.visible = true


func _on_body_exited(body: Node2D) -> void:
	if body.is_in_group("player"):
		_player_in_range = false
		_prompt.visible = false
