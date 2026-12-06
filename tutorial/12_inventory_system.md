# Module 12: The Inventory System

## What We Have So Far

NPCs with a dialogue system, custom Resources for items and characters, scene transitions, and a connected two-area world. We've defined items like Potion and Iron Sword as `.tres` files, but the player can't actually carry or use them yet.

## What We're Building This Module

An inventory system with a global autoload for tracking items, a UI screen the player can open with a key, and the ability to use consumable items. We'll keep this focused; equipment and shops come in Module 21.

Inventory management is one of the defining verbs of the RPG genre. In Pokemon, deciding which six Pokemon to carry and which four moves each one knows is the core strategic layer. In Final Fantasy, choosing whether to spend your last Elixir on a random battle or save it for the boss creates tension that persists between fights. An inventory isn't just a list of stuff. It's a resource management puzzle that runs throughout the entire game.

## InventoryManager Autoload

Think of `InventoryManager` like a Redux or Zustand store in a web app: one global source of truth that owns item stacks and gold across scene transitions, mutates state through explicit methods, and broadcasts signals whenever anything changes. UI screens subscribe to those signals and re-render themselves, so the manager never holds a single UI reference.

> **Spiral:** Just like `SceneManager` (Module 7), `InventoryManager` is an autoload under `/root`, so its state survives `change_scene_to_file()` calls between Willowbrook, Whisperwood, and battles.

Create `res://autoloads/inventory_manager.gd`:

```gdscript
extends Node
## Manages the player's inventory. Autoload, accessible as InventoryManager.

signal item_added(item: ItemData, new_count: int)
signal item_removed(item: ItemData, new_count: int)
signal inventory_changed
signal gold_changed(new_amount: int)

var gold: int = 100  # Starting gold
var _items: Array[Dictionary] = []  # [{item: ItemData, count: int}]


func add_item(item: ItemData, amount: int = 1) -> void:
    if not item or amount <= 0:
        return

    for entry in _items:
        if entry.item.id == item.id:
            entry.count += amount
            item_added.emit(item, entry.count)
            inventory_changed.emit()
            return

    _items.append({item = item, count = amount})
    item_added.emit(item, amount)
    inventory_changed.emit()


func remove_item(item: ItemData, amount: int = 1) -> bool:
    if not item or amount <= 0:
        return false

    for i in _items.size():
        if _items[i].item.id == item.id:
            var entry: Dictionary = _items[i]
            if entry.count < amount:
                return false

            entry.count -= amount
            var remaining: int = entry.count
            if remaining <= 0:
                _items.remove_at(i)
                remaining = 0
            else:
                _items[i] = entry
            item_removed.emit(item, remaining)
            inventory_changed.emit()
            return true
    return false


func has_item(item_id: String, amount: int = 1) -> bool:
    for entry in _items:
        if entry.item.id == item_id and entry.count >= amount:
            return true
    return false


func get_item_count(item_id: String) -> int:
    for entry in _items:
        if entry.item.id == item_id:
            return entry.count
    return 0


func get_all_items() -> Array[Dictionary]:
    return _items.duplicate(true)


func get_consumables() -> Array[Dictionary]:
    var result: Array[Dictionary] = []
    for entry in _items:
        if entry.item.item_type == ItemData.ItemType.CONSUMABLE:
            result.append(entry.duplicate(true))
    return result


func use_item(item: ItemData) -> bool:
    if not item or item.item_type != ItemData.ItemType.CONSUMABLE:
        return false
    if item.hp_restore <= 0 and item.mp_restore <= 0:
        return false
    return remove_item(item)


func add_gold(amount: int) -> void:
    gold += amount
    gold_changed.emit(gold)


func spend_gold(amount: int) -> bool:
    if gold >= amount:
        gold -= amount
        gold_changed.emit(gold)
        return true
    return false
```

Register it as an autoload: **Project → Project Settings → Globals → Autoload** → select `res://autoloads/inventory_manager.gd`, name it `InventoryManager`, and click **Add**.

### Design Notes

**Lua-style Dictionary syntax:** `_items.append({item = item, count = amount})` uses GDScript's shorthand dictionary literal where unquoted left-hand names (`item`, `count`) become literal string keys (`"item"`, `"count"`), not variable lookups. Combined with dot-access (`entry.item`, `entry.count`), entries read cleanly like lightweight structs.

