extends Node
## Tracks player steps in active encounter zones and triggers weighted random encounters.

signal encounter_triggered(encounter: EncounterData)

const STEP_DISTANCE: float = 16.0

var _in_encounter_zone: bool = false
var _active_zone: Node = null
var _current_encounters: Array[EncounterData] = []
var _encounter_rate: float = 0.6
var _step_distance: float = 0.0
var _step_threshold: int = 12
var _last_player_pos: Vector2 = Vector2.ZERO
var _has_last_pos: bool = false


func _physics_process(_delta: float) -> void:
	if not _in_encounter_zone or _current_encounters.is_empty():
		return
	var player := get_tree().get_first_node_in_group("player") as Node2D
	if not player:
		return
	if not _has_last_pos:
		_last_player_pos = player.global_position
		_has_last_pos = true
		return

	var dist := player.global_position.distance_to(_last_player_pos)
	_last_player_pos = player.global_position
	if dist <= 0.1:
		return

	_step_distance += dist
	if _step_distance >= STEP_DISTANCE * _step_threshold:
		_step_distance = 0.0
		_step_threshold = randi_range(8, 20)
		if randf() < _encounter_rate:
			var picked := _pick_weighted_encounter()
			if picked:
				encounter_triggered.emit(picked)


func enter_zone(zone: Node, encounters: Array[EncounterData], rate: float) -> void:
	_active_zone = zone
	_current_encounters = encounters.duplicate()
	_encounter_rate = rate
	_in_encounter_zone = true
	_step_distance = 0.0
	_step_threshold = randi_range(10, 25)
	_has_last_pos = false


func exit_zone(zone: Node) -> void:
	if _active_zone != zone:
		return
	_active_zone = null
	_in_encounter_zone = false
	_current_encounters = []


func _pick_weighted_encounter() -> EncounterData:
	var total_weight: float = 0.0
	for enc in _current_encounters:
		total_weight += maxf(0.0, enc.weight)
	if total_weight <= 0.0:
		return _current_encounters[0] if not _current_encounters.is_empty() else null

	var roll: float = randf() * total_weight
	var cumulative: float = 0.0
	for enc in _current_encounters:
		cumulative += maxf(0.0, enc.weight)
		if roll <= cumulative:
			return enc
	return _current_encounters[-1]
