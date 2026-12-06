extends Area2D
## Triggers the Crystal Guardian awakening cutscene and boss battle.

const SCENE_KEY := "crystal_cavern"

@export var boss_data: EnemyData
@export var cutscene_player: CutscenePlayer
@export var animation_name: StringName = &"guardian_awakening"

var _triggered: bool = false


func _ready() -> void:
	body_entered.connect(_on_body_entered)
	if GameManager.has_flag(_world_flag("crystal_guardian", "defeated")):
		_triggered = true


func _world_flag(object_id: String, state: String) -> String:
	return GameManager.make_world_flag(SCENE_KEY, object_id, state)


func _on_body_entered(body: Node2D) -> void:
	if body.is_in_group("player") and not _triggered:
		_triggered = true
		_start_boss_sequence()


func _start_boss_sequence() -> void:
	if cutscene_player:
		await cutscene_player.play_cutscene(animation_name)
	else:
		var player := get_tree().get_first_node_in_group("player")
		if player and player.has_method("set_disabled"):
			player.set_disabled(true)
		var line := DialogueLine.new()
		line.speaker_name = "Crystal Guardian"
		line.text = "You dare disturb the crystals? Prepare yourself!"
		var dialogue_box := get_tree().current_scene.get_node_or_null("DialogueBox")
		if dialogue_box:
			var lines: Array[DialogueLine] = [line]
			dialogue_box.start_dialogue(lines)
			await dialogue_box.dialogue_finished

	_start_boss_battle()


func _start_boss_battle() -> void:
	if boss_data == null:
		push_error("BossTrigger: boss_data is not assigned. Drag crystal_guardian.tres into the Boss Data field.")
		return

	var party_list: Array[BattlerData] = []
	for char_data in PartyManager.get_members():
		var battler := BattlerData.new()
		battler.character_data = char_data
		battler.is_player_controlled = true
		party_list.append(battler)

	var boss := BattlerData.from_enemy(boss_data)
	var enemy_list: Array[BattlerData] = [boss]

	SceneManager.start_battle({
		party = party_list,
		enemies = enemy_list,
		can_flee = false,
	})
