# Module 13: Part III Review and Cheat Sheet

This module is a review and quick-reference for everything covered in Part III (Modules 9-12). No new code here. Just a consolidated reference you can come back to when you need to remember how something works.

## Part III in Review

Part III is where Crystal Saga went from a world you walk through to a world you interact with. The central change was separating **data from logic** using Godot's Resource system. Instead of hardcoding item stats, NPC names, and dialogue text inside scripts, we defined structured data types (Resource classes), created instances of those types (`.tres` files), and wrote systems that consume the data without caring about specific values. This pattern (define a Resource class, populate `.tres` files, wire them into scripts) will repeat in every system we build from here forward.

With the data layer in place, we built three interconnected systems on top of it. NPCs use `NPCData` resources to configure their appearance and dialogue. The dialogue system reads `DialogueLine` resources and renders them in a typewriter-style textbox. The inventory system tracks `ItemData` resources and displays them in a navigable grid. Each system is decoupled from the others through signals: the NPC does not know about the dialogue box, the dialogue box does not know about the inventory, and the inventory does not know about either. They communicate through emit-and-connect wiring in the scene scripts.

The result is a working game architecture. Resources for data, signals for communication, autoloads for persistence, Control nodes for UI. These same patterns show up in the battle system, quest system, save/load, and everything else we build in the remaining parts. If any of these concepts feel shaky, this is a good place to review before moving into Part IV.

### Module 9: Resources, the Data Layer

- **Typed data schemas:** Built `ItemData`, `CharacterData`, and `NPCData` extending `Resource` (`RefCounted`) with `class_name`, `@export` properties, `@export_group()`, `@export_multiline`, and enums, turning Inspector `.tres` files into validated game configs.
- **Three-file separation:** Decoupled schema (`.gd`), content (`.tres`), and runtime consumers (`InventoryManager`, `BattlerData`, `PartyManager`), establishing canonical IDs across the series.
- **Caching & safe loading:** Mastered `ResourceLoader`'s path-keyed cache (shallow `duplicate()` vs `duplicate(true)`), compile-time `preload()`, and runtime `load(...) as Type` with null checks.

### Module 10: NPCs and Interaction

- **Data-driven NPCs:** Created one reusable `npc.tscn` (`CharacterBody2D` + `AnimatedSprite2D` + `Area2D` + `Label`) in the `"npcs"` group, driven by `@export var npc_data: NPCData` and guarded against missing data.
- **5-stage reverse-tree input pipeline:** Used `_unhandled_input()` (after `_input`, `_gui_input`, `_shortcut_input`, `_unhandled_key_input`) plus `set_input_as_handled()` so UI always wins over world triggers.
- **Triggers vs actions:** Kept `NPC` responsible only for proximity and facing (`interacted` signal), while scene scripts (`willowbrook.gd`) own the response.

### Module 11: The Dialogue System

- **Structured conversations:** Upgraded `NPCData` from raw strings to `Array[DialogueLine]` Resources with speaker names, portraits, and branching `choices`.
- **Responsive Control layout:** Built `DialogueBox` on a `CanvasLayer` (`layer = 10`) using normalized anchors, zeroed offsets, container layout, and `RichTextLabel` BBCode formatting.
- **Typewriter & choice UX:** Tweened `visible_ratio` with clean tween cancellation, implemented two-press skip/advance, and spawned focusable choice `Button`s that support both `ui_accept` and custom `interact` keys (`Z`).

### Module 12: The Inventory System

- **Centralized state store:** Built `InventoryManager` as an autoload tracking `{item: ItemData, count: int}` stacks by `id` and emitting signals without touching UI.
- **Navigable UI grid:** Split `InventoryScreen` (`CanvasLayer`, `layer = 20`) from reusable `ItemSlot` cells, drawing focus highlights via `NOTIFICATION_FOCUS_ENTER`/`EXIT` and guarding async `_refresh()` calls.
- **Pause isolation:** Learned how `get_tree().paused = true` freezes the world while `process_mode = PROCESS_MODE_ALWAYS` keeps menus interactive.

