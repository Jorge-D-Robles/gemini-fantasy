extends Control
## Game Over choice screen: load a saved slot or return to the title screen.

@onready var _load_btn: Button = $VBox/LoadButton
@onready var _title_btn: Button = $VBox/TitleButton


func _ready() -> void:
	_load_btn.pressed.connect(_on_load)
	_title_btn.pressed.connect(_on_title)

	var has_save := false
	for i in range(1, SaveManager.MAX_SLOTS + 1):
		if SaveManager.slot_exists(i):
			has_save = true
			break
	_load_btn.disabled = not has_save
	if has_save:
		_load_btn.grab_focus()
	else:
		_title_btn.grab_focus()


func _on_load() -> void:
	var dialog: CanvasLayer = preload("res://ui/save_slot_dialog/save_slot_dialog.tscn").instantiate()
	dialog.load_mode = true
	add_child(dialog)
	var slot: int = await dialog.slot_selected
	dialog.queue_free()
	if slot == 0:
		_load_btn.grab_focus()
		return
	SaveManager.load_game(slot)


func _on_title() -> void:
	SceneManager.change_scene("res://ui/title_screen/title_screen.tscn")
