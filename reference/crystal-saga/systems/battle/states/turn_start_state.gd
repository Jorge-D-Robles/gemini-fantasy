extends BattleState
## Builds the turn queue when empty, pops the next alive battler, and skips stunned turns.


func enter(_context: Dictionary = {}) -> void:
	if battle_manager.turn_queue.is_empty():
		battle_manager.build_turn_queue()
	await _process_next_turn()


func _process_next_turn() -> void:
	var battler := battle_manager.get_next_battler()

	if battler == null:
		battle_manager.build_turn_queue()
		battler = battle_manager.get_next_battler()
		if battler == null:
			return

	battle_manager.current_battler = battler
	battler.defense_boost = 0
	battle_manager.turn_started.emit(battler)

	if battler.is_stunned():
		print("%s is stunned and cannot move!" % battler.character_data.display_name)
		await get_tree().create_timer(0.5).timeout
		if not is_inside_tree():
			return
		battle_manager.transition_to_state("CheckResult")
		return

	if battler.is_player_controlled:
		battle_manager.transition_to_state("PlayerChoice", {battler = battler})
	else:
		battle_manager.transition_to_state("ActionExecute", {
			battler = battler,
			action = "enemy_turn",
		})
