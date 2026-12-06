extends Node2D
## Willowbrook village: hub town with quests, party recruitment, shop, and inn.

const LOST_PENDANT_QUEST := preload("res://data/quests/lost_pendant.tres")
const CRYSTAL_RESONANCE_QUEST := preload("res://data/quests/crystal_resonance.tres")
const WILLOWBROOK_SHOP := preload("res://data/shops/willowbrook_shop.tres")
const INN_COST := 20

@onready var _player: CharacterBody2D = $YSortGroup/Player
@onready var _dialogue_box: CanvasLayer = $DialogueBox
@onready var _shop_ui: CanvasLayer = $ShopUI
@onready var _lira_npc: NPC = $YSortGroup/Lira


func _ready() -> void:
	MusicManager.play_music("res://audio/music/town_theme.ogg")
	for npc in get_tree().get_nodes_in_group("npcs"):
		if npc.has_signal("interacted"):
			npc.interacted.connect(_on_npc_interacted)
	if GameManager.has_flag("lira_recruited") and _lira_npc:
		_lira_npc.queue_free()


func _on_npc_interacted(npc: NPC) -> void:
	if not npc.npc_data:
		return
	if _player.current_state != _player.State.IDLE and _player.current_state != _player.State.WALK:
		return
	var npc_id: String = npc.npc_data.id

	if npc_id == "shopkeeper":
		_player.start_interaction()
		_shop_ui.open_shop(WILLOWBROOK_SHOP)
		await _shop_ui.shop_closed
		_player.end_interaction()
		return

	if npc_id == "innkeeper":
		await _handle_innkeeper(npc.npc_data.display_name)
		return

	var lines: Array[DialogueLine] = _get_dialogue_for_npc(npc)
	if lines.is_empty():
		return

	_player.start_interaction()
	_dialogue_box.start_dialogue(lines)
	await _dialogue_box.dialogue_finished
	_player.end_interaction()

	_apply_post_dialogue_effects(npc)


func _get_dialogue_for_npc(npc: NPC) -> Array[DialogueLine]:
	var npc_id: String = npc.npc_data.id
	var speaker: String = npc.npc_data.display_name

	match npc_id:
		"elder_maren":
			if GameManager.has_flag("boss_defeated"):
				return _make_lines(speaker, ["You calmed the Crystal Guardian! Willowbrook owes you everything."])
			if QuestManager.is_quest_active("crystal_resonance"):
				return _make_lines(speaker, ["Cross Whisperwood to the east to reach Crystal Cavern."])
			return _make_lines(speaker, [
				"Welcome, Aiden. The crystals deep inside Crystal Cavern have grown restless.",
				"Please travel east through Whisperwood and investigate the Crystal Resonance.",
			])
		"fynn":
			if GameManager.has_flag("pendant_returned"):
				return _make_lines(speaker, ["Thanks again for finding my pendant! That Swift Ring should serve you well."])
			if GameManager.has_flag("pendant_found"):
				return _make_lines(speaker, [
					"You found my silver pendant in Whisperwood!",
					"Please, take this Swift Ring and 50 gold as thanks.",
				])
			if GameManager.has_flag("talked_to_fynn"):
				return _make_lines(speaker, ["I think I dropped my pendant near the northern glade of Whisperwood."])
			return _make_lines(speaker, [
				"Oh no! I lost my silver pendant while running through Whisperwood!",
				"If you head east into the woods, would you keep an eye out for it?",
			])
		"lira":
			return _make_lines(speaker, [
				"The crystal tremors are growing stronger. You shouldn't face the cavern alone.",
				"I'll join your party—my magic can exploit enemy weaknesses!",
			])
		_:
			return npc.npc_data.dialogue


func _apply_post_dialogue_effects(npc: NPC) -> void:
	match npc.npc_data.id:
		"elder_maren":
			if QuestManager.get_quest_state("crystal_resonance") == QuestData.QuestState.NOT_STARTED:
				QuestManager.start_quest(CRYSTAL_RESONANCE_QUEST)
		"fynn":
			if GameManager.has_flag("pendant_found") and not GameManager.has_flag("pendant_returned"):
				if QuestManager.get_quest_state("lost_pendant") == QuestData.QuestState.NOT_STARTED:
					QuestManager.start_quest(LOST_PENDANT_QUEST)
				if QuestManager.is_quest_complete("lost_pendant") and QuestManager.turn_in_quest_by_id("lost_pendant"):
					var pendant := load("res://data/items/pendant.tres") as ItemData
					if pendant:
						InventoryManager.remove_item(pendant, 1)
			elif not GameManager.has_flag("talked_to_fynn"):
				GameManager.set_flag("talked_to_fynn")
				QuestManager.start_quest(LOST_PENDANT_QUEST)
		"lira":
			if not GameManager.has_flag("lira_recruited"):
				_recruit_lira(npc)


func _recruit_lira(npc: NPC) -> void:
	var lira := ResourceLoader.load(
		"res://data/characters/lira.tres", "", ResourceLoader.CACHE_MODE_IGNORE,
	) as CharacterData
	if lira:
		lira.current_hp = lira.max_hp
		lira.current_mp = lira.max_mp
		PartyManager.add_member(lira)
	GameManager.set_flag("lira_recruited")
	if is_instance_valid(npc):
		npc.queue_free()


func _handle_innkeeper(speaker: String) -> void:
	_player.start_interaction()
	var prompt := DialogueLine.new()
	prompt.speaker_name = speaker
	prompt.text = "Rest at the inn and restore full HP/MP for %d gold?" % INN_COST
	prompt.choices = ["Yes (%dg)" % INN_COST, "No"]
	var lines: Array[DialogueLine] = [prompt]

	_dialogue_box.start_dialogue(lines)
	var choice: int = await _dialogue_box.choice_made

	if choice == 0:
		if InventoryManager.spend_gold(INN_COST):
			for member in PartyManager.get_members():
				member.current_hp = member.max_hp
				member.current_mp = member.max_mp
			_dialogue_box.start_dialogue(_make_lines(speaker, ["Rest well, traveler."]))
			await _dialogue_box.dialogue_finished
		else:
			_dialogue_box.start_dialogue(_make_lines(speaker, ["Seems you're a bit short."]))
			await _dialogue_box.dialogue_finished

	_player.end_interaction()


func _make_lines(speaker: String, texts: Array[String]) -> Array[DialogueLine]:
	var result: Array[DialogueLine] = []
	for t in texts:
		var line := DialogueLine.new()
		line.speaker_name = speaker
		line.text = t
		result.append(line)
	return result
