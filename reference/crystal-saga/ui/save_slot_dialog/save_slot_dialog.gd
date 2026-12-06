extends CanvasLayer
## Modal dialog for selecting a save/load slot (1-3), or 0 for cancel.

signal slot_selected(slot: int)

@export var load_mode: bool = false

@onready var _buttons: Array[Button] = [
	$Panel/Margin/VBox/Slot1Button,
	$Panel/Margin/VBox/Slot2Button,
	$Panel/Margin/VBox/Slot3Button,
]
@onready var _cancel_btn: Button = $Panel/Margin/VBox/CancelButton


func _ready() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS
	for i in range(_buttons.size()):
		var slot_num: int = i + 1
		_buttons[i].pressed.connect(func() -> void: slot_selected.emit(slot_num))
	_cancel_btn.pressed.connect(func() -> void: slot_selected.emit(0))
	refresh()


func _unhandled_input(event: InputEvent) -> void:
	if event.is_action_pressed("ui_cancel"):
		get_viewport().set_input_as_handled()
		slot_selected.emit(0)


func refresh() -> void:
	var first_focus: Button = _cancel_btn
	var found_focus := false
	for i in range(_buttons.size()):
		var slot_num: int = i + 1
		var info: Dictionary = SaveManager.get_slot_info(slot_num)
		if info.is_empty():
			_buttons[i].text = "Slot " + str(slot_num) + ": Empty"
			_buttons[i].disabled = load_mode
		else:
			var scene_label: String = str(info.get("scene_path", "")).get_file().get_basename().capitalize()
			_buttons[i].text = "Slot " + str(slot_num) + ": " + scene_label
			_buttons[i].disabled = false
		if not _buttons[i].disabled and not found_focus:
			first_focus = _buttons[i]
			found_focus = true
	first_focus.grab_focus.call_deferred()
