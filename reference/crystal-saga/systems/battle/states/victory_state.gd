extends BattleState
## Calculates battle rewards, distributes XP/gold/drops, and returns to the overworld or ending.


func enter(_context: Dictionary = {}) -> void:
	var is_boss_fight: bool = false
	for enemy in battle_manager.enemies:
		if enemy.enemy_data and enemy.enemy_data.id.is_empty():
			push_warning("EnemyData missing id: " + enemy.enemy_data.resource_path)
		if enemy.enemy_data and enemy.enemy_data.id == "crystal_guardian":
			is_boss_fight = true
			break

	if is_boss_fight:
		battle_manager.sync_party_to_character_data()
		GameManager.set_flag("boss_defeated")
		GameManager.set_flag("world.crystal_cavern.crystal_guardian.defeated")
		battle_manager.battle_won.emit()
		await get_tree().create_timer(2.0).timeout
		if not is_inside_tree():
			return
		SceneManager.change_scene("res://ui/ending/ending.tscn")
		return

	var total_xp: int = 0
	var total_gold: int = 0
	var dropped_items: Array[ItemData] = []

	for enemy in battle_manager.enemies:
		if enemy.enemy_data:
			total_xp += enemy.enemy_data.xp_reward
			total_gold += enemy.enemy_data.gold_reward
			if enemy.enemy_data.drop_item and randf() < enemy.enemy_data.drop_chance:
				dropped_items.append(enemy.enemy_data.drop_item)

	battle_manager.sync_party_to_character_data()

	var alive_party := battle_manager.get_alive_party()
	var xp_per_member: int = floori(float(total_xp) / float(maxi(1, alive_party.size())))
	for battler in alive_party:
		_apply_xp(battler, xp_per_member)

	InventoryManager.add_gold(total_gold)
	print("Gained " + str(total_gold) + " gold!")

	for item in dropped_items:
		InventoryManager.add_item(item)
		print("Found: " + item.display_name + "!")

	battle_manager.battle_won.emit()

	await get_tree().create_timer(2.0).timeout
	if not is_inside_tree():
		return
	SceneManager.return_from_battle()


func _apply_xp(battler: BattlerData, xp: int) -> void:
	if not battler.character_data:
		return
	var char_data: CharacterData = battler.character_data
	print(char_data.display_name + " gained " + str(xp) + " XP!")
	for result in char_data.grant_xp(xp):
		var gains: Dictionary = result.gains
		print(char_data.display_name + " reached level " + str(result.level) + "!")
		print("  HP +" + str(gains.hp) + ", ATK +" + str(gains.attack) +
			", DEF +" + str(gains.defense))
