extends Control
## Main title screen supporting New Game, Continue, Settings, and Quit.

@onready var _new_game_btn: Button = $VBox/NewGameButton
@onready var _continue_btn: Button = $VBox/ContinueButton
@onready var _settings_btn: Button = $VBox/SettingsButton
@onready var _quit_btn: Button = $VBox/QuitButton


func _ready() -> void:
	MusicManager.play_music("res://audio/music/title_theme.ogg")
	_new_game_btn.pressed.connect(_on_new_game)
	_continue_btn.pressed.connect(_on_continue)
	_settings_btn.pressed.connect(_on_settings)
	_quit_btn.pressed.connect(func() -> void: get_tree().quit())

	_continue_btn.disabled = not _any_saves_exist()
	_new_game_btn.grab_focus()


func _on_new_game() -> void:
	_initialize_fresh_state()
	SceneManager.change_scene("res://scenes/willowbrook/willowbrook.tscn")


func _on_continue() -> void:
	var dialog_scene := preload("res://ui/save_slot_dialog/save_slot_dialog.tscn")
	var dialog: CanvasLayer = dialog_scene.instantiate()
	dialog.load_mode = true
	add_child(dialog)
	var slot: int = await dialog.slot_selected
	dialog.queue_free()
	if slot == 0:
		_continue_btn.grab_focus()
		return
	SaveManager.load_game(slot)


func _on_settings() -> void:
	var settings_scene := preload("res://ui/settings/settings_panel.tscn")
	var panel: PanelContainer = settings_scene.instantiate()

	var center := CenterContainer.new()
	center.set_anchors_preset(Control.PRESET_FULL_RECT)
	center.mouse_filter = Control.MOUSE_FILTER_STOP
	add_child(center)
	center.add_child(panel)

	panel.closed.connect(func() -> void:
		center.queue_free()
		_settings_btn.grab_focus()
	)

	panel.get_node("VBox/MusicSlider").grab_focus.call_deferred()


func _initialize_fresh_state() -> void:
	GameManager.from_save_data({})
	InventoryManager.from_save_data({gold = 100, items = []})
	var potion: ItemData = load("res://data/items/potion.tres")
	if potion:
		InventoryManager.add_item(potion, 3)

	PartyManager.from_save_data({members = []})
	var aiden := ResourceLoader.load(
		"res://data/characters/aiden.tres", "", ResourceLoader.CACHE_MODE_IGNORE,
	) as CharacterData
	if aiden:
		aiden.current_hp = aiden.max_hp
		aiden.current_mp = aiden.max_mp
		aiden.current_xp = 0
		PartyManager.add_member(aiden)

	QuestManager.from_save_data({active = [], completed = [], turned_in = []})


func _any_saves_exist() -> bool:
	for i in range(1, SaveManager.MAX_SLOTS + 1):
		if SaveManager.slot_exists(i):
			return true
	return false