## Key Concepts

```mermaid
graph TD
    subgraph "Three-File Pattern"
        Class["Resource Class (.gd)\nDefines shape"]
        Data["Data Instance (.tres)\nHolds values"]
        Consumer["Consumer Script (.gd)\nUses data"]
    end

    Class --> |"instantiated as"| Data
    Data --> |"loaded by"| Consumer

    style Class fill:#8e44ad,color:#fff
    style Data fill:#3498db,color:#fff
    style Consumer fill:#2ecc71,color:#fff
```

```mermaid
graph TD
    subgraph "NPC Dialogue Flow"
        Enter["Player enters InteractionZone"]
        Press["Player presses interact"]
        Emit["NPC emits interacted"]
        Freeze["Scene calls Player.start_interaction()"]
        Dialogue["DialogueBox.start_dialogue(lines)"]
        Finish["dialogue_finished"]
        Unfreeze["Player.end_interaction()"]
    end

    subgraph "Inventory Signal Loop"
        Change["InventoryManager changes item/gold"]
        Signal["inventory_changed / gold_changed"]
        Refresh["Inventory UI refreshes slots"]
    end

    Enter --> Press
    Press --> Emit
    Emit --> Freeze
    Freeze --> Dialogue
    Dialogue --> Finish
    Finish --> Unfreeze

    Unfreeze -. "separate system" .-> Change
    Change --> Signal
    Signal --> Refresh

    style Emit fill:#e74c3c,color:#fff
    style Dialogue fill:#8e44ad,color:#fff
    style Signal fill:#f39c12,color:#fff
```

| Concept | What It Is | Why It Matters | First Seen |
|---------|-----------|---------------|------------|
| Custom Resource class | A GDScript file extending `Resource` with `class_name` and `@export` properties | Defines a reusable, type-safe data structure editable in the Inspector | Module 9 |
| `.tres` file | A text-based Resource instance saved to disk | Holds specific data values (one potion, one sword) separate from code | Module 9 |
| Three-file pattern | Resource class `.gd` + data `.tres` + consumer `.gd` | Separates structure, data, and behavior so each can change independently | Module 9 |
| `preload()` vs `load()` | Compile-time vs runtime resource loading | `preload` for known assets, `load` for dynamic paths (with null check) | Module 9 |
| Null-check pattern | `if resource == null: push_error(...)` after `load()` | Prevents silent crashes from missing or mistyped file paths | Module 9 |
| Area2D interaction zone | A collision area larger than the NPC body | Detects when the player is close enough to interact | Module 10 |
| `_unhandled_input()` | Input callback that fires only if no other node consumed the event | Respects UI focus; prevents game-world input from firing during menus | Module 10 |
| `set_input_as_handled()` | Marks an input event as consumed | Prevents multiple nodes from responding to the same button press | Module 10 |
| Custom input actions | Named actions (e.g., `interact`, `menu`) defined in Project Settings | Decouples game logic from specific keys; supports keyboard and gamepad | Module 10 |
| CanvasLayer | A node that renders its children on a separate drawing layer | Draws UI on top of the game world regardless of camera position | Module 11 |
| `visible_ratio` | A float (0.0 to 1.0) controlling how much of a RichTextLabel's text is shown | Powers the typewriter effect via tweening | Module 11 |
| Tween lifecycle | Creating, chaining, killing, and checking validity of Tweens | Prevents overlapping animations when the player advances dialogue quickly | Module 11 |
| `grab_focus()` | Programmatically gives keyboard/gamepad focus to a Control node | Makes UI navigable without a mouse, which is critical for JRPGs | Module 11 |
| Autoload | A node auto-instanced at startup, accessible globally by name | Persists data (inventory, gold) across scene changes | Module 7 (revisited in Module 12) |
| `process_mode` | Controls whether a node runs during pause | Lets the inventory UI function while the game world is frozen | Module 12 |
| `_gui_input()` | Input callback specific to Control nodes | Handles button presses, focus changes, and mouse events on UI elements | Module 12 |
| Signal-driven UI updates | Manager emits signals; UI listens and refreshes itself | Keeps the data layer and presentation layer fully decoupled | Module 12 |

