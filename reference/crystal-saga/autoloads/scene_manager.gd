extends Node
## Manages scene transitions with fade effects and battle handoff.
## Registered as an autoload. Accessible as SceneManager from anywhere.

signal transition_started
signal transition_finished

@onready var _anim_player: AnimationPlayer = $TransitionLayer/AnimationPlayer

var _target_scene_path: String = ""
var _target_spawn_point: String = ""
var _is_transitioning: bool = false

var _previous_scene_path: String = ""
var _previous_player_position: Vector2 = Vector2.ZERO


func _ready() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS


func change_scene(scene_path: String, spawn_point: String = "default") -> void:
	if _is_transitioning:
		return

	_is_transitioning = true
	_target_scene_path = scene_path
	_target_spawn_point = spawn_point

	var outgoing_player := get_tree().get_first_node_in_group("player")
	if outgoing_player and outgoing_player.has_method("set_disabled"):
		outgoing_player.set_disabled(true)

	transition_started.emit()
	_anim_player.play("fade_out")
	await _anim_player.animation_finished

	var err := get_tree().change_scene_to_file(_target_scene_path)
	if err != OK:
		push_error("SceneManager: failed to load '%s' (error %d)." % [_target_scene_path, err])
		if outgoing_player and is_instance_valid(outgoing_player) and outgoing_player.has_method("set_disabled"):
			outgoing_player.set_disabled(false)
		_anim_player.play("fade_in")
		await _anim_player.animation_finished
		_is_transitioning = false
		transition_finished.emit()
		return

	await get_tree().scene_changed

	_place_player_at_spawn()

	_anim_player.play("fade_in")
	await _anim_player.animation_finished

	_is_transitioning = false
	transition_finished.emit()


func start_battle(battle_data: Dictionary) -> void:
	if _is_transitioning:
		return

	_is_transitioning = true
	var current_scene := get_tree().current_scene
	if current_scene:
		_previous_scene_path = current_scene.scene_file_path
	var player := get_tree().get_first_node_in_group("player")
	if player:
		_previous_player_position = player.global_position
		if player.has_method("set_disabled"):
			player.set_disabled(true)

	MusicManager.remember_track()
	MusicManager.play_music("res://audio/music/battle_theme.ogg")

	transition_started.emit()
	_anim_player.play("fade_out")
	await _anim_player.animation_finished

	var err := get_tree().change_scene_to_file("res://scenes/battle/battle.tscn")
	if err != OK:
		push_error("SceneManager: failed to load battle scene (error %d)." % err)
		_anim_player.play("fade_in")
		await _anim_player.animation_finished
		_is_transitioning = false
		transition_finished.emit()
		return

	await get_tree().scene_changed

	var battle_scene := get_tree().current_scene
	if battle_scene and battle_scene.has_method("initialize_battle"):
		if battle_data.has("can_flee") and "can_flee" in battle_scene:
			battle_scene.can_flee = bool(battle_data.can_flee)
		battle_scene.initialize_battle(battle_data.party, battle_data.enemies)

	_anim_player.play("fade_in")
	await _anim_player.animation_finished

	_is_transitioning = false
	transition_finished.emit()


func return_from_battle() -> void:
	if _is_transitioning or _previous_scene_path.is_empty():
		return

	_is_transitioning = true
	transition_started.emit()

	_anim_player.play("fade_out")
	await _anim_player.animation_finished

	var err := get_tree().change_scene_to_file(_previous_scene_path)
	if err != OK:
		push_error("SceneManager: failed to return to '%s' (error %d)." % [_previous_scene_path, err])
		_anim_player.play("fade_in")
		await _anim_player.animation_finished
		_is_transitioning = false
		transition_finished.emit()
		return

	await get_tree().scene_changed

	var player := get_tree().get_first_node_in_group("player")
	if player:
		_teleport_player(player, _previous_player_position)

	MusicManager.resume_previous_track()

	_anim_player.play("fade_in")
	await _anim_player.animation_finished

	_is_transitioning = false
	transition_finished.emit()


func _place_player_at_spawn() -> void:
	var player := get_tree().get_first_node_in_group("player")
	if not player:
		return

	var spawn_markers := get_tree().get_nodes_in_group("spawn_points")
	for marker in spawn_markers:
		if marker.name == _target_spawn_point:
			_teleport_player(player, marker.global_position)
			return

	for marker in spawn_markers:
		if marker.name == "default":
			_teleport_player(player, marker.global_position)
			return

	push_warning("SceneManager: no spawn point '%s' and no 'default' in %s; player position unchanged." % [_target_spawn_point, _target_scene_path])


func _teleport_player(player: Node, target_pos: Vector2) -> void:
	player.global_position = target_pos
	var camera := player.get_node_or_null("Camera2D") as Camera2D
	if camera:
		camera.reset_smoothing()
