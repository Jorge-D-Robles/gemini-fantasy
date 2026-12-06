extends PanelContainer
## Volume settings modal persisting to user://settings.cfg.

signal closed

@onready var _music_slider: HSlider = $VBox/MusicSlider
@onready var _sfx_slider: HSlider = $VBox/SFXSlider
@onready var _close_btn: Button = $VBox/CloseButton


func _ready() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS
	var settings := MusicManager.load_audio_settings()
	_music_slider.value = settings.music_volume
	_sfx_slider.value = settings.sfx_volume

	_music_slider.value_changed.connect(_on_music_changed)
	_sfx_slider.value_changed.connect(_on_sfx_changed)
	_close_btn.pressed.connect(_close)


func _unhandled_input(event: InputEvent) -> void:
	if event.is_action_pressed("ui_cancel"):
		get_viewport().set_input_as_handled()
		_close()


func _on_music_changed(value: float) -> void:
	_set_bus_volume("Music", value)
	_save_settings()


func _on_sfx_changed(value: float) -> void:
	_set_bus_volume("SFX", value)
	_save_settings()


func _set_bus_volume(bus_name: String, value: float) -> void:
	var idx := AudioServer.get_bus_index(bus_name)
	if idx != -1:
		AudioServer.set_bus_volume_db(idx, linear_to_db(value))


func _save_settings() -> void:
	var config := ConfigFile.new()
	config.set_value(MusicManager.SETTINGS_SECTION, "music_volume", _music_slider.value)
	config.set_value(MusicManager.SETTINGS_SECTION, "sfx_volume", _sfx_slider.value)
	config.save(MusicManager.SETTINGS_PATH)


func _close() -> void:
	closed.emit()
	queue_free()
