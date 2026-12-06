extends Node
## Manages background music with crossfading, one-shot SFX, and saved audio levels.
## Autoload as MusicManager.

const SETTINGS_PATH := "user://settings.cfg"
const SETTINGS_SECTION := "audio"
const DEFAULT_VOLUME := 0.8

@onready var _player_a: AudioStreamPlayer = $PlayerA
@onready var _player_b: AudioStreamPlayer = $PlayerB

var _active_player: AudioStreamPlayer
var _current_track_path: String = ""
var _previous_track_path: String = ""
var _crossfade_duration: float = 1.0
var _crossfade_tween: Tween


func _ready() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS
	_active_player = _player_a
	_player_a.bus = "Music"
	_player_b.bus = "Music"
	apply_saved_volumes()


func _exit_tree() -> void:
	_kill_crossfade_tween()
	for child in get_children():
		if child is AudioStreamPlayer:
			var asp := child as AudioStreamPlayer
			asp.stop()
			asp.stream = null


func play_music(track_path: String, crossfade: bool = true) -> void:
	if track_path == _current_track_path:
		return

	var stream: AudioStream = load(track_path) as AudioStream
	if not stream:
		push_error("MusicManager: failed to load " + track_path)
		return

	_current_track_path = track_path

	if crossfade and _active_player.playing:
		_crossfade_to(stream)
	else:
		_kill_crossfade_tween()
		_inactive_player().stop()
		_active_player.stream = stream
		_active_player.volume_linear = 1.0
		_active_player.play()


func _crossfade_to(new_stream: AudioStream) -> void:
	_kill_crossfade_tween()

	var old_player := _active_player
	var new_player := _inactive_player()

	new_player.stop()
	new_player.stream = new_stream
	new_player.volume_linear = 0.0
	new_player.play()

	_crossfade_tween = create_tween()
	_crossfade_tween.set_parallel(true)
	_crossfade_tween.tween_property(old_player, "volume_linear", 0.0, _crossfade_duration)
	_crossfade_tween.tween_property(new_player, "volume_linear", 1.0, _crossfade_duration)
	_crossfade_tween.chain().tween_callback(old_player.stop)

	_active_player = new_player


func stop_music(fade_duration: float = 0.5) -> void:
	_kill_crossfade_tween()
	_inactive_player().stop()
	_inactive_player().stream = null
	_current_track_path = ""

	if not _active_player.playing:
		_active_player.stream = null
		return

	if fade_duration <= 0.0:
		_active_player.stop()
		_active_player.stream = null
		return

	_crossfade_tween = create_tween()
	_crossfade_tween.tween_property(_active_player, "volume_linear", 0.0, fade_duration)
	_crossfade_tween.tween_callback(func() -> void:
		_active_player.stop()
		_active_player.stream = null
	)


func remember_track() -> void:
	_previous_track_path = _current_track_path


func resume_previous_track() -> void:
	if _previous_track_path:
		play_music(_previous_track_path)


func play_sfx(stream: AudioStream) -> void:
	if not stream:
		return
	var player := AudioStreamPlayer.new()
	player.stream = stream
	player.bus = "SFX"
	add_child(player)
	player.play()
	player.finished.connect(player.queue_free)


func apply_saved_volumes() -> void:
	var settings := load_audio_settings()
	_set_bus_linear("Music", settings.music_volume)
	_set_bus_linear("SFX", settings.sfx_volume)


func load_audio_settings() -> Dictionary:
	var config := ConfigFile.new()
	if config.load(SETTINGS_PATH) != OK:
		return {music_volume = DEFAULT_VOLUME, sfx_volume = DEFAULT_VOLUME}
	return {
		music_volume = float(config.get_value(SETTINGS_SECTION, "music_volume", DEFAULT_VOLUME)),
		sfx_volume = float(config.get_value(SETTINGS_SECTION, "sfx_volume", DEFAULT_VOLUME)),
	}


func _inactive_player() -> AudioStreamPlayer:
	return _player_b if _active_player == _player_a else _player_a


func _kill_crossfade_tween() -> void:
	if _crossfade_tween and _crossfade_tween.is_valid():
		_crossfade_tween.kill()


func _set_bus_linear(bus_name: String, value: float) -> void:
	var bus_index: int = AudioServer.get_bus_index(bus_name)
	if bus_index != -1:
		AudioServer.set_bus_volume_db(bus_index, linear_to_db(value))
