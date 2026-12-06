extends CanvasLayer
## Displays typewriter NPC/cutscene dialogue and optional branching choices.

signal dialogue_started
signal line_advanced
signal choice_made(choice_index: int)
signal dialogue_finished

@export var characters_per_second: float = 40.0

var _lines: Array[DialogueLine] = []
var _current_line_index: int = 0
var _is_typing: bool = false
var _current_tween: Tween = null

@onready var _panel: PanelContainer = $PanelContainer
@onready var _speaker_label: Label = $PanelContainer/MarginContainer/VBoxContainer/SpeakerLabel
@onready var _text_label: RichTextLabel = $PanelContainer/MarginContainer/VBoxContainer/TextLabel
@onready var _choices_container: VBoxContainer = $PanelContainer/MarginContainer/VBoxContainer/ChoicesContainer


func _ready() -> void:
	_panel.visible = false
	_choices_container.visible = false


func _unhandled_input(event: InputEvent) -> void:
	if not _panel.visible:
		return

	if _choices_container.visible:
		if event.is_action_pressed("interact") and not event.is_action_pressed("ui_accept"):
			var focused := get_viewport().gui_get_focus_owner()
			if focused is BaseButton and _choices_container.is_ancestor_of(focused):
				focused.pressed.emit()
			get_viewport().set_input_as_handled()
		elif event.is_action_pressed("interact") or event.is_action_pressed("ui_accept"):
			get_viewport().set_input_as_handled()
		return

	if event.is_action_pressed("interact") or event.is_action_pressed("ui_accept"):
		get_viewport().set_input_as_handled()
		if _is_typing:
			_skip_typing()
		else:
			_advance()


func start_dialogue(lines: Array[DialogueLine]) -> void:
	if lines.is_empty():
		return
	_lines = lines
	_current_line_index = 0
	_panel.visible = true
	_clear_choices()
	dialogue_started.emit()
	_show_current_line()


func force_close() -> void:
	if not _panel.visible:
		return
	if _current_tween and _current_tween.is_valid():
		_current_tween.kill()
	_is_typing = false
	_clear_choices()
	_close()


func _show_current_line() -> void:
	var line: DialogueLine = _lines[_current_line_index]
	_speaker_label.text = line.speaker_name
	_speaker_label.visible = not line.speaker_name.is_empty()
	_text_label.text = line.text
	_text_label.visible_ratio = 0.0
	_clear_choices()
	_start_typing()


func _start_typing() -> void:
	_is_typing = true
	var char_count: int = _text_label.get_total_character_count()
	var duration: float = maxf(float(char_count) / maxf(1.0, characters_per_second), 0.05)

	if _current_tween and _current_tween.is_valid():
		_current_tween.kill()

	_current_tween = create_tween()
	_current_tween.tween_property(_text_label, "visible_ratio", 1.0, duration)
	_current_tween.finished.connect(_on_typing_finished)


func _skip_typing() -> void:
	if _current_tween and _current_tween.is_valid():
		_current_tween.kill()
	_text_label.visible_ratio = 1.0
	_on_typing_finished()


func _on_typing_finished() -> void:
	_is_typing = false
	if _current_line_index < _lines.size():
		var line: DialogueLine = _lines[_current_line_index]
		if not line.choices.is_empty():
			_show_choices(line.choices)


func _show_choices(choices: Array[String]) -> void:
	_clear_choices()
	_choices_container.visible = true
	for i in choices.size():
		var btn := Button.new()
		btn.text = choices[i]
		btn.pressed.connect(_on_choice_pressed.bind(i))
		_choices_container.add_child(btn)
	if _choices_container.get_child_count() > 0:
		_choices_container.get_child(0).call_deferred("grab_focus")


func _on_choice_pressed(index: int) -> void:
	_clear_choices()
	_advance()
	choice_made.emit(index)


func _clear_choices() -> void:
	_choices_container.visible = false
	for child in _choices_container.get_children():
		child.queue_free()


func _advance() -> void:
	_current_line_index += 1
	line_advanced.emit()
	if _current_line_index >= _lines.size():
		_close()
	else:
		_show_current_line()


func _close() -> void:
	_panel.visible = false
	_lines.clear()
	_current_line_index = 0
	dialogue_finished.emit()
