extends BattleState
## Brief opening pause before the first turn starts.


func enter(_context: Dictionary = {}) -> void:
	await get_tree().create_timer(0.5).timeout
	if not is_inside_tree():
		return
	battle_manager.transition_to_state("TurnStart")
