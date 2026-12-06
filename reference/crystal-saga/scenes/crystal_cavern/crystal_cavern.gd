extends Node2D
## Crystal Cavern dungeon with random encounters, treasure chests, save crystal, and boss cutscene.

const SCENE_KEY := "crystal_cavern"

@onready var _encounter_system: Node = $EncounterSystem
@onready var _cutscene_player: CutscenePlayer = $CutscenePlayer
@onready var _guardian_sprite: Sprite2D = $YSortGroup/CrystalGuardianSprite


func _ready() -> void:
	GameManager.set_flag("entered_crystal_cavern")
	MusicManager.play_music("res://audio/music/dungeon_theme.ogg")
	_encounter_system.encounter_triggered.connect(_on_encounter_triggered)
	if GameManager.has_flag(_world_flag("crystal_guardian", "defeated")) and _guardian_sprite:
		_guardian_sprite.visible = false


func _world_flag(object_id: String, state: String) -> String:
	return GameManager.make_world_flag(SCENE_KEY, object_id, state)


func _on_encounter_triggered(encounter: EncounterData) -> void:
	if SceneManager._is_transitioning or (_cutscene_player and _cutscene_player._is_playing):
		return
	var enemy_battlers: Array[BattlerData] = []
	for ed in encounter.enemies:
		enemy_battlers.append(BattlerData.from_enemy(ed))

	var party_list: Array[BattlerData] = []
	for char_data in PartyManager.get_members():
		var battler := BattlerData.new()
		battler.character_data = char_data
		battler.is_player_controlled = true
		party_list.append(battler)

	SceneManager.start_battle({
		party = party_list,
		enemies = enemy_battlers,
		can_flee = true,
	})
