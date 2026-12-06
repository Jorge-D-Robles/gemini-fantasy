extends Node2D
class_name BattleManager
## Orchestrates battle flow. Attached to the Battle scene root (Node2D).

signal battle_started(party: Array[BattlerData], enemies: Array[BattlerData])
signal turn_started(battler: BattlerData)
signal action_executed(attacker: BattlerData, target: BattlerData, damage: int)
signal battle_won
signal battle_lost

var party: Array[BattlerData] = []
var enemies: Array[BattlerData] = []
var turn_queue: Array[BattlerData] = []
var current_battler: BattlerData
var can_flee: bool = true

@onready var _state_machine: BattleStateMachine = $StateMachine
@onready var _party_positions: Node2D = $PartyPositions
@onready var _enemy_positions: Node2D = $EnemyPositions
@onready var _status_label: Label = $BattleUI/StatusPanel/StatusLabel

const BattlerSpriteScene := preload("res://entities/battle/battler_sprite.tscn")


func _ready() -> void:
	for state in _state_machine.states.values():
		state.battle_manager = self
	turn_started.connect(_on_turn_started)
	action_executed.connect(_on_action_executed)
	battle_won.connect(_on_battle_won)
	battle_lost.connect(_on_battle_lost)


func initialize_battle(party_data: Array[BattlerData], enemy_data: Array[BattlerData]) -> void:
	party = party_data
	enemies = enemy_data

	for battler in party:
		battler.initialize_from_character()
	for battler in enemies:
		battler.initialize_from_character()

	_spawn_battler_sprites(party, _party_positions)
	_spawn_battler_sprites(enemies, _enemy_positions)

	battle_started.emit(party, enemies)
	_refresh_status_hud("Battle Start!")
	_state_machine.start("Intro")


func _on_turn_started(battler: BattlerData) -> void:
	_refresh_status_hud("%s's turn" % battler.character_data.display_name)


func _on_action_executed(attacker: BattlerData, target: BattlerData, damage: int) -> void:
	_refresh_status_hud("%s hit %s for %d!" % [
		attacker.character_data.display_name,
		target.character_data.display_name,
		damage,
	])


func _on_battle_won() -> void:
	_refresh_status_hud("Victory!")


func _on_battle_lost() -> void:
	_refresh_status_hud("Defeated...")


func _refresh_status_hud(banner: String) -> void:
	if not _status_label:
		return
	var parts: Array[String] = [banner]
	for member in party:
		if member.character_data:
			parts.append("%s HP:%d/%d MP:%d/%d" % [
				member.character_data.display_name,
				member.current_hp,
				member.character_data.max_hp,
				member.current_mp,
				member.character_data.max_mp,
			])
	_status_label.text = "  |  ".join(parts)


func transition_to_state(state_name: String, context: Dictionary = {}) -> void:
	_state_machine.transition_to(state_name, context)


func sync_party_to_character_data() -> void:
	for battler in party:
		if battler.character_data:
			battler.character_data.current_hp = battler.current_hp
			battler.character_data.current_mp = battler.current_mp


func _spawn_battler_sprites(battlers: Array[BattlerData], positions: Node2D) -> void:
	var slots := positions.get_children()
	for i in battlers.size():
		if i >= slots.size():
			break
		var sprite_node: Node2D = BattlerSpriteScene.instantiate()
		slots[i].add_child(sprite_node)
		sprite_node.setup(battlers[i])


func build_turn_queue() -> void:
	turn_queue.clear()
	var all_battlers: Array[BattlerData] = []
	for b in party:
		if b.is_alive():
			all_battlers.append(b)
	for b in enemies:
		if b.is_alive():
			all_battlers.append(b)
	all_battlers.sort_custom(func(a: BattlerData, b: BattlerData) -> bool:
		return a.current_speed > b.current_speed
	)
	turn_queue = all_battlers


func get_next_battler() -> BattlerData:
	while not turn_queue.is_empty():
		var battler: BattlerData = turn_queue.pop_front()
		if battler.is_alive():
			return battler
	return null


func is_party_alive() -> bool:
	return party.any(func(b: BattlerData) -> bool: return b.is_alive())


func is_enemy_alive() -> bool:
	return enemies.any(func(b: BattlerData) -> bool: return b.is_alive())


func get_alive_enemies() -> Array[BattlerData]:
	var alive: Array[BattlerData] = []
	for b in enemies:
		if b.is_alive():
			alive.append(b)
	return alive


func get_alive_party() -> Array[BattlerData]:
	var alive: Array[BattlerData] = []
	for b in party:
		if b.is_alive():
			alive.append(b)
	return alive
