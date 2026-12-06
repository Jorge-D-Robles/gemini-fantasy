extends Node
## Automated headless verification suite for the Crystal Saga reference project.
## Run via: godot --headless --debug --path reference/crystal-saga res://tests/verification_runner.tscn

var _failures: Array[String] = []
var _checks: int = 0


func _ready() -> void:
	# Detach runner from current_scene so SceneManager.change_scene() and SaveManager.load_game()
	# can replace current_scene without freeing the verification runner.
	if get_tree().current_scene == self:
		get_tree().current_scene = null
	call_deferred("_run_all")


func _assert(cond: bool, msg: String) -> void:
	_checks += 1
	if not cond:
		_failures.append(msg)
		push_error("VERIFY FAIL: " + msg)


func _run_all() -> void:
	print("=== Crystal Saga Headless Verification ===")
	_test_compile_all_scripts()
	_test_load_all_resources()
	_test_shaders_and_uniforms()
	await _test_autoloads_and_cache_isolation()
	await _test_combat_math_magic_and_statuses()
	await _test_battle_scene_and_vfx()
	await _test_ui_reentrancy_and_menus()
	await _test_quests_equipment_and_save_load()
	await _test_world_scenes_and_cutscene()
	await _test_gameplay_regressions_and_map_walkability()

	if get_tree().current_scene:
		get_tree().current_scene.queue_free()
		get_tree().current_scene = null
	MusicManager.stop_music(0.0)
	await get_tree().process_frame

	print("=== Verification Complete: %d checks, %d failures ===" % [_checks, _failures.size()])
	if _failures.is_empty():
		print("ALL VERIFICATION CHECKS PASSED")
		get_tree().quit(0)
	else:
		for f in _failures:
			printerr("FAILED: " + f)
		get_tree().quit(1)


func _collect_files(dir_path: String, ext: String, out: Array[String]) -> void:
	var dir := DirAccess.open(dir_path)
	if not dir:
		return
	dir.list_dir_begin()
	var fname := dir.get_next()
	while not fname.is_empty():
		if not fname.begins_with("."):
			var full := dir_path.path_join(fname)
			if dir.current_is_dir():
				_collect_files(full, ext, out)
			elif fname.ends_with(ext):
				out.append(full)
		fname = dir.get_next()
	dir.list_dir_end()


func _test_compile_all_scripts() -> void:
	var scripts: Array[String] = []
	_collect_files("res://", ".gd", scripts)
	_assert(scripts.size() >= 35, "Expected >= 35 GDScript files, found %d" % scripts.size())
	for path in scripts:
		var scr := load(path) as Script
		_assert(scr != null and scr.can_instantiate(), "Failed to compile/load script: " + path)


func _test_load_all_resources() -> void:
	var resources: Array[String] = []
	_collect_files("res://data", ".tres", resources)
	_collect_files("res://shaders", ".tres", resources)
	_collect_files("res://tilesets", ".tres", resources)
	_assert(resources.size() >= 25, "Expected >= 25 .tres resources, found %d" % resources.size())
	for path in resources:
		var res := load(path)
		_assert(res != null, "Failed to load resource: " + path)


func _test_shaders_and_uniforms() -> void:
	var hit_shader := load("res://shaders/hit_flash.gdshader") as Shader
	var hit_mat := load("res://shaders/hit_flash_material.tres") as ShaderMaterial
	_assert(hit_shader != null and not hit_shader.code.is_empty(), "hit_flash.gdshader must load with non-empty shader code")
	_assert(hit_mat != null and hit_mat.shader == hit_shader, "hit_flash_material.tres must reference hit_flash.gdshader")
	var hit_uniforms: Array[String] = []
	if hit_shader:
		for u in hit_shader.get_shader_uniform_list():
			hit_uniforms.append(str(u.get("name", "")))
	_assert(hit_uniforms.has("flash_color"), "hit_flash.gdshader must expose flash_color uniform (got %s)" % [hit_uniforms])
	_assert(hit_shader != null and hit_shader.code.contains("instance uniform float flash_amount"), "hit_flash.gdshader must declare instance uniform flash_amount")
	if hit_mat:
		var flash_col: Variant = hit_mat.get_shader_parameter("flash_color")
		_assert(flash_col is Color, "hit_flash_material.tres flash_color parameter should be a Color")

	var dissolve_shader := load("res://shaders/dissolve.gdshader") as Shader
	var dissolve_mat := load("res://shaders/dissolve_material.tres") as ShaderMaterial
	_assert(dissolve_shader != null and not dissolve_shader.code.is_empty(), "dissolve.gdshader must load with non-empty shader code")
	_assert(dissolve_mat != null and dissolve_mat.shader == dissolve_shader, "dissolve_material.tres must reference dissolve.gdshader")
	var dissolve_uniforms: Array[String] = []
	if dissolve_shader:
		for u in dissolve_shader.get_shader_uniform_list():
			dissolve_uniforms.append(str(u.get("name", "")))
	for expected_u in ["noise_texture", "dissolve_amount", "edge_width", "edge_color"]:
		_assert(dissolve_uniforms.has(expected_u), "dissolve.gdshader missing uniform '%s' (got %s)" % [expected_u, dissolve_uniforms])
	if dissolve_mat:
		_assert(dissolve_mat.get_shader_parameter("noise_texture") is NoiseTexture2D, "dissolve_material.tres must bind a NoiseTexture2D to noise_texture")
		var dup_mat := dissolve_mat.duplicate() as ShaderMaterial
		dup_mat.set_shader_parameter("dissolve_amount", 0.65)
		_assert(is_equal_approx(float(dup_mat.get_shader_parameter("dissolve_amount")), 0.65), "Duplicated dissolve material should update dissolve_amount")
		_assert(is_equal_approx(float(dissolve_mat.get_shader_parameter("dissolve_amount")), 0.0), "Mutating duplicated dissolve material must not mutate shared resource")