## Cheat Sheet

### Custom Resource Classes

Define a typed Resource class (`res://resources/item_data.gd` includes `EquipSlot`, Equipment Stats, and Economy groups too):

```gdscript
extends Resource
class_name ItemData

enum ItemType { CONSUMABLE, EQUIPMENT, KEY_ITEM }

@export var id: String = ""
@export var display_name: String = ""
@export_multiline var description: String = ""
@export var item_type: ItemType = ItemType.CONSUMABLE
@export var hp_restore: int = 0
```

Load statically with `const POTION := preload("res://data/items/potion.tres")`, or dynamically with a null check:

```gdscript
var item: ItemData = load("res://data/items/" + item_id + ".tres") as ItemData
if item == null:
    push_error("Failed to load item: " + item_id)
    return
```

Create `.tres` instances in the editor via right-click folder → **New Resource** → pick `class_name` → **Create**, and call `shared_item.duplicate()` (or `duplicate(true)` for nested collections) before mutating a Resource at runtime.

### Area2D Interaction Pattern

Each `NPC` (`CharacterBody2D` in group `"npcs"`) uses an `Area2D` (`InteractionZone`) to toggle `_player_in_range` and `"!"`, then fires `interacted(self)` from `_unhandled_input()` while ignoring missing `npc_data`:

```gdscript
func _unhandled_input(event: InputEvent) -> void:
    if not npc_data or not _player_in_range:
        return

    if event.is_action_pressed("interact"):
        _face_player()
        get_viewport().set_input_as_handled()
        interacted.emit(self)
```

Godot processes input in 5 stages (`_input` → `_gui_input` → `_shortcut_input` → `_unhandled_key_input` → `_unhandled_input`), walking the scene tree bottom-to-top—which is why `DialogueBox` sits below `YSortGroup` in `willowbrook.tscn`.

### The Dialogue System

**Data format:** `DialogueLine` (`speaker_name`, `text`, `portrait`, `choices: Array[String]`).

**Typewriter effect:** tween `visible_ratio` on `RichTextLabel` with a `0.05`s minimum floor:

```gdscript
func _start_typing() -> void:
    _is_typing = true
    var char_count: int = _text_label.get_total_character_count()
    var duration: float = max(char_count / characters_per_second, 0.05)

    if _current_tween and _current_tween.is_valid():
        _current_tween.kill()

    _current_tween = create_tween()
    _current_tween.tween_property(_text_label, "visible_ratio", 1.0, duration)
    _current_tween.finished.connect(_on_typing_finished)
```

**Two-press & choice input:** forward custom `interact` (`Z`) to the focused choice `Button`, let `ui_accept` go to the `Button`, and otherwise skip typing or advance:

```gdscript
func _unhandled_input(event: InputEvent) -> void:
    if not _panel.visible:
        return
    if _choice_container.visible:
        if event.is_action_pressed("interact") and not event.is_action_pressed("ui_accept"):
            var focused := get_viewport().gui_get_focus_owner()
            if focused is Button and _choice_container.is_ancestor_of(focused):
                focused.pressed.emit()
            get_viewport().set_input_as_handled()
        elif event.is_action_pressed("ui_accept"):
            get_viewport().set_input_as_handled()
        return
    if event.is_action_pressed("interact") or event.is_action_pressed("ui_accept"):
        get_viewport().set_input_as_handled()
        _skip_typing() if _is_typing else _advance()
```

**Branching choices:** spawn buttons in `ChoiceContainer`, guard `_panel.visible` after `await` before calling `grab_focus()`, and advance/close the line *before* emitting `choice_made(chosen_index)`:

```gdscript
func _show_choices(choices: Array[String]) -> void:
    _choice_container.visible = true
    for i in choices.size():
        var button := Button.new()
        button.text = choices[i]
        button.pressed.connect(_on_choice_pressed.bind(i))
        _choice_container.add_child(button)

    await get_tree().process_frame
    if _panel.visible and _choice_container.get_child_count() > 0:
        _choice_container.get_child(0).grab_focus()
```

