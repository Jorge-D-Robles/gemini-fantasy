extends Node
## Orchestrates JSON save/load slots across autoload managers. Autoload as SaveManager.

const SAVE_DIR := "user://saves/"
const MAX_SLOTS := 3
const SAVE_VERSION := 1


func _ready() -> void:
	DirAccess.make_dir_recursive_absolute(SAVE_DIR)


func save_game(slot: int) -> bool:
	if slot < 1 or slot > MAX_SLOTS:
		push_error("SaveManager: invalid slot " + str(slot))
		return false

	DirAccess.make_dir_recursive_absolute(SAVE_DIR)

	var tree := get_tree()
	var current_scene := tree.current_scene if tree else null
	var save_data: Dictionary = {
		version = SAVE_VERSION,
		timestamp = Time.get_datetime_string_from_system(),
		scene_path = current_scene.scene_file_path if current_scene else "",
		player_position = {x = 0.0, y = 0.0},
		game_flags = GameManager.to_save_data(),
		inventory = InventoryManager.to_save_data(),
		party = PartyManager.to_save_data(),
		quests = QuestManager.to_save_data(),
	}

	var player := tree.get_first_node_in_group("player") if tree else null
	if player:
		save_data.player_position = {
			x = player.global_position.x,
			y = player.global_position.y,
		}

	var path := SAVE_DIR + "save_" + str(slot) + ".json"
	var tmp_path := path + ".tmp"
	var file := FileAccess.open(tmp_path, FileAccess.WRITE)
	if not file:
		push_error("SaveManager: failed to open " + tmp_path + " for writing")
		return false

	file.store_string(JSON.stringify(save_data, "\t"))
	file.close()

	var rename_err := DirAccess.rename_absolute(tmp_path, path)
	if rename_err != OK:
		push_error("SaveManager: failed to finalize save " + path)
		return false

	print("Game saved to slot " + str(slot))
	return true


func load_game(slot: int) -> bool:
	var path := SAVE_DIR + "save_" + str(slot) + ".json"
	if not FileAccess.file_exists(path):
		push_error("SaveManager: save file not found: " + path)
		return false

	var file := FileAccess.open(path, FileAccess.READ)
	if not file:
		push_error("SaveManager: failed to open " + path)
		return false

	var json_string := file.get_as_text()
	file.close()

	var json := JSON.new()
	if json.parse(json_string) != OK:
		push_error("SaveManager: JSON parse error: " + json.get_error_message())
		return false

	var parsed: Variant = json.data
	if not parsed is Dictionary:
		push_error("SaveManager: save root must be a Dictionary.")
		return false

	var save_data: Dictionary = parsed

	var flags_raw: Variant = save_data.get("game_flags", {})
	var inv_raw: Variant = save_data.get("inventory", {})
	var party_raw: Variant = save_data.get("party", {})
	var quests_raw: Variant = save_data.get("quests", {})
	var pos_raw: Variant = save_data.get("player_position", {})
	if not (flags_raw is Dictionary and inv_raw is Dictionary and party_raw is Dictionary and quests_raw is Dictionary and pos_raw is Dictionary):
		push_error("SaveManager: malformed save section types in " + path)
		return false

	var scene_path: String = str(save_data.get("scene_path", ""))
	if not scene_path.is_empty() and not ResourceLoader.exists(scene_path):
		push_error("SaveManager: saved scene does not exist: " + scene_path)
		return false

	GameManager.from_save_data(flags_raw)
	InventoryManager.from_save_data(inv_raw)
	PartyManager.from_save_data(party_raw)
	QuestManager.from_save_data(quests_raw)

	if not scene_path.is_empty():
		var tree := get_tree()
		tree.paused = false
		var err := tree.change_scene_to_file(scene_path)
		if err != OK:
			push_error("SaveManager: failed to load scene " + scene_path)
			return false
		await tree.scene_changed

		var pos_data: Dictionary = pos_raw
		var player := tree.get_first_node_in_group("player")
		if player:
			player.global_position = Vector2(
				float(pos_data.get("x", 0.0)),
				float(pos_data.get("y", 0.0)),
			)
			var camera := player.get_node_or_null("Camera2D") as Camera2D
			if camera:
				camera.reset_smoothing()

	print("Game loaded from slot " + str(slot))
	return true


func get_slot_info(slot: int) -> Dictionary:
	var path := SAVE_DIR + "save_" + str(slot) + ".json"
	if not FileAccess.file_exists(path):
		return {}

	var file := FileAccess.open(path, FileAccess.READ)
	if not file:
		return {}

	var text := file.get_as_text()
	file.close()

	var json := JSON.new()
	if json.parse(text) != OK:
		return {}

	var parsed: Variant = json.data
	if not parsed is Dictionary:
		return {}

	var data: Dictionary = parsed
	return {
		timestamp = data.get("timestamp", ""),
		scene_path = data.get("scene_path", ""),
	}


func slot_exists(slot: int) -> bool:
	return FileAccess.file_exists(SAVE_DIR + "save_" + str(slot) + ".json")
