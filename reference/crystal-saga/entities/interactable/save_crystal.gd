extends StaticBody2D
## A save crystal. Restores the party and lets the player save their game.

var _player_in_range: bool = false

@onready var _prompt: Label = $InteractionPrompt
@onready var _zone: Area2D = $InteractionZone


func _ready() -> void:
	_zone.body_entered.connect(_on_body_entered)
	_zone.body_exited.connect(_on_body_exited)
	_prompt.visible = false


func _unhandled_input(event: InputEvent) -> void:
	if not _player_in_range:
		return
	if event.is_action_pressed("interact"):
		_activate()
		get_viewport().set_input_as_handled()


func _activate() -> void:
	var player := get_tree().get_first_node_in_group("player")
	if player and player.has_method("start_interaction"):
		player.start_interaction()
	get_tree().paused = true

	var dialog: CanvasLayer = preload("res://ui/save_slot_dialog/save_slot_dialog.tscn").instantiate()
	var host: Node = get_tree().current_scene if get_tree().current_scene else self
	host.add_child(dialog)
	var slot: int = await dialog.slot_selected
	dialog.queue_free()

	get_tree().paused = false
	if player and player.has_method("end_interaction"):
		player.end_interaction()

	if slot == 0:
		return
	for member in PartyManager.get_members():
		member.current_hp = member.max_hp
		member.current_mp = member.max_mp
	SaveManager.save_game(slot)
	print("Party restored and saved to slot " + str(slot) + "!")


func _on_body_entered(body: Node2D) -> void:
	if body.is_in_group("player"):
		_player_in_range = true
		_prompt.visible = true


func _on_body_exited(body: Node2D) -> void:
	if body.is_in_group("player"):
		_player_in_range = false
		_prompt.visible = false
