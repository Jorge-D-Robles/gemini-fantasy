extends BattleState
## Party wiped. Fades music and transitions to the Game Over screen.


func enter(_context: Dictionary = {}) -> void:
	battle_manager.sync_party_to_character_data()
	battle_manager.battle_lost.emit()
	MusicManager.stop_music(0.5)
	await get_tree().create_timer(2.0).timeout
	if not is_inside_tree():
		return
	SceneManager.change_scene("res://ui/game_over/game_over.tscn")
