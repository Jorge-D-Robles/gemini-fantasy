extends PanelContainer
## Spell selection sub-menu for the active party battler.

signal ability_selected(ability: AbilityData)
signal cancelled

@onready var _spell_list: VBoxContainer = $MarginContainer/VBox/SpellList
@onready var _mp_label: Label = $MarginContainer/VBox/MPLabel


func _ready() -> void:
	visible = false


func _unhandled_input(event: InputEvent) -> void:
	if visible and event.is_action_pressed("ui_cancel"):
		get_viewport().set_input_as_handled()
		cancelled.emit()


func show_spells(caster: BattlerData) -> void:
	for child in _spell_list.get_children():
		_spell_list.remove_child(child)
		child.queue_free()

	visible = true
	if not caster or not caster.character_data:
		_mp_label.text = "MP: 0/0"
		return

	_mp_label.text = "MP: %d / %d" % [caster.current_mp, caster.character_data.max_mp]
	var first_focus: Button = null
	for ability in caster.character_data.abilities:
		var btn := Button.new()
		btn.text = "%s (%d MP)" % [ability.display_name, ability.mp_cost]
		btn.disabled = caster.current_mp < ability.mp_cost
		btn.pressed.connect(func() -> void: ability_selected.emit(ability))
		_spell_list.add_child(btn)
		if not btn.disabled and first_focus == null:
			first_focus = btn

	var back_btn := Button.new()
	back_btn.text = "Back"
	back_btn.pressed.connect(func() -> void: cancelled.emit())
	_spell_list.add_child(back_btn)

	if first_focus:
		first_focus.grab_focus()
	else:
		back_btn.grab_focus()


func hide_spells() -> void:
	visible = false
