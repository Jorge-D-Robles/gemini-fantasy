extends CanvasLayer
## Equipment management screen for party members.

signal equipment_changed

var _character: CharacterData
var _members: Array[CharacterData] = []
var _member_index: int = 0
var _is_open: bool = false

@onready var _name_label: Label = $Panel/Margin/VBox/Header/NameLabel
@onready var _prev_btn: Button = $Panel/Margin/VBox/Header/PrevButton
@onready var _next_btn: Button = $Panel/Margin/VBox/Header/NextButton
@onready var _stats_label: Label = $Panel/Margin/VBox/StatsLabel
@onready var _weapon_btn: Button = $Panel/Margin/VBox/WeaponButton
@onready var _armor_btn: Button = $Panel/Margin/VBox/ArmorButton
@onready var _accessory_btn: Button = $Panel/Margin/VBox/AccessoryButton
@onready var _unequip_btn: Button = $Panel/Margin/VBox/UnequipAllButton


func _ready() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS
	visible = false
	_prev_btn.pressed.connect(_cycle_member.bind(-1))
	_next_btn.pressed.connect(_cycle_member.bind(1))
	_weapon_btn.pressed.connect(_on_slot_pressed.bind(ItemData.EquipSlot.WEAPON))
	_armor_btn.pressed.connect(_on_slot_pressed.bind(ItemData.EquipSlot.ARMOR))
	_accessory_btn.pressed.connect(_on_slot_pressed.bind(ItemData.EquipSlot.ACCESSORY))
	_unequip_btn.pressed.connect(_on_unequip_all_pressed)


func _unhandled_input(event: InputEvent) -> void:
	if _is_open and event.is_action_pressed("ui_cancel"):
		close()
		get_viewport().set_input_as_handled()


func open_from_pause() -> void:
	_members = PartyManager.get_members()
	if _members.is_empty():
		return
	_member_index = 0
	_is_open = true
	visible = true
	get_tree().paused = true
	show_character(_members[_member_index])
	_weapon_btn.grab_focus()


func close() -> void:
	_is_open = false
	visible = false
	get_tree().paused = false


func show_character(character: CharacterData) -> void:
	_character = character
	_refresh()


func _refresh() -> void:
	if not _character:
		return
	_name_label.text = _character.display_name + " (Lv. " + str(_character.level) + ")"
	_stats_label.text = (
		"ATK: " + str(_character.get_effective_attack()) +
		"  DEF: " + str(_character.get_effective_defense()) +
		"  SPD: " + str(_character.get_effective_speed())
	)
	_weapon_btn.text = "Weapon: " + (_character.equipped_weapon.display_name if _character.equipped_weapon else "(none)")
	_armor_btn.text = "Armor: " + (_character.equipped_armor.display_name if _character.equipped_armor else "(none)")
	_accessory_btn.text = "Accessory: " + (_character.equipped_accessory.display_name if _character.equipped_accessory else "(none)")


func _cycle_member(delta: int) -> void:
	if _members.is_empty():
		return
	_member_index = posmod(_member_index + delta, _members.size())
	show_character(_members[_member_index])


func _on_unequip_all_pressed() -> void:
	if not _character:
		return
	for slot in [ItemData.EquipSlot.WEAPON, ItemData.EquipSlot.ARMOR, ItemData.EquipSlot.ACCESSORY]:
		var removed := _character.unequip(slot)
		if removed:
			InventoryManager.add_item(removed)
	_refresh()
	equipment_changed.emit()


func _on_slot_pressed(slot: ItemData.EquipSlot) -> void:
	if not _character:
		return
	var equipable: Array[ItemData] = []
	for entry in InventoryManager.get_all_items():
		var entry_item: ItemData = entry.item
		if entry_item.item_type == ItemData.ItemType.EQUIPMENT and entry_item.equip_slot == slot:
			equipable.append(entry_item)

	if equipable.is_empty():
		print("No equipment for this slot in inventory.")
		return

	var item: ItemData = equipable[0]
	if not InventoryManager.remove_item(item):
		print("Could not equip " + item.display_name + ": item is no longer in inventory.")
		return

	var previous: ItemData = _character.equip(item)
	if previous:
		InventoryManager.add_item(previous)

	_refresh()
	equipment_changed.emit()