func _test_autoloads_and_cache_isolation() -> void:
	_assert(GameManager != null, "GameManager autoload missing")
	_assert(InventoryManager != null, "InventoryManager autoload missing")
	_assert(QuestManager != null, "QuestManager autoload missing")
	_assert(PartyManager != null, "PartyManager autoload missing")
	_assert(SaveManager != null, "SaveManager autoload missing")
	_assert(MusicManager != null, "MusicManager autoload missing")
	_assert(SceneManager != null, "SceneManager autoload missing")
	_assert(PauseMenu != null, "PauseMenu autoload missing")

	var settings := MusicManager.load_audio_settings()
	_assert(settings.has("music_volume") and settings.has("sfx_volume"), "MusicManager.load_audio_settings() malformed")

	var a1 := ResourceLoader.load("res://data/characters/aiden.tres", "", ResourceLoader.CACHE_MODE_IGNORE) as CharacterData
	var a2 := ResourceLoader.load("res://data/characters/aiden.tres", "", ResourceLoader.CACHE_MODE_IGNORE) as CharacterData
	_assert(a1 != null and a2 != null and a1 != a2, "CACHE_MODE_IGNORE must return distinct CharacterData instances")
	a1.level = 99
	_assert(a2.level == 1, "Mutating one CACHE_MODE_IGNORE copy must not mutate another")
	await get_tree().process_frame


func _test_combat_math_magic_and_statuses() -> void:
	var aiden := ResourceLoader.load("res://data/characters/aiden.tres", "", ResourceLoader.CACHE_MODE_IGNORE) as CharacterData
	var slime_data := load("res://data/enemies/crystal_slime.tres") as EnemyData
	var fireball := load("res://data/abilities/fireball.tres") as AbilityData
	var ice_shard := load("res://data/abilities/ice_shard.tres") as AbilityData
	var heal := load("res://data/abilities/heal.tres") as AbilityData
	var poison := load("res://data/statuses/poison.tres") as StatusEffect
	var stun := load("res://data/statuses/stun.tres") as StatusEffect
	var guard := load("res://data/statuses/crystal_guard.tres") as StatusEffect

	var hero := BattlerData.new()
	hero.character_data = aiden
	hero.is_player_controlled = true
	hero.initialize_from_character()

	var slime := BattlerData.from_enemy(slime_data)
	slime.initialize_from_character()

	_assert(is_equal_approx(BattlerData.get_element_multiplier(slime, AbilityData.Element.FIRE), 2.0), "Slime should be 2.0x weak to Fire")
	_assert(is_equal_approx(BattlerData.get_element_multiplier(slime, AbilityData.Element.ICE), 0.5), "Slime should resist Ice (0.5x)")

	var fire_dmg := BattlerData.calculate_magic_damage(hero, slime, fireball)
	var ice_dmg := BattlerData.calculate_magic_damage(hero, slime, ice_shard)
	_assert(fire_dmg > ice_dmg, "Fireball (%d) should deal more damage than Ice Shard (%d) to Crystal Slime" % [fire_dmg, ice_dmg])

	var heal_amt := BattlerData.calculate_heal(hero, heal)
	_assert(heal_amt >= heal.power, "Heal amount (%d) should be >= base power" % heal_amt)

	# Status unique-ID refresh (no stacking)
	_assert(slime.apply_status(poison) == true, "First poison apply returns true")
	_assert(slime.apply_status(poison) == false, "Second poison apply refreshes and returns false")
	_assert(slime.active_statuses.size() == 1, "Poison must not stack duplicate entries")

	var hp_before := slime.current_hp
	var events := slime.tick_end_of_turn_statuses()
	_assert(events.size() == 1 and slime.current_hp == hp_before - poison.magnitude, "Poison tick should reduce HP by magnitude")

	# Def buff & Stun
	var base_def := hero.get_effective_defense()
	hero.apply_status(guard)
	_assert(hero.get_effective_defense() == base_def + guard.magnitude, "Crystal Guard should boost effective defense")
	hero.apply_status(stun)
	_assert(hero.is_stunned(), "Stunned battler should report is_stunned() == true")
	hero.tick_end_of_turn_statuses()
	_assert(not hero.is_stunned(), "1-turn Stun should expire after one tick")

	# AIController
	var low_hp_hero := BattlerData.new()
	low_hp_hero.character_data = aiden.duplicate() as CharacterData
	low_hp_hero.is_player_controlled = true
	low_hp_hero.initialize_from_character()
	low_hp_hero.current_hp = 5
	var party_arr: Array[BattlerData] = [hero, low_hp_hero]
	var enemy_arr: Array[BattlerData] = [slime]
	var bat_data := load("res://data/enemies/cave_bat.tres") as EnemyData
	var agg_cmd := AIController.choose_enemy_action(slime, bat_data, party_arr, enemy_arr)
	_assert(agg_cmd.action == "attack" and agg_cmd.target == low_hp_hero, "Aggressive AI must target lowest-HP party member")

	var golem_data := load("res://data/enemies/stone_golem.tres") as EnemyData
	var golem := BattlerData.from_enemy(golem_data)
	golem.initialize_from_character()
	golem.current_hp = 5
	var caut_cmd := AIController.choose_enemy_action(golem, golem_data, party_arr, enemy_arr)
	_assert(caut_cmd.action == "defend", "Cautious AI below 30% HP must defend")

	# XP & multi-level grant_xp
	_assert(CharacterData.xp_for_level(1) == 10 and CharacterData.xp_for_level(3) == 90, "xp_for_level quadratic curve mismatch")
	var lvl_hero := ResourceLoader.load("res://data/characters/aiden.tres", "", ResourceLoader.CACHE_MODE_IGNORE) as CharacterData
	lvl_hero.current_hp = 40
	var ups := lvl_hero.grant_xp(60)  # 10 for Lv2 + 40 for Lv3 = 2 level-ups, 10 XP left
	_assert(ups.size() == 2 and lvl_hero.level == 3 and lvl_hero.current_xp == 10, "grant_xp multi-level math failed")
	_assert(lvl_hero.current_hp > 40 and lvl_hero.current_hp < lvl_hero.max_hp, "Level-up should apply HP delta without full heal")
	await get_tree().process_frame


