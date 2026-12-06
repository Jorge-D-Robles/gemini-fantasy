extends Node2D
## Visual representation of a combatant in battle, with hit-flash and dissolve VFX.

const DISSOLVE_MATERIAL := preload("res://shaders/dissolve_material.tres")

var battler_data: BattlerData
var _is_dissolving: bool = false

@onready var _sprite: Sprite2D = $Sprite


func setup(data: BattlerData) -> void:
	battler_data = data
	add_to_group("battler_sprites")
	if data.character_data and data.character_data.portrait:
		_sprite.texture = data.character_data.portrait
	else:
		_sprite.texture = preload("res://icon.svg")
	_sprite.set_instance_shader_parameter("flash_amount", 0.0)


func play_hit_flash(duration: float = 0.18) -> void:
	if _is_dissolving or not is_inside_tree():
		return
	var tween := create_tween()
	tween.tween_method(_set_flash_amount, 1.0, 0.0, duration)


func play_defeat_dissolve(duration: float = 0.65) -> void:
	if _is_dissolving or not is_inside_tree():
		return
	_is_dissolving = true

	var dissolve_mat := DISSOLVE_MATERIAL.duplicate() as ShaderMaterial
	dissolve_mat.set_shader_parameter("dissolve_amount", 0.0)
	_sprite.material = dissolve_mat

	var tween := create_tween()
	tween.tween_method(
		func(value: float) -> void: dissolve_mat.set_shader_parameter("dissolve_amount", value),
		0.0,
		1.0,
		duration,
	)
	await tween.finished
	if not is_inside_tree():
		return
	_sprite.visible = false


func _set_flash_amount(value: float) -> void:
	_sprite.set_instance_shader_parameter("flash_amount", value)
