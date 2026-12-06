extends Resource
class_name CharacterData
## Persistent data definition and progression state for a party character.

@export var id: String = ""
@export var display_name: String = ""
@export var portrait: Texture2D
@export var overworld_sprite: SpriteFrames

@export_group("Base Stats")
@export var level: int = 1
@export var max_hp: int = 100
@export var max_mp: int = 20
@export var attack: int = 12
@export var defense: int = 8
@export var speed: int = 10

@export_group("Growth Per Level")
@export var hp_growth: int = 10
@export var mp_growth: int = 4
@export var attack_growth: int = 2
@export var defense_growth: int = 2
@export var speed_growth: int = 1

@export_group("Equipment")
@export var equipped_weapon: ItemData
@export var equipped_armor: ItemData
@export var equipped_accessory: ItemData

@export_group("Magic")
@export var abilities: Array[AbilityData] = []

var current_hp: int = 100
var current_mp: int = 20
var current_xp: int = 0


func get_effective_attack() -> int:
	var total: int = attack
	if equipped_weapon:
		total += equipped_weapon.attack_bonus
	if equipped_armor:
		total += equipped_armor.attack_bonus
	if equipped_accessory:
		total += equipped_accessory.attack_bonus
	return total


func get_effective_defense() -> int:
	var total: int = defense
	if equipped_weapon:
		total += equipped_weapon.defense_bonus
	if equipped_armor:
		total += equipped_armor.defense_bonus
	if equipped_accessory:
		total += equipped_accessory.defense_bonus
	return total


func get_effective_speed() -> int:
	var total: int = speed
	if equipped_weapon:
		total += equipped_weapon.speed_bonus
	if equipped_armor:
		total += equipped_armor.speed_bonus
	if equipped_accessory:
		total += equipped_accessory.speed_bonus
	return total


func equip(item: ItemData) -> ItemData:
	if not item or item.item_type != ItemData.ItemType.EQUIPMENT:
		return null
	var previous: ItemData = null
	match item.equip_slot:
		ItemData.EquipSlot.WEAPON:
			previous = equipped_weapon
			equipped_weapon = item
		ItemData.EquipSlot.ARMOR:
			previous = equipped_armor
			equipped_armor = item
		ItemData.EquipSlot.ACCESSORY:
			previous = equipped_accessory
			equipped_accessory = item
	return previous


func unequip(slot: ItemData.EquipSlot) -> ItemData:
	var removed: ItemData = null
	match slot:
		ItemData.EquipSlot.WEAPON:
			removed = equipped_weapon
			equipped_weapon = null
		ItemData.EquipSlot.ARMOR:
			removed = equipped_armor
			equipped_armor = null
		ItemData.EquipSlot.ACCESSORY:
			removed = equipped_accessory
			equipped_accessory = null
	return removed


func predict_equip(candidate: ItemData) -> Dictionary:
	## Returns a stat diff (attack, defense, speed) without modifying the character.
	if not candidate or candidate.item_type != ItemData.ItemType.EQUIPMENT:
		return {attack = 0, defense = 0, speed = 0}

	var current_atk := get_effective_attack()
	var current_def := get_effective_defense()
	var current_spd := get_effective_speed()

	var slot := candidate.equip_slot
	var old_item: ItemData = null
	match slot:
		ItemData.EquipSlot.WEAPON:
			old_item = equipped_weapon
			equipped_weapon = candidate
		ItemData.EquipSlot.ARMOR:
			old_item = equipped_armor
			equipped_armor = candidate
		ItemData.EquipSlot.ACCESSORY:
			old_item = equipped_accessory
			equipped_accessory = candidate

	var diff := {
		attack = get_effective_attack() - current_atk,
		defense = get_effective_defense() - current_def,
		speed = get_effective_speed() - current_spd,
	}

	match slot:
		ItemData.EquipSlot.WEAPON:
			equipped_weapon = old_item
		ItemData.EquipSlot.ARMOR:
			equipped_armor = old_item
		ItemData.EquipSlot.ACCESSORY:
			equipped_accessory = old_item

	return diff


static func xp_for_level(target_level: int) -> int:
	return target_level * target_level * 10


func level_up() -> Dictionary:
	level += 1
	var gains: Dictionary = {
		hp = hp_growth + randi_range(0, 2),
		mp = mp_growth + randi_range(0, 1),
		attack = attack_growth + randi_range(0, 1),
		defense = defense_growth + randi_range(0, 1),
		speed = speed_growth,
	}
	var old_max_hp: int = max_hp
	var old_max_mp: int = max_mp
	max_hp += gains.hp
	max_mp += gains.mp
	current_hp = mini(current_hp + (max_hp - old_max_hp), max_hp)
	current_mp = mini(current_mp + (max_mp - old_max_mp), max_mp)
	attack += gains.attack
	defense += gains.defense
	speed += gains.speed
	return gains


func grant_xp(xp: int) -> Array[Dictionary]:
	current_xp += xp
	var level_ups: Array[Dictionary] = []
	var required: int = CharacterData.xp_for_level(level)
	while current_xp >= required:
		current_xp -= required
		var gains: Dictionary = level_up()
		level_ups.append({
			level = level,
			gains = gains,
		})
		required = CharacterData.xp_for_level(level)
	return level_ups