func _test_battle_scene_and_vfx() -> void:
	var battle_scene := (load("res://scenes/battle/battle.tscn") as PackedScene).instantiate() as BattleManager
	add_child(battle_scene)

	var aiden := ResourceLoader.load("res://data/characters/aiden.tres", "", ResourceLoader.CACHE_MODE_IGNORE) as CharacterData
	aiden.current_hp = aiden.max_hp
	aiden.current_mp = aiden.max_mp
	var hero := BattlerData.new()
	hero.character_data = aiden
	hero.is_player_controlled = true

	var slime_data := load("res://data/enemies/crystal_slime.tres") as EnemyData
	var slime1 := BattlerData.from_enemy(slime_data)
	var slime2 := BattlerData.from_enemy(slime_data)

	var states_seen: Array[String] = []
	var sm := battle_scene.get_node("StateMachine") as BattleStateMachine
	sm.state_changed.connect(func(_old: String, new_s: String) -> void: states_seen.append(new_s))

	var p_arr: Array[BattlerData] = [hero]
	var e_arr: Array[BattlerData] = [slime1, slime2]
	battle_scene.initialize_battle(p_arr, e_arr)

	# Wait for Intro -> TurnStart -> PlayerChoice
	await get_tree().create_timer(0.65).timeout
	_assert(states_seen.has("TurnStart") and states_seen.has("PlayerChoice"), "BattleStateMachine did not reach PlayerChoice: %s" % [states_seen])

	# Verify BattlerSprite hit-flash isolation & SpellBurst creation
	var sprites := get_tree().get_nodes_in_group("battler_sprites")
	_assert(sprites.size() == 3, "Expected 3 BattlerSprites (1 hero + 2 slimes), got %d" % sprites.size())
	sprites[1].get_node("Sprite").set_instance_shader_parameter("flash_amount", 1.0)
	_assert(is_equal_approx(float(sprites[1].get_node("Sprite").get_instance_shader_parameter("flash_amount")), 1.0), "Instance shader parameter flash_amount should update on target sprite")
	_assert(is_equal_approx(float(sprites[2].get_node("Sprite").get_instance_shader_parameter("flash_amount")), 0.0), "Instance shader parameter flash_amount must remain isolated across sibling BattlerSprites")
	sprites[1].play_hit_flash(0.08)
	var burst := (load("res://vfx/spell_burst.tscn") as PackedScene).instantiate() as SpellBurst
	battle_scene.add_child(burst)
	burst.play(SpellBurst.color_for_element(AbilityData.Element.FIRE))
	_assert(burst.one_shot and burst.finished.is_connected(burst.queue_free), "SpellBurst must be one_shot and self-freeing")

	# Test casting Fireball inside ActionExecute against Slime 1 (2.0x weakness) + dissolve
	var fireball := load("res://data/abilities/fireball.tres") as AbilityData
	var mp_before := hero.current_mp
	var hp_before := slime1.current_hp
	battle_scene.transition_to_state("ActionExecute", {
		battler = hero,
		action = "magic",
		target = slime1,
		ability = fireball,
	})
	await get_tree().create_timer(0.65).timeout
	_assert(hero.current_mp == mp_before - fireball.mp_cost, "Casting Fireball must deduct MP")
	_assert(slime1.current_hp < hp_before, "Fireball must damage Crystal Slime")

	# Test dissolve on defeated sprite
	await sprites[2].play_defeat_dissolve(0.08)
	_assert(sprites[2].get_node("Sprite").visible == false, "Dissolved BattlerSprite should hide after dissolve")

	battle_scene.queue_free()
	await get_tree().process_frame


func _test_ui_reentrancy_and_menus() -> void:
	# 1. ShopUI rapid double _refresh + immediate close (Blocker #4 regression!)
	var shop_ui := (load("res://ui/shop/shop_ui.tscn") as PackedScene).instantiate()
	var shop_data := load("res://data/shops/willowbrook_shop.tres") as ShopData
	add_child(shop_ui)
	InventoryManager.from_save_data({gold = 200, items = []})
	shop_ui.open_shop(shop_data)
	shop_ui._refresh()  # Rapid re-entrant call before frame finishes
	shop_ui._set_mode("sell")
	shop_ui._set_mode("buy")
	await get_tree().process_frame
	await get_tree().process_frame
	shop_ui._refresh()
	shop_ui.close_shop()  # Close mid-await!
	await get_tree().process_frame
	await get_tree().process_frame
	_assert(not shop_ui.visible and not get_tree().paused, "ShopUI close_shop() should unpause and hide cleanly")
	shop_ui.queue_free()

	# 2. QuestLog rapid double refresh + immediate close (Blocker #4 regression!)
	var quest_log := (load("res://ui/quest_log/quest_log.tscn") as PackedScene).instantiate()
	add_child(quest_log)
	var q_pendant := load("res://data/quests/lost_pendant.tres") as QuestData
	QuestManager.from_save_data({active = [], completed = [], turned_in = []})
	QuestManager.start_quest(q_pendant)
	quest_log.open_from_pause()
	quest_log.refresh()
	await get_tree().process_frame
	quest_log.refresh()
	quest_log.close()  # Close mid-await!
	await get_tree().process_frame
	await get_tree().process_frame
	_assert(not quest_log.visible and not get_tree().paused, "QuestLog close() should unpause and hide cleanly")
	quest_log.queue_free()

	# 3. InventoryScreen process_mode, ItemSlot.count parity & consumable use
	var inv_screen := (load("res://ui/inventory/inventory_screen.tscn") as PackedScene).instantiate()
	add_child(inv_screen)
	_assert(inv_screen.process_mode == Node.PROCESS_MODE_ALWAYS, "InventoryScreen must enforce PROCESS_MODE_ALWAYS")
	var potion := load("res://data/items/potion.tres") as ItemData
	InventoryManager.add_item(potion, 2)
	var aiden := PartyManager.get_members()[0]
	aiden.current_hp = 20
	_assert(InventoryManager.use_item_on_member(potion, aiden), "use_item_on_member should heal injured Aiden")
	_assert(aiden.current_hp == 55 and InventoryManager.get_item_count("potion") == 1, "Potion should restore 35 HP and decrement count")
	inv_screen.open()
	await get_tree().process_frame
	await get_tree().process_frame
	var item_grid := inv_screen.get_node("PanelContainer/MarginContainer/VBoxContainer/ItemGrid")
	_assert(item_grid.get_child_count() >= 1 and item_grid.get_child(0).count == 1, "ItemSlot must expose Module 12 public count property")
	inv_screen.close()
	inv_screen.queue_free()

	# 4. DialogueBox typed Array[DialogueLine] + force_close() (Blocker #3 regression!)
	var dbox := (load("res://ui/dialogue_box/dialogue_box.tscn") as PackedScene).instantiate()
	add_child(dbox)
	var finished_count: Array[int] = [0]
	dbox.dialogue_finished.connect(func() -> void: finished_count[0] += 1)
	var line := DialogueLine.new()
	line.speaker_name = "Test"
	line.text = "Hello Crystal Saga!"
	var lines: Array[DialogueLine] = [line]
	dbox.start_dialogue(lines)
	await get_tree().process_frame
	dbox.force_close()
	_assert(finished_count[0] == 1, "DialogueBox.force_close() must emit dialogue_finished once")
	dbox.queue_free()
	await get_tree().process_frame


