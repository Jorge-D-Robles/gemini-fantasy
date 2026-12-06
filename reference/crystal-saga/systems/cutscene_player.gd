extends Node
class_name CutscenePlayer
## Orchestrates multi-track AnimationPlayer cutscenes with dialogue pause/resume and safe skipping.

signal cutscene_finished

@export var anim_player: AnimationPlayer
@export var cutscene_layer: CanvasLayer
@export var cutscene_camera: Camera2D
@export var dialogue_box: CanvasLayer
@export var skip_action: StringName = &"ui_cancel"

const CUTSCENE_LAYER_DEFAULT: int = 12
const CUTSCENE_LAYER_BEHIND_DIALOGUE: int = 9

var _is_playing: bool = false
var _is_skipping: bool = false
var _is_in_dialogue: bool = false
var _restore_after_finish: bool = false
var _active_anim: StringName = &""
var _previous_camera: Camera2D = null


func _ready() -> void:
	set_process_unhandled_input(false)
	if anim_player:
		anim_player.animation_finished.connect(_on_animation_finished)


func play_cutscene(anim_name: StringName, restore_after: bool = false) -> void:
	if _is_playing:
		return
	if not anim_player or not anim_player.has_animation(anim_name):
		push_warning("CutscenePlayer: animation '%s' not found." % anim_name)
		cutscene_finished.emit()
		return

	_is_playing = true
	_is_skipping = false
	_is_in_dialogue = false
	_restore_after_finish = restore_after
	_active_anim = anim_name
	set_process_unhandled_input(true)

	_lock_player(true)
	_activate_cutscene_camera()

	if cutscene_layer:
		cutscene_layer.layer = CUTSCENE_LAYER_DEFAULT
		cutscene_layer.visible = true

	anim_player.play(anim_name)
	await cutscene_finished


func pause_for_dialogue(speaker: String, text: String) -> void:
	if not _is_playing or _is_skipping or not anim_player:
		return

	anim_player.pause()

	if not dialogue_box:
		anim_player.play()
		return

	if cutscene_layer:
		cutscene_layer.layer = CUTSCENE_LAYER_BEHIND_DIALOGUE

	var line := DialogueLine.new()
	line.speaker_name = speaker
	line.text = text

	var lines: Array[DialogueLine] = [line]
	_is_in_dialogue = true
	dialogue_box.start_dialogue(lines)
	await dialogue_box.dialogue_finished
	_is_in_dialogue = false

	if cutscene_layer:
		cutscene_layer.layer = CUTSCENE_LAYER_DEFAULT

	if _is_skipping or not _is_playing:
		return

	anim_player.play()


func _unhandled_input(event: InputEvent) -> void:
	if not _is_playing:
		return
	if event.is_action_pressed(skip_action):
		get_viewport().set_input_as_handled()
		_skip_cutscene()


func _skip_cutscene() -> void:
	if not _is_playing or _is_skipping:
		return
	_is_skipping = true

	if _is_in_dialogue and dialogue_box and dialogue_box.has_method("force_close"):
		dialogue_box.force_close()

	if anim_player and anim_player.has_animation(_active_anim):
		var anim_len: float = anim_player.get_animation(_active_anim).length
		anim_player.seek(anim_len, true)
		anim_player.pause()

	_complete_cutscene()


func _on_animation_finished(anim_name: StringName) -> void:
	if anim_name == _active_anim:
		_complete_cutscene()


func _complete_cutscene() -> void:
	if not _is_playing:
		return

	_is_playing = false
	_is_in_dialogue = false
	set_process_unhandled_input(false)

	if _restore_after_finish:
		_restore_gameplay_state()

	cutscene_finished.emit()


func _lock_player(disabled: bool) -> void:
	var player := get_tree().get_first_node_in_group("player")
	if player and player.has_method("set_disabled"):
		player.set_disabled(disabled)


func _activate_cutscene_camera() -> void:
	if not cutscene_camera:
		return
	_previous_camera = get_viewport().get_camera_2d()
	if _previous_camera:
		cutscene_camera.global_position = _previous_camera.global_position
	cutscene_camera.enabled = true
	cutscene_camera.make_current()


func _restore_gameplay_state() -> void:
	if anim_player and anim_player.has_animation(&"RESET"):
		anim_player.play(&"RESET")
		anim_player.advance(0.0)
	if cutscene_layer:
		cutscene_layer.visible = false
	if cutscene_camera:
		cutscene_camera.enabled = false
	if _previous_camera and is_instance_valid(_previous_camera):
		_previous_camera.make_current()
		_previous_camera.reset_smoothing()
	_lock_player(false)
