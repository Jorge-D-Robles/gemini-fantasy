extends CanvasLayer
## The inventory screen. Opens/closes with the menu key or PauseMenu.

const ItemSlotScene := preload("res://ui/inventory/item_slot.tscn")

@onready var _panel: PanelContainer = $PanelContainer
@onready var _item_grid: GridContainer = $PanelContainer/MarginContainer/VBoxContainer/ItemGrid
@onready var _gold_label: Label = $PanelContainer/MarginContainer/VBoxContainer/Header/GoldLabel
@onready var _description_label: RichTextLabel = $PanelContainer/MarginContainer/VBoxContainer/DescriptionLabel

var _is_open: bool = false
var _refresh_token: int = 0


func _ready() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS
	_panel.visible = false
	InventoryManager.inventory_changed.connect(_refresh)
	InventoryManager.gold_changed.connect(_on_gold_changed)
	_update_gold_display()


func _unhandled_input(event: InputEvent) -> void:
	if event.is_action_pressed("ui_cancel") and _is_open:
		close()
		get_viewport().set_input_as_handled()
	elif event.is_action_pressed("menu") and not _is_open and not get_tree().paused:
		open()
		get_viewport().set_input_as_handled()


func open() -> void:
	_show()


func open_from_pause() -> void:
	_show()


func _show() -> void:
	_is_open = true
	_panel.visible = true
	get_tree().paused = true
	_refresh()


func close() -> void:
	_is_open = false
	_panel.visible = false
	get_tree().paused = false


func _refresh() -> void:
	if not is_inside_tree():
		return
	_refresh_token += 1
	var token := _refresh_token
	_description_label.text = ""

	for child in _item_grid.get_children():
		child.queue_free()

	await get_tree().process_frame
	if token != _refresh_token or not is_inside_tree() or not _is_open:
		return

	var items := InventoryManager.get_all_items()
	for entry in items:
		var slot: PanelContainer = ItemSlotScene.instantiate()
		_item_grid.add_child(slot)
		slot.setup(entry.item, entry.count)
		slot.slot_selected.connect(_on_slot_selected)
		slot.slot_activated.connect(_on_slot_activated)

	if _item_grid.get_child_count() > 0:
		_item_grid.get_child(0).call_deferred("grab_focus")


func _on_slot_selected(item: ItemData) -> void:
	_description_label.text = item.description


func _on_slot_activated(item: ItemData) -> void:
	if item.item_type == ItemData.ItemType.CONSUMABLE:
		var members := PartyManager.get_members()
		if not members.is_empty():
			if InventoryManager.use_item_on_member(item, members[0]):
				print("Used %s on %s." % [item.display_name, members[0].display_name])


func _on_gold_changed(_new_amount: int) -> void:
	_update_gold_display()


func _update_gold_display() -> void:
	if _gold_label:
		_gold_label.text = "Gold: " + str(InventoryManager.gold)