**Signal-driven updates:** Every change emits a signal (`item_added`, `item_removed`, `inventory_changed`, `gold_changed`). The UI listens to these signals and updates itself, while `InventoryManager` stays completely unaware of any UI scene.

```mermaid
graph TD
    IM["InventoryManager\n(Autoload)"]
    UI["InventoryScreen\n(UI)"]
    Slot["ItemSlot"]

    IM -->|"inventory_changed"| UI
    IM -->|"gold_changed"| UI
    UI -->|"_refresh()"| Slot
    Slot -->|"slot_selected"| UI
    UI -->|"use_item()"| IM

    style IM fill:#e74c3c,color:#fff
    style UI fill:#3498db,color:#fff
    style Slot fill:#2ecc71,color:#fff
```

**ID-based matching:** Items stack and match by their `id` string (`item.id == item_id`), not by object pointer. Two `ItemData` instances loaded with the same `id` behave as the same item, which will matter when loading from JSON saves in Module 22.

**`remove_item()` returns `bool`:** Callers check whether removal succeeded before consuming gear or healing a target.

## Adding a Menu Input Action

Before building the UI, define a `menu` action for opening the inventory:

1. **Project → Project Settings → Input Map**
2. Add a new action: `menu`
3. Bind it to **Tab** (or **I**) and the **Start/Menu** gamepad button

