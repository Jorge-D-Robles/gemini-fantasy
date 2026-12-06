extends Control
## Scrolling credits screen that returns cleanly to the title screen.

var _is_leaving: bool = false

@onready var _credits_label: Label = $CreditsLabel


func _ready() -> void:
	_credits_label.text = (
		"CRYSTAL SAGA\n\n"
		+ "Gemini Fantasy Godot 4 JRPG Tutorial\n"
		+ "Modules 01 - 30 Reference Project\n\n"
		+ "Engine: Godot 4\n"
		+ "Thank you for playing!"
	)
	await get_tree().process_frame
	if not is_inside_tree():
		return
	var viewport_h: float = get_viewport_rect().size.y
	_credits_label.position.y = viewport_h
	var target_y: float = -_credits_label.size.y
	var tween := create_tween()
	tween.tween_property(_credits_label, "position:y", target_y, 10.0)
	tween.finished.connect(_leave_to_title)


func _unhandled_input(event: InputEvent) -> void:
	if _is_leaving:
		return
	if event.is_action_pressed("ui_cancel") or event.is_action_pressed("ui_accept"):
		get_viewport().set_input_as_handled()
		_leave_to_title()


func _leave_to_title() -> void:
	if _is_leaving or not is_inside_tree():
		return
	_is_leaving = true
	SceneManager.change_scene("res://ui/title_screen/title_screen.tscn")