func _test_quests_equipment_and_save_load() -> void:
	# Reset state cleanly
	GameManager.from_save_data({})
	InventoryManager.from_save_data({gold = 100, items = []})
	QuestManager.from_save_data({active = [], completed = [], turned_in = []})
	PartyManager.from_save_data({members = []})

	# GameManager API parity (get_flag, get_all_flags, load_flags)
	GameManager.set_flag("test_gm_flag", true)
	_assert(GameManager.get_flag("test_gm_flag") and GameManager.has_flag("test_gm_flag"), "GameManager.get_flag() should match has_flag()")
	var snap := GameManager.get_all_flags()
	_assert(snap.get("test_gm_flag", false) == true, "GameManager.get_all_flags() should contain set flag")
	GameManager.load_flags({})
	_assert(not GameManager.get_flag("test_gm_flag"), "GameManager.load_flags({}) should replace flags")

	# InventoryManager signals & use_item() parity
	var added_events: Array[int] = []
	var removed_events: Array[int] = []
	var on_added := func(_item: ItemData, new_count: int) -> void: added_events.append(new_count)
	var on_removed := func(_item: ItemData, new_count: int) -> void: removed_events.append(new_count)
	InventoryManager.item_added.connect(on_added)
	InventoryManager.item_removed.connect(on_removed)
	var potion_test := load("res://data/items/potion.tres") as ItemData
	InventoryManager.add_item(potion_test, 2)
	_assert(InventoryManager.use_item(potion_test), "InventoryManager.use_item() should consume a usable potion")
	_assert(added_events == [2] and removed_events == [1], "InventoryManager item_added/item_removed counts mismatch (%s / %s)" % [added_events, removed_events])
	InventoryManager.item_added.disconnect(on_added)
	InventoryManager.item_removed.disconnect(on_removed)
	InventoryManager.from_save_data({gold = 100, items = []})

	var aiden := ResourceLoader.load("res://data/characters/aiden.tres", "", ResourceLoader.CACHE_MODE_IGNORE) as CharacterData
	aiden.current_hp = aiden.max_hp
	aiden.current_mp = aiden.max_mp
	PartyManager.add_member(aiden)

	var sword := load("res://data/items/iron_sword.tres") as ItemData
	var armor := load("res://data/items/leather_armor.tres") as ItemData
	# CharacterData.predict_equip() parity (must not mutate equipped slots)
	var predicted := aiden.predict_equip(sword)
	_assert(predicted.attack == sword.attack_bonus and aiden.equipped_weapon == null, "predict_equip() must preview ATK bonus without mutating equipment")

	InventoryManager.add_item(sword, 1)
	InventoryManager.add_item(armor, 1)

	var eq_panel := (load("res://ui/equipment/equipment_panel.tscn") as PackedScene).instantiate()
	add_child(eq_panel)
	eq_panel.show_character(aiden)
	eq_panel._on_slot_pressed(ItemData.EquipSlot.WEAPON)
	eq_panel._on_slot_pressed(ItemData.EquipSlot.ARMOR)
	_assert(aiden.equipped_weapon == sword and aiden.equipped_armor == armor, "EquipmentPanel should equip weapon & armor")
	_assert(aiden.get_effective_attack() == aiden.attack + sword.attack_bonus, "Weapon ATK bonus mismatch")
	_assert(aiden.get_effective_defense() == aiden.defense + armor.defense_bonus, "Armor DEF bonus mismatch")
	eq_panel.queue_free()

	# Quest lifecycle (Module 20 canonical API: QuestState, reward_items, is_quest_complete, get_quest_state, turn_in_quest_by_id)
	var q_pendant := load("res://data/quests/lost_pendant.tres") as QuestData
	_assert(q_pendant.reward_items.size() == 1 and q_pendant.reward_items[0].id == "swift_ring", "lost_pendant.tres must define reward_items with swift_ring")
	_assert(QuestManager.get_quest_state("lost_pendant") == QuestData.QuestState.NOT_STARTED, "Fresh quest state must be NOT_STARTED")
	QuestManager.start_quest(q_pendant)
	_assert(QuestManager.get_quest_state("lost_pendant") == QuestData.QuestState.ACTIVE, "Started quest state must be ACTIVE")
	GameManager.set_flag("pendant_found")
	_assert(QuestManager.is_quest_complete("lost_pendant"), "Setting pendant_found should auto-complete lost_pendant")
	_assert(QuestManager.get_quest_state("lost_pendant") == QuestData.QuestState.COMPLETE, "Completed quest state must be COMPLETE")
	_assert(QuestManager.turn_in_quest_by_id("lost_pendant"), "turn_in_quest_by_id() on completed quest should succeed")
	_assert(not QuestManager.turn_in_quest_by_id("lost_pendant"), "Second turn_in_quest_by_id() must return false")
	_assert(QuestManager.get_quest_state("lost_pendant") == QuestData.QuestState.TURNED_IN, "Turned-in quest state must be TURNED_IN")
	_assert(GameManager.has_flag("pendant_returned") and InventoryManager.gold == 150 and InventoryManager.has_item("swift_ring"), "Quest turn-in rewards mismatch")

	# SceneManager.change_scene() live transition test
	var transitions: Array[String] = []
	var on_t_start := func() -> void: transitions.append("start")
	var on_t_end := func() -> void: transitions.append("end")
	SceneManager.transition_started.connect(on_t_start)
	SceneManager.transition_finished.connect(on_t_end)

	await SceneManager.change_scene("res://scenes/willowbrook/willowbrook.tscn", "from_whisperwood")
	_assert(transitions == ["start", "end"], "SceneManager.change_scene() must emit transition_started and transition_finished")
	_assert(get_tree().current_scene != null and get_tree().current_scene.scene_file_path == "res://scenes/willowbrook/willowbrook.tscn", "SceneManager must load willowbrook.tscn as current_scene")
	var wb_player := get_tree().get_first_node_in_group("player") as Node2D
	var wb_spawn := get_tree().current_scene.get_node_or_null("SpawnPoints/from_whisperwood") as Node2D
	_assert(wb_player != null and wb_spawn != null and wb_player.global_position.is_equal_approx(wb_spawn.global_position), "SceneManager must place player at requested spawn marker")

	await SceneManager.change_scene("res://scenes/whisperwood/whisperwood.tscn", "from_willowbrook")
	_assert(get_tree().current_scene != null and get_tree().current_scene.scene_file_path == "res://scenes/whisperwood/whisperwood.tscn", "SceneManager must transition to whisperwood.tscn")
	SceneManager.transition_started.disconnect(on_t_start)
	SceneManager.transition_finished.disconnect(on_t_end)

	# Full SaveManager.save_game() -> change_scene away -> wipe state -> SaveManager.load_game() scene-reload roundtrip
	var ww_player := get_tree().get_first_node_in_group("player") as Node2D
	var saved_pos := Vector2(212.0, 148.0)
	if ww_player:
		ww_player.global_position = saved_pos
	_assert(SaveManager.save_game(3), "SaveManager.save_game(3) should succeed")
	_assert(SaveManager.slot_exists(3), "Save slot 3 should exist after saving")

	# Verify saved JSON schema matches Module 22 keys
	var save_path := SaveManager.SAVE_DIR + "save_3.json"
	var f := FileAccess.open(save_path, FileAccess.READ)
	var parsed: Dictionary = JSON.parse_string(f.get_as_text())
	f.close()
	var saved_items: Array = parsed.get("inventory", {}).get("items", [])
	var saved_members: Array = parsed.get("party", {}).get("members", [])
	_assert(not saved_items.is_empty() and saved_items[0].has("item_id") and saved_items[0].has("item_path"), "InventoryManager save JSON must include item_id and item_path")
	_assert(not saved_members.is_empty() and saved_members[0].has("id") and saved_members[0].has("weapon_path"), "PartyManager save JSON must include id and weapon_path")

	# Move to a different scene and wipe all autoload state before calling real SaveManager.load_game(3)
	await SceneManager.change_scene("res://scenes/willowbrook/willowbrook.tscn", "default")
	GameManager.from_save_data({})
	InventoryManager.from_save_data({gold = 0, items = []})
	PartyManager.from_save_data({members = []})
	QuestManager.from_save_data({active = [], completed = [], turned_in = []})

	var loaded: bool = await SaveManager.load_game(3)
	_assert(loaded, "SaveManager.load_game(3) should return true")
	_assert(get_tree().current_scene != null and get_tree().current_scene.scene_file_path == "res://scenes/whisperwood/whisperwood.tscn", "SaveManager.load_game(3) must reload saved scene whisperwood.tscn")
	var restored_player := get_tree().get_first_node_in_group("player") as Node2D
	_assert(restored_player != null and restored_player.global_position.is_equal_approx(saved_pos), "SaveManager.load_game(3) must restore exact player_position (got %s)" % [restored_player.global_position if restored_player else Vector2.ZERO])
	_assert(GameManager.has_flag("pendant_returned"), "Loaded save must restore GameManager flags")
	_assert(InventoryManager.gold == 150 and InventoryManager.has_item("swift_ring"), "Loaded save must restore InventoryManager gold & items")
	_assert(PartyManager.get_members().size() == 1 and PartyManager.get_members()[0].equipped_weapon == sword, "Loaded save must restore PartyManager & equipment")
	_assert(QuestManager.get_quest_state("lost_pendant") == QuestData.QuestState.TURNED_IN, "Loaded save must restore QuestManager state")

	# Clean up save file and test SaveManager.get_slot_info() malformed JSON resilience
	DirAccess.remove_absolute(save_path)
	_assert(SaveManager.get_slot_info(3).is_empty(), "Missing save slot must return empty info dict")
	var corrupt_file := FileAccess.open(save_path, FileAccess.WRITE)
	corrupt_file.store_string("{not valid json")
	corrupt_file.close()
	_assert(SaveManager.get_slot_info(3).is_empty(), "Corrupted JSON save must return empty info dict cleanly")
	var arr_file := FileAccess.open(save_path, FileAccess.WRITE)
	arr_file.store_string("[1, 2, 3]")
	arr_file.close()
	_assert(SaveManager.get_slot_info(3).is_empty(), "Non-Dictionary JSON root must return empty info dict cleanly")
	DirAccess.remove_absolute(save_path)

	# Live SceneManager.start_battle() -> SceneManager.return_from_battle() full round-trip
	await SceneManager.change_scene("res://scenes/crystal_cavern/crystal_cavern.tscn", "from_whisperwood")
	_assert(get_tree().current_scene != null and get_tree().current_scene.scene_file_path == "res://scenes/crystal_cavern/crystal_cavern.tscn", "SceneManager must load crystal_cavern.tscn")
	_assert(MusicManager._current_track_path == "res://audio/music/dungeon_theme.ogg", "CrystalCavern must start dungeon_theme.ogg")
	var cc_player := get_tree().get_first_node_in_group("player") as Node2D
	_assert(cc_player != null and cc_player.current_state == cc_player.State.IDLE and cc_player.facing_direction == Vector2.DOWN, "Player must expose Module 06 current_state and facing_direction")
	var pre_battle_pos := Vector2(180.0, 220.0)
	cc_player.global_position = pre_battle_pos

	# PauseMenu -> submenu handoff on live pause_allowed scene
	PauseMenu.open()
	_assert(get_tree().paused and PauseMenu._is_open, "PauseMenu.open() must pause pause_allowed scene")
	PauseMenu._open_inventory()
	await get_tree().process_frame
	var cc_inv := get_tree().get_first_node_in_group("inventory_screens")
	_assert(cc_inv != null and cc_inv._is_open and not PauseMenu._is_open, "PauseMenu._open_inventory() must hand off to InventoryScreen")
	cc_inv.close()
	_assert(not get_tree().paused, "Closing InventoryScreen must unpause")

	# EncounterSystem enter -> exit -> re-enter regression (must not wipe zone.encounters!)
	var enc_sys := get_tree().current_scene.get_node("EncounterSystem")
	var main_corridor := get_tree().current_scene.get_node("EncounterZones/MainCorridor")
	enc_sys.enter_zone(main_corridor, main_corridor.encounters, main_corridor.encounter_rate)
	enc_sys.exit_zone(main_corridor)
	_assert(main_corridor.encounters.size() == 2, "EncounterSystem.exit_zone() must not mutate or clear EncounterZone.encounters")

	# SaveCrystal._activate() interactive save flow (select slot 3 -> heals party & writes save)
	var hero_member := PartyManager.get_members()[0]
	hero_member.current_hp = 15
	hero_member.current_mp = 3
	var crystal := get_tree().current_scene.get_node("YSortGroup/SaveCrystal")
	crystal._activate()
	await get_tree().process_frame
	var save_dialog: Node = null
	for child in get_tree().current_scene.get_children():
		if child.has_signal("slot_selected"):
			save_dialog = child
			break
	_assert(save_dialog != null and get_tree().paused, "SaveCrystal._activate() must open SaveSlotDialog while paused")
	if save_dialog:
		save_dialog.slot_selected.emit(3)
	await get_tree().process_frame
	await get_tree().process_frame
	_assert(not get_tree().paused and hero_member.current_hp == hero_member.max_hp and hero_member.current_mp == hero_member.max_mp, "SaveCrystal save must restore full HP/MP and unpause")
	_assert(SaveManager.slot_exists(3), "SaveCrystal must write selected save slot")
	DirAccess.remove_absolute(save_path)

	# Full live battle transition round-trip
	var battle_party: Array[BattlerData] = []
	for m in PartyManager.get_members():
		var b := BattlerData.new()
		b.character_data = m
		b.is_player_controlled = true
		battle_party.append(b)
	var battle_slime := BattlerData.from_enemy(load("res://data/enemies/crystal_slime.tres") as EnemyData)
	var battle_enemies: Array[BattlerData] = [battle_slime]
	await SceneManager.start_battle({party = battle_party, enemies = battle_enemies, can_flee = true})
	_assert(get_tree().current_scene != null and get_tree().current_scene.scene_file_path == "res://scenes/battle/battle.tscn", "SceneManager.start_battle() must load battle.tscn")
	_assert(MusicManager._current_track_path == "res://audio/music/battle_theme.ogg", "SceneManager.start_battle() must switch to battle_theme.ogg")
	await SceneManager.return_from_battle()
	_assert(get_tree().current_scene != null and get_tree().current_scene.scene_file_path == "res://scenes/crystal_cavern/crystal_cavern.tscn", "SceneManager.return_from_battle() must reload crystal_cavern.tscn")
	var post_battle_player := get_tree().get_first_node_in_group("player") as Node2D
	_assert(post_battle_player != null and post_battle_player.global_position.is_equal_approx(pre_battle_pos), "SceneManager.return_from_battle() must restore exact player position")
	_assert(MusicManager._current_track_path == "res://audio/music/dungeon_theme.ogg", "SceneManager.return_from_battle() must resume dungeon_theme.ogg")

	if get_tree().current_scene:
		get_tree().current_scene.queue_free()
		get_tree().current_scene = null
	await get_tree().process_frame


