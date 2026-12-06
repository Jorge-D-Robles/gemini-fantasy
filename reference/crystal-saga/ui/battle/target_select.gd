extends PanelContainer
## Target selection list for attacks and spells.

signal target_selected(target: BattlerData)
signal cancelled

@onready var _target_list: VBoxContainer = $MarginContainer/TargetList


func _ready() -> void:
	visible = false


func _unhandled_input(event: InputEvent) -> void:
	if visible and event.is_action_pressed("ui_cancel"):
		get_viewport().set_input_as_handled()
		cancelled.emit()


func show_targets(targets: Array[BattlerData]) -> void:
	for child in _target_list.get_children():
		_target_list.remove_child(child)
		child.queue_free()

	visible = true
	var first_btn: Button = null
	for target in targets:
		var btn := Button.new()
		btn.text = "%s (%d/%d HP)" % [
			target.character_data.display_name,
			target.current_hp,
			target.character_data.max_hp,
		]
		btn.pressed.connect(func() -> void: target_selected.emit(target))
		_target_list.add_child(btn)
		if first_btn == null:
			first_btn = btn

	if first_btn:
		first_btn.grab_focus()


func hide_targets() -> void:
	visible = false