**Signal flow:** `NPC.interacted` → scene script calls `player.start_interaction()` + `_dialogue_box.start_dialogue()` → `dialogue_finished` → `player.end_interaction()`.

### RichTextLabel and BBCode

[`RichTextLabel`](https://docs.godotengine.org/en/stable/classes/class_richtextlabel.html) is a text display node that supports BBCode formatting. Enable it by setting `bbcode_enabled = true` in the Inspector.

Common tags for dialogue:

| BBCode | Effect | Example |
|--------|--------|---------|
| `[b]...[/b]` | Bold | `[b]Important[/b]` |
| `[i]...[/i]` | Italic | `[i]whispers[/i]` |
| `[color=red]...[/color]` | Text color | `[color=red]Danger![/color]` |
| `[wave]...[/wave]` | Wavy text animation | `[wave]magical energy[/wave]` |
| `[shake]...[/shake]` | Shaking text | `[shake]earthquake![/shake]` |

These tags work inside `DialogueLine.text` and render correctly with the typewriter effect because `visible_ratio` reveals already-formatted text.

Key `RichTextLabel` properties:

- `bbcode_enabled`: must be `true` for tags to render
- `visible_ratio`: float 0.0 to 1.0, controls how much text is visible (used for typewriter)
- `visible_characters`: int, same idea but discrete (we use `visible_ratio` for smoother tweening)
- `fit_content`: auto-sizes the node to fit the text
- `scroll_active`: set to `false` for dialogue boxes (we handle paging manually)

### Inventory System Architecture

**InventoryManager** (autoload), which tracks items and emits signals:

```gdscript
signal item_added(item: ItemData, new_count: int)
signal item_removed(item: ItemData, new_count: int)
signal inventory_changed
signal gold_changed(new_amount: int)

var gold: int = 100
var _items: Array[Dictionary] = []  # [{item: ItemData, count: int}]
```

**Core operations:**

```gdscript
# Add items
InventoryManager.add_item(potion, 3)

# Remove items (returns false if player doesn't have enough)
var success: bool = InventoryManager.remove_item(potion, 1)

# Check for items
if InventoryManager.has_item("potion", 2):
    print("Player has at least 2 potions")

# Get count
var count: int = InventoryManager.get_item_count("potion")

# Get filtered lists
var consumables: Array[Dictionary] = InventoryManager.get_consumables()

# Gold management
InventoryManager.add_gold(50)
var could_afford: bool = InventoryManager.spend_gold(100)
```

**ID-based matching:** items are matched by their `id` string, not by object reference. Two different `ItemData` objects with `id = "potion"` are treated as the same item. Always set unique `id` values on `.tres` files.

### UI Patterns for Lists

The inventory uses a common pattern for displaying dynamic lists of data in Godot UI:

**Container hierarchy:**

```
PanelContainer (background)
└── MarginContainer (padding)
    └── VBoxContainer (vertical stack)
        ├── Header (HBoxContainer)
        │   ├── TitleLabel
        │   └── GoldLabel
        ├── ItemGrid (GridContainer, columns = 5)
        │   # Slots instanced dynamically
        └── DescriptionLabel (RichTextLabel)
```

**Dynamic slot creation & async guard:** clear description text, increment a refresh token before `await process_frame`, and bail if another refresh or `close()` occurred mid-frame:

```gdscript
func _refresh() -> void:
    _refresh_token += 1
    var token := _refresh_token
    _description_label.text = ""

    for child in _item_grid.get_children():
        child.queue_free()

    await get_tree().process_frame
    if token != _refresh_token or not is_inside_tree() or not _is_open:
        return

    for entry in InventoryManager.get_all_items():
        var slot: PanelContainer = ItemSlotScene.instantiate()
        _item_grid.add_child(slot)
        slot.setup(entry.item, entry.count)
        slot.slot_selected.connect(_on_slot_selected)
        slot.slot_activated.connect(_on_slot_activated)

    if _item_grid.get_child_count() > 0:
        _item_grid.get_child(0).call_deferred("grab_focus")
```

**Public menu lifecycle & pausing:** both `open()` and `open_from_pause()` (used by Module 25's `PauseMenu`) share `_show()`:

```gdscript
func open() -> void:
    _show()

func open_from_pause() -> void:
    _show()

func _show() -> void:
    _is_open = true
    _panel.visible = true
    get_tree().paused = true   # Freeze the game world
    _refresh()

func close() -> void:
    _is_open = false
    _panel.visible = false
    get_tree().paused = false  # Resume the game world
```

Set `process_mode = PROCESS_MODE_ALWAYS` on the `InventoryScreen` root `CanvasLayer` so the menu keeps running while paused.

### Signal Patterns Recap

Part III follows one rule: the node or manager that **knows something happened** emits a signal; the scene or UI that **needs to respond** connects to it:

- **NPCs:** `_interaction_zone.body_entered/exited` → `NPC.interacted(self)` → `willowbrook.gd`
- **Dialogue:** `DialogueBox` emits `dialogue_started`, `line_advanced`, `choice_made(index)`, `dialogue_finished`
- **Inventory:** `InventoryManager` emits `item_added`, `item_removed`, `inventory_changed`, `gold_changed`; `ItemSlot` emits `slot_selected(item)` and `slot_activated(item)`

## Common Mistakes and Fixes

| Mistake | Symptom | Fix |
|---------|---------|-----|
| Forgetting `class_name` on a Resource class | Type missing from "New Resource" dialog or `@export` hints | Add `class_name YourType` at the top of the `.gd` file and save |
| Using `load()` without a null check | Null-reference crash when a path or type is wrong | Cast safely (`load(path) as Type`) and check `if res == null: push_error(...)` |
| Duplicate or empty `id` fields on `.tres` files | Items stack together or the wrong item is removed | Give every `.tres` a unique `id` matching its filename (e.g., `"potion"`) |
| Placing `DialogueBox` above `YSortGroup` | Closing dialogue immediately re-triggers the NPC underneath | Place `DialogueBox` *below* `YSortGroup` so reverse-tree `_unhandled_input()` hits UI first |
| Leaving negative offsets after "Bottom Wide" | Dialogue panel extends higher than the bottom 25% | Set all 4 **Anchor Offsets** to `0` after changing `Anchor Points → Top` to `0.75` |
| Not setting `process_mode` to `Always` on `InventoryScreen` | Game freezes permanently when opening inventory | Select `InventoryScreen` root and set **Process → Mode** to **Always** |
| Relying on `PanelContainer` for an automatic focus ring | Arrow keys move focus and update description, but slots show no highlight | Handle `NOTIFICATION_FOCUS_ENTER`/`EXIT` in `item_slot.gd` with a border `StyleBoxFlat` |
| Rebuilding a UI list after `queue_free()` without an async guard | Rapid signal emissions double-populate the grid | Track a `_refresh_token` across `await get_tree().process_frame` and check `_is_open` |
| Forgetting the `"player"` or `"npcs"` group | NPCs never detect the player or never connect in `_ready()` | Add `Player` to `"player"` and `NPC` root in `npc.tscn` to `"npcs"` via the **Groups** dock |

## Official Godot Documentation

### Core Classes

- [Resource](https://docs.godotengine.org/en/stable/classes/class_resource.html): base class for all resources (`RefCounted`, `duplicate()`, `resource_path`)
- [Node](https://docs.godotengine.org/en/stable/classes/class_node.html): `_ready()`, `_process()`, `_unhandled_input()`, `process_mode`, `get_tree()`
- [SceneTree](https://docs.godotengine.org/en/stable/classes/class_scenetree.html): `paused`, `get_nodes_in_group()`, `get_first_node_in_group()`, `create_timer()`
- [Viewport](https://docs.godotengine.org/en/stable/classes/class_viewport.html): `set_input_as_handled()`, `gui_get_focus_owner()`
- [InputEvent](https://docs.godotengine.org/en/stable/classes/class_inputevent.html): `is_action_pressed()`, `is_action_released()`, `is_action()`
- [Input](https://docs.godotengine.org/en/stable/classes/class_input.html): polling singleton (`is_action_just_pressed()`, `is_action_pressed()`)

### Physics and Detection

- [CharacterBody2D](https://docs.godotengine.org/en/stable/classes/class_characterbody2d.html): solid body used for NPCs (and the player)
- [Area2D](https://docs.godotengine.org/en/stable/classes/class_area2d.html): `body_entered`, `body_exited` signals for proximity detection
- [CollisionShape2D](https://docs.godotengine.org/en/stable/classes/class_collisionshape2d.html): defines collision geometry
- [RectangleShape2D](https://docs.godotengine.org/en/stable/classes/class_rectangleshape2d.html): rectangular collision shape
- [CircleShape2D](https://docs.godotengine.org/en/stable/classes/class_circleshape2d.html): circular collision shape (used for interaction zones)
- [RayCast2D](https://docs.godotengine.org/en/stable/classes/class_raycast2d.html): alternative to Area2D for directional interaction detection

### Sprites and Animation

- [AnimatedSprite2D](https://docs.godotengine.org/en/stable/classes/class_animatedsprite2d.html): sprite with named animations; `play()`, `sprite_frames`
- [SpriteFrames](https://docs.godotengine.org/en/stable/classes/class_spriteframes.html): the resource that holds animation data; `has_animation()`

### UI and Control Nodes

- [Control](https://docs.godotengine.org/en/stable/classes/class_control.html): base UI node; `focus_mode`, `grab_focus()`, `_gui_input()`, anchors, offsets
- [CanvasLayer](https://docs.godotengine.org/en/stable/classes/class_canvaslayer.html): renders children on a separate layer; `layer` property
- [PanelContainer](https://docs.godotengine.org/en/stable/classes/class_panelcontainer.html): styled background panel (`panel` theme StyleBox)
- [MarginContainer](https://docs.godotengine.org/en/stable/classes/class_margincontainer.html): adds padding around its child
- [VBoxContainer](https://docs.godotengine.org/en/stable/classes/class_vboxcontainer.html): stacks children vertically
- [HBoxContainer](https://docs.godotengine.org/en/stable/classes/class_hboxcontainer.html): stacks children horizontally
- [GridContainer](https://docs.godotengine.org/en/stable/classes/class_gridcontainer.html): lays out children in a grid; `columns` property
- [Label](https://docs.godotengine.org/en/stable/classes/class_label.html): plain text display
- [RichTextLabel](https://docs.godotengine.org/en/stable/classes/class_richtextlabel.html): BBCode-formatted text; `visible_ratio`, `visible_characters`, `bbcode_enabled`, `fit_content`, `get_total_character_count()`
- [TextureRect](https://docs.godotengine.org/en/stable/classes/class_texturerect.html): displays an image in UI
- [Button](https://docs.godotengine.org/en/stable/classes/class_button.html): clickable button; `pressed` signal, `text`
- [StyleBoxFlat](https://docs.godotengine.org/en/stable/classes/class_styleboxflat.html): custom panel styles (bg color, border, corner radius)

### Animation and Tweening

- [Tween](https://docs.godotengine.org/en/stable/classes/class_tween.html): `tween_property()`, `kill()`, `is_valid()`, `finished` signal
- [Node.create_tween()](https://docs.godotengine.org/en/stable/classes/class_node.html#class-node-method-create-tween): creates a Tween bound to the node's lifetime

### Tutorials and Guides

- [Resources (tutorial)](https://docs.godotengine.org/en/stable/tutorials/scripting/resources.html): creating and using Resources
- [GDScript exports](https://docs.godotengine.org/en/stable/tutorials/scripting/gdscript/gdscript_exports.html): `@export`, `@export_group`, `@export_multiline`, enum exports
- [Using InputEvent](https://docs.godotengine.org/en/stable/tutorials/inputs/inputevent.html): the 5-stage input propagation pipeline and reverse-tree traversal
- [Input examples](https://docs.godotengine.org/en/stable/tutorials/inputs/input_examples.html): setting up custom input actions
- [Size and anchors](https://docs.godotengine.org/en/stable/tutorials/ui/size_and_anchors.html): positioning Control nodes with anchors and offsets
- [GUI containers](https://docs.godotengine.org/en/stable/tutorials/ui/gui_containers.html): automatic layout with VBox, HBox, Grid, Margin containers
- [Control node gallery](https://docs.godotengine.org/en/stable/tutorials/ui/control_node_gallery.html): visual catalog of all Control nodes
- [GUI navigation](https://docs.godotengine.org/en/stable/tutorials/ui/gui_navigation.html): keyboard/gamepad focus navigation
- [BBCode in RichTextLabel](https://docs.godotengine.org/en/stable/tutorials/ui/bbcode_in_richtextlabel.html): text formatting with BBCode tags
- [Pausing games](https://docs.godotengine.org/en/stable/tutorials/scripting/pausing_games.html): `SceneTree.paused` and `process_mode`

## Check Your Understanding

1. **Resource sharing:** You load `res://data/characters/aiden.tres` in two scripts and modify `current_hp` on one of them. Why does the other script see the mutated HP, and why wouldn't a shallow `duplicate()` protect nested arrays like `NPCData.dialogue`?
   <details>
   <summary>Answer</summary>
   <code>ResourceLoader</code> caches loaded Resources by <code>resource_path</code>, so both callers receive the same <code>RefCounted</code> instance in memory. A shallow <code>duplicate()</code> copies scalar fields on the top-level Resource, while nested <code>Array</code>, <code>Dictionary</code>, or sub-resource properties still reference the originals unless you pass <code>duplicate(true)</code> (or reload with <code>CACHE_MODE_IGNORE</code>).
   </details>

2. **Input priority:** Why does pressing `interact` (`Z`) on the last line of dialogue close `DialogueBox` cleanly instead of immediately talking to the NPC again, even though `_player_in_range` is still `true`?
   <details>
   <summary>Answer</summary>
   <code>_unhandled_input()</code> traverses the scene tree in reverse depth-first order. Because <code>DialogueBox</code> sits below <code>YSortGroup</code> in <code>willowbrook.tscn</code>, its <code>_unhandled_input()</code> runs first and calls <code>get_viewport().set_input_as_handled()</code> before the event can reach <code>NPC._unhandled_input()</code>.
   </details>

3. **Pause isolation:** `InventoryScreen` pauses the tree (`get_tree().paused = true`) and runs `await get_tree().process_frame` inside `_refresh()`. Why doesn't `InventoryScreen` freeze itself on that `await`?
   <details>
   <summary>Answer</summary>
   <code>InventoryScreen</code> sets <code>process_mode = PROCESS_MODE_ALWAYS</code> on its root <code>CanvasLayer</code>, overriding the tree-wide pause for itself and all of its inherited children so UI input and frame updates continue normally.
   </details>

## Try Extending It

`DialogueLine` (Module 11) already exports a `portrait: Texture2D` field that our `DialogueBox` doesn't render yet. Try adding a `TextureRect` (`PortraitRect`) inside an `HBoxContainer` alongside the `VBoxContainer` in `dialogue_box.tscn`, set its `custom_minimum_size` to `Vector2(48, 48)`, and toggle `_portrait_rect.visible = line.portrait != null` inside `_show_current_line()`.

## What's Next

Part III gave Crystal Saga a data backbone, talkable NPCs, branching dialogue, and a working inventory. Next up in **Part IV: Combat**, we put all of those pieces to work under pressure. In **Module 14: Battle Foundations**, you'll build the battle arena, upgrade from an enum state machine to a polymorphic node-based state machine, and turn `CharacterData` into live combatants on a speed-sorted turn queue.
