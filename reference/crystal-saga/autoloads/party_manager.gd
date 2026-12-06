extends Node
## Manages the party roster. Autoload as PartyManager.

signal party_member_joined(character: CharacterData)
signal party_member_removed(character: CharacterData)

var members: Array[CharacterData] = []


func _ready() -> void:
	var aiden: CharacterData = ResourceLoader.load(
		"res://data/characters/aiden.tres", "", ResourceLoader.CACHE_MODE_IGNORE,
	) as CharacterData
	if aiden:
		aiden.current_hp = aiden.max_hp
		aiden.current_mp = aiden.max_mp
		add_member(aiden)


func add_member(character: CharacterData) -> void:
	if not character or members.has(character):
		return
	members.append(character)
	party_member_joined.emit(character)


func remove_member(character: CharacterData) -> void:
	if members.has(character):
		members.erase(character)
		party_member_removed.emit(character)


func get_members() -> Array[CharacterData]:
	return members.duplicate()


func get_member_by_id(id: String) -> CharacterData:
	for member in members:
		if member.id == id:
			return member
	return null


func award_xp_to_party(xp_per_member: int) -> void:
	if xp_per_member <= 0:
		return
	for member in members:
		print(member.display_name + " gained " + str(xp_per_member) + " XP!")
		for result in member.grant_xp(xp_per_member):
			var gains: Dictionary = result.gains
			print(member.display_name + " reached level " + str(result.level) + "!")
			print("  HP +" + str(gains.hp) + ", ATK +" + str(gains.attack) +
				", DEF +" + str(gains.defense))


func to_save_data() -> Dictionary:
	var saved_members: Array[Dictionary] = []
	for member in members:
		var char_path: String = member.resource_path
		if char_path.is_empty():
			char_path = "res://data/characters/%s.tres" % member.id
		saved_members.append({
			id = member.id,
			path = char_path,
			level = member.level,
			current_xp = member.current_xp,
			max_hp = member.max_hp,
			current_hp = member.current_hp,
			max_mp = member.max_mp,
			current_mp = member.current_mp,
			attack = member.attack,
			defense = member.defense,
			speed = member.speed,
			weapon_path = member.equipped_weapon.resource_path if member.equipped_weapon else "",
			armor_path = member.equipped_armor.resource_path if member.equipped_armor else "",
			accessory_path = member.equipped_accessory.resource_path if member.equipped_accessory else "",
		})
	return {members = saved_members}


func from_save_data(data: Dictionary) -> void:
	members.clear()
	var saved_members: Array = data.get("members", [])
	for entry in saved_members:
		if not entry is Dictionary:
			continue
		var char_path: String = str(entry.get("path", ""))
		if char_path.is_empty():
			continue
		var character := ResourceLoader.load(
			char_path, "", ResourceLoader.CACHE_MODE_IGNORE,
		) as CharacterData
		if not character:
			continue
		character.level = int(entry.get("level", character.level))
		character.current_xp = int(entry.get("current_xp", 0))
		character.max_hp = int(entry.get("max_hp", character.max_hp))
		character.current_hp = int(entry.get("current_hp", character.max_hp))
		character.max_mp = int(entry.get("max_mp", character.max_mp))
		character.current_mp = int(entry.get("current_mp", character.max_mp))
		character.attack = int(entry.get("attack", character.attack))
		character.defense = int(entry.get("defense", character.defense))
		character.speed = int(entry.get("speed", character.speed))

		var weapon_path: String = str(entry.get("weapon_path", entry.get("weapon", "")))
		character.equipped_weapon = load(weapon_path) as ItemData if not weapon_path.is_empty() else null
		var armor_path: String = str(entry.get("armor_path", entry.get("armor", "")))
		character.equipped_armor = load(armor_path) as ItemData if not armor_path.is_empty() else null
		var acc_path: String = str(entry.get("accessory_path", entry.get("accessory", "")))
		character.equipped_accessory = load(acc_path) as ItemData if not acc_path.is_empty() else null
		members.append(character)