func _test_world_scenes_and_cutscene() -> void:
	# Instantiate all 3 overworld scenes and remaining UI flow scenes cleanly
	for scene_path in [
		"res://scenes/willowbrook/willowbrook.tscn",
		"res://scenes/whisperwood/whisperwood.tscn",
		"res://ui/title_screen/title_screen.tscn",
		"res://ui/game_over/game_over.tscn",
		"res://ui/ending/ending.tscn",
		"res://ui/credits/credits.tscn",
		"res://ui/save_slot_dialog/save_slot_dialog.tscn",
		"res://ui/settings/settings_panel.tscn",
	]:
		var packed := load(scene_path) as PackedScene
		_assert(packed != null, "Failed to load scene: " + scene_path)
		if packed:
			var inst := packed.instantiate()
			add_child(inst)
			await get_tree().process_frame
			inst.queue_free()
			await get_tree().process_frame

	# Deep test CrystalCavern + CutscenePlayer (missing animation & skip!)
	var cavern := (load("res://scenes/crystal_cavern/crystal_cavern.tscn") as PackedScene).instantiate()
	add_child(cavern)
	await get_tree().process_frame

	var cp := cavern.get_node("CutscenePlayer") as CutscenePlayer
	_assert(cp != null, "CrystalCavern must have CutscenePlayer")

	# 1. Missing animation must emit cutscene_finished and not hang
	var missing_emitted: Array[int] = [0]
	var on_missing := func() -> void: missing_emitted[0] += 1
	cp.cutscene_finished.connect(on_missing, CONNECT_ONE_SHOT)
	await cp.play_cutscene(&"nonexistent_anim")
	_assert(missing_emitted[0] == 1, "CutscenePlayer missing animation must emit cutscene_finished")

	# 2. Real guardian_awakening cutscene + letterbox bar animation + skip must emit cutscene_finished exactly once
	var top_bar := cavern.get_node("CutsceneLayer/TopBar") as ColorRect
	var bot_bar := cavern.get_node("CutsceneLayer/BottomBar") as ColorRect
	var ap := cavern.get_node("CutsceneAnimPlayer") as AnimationPlayer
	var skip_emitted: Array[int] = [0]
	cp.cutscene_finished.connect(func() -> void: skip_emitted[0] += 1)
	cp.play_cutscene(&"guardian_awakening", true)
	ap.seek(0.5, true)
	await get_tree().process_frame
	_assert(is_equal_approx(top_bar.size.y, 36.0), "Cutscene TopBar height at 0.5s should be 36.0 (got %s)" % top_bar.size.y)
	_assert(is_equal_approx(bot_bar.size.y, 36.0), "Cutscene BottomBar height at 0.5s should be 36.0 (got %s)" % bot_bar.size.y)
	cp._skip_cutscene()
	await get_tree().process_frame
	_assert(skip_emitted[0] == 1, "CutscenePlayer skip must emit cutscene_finished exactly once (got %d)" % skip_emitted[0])
	_assert(not cavern.get_node("CutsceneLayer").visible, "CutscenePlayer restore_after=true must hide CutsceneLayer")
	_assert(is_equal_approx(top_bar.size.y, 0.0) and is_equal_approx(bot_bar.size.y, 0.0), "Cutscene RESET must collapse letterbox bars")

	cavern.queue_free()
	await get_tree().process_frame


