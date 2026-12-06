extends Node
## Manages player inventory items and gold. Autoload as InventoryManager.

signal item_added(item: ItemData, new_count: int)
signal item_removed(item: ItemData, new_count: int)
signal inventory_changed
signal gold_changed(new_amount: int)

var _items: Dictionary = {}  # item_id -> {item: ItemData, count: int}
var gold: int = 100


func add_item(item: ItemData, amount: int = 1) -> void:
	if not item or amount <= 0:
		return
	if _items.has(item.id):
		if item.stackable:
			_items[item.id].count = mini(_items[item.id].count + amount, item.max_stack)
		else:
			_items[item.id].count += amount
	else:
		_items[item.id] = {item = item, count = amount}
	item_added.emit(item, int(_items[item.id].count))
	inventory_changed.emit()


func remove_item(item: ItemData, amount: int = 1) -> bool:
	if not item or amount <= 0 or not _items.has(item.id):
		return false
	if _items[item.id].count < amount:
		return false
	_items[item.id].count -= amount
	var remaining: int = int(_items[item.id].count)
	if remaining <= 0:
		_items.erase(item.id)
		remaining = 0
	item_removed.emit(item, remaining)
	inventory_changed.emit()
	return true


func has_item(item_id: String, amount: int = 1) -> bool:
	return _items.has(item_id) and _items[item_id].count >= amount


func get_item_count(item_id: String) -> int:
	if _items.has(item_id):
		return int(_items[item_id].count)
	return 0


func get_all_items() -> Array[Dictionary]:
	var result: Array[Dictionary] = []
	for entry in _items.values():
		result.append(entry)
	return result


func get_consumables() -> Array[Dictionary]:
	var result: Array[Dictionary] = []
	for entry in _items.values():
		var item: ItemData = entry.item
		if item.item_type == ItemData.ItemType.CONSUMABLE:
			result.append(entry)
	return result


func use_item(item: ItemData) -> bool:
	if not item or item.item_type != ItemData.ItemType.CONSUMABLE:
		return false
	if item.hp_restore <= 0 and item.mp_restore <= 0:
		return false
	return remove_item(item)


func use_item_on_member(item: ItemData, member: CharacterData) -> bool:
	if not item or not member:
		return false
	if item.item_type != ItemData.ItemType.CONSUMABLE:
		return false
	if not has_item(item.id):
		return false
	var healed_hp: bool = item.hp_restore > 0 and member.current_hp < member.max_hp
	var restored_mp: bool = item.mp_restore > 0 and member.current_mp < member.max_mp
	if not healed_hp and not restored_mp:
		return false
	if not remove_item(item, 1):
		return false
	if item.hp_restore > 0:
		member.current_hp = mini(member.max_hp, member.current_hp + item.hp_restore)
	if item.mp_restore > 0:
		member.current_mp = mini(member.max_mp, member.current_mp + item.mp_restore)
	return true


func add_gold(amount: int) -> void:
	if amount <= 0:
		return
	gold += amount
	gold_changed.emit(gold)


func spend_gold(amount: int) -> bool:
	if amount < 0 or gold < amount:
		return false
	gold -= amount
	gold_changed.emit(gold)
	return true


func to_save_data() -> Dictionary:
	var items_array: Array[Dictionary] = []
	for entry in _items.values():
		var item: ItemData = entry.item
		var path: String = item.resource_path
		if path.is_empty():
			path = "res://data/items/%s.tres" % item.id
		items_array.append({
			item_id = item.id,
			item_path = path,
			count = entry.count,
		})
	return {
		gold = gold,
		items = items_array,
	}


func from_save_data(data: Dictionary) -> void:
	_items.clear()
	gold = int(data.get("gold", 0))
	var saved_items: Array = data.get("items", [])
	for entry in saved_items:
		if not entry is Dictionary:
			continue
		var path: String = str(entry.get("item_path", entry.get("path", "")))
		var count: int = int(entry.get("count", 0))
		if path.is_empty() or count <= 0:
			continue
		var item: ItemData = load(path) as ItemData
		if item:
			_items[item.id] = {item = item, count = count}
	inventory_changed.emit()
	gold_changed.emit(gold)
