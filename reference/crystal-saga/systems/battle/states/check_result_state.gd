extends BattleState
## Ticks end-of-turn status effects, then checks whether the battle has ended.


func enter(_context: Dictionary = {}) -> void:
	var actor: BattlerData = battle_manager.current_battler
	if actor and actor.is_alive():
		var events: Array[Dictionary] = actor.tick_end_of_turn_statuses()
		for ev in events:
			var effect: StatusEffect = ev.effect
			var amount: int = ev.amount
			if ev.kind == StatusEffect.Kind.POISON and amount > 0:
				print("%s takes %d Poison damage!" % [actor.character_data.display_name, amount])
			elif ev.kind == StatusEffect.Kind.REGEN and amount > 0:
				print("%s recovers %d HP from Regen!" % [actor.character_data.display_name, amount])
			if ev.expired:
				print("%s's %s wore off." % [actor.character_data.display_name, effect.display_name])

	if not battle_manager.is_enemy_alive():
		battle_manager.transition_to_state("Victory")
	elif not battle_manager.is_party_alive():
		battle_manager.transition_to_state("Defeat")
	else:
		battle_manager.transition_to_state("TurnStart")
