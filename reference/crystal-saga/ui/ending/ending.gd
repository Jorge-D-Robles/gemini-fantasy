extends Control
## The victory ending scene.

var _can_skip: bool = false
var _is_leaving: bool = false


func _ready() -> void:
	MusicManager.play_music("res://audio/music/ending_theme.ogg")

	var label := $StoryText as RichTextLabel
	label.text = "[center]The Crystal Guardian falls, and the cavern fills with light.\n\n"
	label.text += "The ancient crystals hum with renewed energy.\n\n"
	label.text += "Aiden and Lira emerge from the cavern,\n"
	label.text += "the fragments of memory swirling around them.\n\n"
	label.text += "The world is safe... for now.\n\n"
	label.text += "[i]Press Enter or Escape to continue...[/i][/center]"

	await get_tree().create_timer(1.5).timeout
	if is_inside_tree():
		_can_skip = true


func _unhandled_input(event: InputEvent) -> void:
	if not _can_skip or _is_leaving:
		return
	if event.is_action_pressed("ui_accept") or event.is_action_pressed("ui_cancel") or event.is_action_pressed("interact"):
		_is_leaving = true
		get_viewport().set_input_as_handled()
		SceneManager.change_scene("res://ui/credits/credits.tscn")