func _test_gameplay_regressions_and_map_walkability() -> void:
	# 1. InventoryManager non-stackable duplicate add must not silently overwrite
	InventoryManager.from_save_data({gold = 100, items = []})
	var unique_item := ItemData.new()
	unique_item.id = "test_nonstack"
	unique_item.display_name = "Test Relic"
	unique_item.stackable = false
	InventoryManager.add_item(unique_item, 1)
	InventoryManager.add_item(unique_item, 1)
	_assert(InventoryManager.get_item_count("test_nonstack") == 2, "Non-stackable add_item must not overwrite existing copy")

	# 2. Innkeeper Yes choice must spend 20g, heal party, and play confirmation dialogue
	GameManager.from_save_data({})
	InventoryManager.from_save_data({gold = 100, items = []})
	QuestManager.from_save_data({active = [], completed = [], turned_in = []})
	PartyManager.from_save_data({members = []})
	var aiden := ResourceLoader.load("res://data/characters/aiden.tres", "", ResourceLoader.CACHE_MODE_IGNORE) as CharacterData
	aiden.current_hp = 12
	aiden.current_mp = 2
	PartyManager.add_member(aiden)

	var wb := (load("res://scenes/willowbrook/willowbrook.tscn") as PackedScene).instantiate()
	add_child(wb)
	await get_tree().process_frame
	var dbox := wb.get_node("DialogueBox")
	wb._handle_innkeeper("Innkeeper")
	await get_tree().process_frame
	dbox._skip_typing()
	await get_tree().process_frame
	_assert(dbox._choices_container.get_child_count() == 2, "Innkeeper should present 2 dialogue choices")
	dbox._on_choice_pressed(0)  # Choose Yes (20g)
	await get_tree().process_frame
	_assert(InventoryManager.gold == 80, "Innkeeper Yes must deduct 20 gold (got %d)" % InventoryManager.gold)
	_assert(aiden.current_hp == aiden.max_hp and aiden.current_mp == aiden.max_mp, "Innkeeper Yes must restore full HP/MP")
	_assert(dbox._panel.visible, "Innkeeper Yes must show follow-up confirmation dialogue")
	dbox.force_close()
	await get_tree().process_frame

	# 3. Lost Pendant out-of-order turn-in (pendant found before ever speaking to Fynn)
	var pendant := load("res://data/items/pendant.tres") as ItemData
	InventoryManager.add_item(pendant, 1)
	GameManager.set_flag("pendant_found")
	var fynn := wb.get_node("YSortGroup/Fynn") as NPC
	_assert(fynn != null and fynn is CharacterBody2D, "Fynn node must be an NPC extending CharacterBody2D")
	wb._apply_post_dialogue_effects(fynn)
	_assert(GameManager.has_flag("pendant_returned"), "Early pendant turn-in must set pendant_returned")
	_assert(QuestManager.get_quest_state("lost_pendant") == QuestData.QuestState.TURNED_IN, "Early pendant turn-in must mark lost_pendant TURNED_IN")
	_assert(not InventoryManager.has_item("pendant") and InventoryManager.has_item("swift_ring"), "Early pendant turn-in must exchange pendant for Swift Ring")
	wb.queue_free()
	await get_tree().process_frame

	# 4. CrystalCavern EncounterZones populated, BossDoor parity, & boss sprite hidden when already defeated
	GameManager.set_flag("world.crystal_cavern.crystal_guardian.defeated")
	var cavern := (load("res://scenes/crystal_cavern/crystal_cavern.tscn") as PackedScene).instantiate()
	add_child(cavern)
	await get_tree().process_frame
	var boss_door := cavern.get_node("YSortGroup/BossDoor")
	_assert(boss_door.required_item_id == "crystal_key" and not boss_door.unlock_message.is_empty() and not boss_door.open_message.is_empty(), "BossDoor must expose Module 16 required_item_id, unlock_message, and open_message")
	# BossDoor._try_open() without crystal_key must stay locked; with crystal_key must unlock
	InventoryManager.from_save_data({gold = 0, items = []})
	boss_door._try_open()
	_assert(not boss_door.is_unlocked, "BossDoor._try_open() must remain locked without crystal_key")
	var ckey := load("res://data/items/crystal_key.tres") as ItemData
	InventoryManager.add_item(ckey, 1)
	boss_door._try_open()
	await get_tree().process_frame
	_assert(boss_door.is_unlocked and GameManager.has_flag("world.crystal_cavern.boss_door.unlocked"), "BossDoor._try_open() with crystal_key must unlock and set world flag")
	_assert(boss_door.get_node("CollisionShape2D").disabled, "Unlocked BossDoor must disable its CollisionShape2D")
	_assert(cavern.get_node("EncounterZones/MainCorridor").encounters.size() == 2, "MainCorridor must load 2 EncounterData entries")
	_assert(cavern.get_node("EncounterZones/DeepCavern").encounters.size() == 2, "DeepCavern must load 2 EncounterData entries")
	_assert(not cavern.get_node("YSortGroup/CrystalGuardianSprite").visible, "CrystalGuardianSprite must hide when already defeated")
	var props_layer := cavern.get_node("Map/Props") as TileMapLayer
	var potion_chest := cavern.get_node("YSortGroup/PotionChest") as Node2D
	var potion_cell := Vector2i(floori(potion_chest.global_position.x / 16.0), floori(potion_chest.global_position.y / 16.0))
	_assert(props_layer.get_cell_source_id(potion_cell) == -1, "PotionChest must not overlap a Props tile")
	cavern.queue_free()
	await get_tree().process_frame

	# 5. BFS walkability across all 3 maps (every NPC, chest, crystal, door, trigger, spawn, exit reachable)
	GameManager.from_save_data({})
	for entry in [
		{name = "Willowbrook", path = "res://scenes/willowbrook/willowbrook.tscn", targets = [
			"YSortGroup/Player", "YSortGroup/ElderMaren", "YSortGroup/Fynn", "YSortGroup/Lira",
			"YSortGroup/Shopkeeper", "YSortGroup/Innkeeper", "SpawnPoints/from_whisperwood", "ExitToWhisperwood",
		]},
		{name = "Whisperwood", path = "res://scenes/whisperwood/whisperwood.tscn", targets = [
			"YSortGroup/Player", "YSortGroup/PendantChest", "SpawnPoints/from_willowbrook",
			"SpawnPoints/from_cavern", "ExitToWillowbrook", "ExitToCavern",
		]},
		{name = "CrystalCavern", path = "res://scenes/crystal_cavern/crystal_cavern.tscn", targets = [
			"YSortGroup/Player", "YSortGroup/PotionChest", "YSortGroup/CrystalKeyChest",
			"YSortGroup/SaveCrystal", "YSortGroup/BossDoor", "YSortGroup/BossTrigger",
			"SpawnPoints/from_whisperwood", "ExitToWhisperwood",
		]},
	]:
		var sc := (load(entry.path) as PackedScene).instantiate()
		add_child(sc)
		await get_tree().process_frame
		_assert_map_reachable(entry.name, sc, entry.targets)
		sc.queue_free()
		await get_tree().process_frame


