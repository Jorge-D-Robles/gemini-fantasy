extends Resource
class_name BattlerData
## Transient per-battle combatant state wrapping a CharacterData or EnemyData.

@export var character_data: CharacterData
var enemy_data: EnemyData = null
@export var is_player_controlled: bool = false

var current_hp: int = 1
var current_mp: int = 0
var current_attack: int = 1
var current_defense: int = 0
var current_speed: int = 1
var defense_boost: int = 0
var active_statuses: Array[StatusEffect] = []


func initialize_from_character() -> void:
	if not character_data:
		return
	if is_player_controlled:
		current_hp = clampi(character_data.current_hp, 0, character_data.max_hp)
		current_mp = clampi(character_data.current_mp, 0, character_data.max_mp)
	else:
		current_hp = character_data.max_hp
		current_mp = character_data.max_mp
	current_attack = character_data.get_effective_attack()
	current_defense = character_data.get_effective_defense()
	current_speed = character_data.get_effective_speed()
	defense_boost = 0
	active_statuses.clear()


func is_alive() -> bool:
	return current_hp > 0


func take_damage(amount: int) -> int:
	var actual: int = mini(current_hp, maxi(0, amount))
	current_hp = maxi(0, current_hp - actual)
	return actual


func heal(amount: int) -> int:
	if not character_data or not is_alive():
		return 0
	var before: int = current_hp
	current_hp = mini(character_data.max_hp, current_hp + maxi(0, amount))
	return current_hp - before


func restore_mp(amount: int) -> int:
	if not character_data:
		return 0
	var before: int = current_mp
	current_mp = mini(character_data.max_mp, current_mp + maxi(0, amount))
	return current_mp - before


func get_effective_attack() -> int:
	var bonus: int = 0
	for status in active_statuses:
		if status.kind == StatusEffect.Kind.ATK_BUFF:
			bonus += status.magnitude
	return maxi(0, current_attack + bonus)


func get_effective_defense() -> int:
	var bonus: int = defense_boost
	for status in active_statuses:
		if status.kind == StatusEffect.Kind.DEF_BUFF:
			bonus += status.magnitude
	return maxi(0, current_defense + bonus)


func apply_status(status: StatusEffect) -> bool:
	if not status or status.id.is_empty():
		return false
	for existing in active_statuses:
		if existing.id == status.id:
			existing.turns_remaining = status.duration
			existing.magnitude = status.magnitude
			return false
	var instance := status.duplicate() as StatusEffect
	instance.turns_remaining = status.duration
	active_statuses.append(instance)
	return true


func is_stunned() -> bool:
	for status in active_statuses:
		if status.kind == StatusEffect.Kind.STUN and status.turns_remaining > 0:
			return true
	return false


func tick_end_of_turn_statuses() -> Array[Dictionary]:
	var events: Array[Dictionary] = []
	var remaining: Array[StatusEffect] = []

	for status in active_statuses:
		var delta: int = 0
		if is_alive():
			match status.kind:
				StatusEffect.Kind.POISON:
					var old_hp: int = current_hp
					current_hp = maxi(0, current_hp - status.magnitude)
					delta = old_hp - current_hp
				StatusEffect.Kind.REGEN:
					delta = heal(status.magnitude)

		status.turns_remaining -= 1
		var expired: bool = status.turns_remaining <= 0
		events.append({
			effect = status,
			kind = status.kind,
			amount = delta,
			expired = expired,
		})
		if not expired:
			remaining.append(status)

	active_statuses = remaining
	return events


static func from_enemy(enemy: EnemyData) -> BattlerData:
	var battler := BattlerData.new()
	var char_data := CharacterData.new()
	char_data.id = enemy.id
	char_data.display_name = enemy.display_name
	char_data.portrait = enemy.sprite if enemy.sprite else preload("res://icon.svg")
	char_data.max_hp = enemy.max_hp
	char_data.max_mp = enemy.max_mp
	char_data.current_hp = enemy.max_hp
	char_data.current_mp = enemy.max_mp
	char_data.attack = enemy.attack
	char_data.defense = enemy.defense
	char_data.speed = enemy.speed
	battler.character_data = char_data
	battler.is_player_controlled = false
	battler.enemy_data = enemy
	return battler


static func calculate_damage(attacker: BattlerData, target: BattlerData) -> int:
	var raw: int = attacker.get_effective_attack() - target.get_effective_defense()
	var variance: int = randi_range(-2, 2)
	return maxi(1, raw + variance)


static func get_element_multiplier(target: BattlerData, element: AbilityData.Element) -> float:
	if target and target.enemy_data:
		return target.enemy_data.get_element_multiplier(element)
	return 1.0


static func calculate_magic_damage(
	caster: BattlerData,
	target: BattlerData,
	ability: AbilityData,
) -> int:
	var raw: int = caster.get_effective_attack() + ability.power - target.get_effective_defense()
	var base_hit: int = maxi(1, raw + randi_range(-2, 2))
	var multiplier: float = get_element_multiplier(target, ability.element)
	return maxi(1, roundi(float(base_hit) * multiplier))


static func calculate_heal(caster: BattlerData, ability: AbilityData) -> int:
	var bonus: int = floori(caster.get_effective_attack() * 0.5)
	return maxi(1, ability.power + bonus + randi_range(-1, 2))