> **Note:** Avoid binding `menu` to Escape. Escape is already mapped to `ui_cancel`, which closes the inventory. Because `InventoryScreen` lives inside the active scene (while Module 25's `PauseMenu` lives above it as an autoload under `/root`), Godot's reverse-tree `_unhandled_input()` lets `InventoryScreen` intercept `ui_cancel` and call `set_input_as_handled()` before `PauseMenu` ever sees it.

## The Inventory UI

We split the inventory interface into two scenes, mirroring React list rendering: `InventoryScreen` owns the screen overlay, grid, and description footer, while `ItemSlot` is a reusable cell component instantiated dynamically once per item stack.

Create `res://ui/inventory/inventory_screen.tscn`:

### Scene Tree

```
InventoryScreen (CanvasLayer, layer = 20)
└── PanelContainer
    └── MarginContainer
        └── VBoxContainer
            ├── Header (HBoxContainer)
            │   ├── TitleLabel (Label: "Inventory")
            │   └── GoldLabel (Label: "Gold: 100")
            ├── ItemGrid (GridContainer, columns = 5)
            │   # ItemSlot scenes instanced here dynamically
            └── DescriptionLabel (RichTextLabel)
```

Configure these nodes in the Inspector so the layout renders cleanly at `640×360` and scales with the window:

- **`InventoryScreen` (`CanvasLayer`):** Set **Layer** to `20` (above `DialogueBox` at `10`, below `SceneManager` at `100`) and **Process → Mode** to **`Always`** (explained below).
- **`PanelContainer`:** Choose **Layout → Anchors Preset → Full Rect** (all offsets `0`) so it covers the screen. Under **Theme Overrides → Styles → Panel**, create a **New StyleBoxFlat** with a dark semi-transparent **BG Color** such as `Color(0.08, 0.08, 0.14, 0.85)`.
- **`MarginContainer`:** Under **Theme Overrides → Constants**, set `margin_left`, `margin_right`, `margin_top`, and `margin_bottom` to `24`.
- **`ItemGrid` (`GridContainer`):** Set **Columns** to `5`, and under **Layout → Container Sizing → Vertical**, check **Expand** so the grid pushes `DescriptionLabel` to the bottom.
- **`DescriptionLabel` (`RichTextLabel`):** Enable **BBCode Enabled** and **Fit Content**, set **Scroll Active** to `false`, and set **Layout → Custom Minimum Size → y** to `48` so the footer holds its height even when empty.

<figure>
  <img src="diagrams/m12-canvaslayer-stack.svg" alt="Vertical Z-order stack of Crystal Saga's CanvasLayer budget from World (layer 0, camera-scrolled) through DialogueBox and BattleUI (10), ShopUI (15), InventoryScreen, QuestLog, and EquipmentPanel (20), SaveSlotDialog (30), PauseMenu (50), and TransitionLayer (100)" width="800" height="880" loading="lazy">
  <figcaption>Crystal Saga's screen-space <code>CanvasLayer</code> budget keeps modal menus like <code>InventoryScreen</code> (layer 20) cleanly above overworld dialogue (layer 10) and safely beneath <code>PauseMenu</code> (50) and transition fades (100).</figcaption>
</figure>

### The Item Slot Scene

Each slot in the grid is its own small scene. Create `res://ui/inventory/item_slot.tscn`:

```
ItemSlot (PanelContainer)
└── MarginContainer
    └── VBoxContainer
        ├── Icon (TextureRect)
        └── CountLabel (Label)
```

Select the `Icon` (`TextureRect`) node and set **Layout → Custom Minimum Size** to `Vector2(32, 32)` so each slot keeps a consistent grid footprint even without an icon texture.

> **Note:** Since we haven't set item icons in our `.tres` files yet, the inventory slots will show blank icon areas with the count label (e.g., "3"). To add placeholder icons, drag `res://icon.svg` into the `icon` field of each item `.tres` file.

`PanelContainer` only has a `panel` StyleBox and no built-in `focus` outline, so setting `focus_mode = Control.FOCUS_ALL` alone won't show which slot is selected when you navigate with arrow keys. Handling `NOTIFICATION_FOCUS_ENTER` and `NOTIFICATION_FOCUS_EXIT` in `item_slot.gd` lets us draw a crisp highlight border on focus.

Create `res://ui/inventory/item_slot.gd`:

```gdscript
extends PanelContainer
## A single item slot in the inventory grid.

signal slot_selected(item: ItemData)
signal slot_activated(item: ItemData)

var item_data: ItemData
var count: int = 0
var _focus_style: StyleBoxFlat

@onready var _icon: TextureRect = $MarginContainer/VBoxContainer/Icon
@onready var _count_label: Label = $MarginContainer/VBoxContainer/CountLabel


func _ready() -> void:
    _focus_style = StyleBoxFlat.new()
    _focus_style.bg_color = Color(0.2, 0.25, 0.4, 0.9)
    _focus_style.border_color = Color(1.0, 0.85, 0.3, 1.0)
    _focus_style.set_border_width_all(2)
    _focus_style.set_corner_radius_all(4)


func setup(item: ItemData, item_count: int) -> void:
    item_data = item
    count = item_count
    _icon.texture = item.icon
    _count_label.text = str(item_count) if item_count > 1 else ""

    # Make the slot focusable for keyboard/gamepad navigation
    focus_mode = Control.FOCUS_ALL


func _gui_input(event: InputEvent) -> void:
    if event.is_action_pressed("ui_accept") or event.is_action_pressed("interact"):
        slot_activated.emit(item_data)
        accept_event()
    elif event is InputEventMouseButton and event.pressed and event.button_index == MOUSE_BUTTON_LEFT:
        slot_activated.emit(item_data)
        accept_event()


func _notification(what: int) -> void:
    if what == NOTIFICATION_FOCUS_ENTER:
        add_theme_stylebox_override("panel", _focus_style)
        slot_selected.emit(item_data)
    elif what == NOTIFICATION_FOCUS_EXIT:
        remove_theme_stylebox_override("panel")
```

Attach this script to the `ItemSlot` (PanelContainer) root node of `item_slot.tscn`.

> **See:** [TextureRect](https://docs.godotengine.org/en/stable/classes/class_texturerect.html): displaying images in UI.

> **See:** [GridContainer](https://docs.godotengine.org/en/stable/classes/class_gridcontainer.html): automatic grid layout for child nodes.

### The Inventory Screen Script

Create `res://ui/inventory/inventory_screen.gd`:

```gdscript
extends CanvasLayer
## The inventory screen. Opens/closes with the menu key.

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
    _refresh_token += 1
    var token := _refresh_token
    _description_label.text = ""

    for child in _item_grid.get_children():
        child.queue_free()

    await get_tree().process_frame
    if token != _refresh_token or not is_inside_tree() or not _is_open:
        return

    # Create slots for each item
    var items := InventoryManager.get_all_items()
    for entry in items:
        var slot: PanelContainer = ItemSlotScene.instantiate()
        _item_grid.add_child(slot)
        slot.setup(entry.item, entry.count)
        slot.slot_selected.connect(_on_slot_selected)
        slot.slot_activated.connect(_on_slot_activated)

    # Focus the first slot (deferred so the slot is ready)
    if _item_grid.get_child_count() > 0:
        _item_grid.get_child(0).call_deferred("grab_focus")


func _on_slot_selected(item: ItemData) -> void:
    _description_label.text = item.description


func _on_slot_activated(item: ItemData) -> void:
    if item.item_type == ItemData.ItemType.CONSUMABLE:
        _use_consumable(item)


func _use_consumable(item: ItemData) -> void:
    # Temporary Module 12 behavior: no party target exists yet.
    # Module 21 replaces this with use_item_on_member(item, member).
    if item.hp_restore > 0:
        print("Restored ", item.hp_restore, " HP!")
    if item.mp_restore > 0:
        print("Restored ", item.mp_restore, " MP!")
    InventoryManager.use_item(item)


func _update_gold_display() -> void:
    _gold_label.text = "Gold: " + str(InventoryManager.gold)


func _on_gold_changed(_amount: int) -> void:
    _update_gold_display()
```

Attach this script to the `InventoryScreen` (CanvasLayer) root node of `inventory_screen.tscn`.

Two subtle details make this script resilient. First, `open()` and `open_from_pause()` intentionally route through the same `_show()` helper so Module 25's `PauseMenu` can invoke the public API without toggling `visible` behind `_is_open`'s back, and `not get_tree().paused` stops `Tab` from opening the inventory over another paused modal. Second, `_refresh()` clears `_description_label` immediately and checks `_refresh_token` + `_is_open` after `await get_tree().process_frame` so rapid `inventory_changed` signals or closing the screen mid-frame can never produce duplicate slots or steal focus.

> **Spiral:** Look at how `_gui_input()` and `accept_event()` in `ItemSlot` sit right at stage 2 of Module 10's input pipeline, consuming UI clicks and accept presses before `_unhandled_input()` on `NPC` or `InventoryScreen` ever runs.

## Pausing the Game

When you open the menu in any Final Fantasy game, the world freezes. Enemies stop moving, timers stop counting, and the music continues. This isn't just a convenience; it's a promise to the player: "You are safe while making decisions." Without pausing, an enemy could kill you while you're scrolling through your item list.

When the inventory opens, we **pause the game** so enemies, NPCs, and the player don't move while the menu is up:

```gdscript
get_tree().paused = true   # Pause everything
get_tree().paused = false  # Resume everything
```

How does the inventory UI keep running while the rest of the tree freezes? Through **`process_mode`**, which inherits downward from `/root` by default (`PROCESS_MODE_INHERIT`):

| Mode | Behavior |
|------|----------|
| `PROCESS_MODE_INHERIT` | Same as parent (default; pauses when `/root` pauses) |
| `PROCESS_MODE_PAUSABLE` | Pauses when tree is paused |
| `PROCESS_MODE_WHEN_PAUSED` | Only runs when tree is paused |
| `PROCESS_MODE_ALWAYS` | Always runs, regardless of pause state |
| `PROCESS_MODE_DISABLED` | Never runs |

Setting `process_mode = Always` on `InventoryScreen` overrides the inherited pause for `InventoryScreen` and all of its `ItemSlot` children at once.

> **Warning:** Select the `InventoryScreen` (`CanvasLayer`) root node in the editor and set **Process → Mode** to **`Always`** in the Inspector. Without this, the inventory will open and immediately freeze alongside the world, leaving no way to press Escape and close it.

You already set `SceneManager` to `PROCESS_MODE_ALWAYS` back in Module 7, so its fade transitions still run even while the inventory has the game paused. Nothing to change there.

```mermaid
graph TD
    Pause["get_tree().paused = true"]
    World["Pausable world nodes\nPlayer, NPCs, encounter timers"]
    UI["PROCESS_MODE_ALWAYS\nInventoryScreen"]
    SceneManager["PROCESS_MODE_ALWAYS\nSceneManager"]
    Resume["Inventory closes\nget_tree().paused = false"]

    Pause --> World
    Pause --> UI
    Pause --> SceneManager
    UI --> Resume

    style World fill:#3498db,color:#fff
    style UI fill:#e74c3c,color:#fff
    style SceneManager fill:#8e44ad,color:#fff
    style Resume fill:#2ecc71,color:#fff
```

> **See:** [Pausing games](https://docs.godotengine.org/en/stable/tutorials/scripting/pausing_games.html): the official guide to pausing and `process_mode`.

## Giving the Player Starting Items

Starting the hero with 3 Potions gives players a small safety net for early fights, and we'll preserve this exact starter kit in Module 25's New Game setup. Add `_ready()` to `InventoryManager`:

```gdscript
func _ready() -> void:
    var potion: ItemData = load("res://data/items/potion.tres")
    if potion:
        add_item(potion, 3)
```

## Integration: Adding the Inventory to Scenes

Add the inventory screen to each scene:

1. Open `willowbrook.tscn`. Right-click the root `Willowbrook` node → **Instance Child Scene** → select `res://ui/inventory/inventory_screen.tscn`.
2. Repeat for `whisperwood.tscn`.

Your scene tree should look like:

```
Willowbrook (Node2D)
├── Ground (TileMapLayer)
├── Detail (TileMapLayer)
├── YSortGroup (Node2D)
│   ├── Objects (TileMapLayer)
│   ├── Player
│   ├── Shopkeeper (NPC)
│   ├── Innkeeper (NPC)
│   ├── ElderMaren (NPC)
│   └── Fynn (NPC)
├── AbovePlayer (TileMapLayer)
├── DialogueBox (CanvasLayer)
└── InventoryScreen (CanvasLayer)
```

## Autoload Reference Card

| Autoload | Module | Purpose |
|----------|--------|---------|
| SceneManager | 7 | Scene transitions with fade effects |
| **InventoryManager** | **12** | **Item storage, add/remove, signals** |

## Engineering Contract

`InventoryManager` owns item stacks and gold globally under `/root`, exposing `add_item()`, `remove_item()`, `use_item()`, `get_all_items()`, `get_consumables()`, and reactive change signals. Stack counts never drop below zero (invalid items, non-positive amounts, or insufficient quantities return `false` before mutating state), and getters return deep copies of the wrapper arrays/dictionaries while leaving the underlying `ItemData` Resources as shared definitions.

## Engine Gotcha

Returning `_items` directly from a getter lets UI scripts mutate the autoload's private inventory array by accident, while `await get_tree().process_frame` inside `_refresh()` without a token check can double-populate the grid if two `inventory_changed` signals fire in the same frame. Always return defensive copies from state stores and guard async UI rebuilds.

## What We've Learned

- **InventoryManager** autoload tracks items as `{item: ItemData, count: int}` entries with signal-driven updates.
- **Pausing** (`get_tree().paused = true`) freezes game logic. **`process_mode = ALWAYS`** lets UI continue during pause.
- **ItemSlot** scenes are instantiated dynamically in a **GridContainer** to form the inventory grid.
- **Focus-based navigation** (`focus_mode`, `grab_focus()`) makes UI work with keyboard and gamepad.
- **Signal pattern:** InventoryManager emits `inventory_changed` → UI refreshes. Manager never touches UI directly.
- **`_gui_input()`** handles input events on Control nodes. **`accept_event()`** prevents propagation (like `set_input_as_handled()` for UI).
- Items are consumed with `remove_item()`, and the grid refreshes automatically via the `inventory_changed` signal.

### Troubleshooting

| Problem | Likely Cause |
|---------|-------------|
| Inventory doesn't open when pressing Tab | `menu` input action not defined, or key not bound |
| Game freezes when inventory opens | `process_mode` not set to `Always` on the InventoryScreen CanvasLayer |
| Items stacking incorrectly or showing wrong item | Missing or duplicate `id` fields in `.tres` files (see Module 9) |
| Slots appear too small or empty | No icon set on items (expected; use Godot icon as placeholder), or TextureRect missing minimum size |
| Escape doesn't close inventory | `ui_cancel` not mapped to Escape (it is by default) |

## What You Should See

When you press F6 (running Willowbrook):
- Press Tab (or your menu key). The inventory screen opens
- The game world freezes behind the menu
- Items appear in a grid (3 Potions from starting inventory). Icons may be blank if you haven't set them
- Navigating slots with arrow keys highlights them and shows descriptions
- Pressing accept on a Potion uses it and decrements the count
- Pressing Escape closes the inventory and resumes the game

## Next Module

We have items and NPCs and dialogue. First, **Module 13** takes a breath and reviews everything from Part III with cheat sheets and the mistakes people usually trip on. Then we get to the biggest system in any JRPG: **combat**. In **Module 14: Battle Foundations**, you'll build the battle scene, wire up a node-based state machine for battle flow, and create the turn order system.