func _assert_map_reachable(label: String, scene: Node, target_paths: Array) -> void:
	var map_node := scene.get_node("Map")
	var min_x := 9999
	var min_y := 9999
	var max_x := -9999
	var max_y := -9999
	var blocked: Dictionary = {}
	var has_floor: Dictionary = {}
	for c in map_node.get_children():
		if c is TileMapLayer:
			var layer := c as TileMapLayer
			var ts := layer.tile_set
			for cell in layer.get_used_cells():
				min_x = mini(min_x, cell.x)
				min_y = mini(min_y, cell.y)
				max_x = maxi(max_x, cell.x)
				max_y = maxi(max_y, cell.y)
				has_floor[cell] = true
				var td := layer.get_cell_tile_data(cell)
				if td and ts and ts.get_physics_layers_count() > 0 and td.get_collision_polygons_count(0) > 0:
					blocked[cell] = true
	var player := scene.get_node("YSortGroup/Player") as Node2D
	var start_cell := Vector2i(floori(player.global_position.x / 16.0), floori(player.global_position.y / 16.0))
	var visited: Dictionary = {}
	var queue: Array[Vector2i] = []
	if not blocked.has(start_cell):
		visited[start_cell] = true
		queue.append(start_cell)
	while not queue.is_empty():
		var cur: Vector2i = queue.pop_front()
		for d in [Vector2i(1, 0), Vector2i(-1, 0), Vector2i(0, 1), Vector2i(0, -1)]:
			var nxt: Vector2i = cur + d
			if nxt.x < min_x or nxt.x > max_x or nxt.y < min_y or nxt.y > max_y:
				continue
			if not visited.has(nxt) and not blocked.has(nxt) and has_floor.has(nxt):
				visited[nxt] = true
				queue.append(nxt)
	for tp in target_paths:
		var node := scene.get_node_or_null(tp) as Node2D
		_assert(node != null, "%s missing expected node %s" % [label, tp])
		if node:
			var cell := Vector2i(floori(node.global_position.x / 16.0), floori(node.global_position.y / 16.0))
			_assert(not blocked.has(cell) and visited.has(cell), "%s target %s at cell %s must be unblocked and reachable" % [label, tp, str(cell)])
