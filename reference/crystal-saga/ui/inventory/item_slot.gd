extends PanelContainer
## A single selectable slot inside InventoryScreen.

signal slot_selected(item: ItemData)
signal slot_activated(item: ItemData)

var item_data: ItemData
var count: int = 0

@onready var _icon: TextureRect = $HBox/Icon
@onready var _name_label: Label = $HBox/NameLabel
@onready var _count_label: Label = $HBox/CountLabel


func _ready() -> void:
	focus_mode = Control.FOCUS_ALL
	focus_entered.connect(_on_focus_entered)
	focus_exited.connect(_on_focus_exited)


func setup(item: ItemData, item_count: int) -> void:
	item_data = item
	count = item_count
	_icon.texture = item.icon if item and item.icon else preload("res://icon.svg")
	_name_label.text = item.display_name if item else ""
	_count_label.text = "x" + str(count)


func _gui_input(event: InputEvent) -> void:
	if event.is_action_pressed("ui_accept") or event.is_action_pressed("interact"):
		if item_data:
			slot_activated.emit(item_data)
			accept_event()


func _on_focus_entered() -> void:
	if item_data:
		slot_selected.emit(item_data)


func _on_focus_exited() -> void:
	remove_theme_stylebox_override("panel")
