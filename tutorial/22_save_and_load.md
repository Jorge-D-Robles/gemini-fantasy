# Module 22: Save and Load

## What We Have So Far

Every game system is functional: exploration, dialogue, combat, inventory, quests, party, equipment, shops. But if the player closes the game, everything is lost.

## What We're Building This Module

A save system that writes all game state to JSON files, with three save slots, save crystals in the world, and a load flow.

## What Needs Saving?

Think back to the glowing Save Crystal you placed outside Crystal Cavern's boss room in Module 16. Right now interacting with it only prints a message to the Output panel. To turn it into a real save point, every autoload that holds runtime state needs to serialize what it owns:

| Autoload | Data to Save |
|----------|-------------|
| GameManager | All flags (Dictionary) |
| InventoryManager | Items array, gold |
| QuestManager | Active, completed, turned-in quest IDs |
| PartyManager | Member IDs, levels, XP, stats, equipment |
| SceneManager | Current scene path, player position |

## Why JSON?

We use JSON for saves because:
- **Human-readable:** you can open a save file in a text editor and debug it (use **Project → Open User Data Folder** in the editor or `OS.get_user_data_dir()` in code to locate `user://` on Linux, macOS, or Windows)
- **No class coupling:** JSON doesn't care about your Resource class definitions
- **Universally understood:** every language and tool can read JSON
- **Simple API:** Godot's `JSON.stringify()` and `JSON.parse()` handle everything

The alternative (Godot's `ResourceSaver` with `.tres` files) provides type safety but couples your saves to your class hierarchy. If you rename a Resource class, old saves break. Even more importantly, `.tres` and `.res` files can embed inline GDScript or arbitrary `Object` sub-resources that execute or instantiate when loaded, making untrusted `.tres` saves a security risk. Keeping player saves as inert JSON primitives that your code validates before applying avoids both class lock-in and arbitrary object deserialization.

> **Spiral:** Remember Module 1's introduction to `user://` and Module 9's rule separating `.tres` configuration data from runtime state? Here those two threads meet: `res://` stays read-only for shipped `.tres` definitions, while `user://` stores writable player JSON saves.

> **See:** [Saving games](https://docs.godotengine.org/en/stable/tutorials/io/saving_games.html), the official guide covering multiple save approaches.

## The `to_save_data()` / `from_save_data()` Pattern

Early Pokemon games infamously had save corruption bugs because the save and load code paths were not symmetric: the game would save data in one order and try to read it back in a different order. The `to_save_data()` / `from_save_data()` pattern prevents this by making each system responsible for its own round-trip. If one method writes three fields, the other reads those same three fields. The symmetry makes it almost impossible to accidentally lose data.

Each autoload gets two methods: one to export its state as a Dictionary, one to restore it.

```mermaid
graph TD
    AutoS["Autoload State\nvariables and arrays"]
    DictS["Dictionary"]
    File["JSON File\nuser://saves/save_1.json"]
    DictL["Dictionary"]
    AutoL["Autoload State\nrestored variables and arrays"]

    AutoS -->|to_save_data| DictS
    DictS -->|JSON.stringify| File
    File -->|JSON.parse| DictL
    DictL -->|from_save_data| AutoL
    
    style AutoS fill:#3498db,color:#fff
    style AutoL fill:#3498db,color:#fff
    style File fill:#e67e22,color:#fff
```

### GameManager (`res://autoloads/game_manager.gd`)

Add these methods to `GameManager`. Notice `from_save_data()` replaces `_flags` silently instead of calling `set_flag()`: emitting `flag_changed` mid-load could trigger side effects before `QuestManager` restores its own arrays, and newly loaded scenes read flags in `_ready()`.

```gdscript
func to_save_data() -> Dictionary:
    return _flags.duplicate()

func from_save_data(data: Dictionary) -> void:
    _flags = data.duplicate()
```

### InventoryManager (`res://autoloads/inventory_manager.gd`)

Add these methods to `InventoryManager`. Unlike `GameManager`, `InventoryManager` *does* emit `inventory_changed` and `gold_changed` after restoring so any bound HUD or gold label refreshes right away:

```gdscript
func to_save_data() -> Dictionary:
    var items_data: Array[Dictionary] = []
    for entry in _items:
        items_data.append({
            item_id = entry.item.id,
            item_path = entry.item.resource_path,
            count = entry.count,
        })
    return {gold = gold, items = items_data}

func from_save_data(data: Dictionary) -> void:
    gold = int(data.get("gold", 0))
    _items.clear()
    for entry in data.get("items", []):
        var item_path: String = entry.get("item_path", "")
        if item_path.is_empty():
            continue
        var item: ItemData = load(item_path) as ItemData
        if item:
            _items.append({item = item, count = int(entry.get("count", 1))})
    inventory_changed.emit()
    gold_changed.emit(gold)
```

### PartyManager (`res://autoloads/party_manager.gd`)

Add these methods to `PartyManager`:

```gdscript
func to_save_data() -> Dictionary:
    var members_data: Array[Dictionary] = []
    for member in members:
        var char_path: String = member.resource_path
        if char_path.is_empty() and not member.id.is_empty():
            char_path = "res://data/characters/%s.tres" % member.id
        members_data.append({
            id = member.id,
            path = char_path,
            level = member.level,
            current_xp = member.current_xp,
            max_hp = member.max_hp,
            max_mp = member.max_mp,
            attack = member.attack,
            defense = member.defense,
            speed = member.speed,
            current_hp = member.current_hp,
            current_mp = member.current_mp,
            weapon_path = member.equipped_weapon.resource_path if member.equipped_weapon else "",
            armor_path = member.equipped_armor.resource_path if member.equipped_armor else "",
            accessory_path = member.equipped_accessory.resource_path if member.equipped_accessory else "",
        })
    return {members = members_data}

func from_save_data(data: Dictionary) -> void:
    members.clear()
    for entry in data.get("members", []):
        var char_path: String = entry.get("path", "")
        if char_path.is_empty():
            continue
        var character := ResourceLoader.load(
            char_path, "", ResourceLoader.CACHE_MODE_IGNORE,
        ) as CharacterData
        if character:
            character.level = int(entry.get("level", 1))
            character.current_xp = int(entry.get("current_xp", 0))
            character.max_hp = int(entry.get("max_hp", character.max_hp))
            character.max_mp = int(entry.get("max_mp", character.max_mp))
            character.attack = int(entry.get("attack", character.attack))
            character.defense = int(entry.get("defense", character.defense))
            character.speed = int(entry.get("speed", character.speed))
            character.current_hp = int(entry.get("current_hp", character.max_hp))
            character.current_mp = int(entry.get("current_mp", character.max_mp))
            var weapon_path: String = entry.get("weapon_path", "")
            if not weapon_path.is_empty():
                character.equipped_weapon = load(weapon_path) as ItemData
            var armor_path: String = entry.get("armor_path", "")
            if not armor_path.is_empty():
                character.equipped_armor = load(armor_path) as ItemData
            var accessory_path: String = entry.get("accessory_path", "")
            if not accessory_path.is_empty():
                character.equipped_accessory = load(accessory_path) as ItemData
            members.append(character)
```

Look closely at two details in `PartyManager`:

1. **`ResourceLoader.CACHE_MODE_IGNORE`:** Passing `CACHE_MODE_IGNORE` tells Godot to bypass the global `ResourceCache` for the `CharacterData` resource itself and read a fresh instance from disk, without overwriting the cache. External sub-dependencies (like `portrait` textures) still reuse the shared cache via `CACHE_MODE_REUSE`, which is what we want for read-only art assets (`CACHE_MODE_IGNORE_DEEP` exists if you ever need recursive cache bypass).
2. **Path fallback in `to_save_data()`:** Because `CACHE_MODE_IGNORE` detaches the loaded instance from Godot's global `ResourceCache`, `member.resource_path` can come back empty at runtime on subsequent saves. Deriving `"res://data/characters/%s.tres" % member.id` when `resource_path` is empty guarantees a second `save_game()` after `load_game()` (or after Module 25's New Game) never writes an empty path.

> **See:** [ResourceLoader](https://docs.godotengine.org/en/stable/classes/class_resourceloader.html), covering `load()` and the `CacheMode` enum (`CACHE_MODE_IGNORE`, `CACHE_MODE_REUSE`, `CACHE_MODE_IGNORE_DEEP`).

### QuestManager (`res://autoloads/quest_manager.gd`)

Add these methods to `QuestManager`. Since `QuestData` resources are immutable config assets (Module 20), storing their `.tres` paths is all we need:

```gdscript
func to_save_data() -> Dictionary:
    return {
        active = _active_quests.map(func(q: QuestData) -> String: return q.resource_path),
        completed = _completed_quests.map(func(q: QuestData) -> String: return q.resource_path),
        turned_in = _turned_in_quests.map(func(q: QuestData) -> String: return q.resource_path),
    }

func from_save_data(data: Dictionary) -> void:
    _active_quests.clear()
    _completed_quests.clear()
    _turned_in_quests.clear()
    for path in data.get("active", []):
        var q: QuestData = load(path) as QuestData
        if q: _active_quests.append(q)
    for path in data.get("completed", []):
        var q: QuestData = load(path) as QuestData
        if q: _completed_quests.append(q)
    for path in data.get("turned_in", []):
        var q: QuestData = load(path) as QuestData
        if q: _turned_in_quests.append(q)
```

## Persistent World Objects

Module 16 introduced `chest_id` on treasure chests. Now we make that ID meaningful. Small one-shot world state can live in `GameManager` flags because flags are already saved and loaded.

In any area or trigger script (for example `crystal_cavern.gd` or `boss_trigger.gd`), build flags with a scene constant and `GameManager.make_world_flag()`:

```gdscript
const SCENE_KEY := "crystal_cavern"


func _world_flag(object_id: String, state: String) -> String:
    return GameManager.make_world_flag(SCENE_KEY, object_id, state)
```

For chests, replace `res://entities/interactable/treasure_chest.gd` (from Module 16) with this complete final version. Keeping the original field names (`item_count`, `is_opened`, `_open()`) avoids a partial-patch mismatch:

```gdscript
extends StaticBody2D
## A treasure chest that persists opened state through GameManager flags.

signal opened

@export var scene_key: String = "crystal_cavern"
@export var chest_id: String = ""
@export var item: ItemData
@export var item_count: int = 1

var is_opened: bool = false
var _player_in_range: bool = false

@onready var _sprite: Sprite2D = $Sprite
@onready var _prompt: Label = $InteractionPrompt
@onready var _zone: Area2D = $InteractionZone


func _ready() -> void:
    _zone.body_entered.connect(_on_body_entered)
    _zone.body_exited.connect(_on_body_exited)
    _prompt.visible = false
    if chest_id.is_empty():
        push_warning("TreasureChest needs a stable chest_id for save/load.")
    else:
        is_opened = GameManager.has_flag(_world_flag(chest_id, "opened"))
    _refresh_sprite()


func _unhandled_input(event: InputEvent) -> void:
    if not _player_in_range or is_opened:
        return
    if event.is_action_pressed("interact"):
        _open()
        get_viewport().set_input_as_handled()


func _open() -> void:
    if is_opened:
        return

    is_opened = true
    if not chest_id.is_empty():
        GameManager.set_flag(_world_flag(chest_id, "opened"))
    if item:
        InventoryManager.add_item(item, item_count)
        print("Found: " + item.display_name + " x" + str(item_count))
    _refresh_sprite()
    opened.emit()


func _refresh_sprite() -> void:
    _prompt.visible = _player_in_range and not is_opened
    # Visually dim opened chests until you swap in an open-chest frame.
    _sprite.modulate = Color(0.6, 0.6, 0.6) if is_opened else Color.WHITE


func _world_flag(object_id: String, state: String) -> String:
    return GameManager.make_world_flag(scene_key, object_id, state)


func _on_body_entered(body: Node2D) -> void:
    if body.is_in_group("player"):
        _player_in_range = true
        _refresh_sprite()


func _on_body_exited(body: Node2D) -> void:
    if body.is_in_group("player"):
        _player_in_range = false
        _refresh_sprite()
```

This is the same chest from Module 16, with one thing left out on purpose: no `add_to_group("interactables")` call. We commented that line out back in Module 16 too, since nothing in Crystal Saga actually reads the group. Notice also that if `chest_id` is empty, we warn and skip flag lookup/writes rather than letting multiple unnamed chests collide on `"world.crystal_cavern..opened"`.

Use the same pattern for other one-shot objects:

| Object | Suggested flag |
|--------|----------------|
| Opened chest | `world.crystal_cavern.<chest_id>.opened` |
| Defeated boss trigger | `world.crystal_cavern.crystal_guardian.defeated` |
| Unlocked boss door | `world.crystal_cavern.boss_door.unlocked` |
| Removed pickup | `world.whisperwood.pendant_chest.opened` |

The new `scene_key` export defaults to `"crystal_cavern"`, which is fine for chests down in the cavern. But the pendant chest lives in Whisperwood, so it needs its own key. Open Whisperwood, select the PendantChest you placed in Module 20, and set its `scene_key` to `"whisperwood"`. Now its opened flag is `world.whisperwood.pendant_chest.opened`, which lines up with the table above. Skip this step and the chest writes `world.crystal_cavern.pendant_chest.opened` instead, and the pendant pickup ends up under the wrong key.

> **Warning:** String IDs are part of your save format. Renaming a scene key or `chest_id` after players have saves makes the old save look like the object was never opened. For a small tutorial game, stable IDs are enough. Larger games usually add migration code.

## The SaveManager

Create `res://autoloads/save_manager.gd` and register it as an autoload (**Project → Project Settings → Globals → Autoload** → add `save_manager.gd` as `SaveManager`). Unlike the other autoloads, SaveManager has no visible nodes; it's pure logic. We make it an autoload because save/load needs a stable runtime owner that survives scene changes, coordinates other autoloads, and can restore the scene after `change_scene_to_file()` completes:

> **Note:** `await` is a GDScript coroutine feature. The reason SaveManager is an autoload is architectural: it owns persistent save-slot behavior and orchestrates scene changes from a node that is not freed when gameplay scenes are replaced.

<figure>
  <img src="diagrams/m22-save-load-flow.svg" alt="Two-phase save and load flow diagram showing SaveManager.save_game(slot) gathering data from GameManager, InventoryManager, PartyManager, and QuestManager to user://saves/ and load_game(slot) parsing JSON, restoring managers, calling change_scene_to_file(), awaiting scene_changed, and restoring player position" width="800" height="980" loading="lazy">
  <figcaption><code>SaveManager</code> gathers state dictionaries from all four persistent autoloads when saving, and restores managers before awaiting <code>scene_changed</code> so the loaded scene places the player cleanly.</figcaption>
</figure>

```gdscript
extends Node
## Handles saving and loading game state to JSON files.
## Registered as autoload, accessible as SaveManager.

const SAVE_DIR := "user://saves/"
const MAX_SLOTS := 3


func save_game(slot: int) -> bool:
    # Creates the save directory (and any parent directories) if it doesn't
    # exist yet. Safe to call even if the directory already exists.
    var dir_err := DirAccess.make_dir_recursive_absolute(SAVE_DIR)
    if dir_err != OK:
        push_error("SaveManager: failed to create save directory: " + str(dir_err))
        return false

    var save_data: Dictionary = {
        version = 1,
        timestamp = Time.get_datetime_string_from_system(),
        scene_path = "",
        player_position = {x = 0.0, y = 0.0},
        game_flags = {},
        inventory = {},
        party = {},
        quests = {},
    }

    # Gather state from autoloads
    save_data.game_flags = GameManager.to_save_data()
    save_data.inventory = InventoryManager.to_save_data()
    save_data.party = PartyManager.to_save_data()
    save_data.quests = QuestManager.to_save_data()

    # Scene and player position
    var tree := get_tree()
    if tree and tree.current_scene:
        save_data.scene_path = tree.current_scene.scene_file_path
    var player := tree.get_first_node_in_group("player") if tree else null
    if player:
        save_data.player_position = {
            x = player.global_position.x,
            y = player.global_position.y,
        }

    # Write atomically: write to .tmp first, then swap over the target slot
    var path := SAVE_DIR + "save_" + str(slot) + ".json"
    var tmp_path := path + ".tmp"
    var file := FileAccess.open(tmp_path, FileAccess.WRITE)
    if not file:
        push_error("SaveManager: failed to open " + tmp_path + " for writing")
        return false

    var json_string := JSON.stringify(save_data, "\t")
    file.store_string(json_string)
    file.close()

    var rename_err := DirAccess.rename_absolute(tmp_path, path)
    if rename_err != OK:
        push_error("SaveManager: failed to finalize save " + path)
        return false

    print("Game saved to slot " + str(slot))
    return true


func load_game(slot: int) -> bool:
    var path := SAVE_DIR + "save_" + str(slot) + ".json"

    if not FileAccess.file_exists(path):
        push_error("SaveManager: save file not found: " + path)
        return false

    var file := FileAccess.open(path, FileAccess.READ)
    if not file:
        push_error("SaveManager: failed to open " + path)
        return false

    var json_string := file.get_as_text()
    file.close()

    # Godot's JSON class works in two steps: json.parse() attempts to parse
    # the string (returns OK on success), then json.data holds the result as
    # a Variant. A valid JSON root can be an array, number, string, bool, null,
    # or object, so check that it is a Dictionary before using it as save data.
    var json := JSON.new()
    var error := json.parse(json_string)
    if error != OK:
        push_error("SaveManager: JSON parse error: " + json.get_error_message())
        return false

    var parsed: Variant = json.data
    if not parsed is Dictionary:
        push_error("SaveManager: save root must be a Dictionary.")
        return false

    var save_data: Dictionary = parsed

    # Restore state to autoloads
    GameManager.from_save_data(save_data.get("game_flags", {}))
    InventoryManager.from_save_data(save_data.get("inventory", {}))
    PartyManager.from_save_data(save_data.get("party", {}))
    QuestManager.from_save_data(save_data.get("quests", {}))

    # Load the saved scene
    var scene_path: String = save_data.get("scene_path", "")
    if not scene_path.is_empty():
        var tree := get_tree()
        tree.paused = false
        tree.change_scene_to_file(scene_path)
        # change_scene_to_file() is deferred. Wait for the tree to update.
        await tree.scene_changed

        # Restore player position
        var pos_data: Dictionary = save_data.get("player_position", {})
        var player := tree.get_first_node_in_group("player")
        if player:
            player.global_position = Vector2(
                pos_data.get("x", 0.0),
                pos_data.get("y", 0.0),
            )

    print("Game loaded from slot " + str(slot))
    return true


func get_slot_info(slot: int) -> Dictionary:
    var path := SAVE_DIR + "save_" + str(slot) + ".json"
    if not FileAccess.file_exists(path):
        return {}

    var file := FileAccess.open(path, FileAccess.READ)
    if not file:
        return {}

    var text := file.get_as_text()
    file.close()

    var json := JSON.new()
    if json.parse(text) != OK:
        return {}

    var parsed: Variant = json.data
    if not parsed is Dictionary:
        return {}

    var data: Dictionary = parsed
    return {
        timestamp = data.get("timestamp", ""),
        scene_path = data.get("scene_path", ""),
    }


func slot_exists(slot: int) -> bool:
    return FileAccess.file_exists(SAVE_DIR + "save_" + str(slot) + ".json")
```

A few important details in `SaveManager`:

- **Atomic writes (`.tmp` + rename):** Opening a save file directly with `FileAccess.WRITE` truncates it immediately—if the power fails or the game crashes mid-write, the player loses their previous save too. Writing to `save_1.json.tmp` first and swapping with `DirAccess.rename_absolute()` keeps the old save intact until the new JSON is completely flushed.
- **`get_tree()` on `Node` autoloads:** Since `SaveManager` extends `Node` and lives in the scene tree under `/root`, `get_tree()` gives us the `SceneTree` directly (`Engine.get_main_loop()` is only needed inside non-`Node` scripts like `RefCounted` or `Resource`).
- **Unpausing before scene swap:** Clearing `tree.paused = false` before `change_scene_to_file()` ensures loading from any paused UI never drops the player into a frozen world.

> **Spiral:** Remember `await get_tree().scene_changed` from `SceneManager` in Module 7? Because `change_scene_to_file()` is deferred until the end of the frame, `load_game()` awaits `tree.scene_changed` for the exact same reason: `player` in the newly loaded map doesn't exist until that signal fires.

> **See:** [FileAccess](https://docs.godotengine.org/en/stable/classes/class_fileaccess.html), for reading and writing files.

> **See:** [Data paths](https://docs.godotengine.org/en/stable/tutorials/io/data_paths.html). `user://` is the platform-specific writable directory for save data.

> **See:** [JSON](https://docs.godotengine.org/en/stable/classes/class_json.html), for parsing and generating JSON.

## Wiring the Save Crystal

Module 16's save crystal only printed a message. Once SaveManager exists, update that placeholder to open the slot dialog below. A direct `SaveManager.save_game(1)` call is fine as a temporary smoke test while wiring the autoload, but it should not be the final tutorial flow.

### Save Slot Selection UI

Final Fantasy games have used three save slots since the original NES cartridge, and the reason hasn't changed: players want to save before a risky boss fight without losing their earlier progress, and families sharing a console need separate saves. Multiple slots also let the player experiment: save before a branching choice, try one path, reload, try the other.

Like `QuestLog` and `EquipmentPanel`, this dialog opens inside `Node2D` maps like Crystal Cavern where `Camera2D` moves with the player, so wrap it in a `CanvasLayer` (`layer = 30`, above `InventoryScreen`, `QuestLog`, and `EquipmentPanel`) and a `Full Rect` `CenterContainer`. Rather than hardcoding slot 1, build `res://ui/save_slot_dialog/save_slot_dialog.tscn`:

```
SaveSlotDialog (CanvasLayer, layer = 30)
└── CenterContainer (Anchors: Full Rect)
    └── Panel (PanelContainer)
        └── VBox (VBoxContainer)
            ├── TitleLabel (Label: "Choose a Slot")
            ├── Slot1Button (Button)
            ├── Slot2Button (Button)
            ├── Slot3Button (Button)
            └── CancelButton (Button: "Cancel")
```

Attach `res://ui/save_slot_dialog/save_slot_dialog.gd` to the `SaveSlotDialog` root node:

```gdscript
extends CanvasLayer
## A 3-slot save/load selection dialog.

signal slot_selected(slot: int)

@export var load_mode: bool = false

@onready var _buttons: Array[Button] = [
    $CenterContainer/Panel/VBox/Slot1Button,
    $CenterContainer/Panel/VBox/Slot2Button,
    $CenterContainer/Panel/VBox/Slot3Button,
]
@onready var _cancel_btn: Button = $CenterContainer/Panel/VBox/CancelButton


func _ready() -> void:
    process_mode = Node.PROCESS_MODE_ALWAYS
    for i in range(_buttons.size()):
        _buttons[i].pressed.connect(_on_slot_pressed.bind(i + 1))
    _cancel_btn.pressed.connect(func() -> void: slot_selected.emit(0))
    refresh()


func _unhandled_input(event: InputEvent) -> void:
    if event.is_action_pressed("ui_cancel"):
        slot_selected.emit(0)
        get_viewport().set_input_as_handled()


func _on_slot_pressed(slot: int) -> void:
    slot_selected.emit(slot)


func refresh() -> void:
    var first_focus: Button = _cancel_btn
    var found_focus := false
    for i in range(_buttons.size()):
        var slot_num: int = i + 1
        var info: Dictionary = SaveManager.get_slot_info(slot_num)
        if info.is_empty():
            _buttons[i].text = "Slot " + str(slot_num) + ": Empty"
            _buttons[i].disabled = load_mode
        else:
            var scene_label: String = info.get("scene_path", "").get_file().get_basename().capitalize()
            _buttons[i].text = "Slot " + str(slot_num) + ": " + scene_label
            _buttons[i].disabled = false
        if not _buttons[i].disabled and not found_focus:
            first_focus = _buttons[i]
            found_focus = true
    first_focus.grab_focus.call_deferred()
```

Now open `res://entities/interactable/save_crystal.gd` (from Module 16) and replace `_activate()` so it locks the player, pauses the world behind the dialog, waits for a slot choice, and cleans up cleanly:

```gdscript
func _activate() -> void:
    var player := get_tree().get_first_node_in_group("player")
    if player and player.has_method("start_interaction"):
        player.start_interaction()
    get_tree().paused = true

    var dialog: CanvasLayer = preload("res://ui/save_slot_dialog/save_slot_dialog.tscn").instantiate()
    get_tree().current_scene.add_child(dialog)
    var slot: int = await dialog.slot_selected
    dialog.queue_free()

    get_tree().paused = false
    if player and player.has_method("end_interaction"):
        player.end_interaction()

    if slot == 0:
        return
    for member in PartyManager.get_members():
        member.current_hp = member.max_hp
        member.current_mp = member.max_mp
    SaveManager.save_game(slot)
    print("Party restored and saved to slot " + str(slot) + "!")
```

In Module 25, we'll build `res://ui/title_screen/title_screen.gd` and reuse this exact same dialog in `load_mode` for the Continue button (don't add this snippet yet—`title_screen.gd` doesn't exist until Module 25):

```gdscript
# Preview of Module 25's TitleScreen._on_continue():
func _on_continue() -> void:
    var dialog: CanvasLayer = preload("res://ui/save_slot_dialog/save_slot_dialog.tscn").instantiate()
    dialog.load_mode = true
    add_child(dialog)
    var slot: int = await dialog.slot_selected
    dialog.queue_free()
    if slot == 0:
        _continue_btn.grab_focus()
        return
    SaveManager.load_game(slot)
```

Notice how `load_mode = true` disables empty slots automatically so players on the Title Screen or Game Over screen can't click an empty slot by mistake, while `ui_cancel` (`Escape`) emits `0` just like the Cancel button.

## Error Handling

JSON files can be corrupted (incomplete write, manual editing). Always validate:

```gdscript
if json.parse(json_string) != OK:
    push_error("Corrupt save file: " + json.get_error_message())
    return false

var parsed: Variant = json.data
if not parsed is Dictionary:
    push_error("Save data is not a Dictionary")
    return false

var save_data: Dictionary = parsed
if not save_data.has("version"):
    push_error("Save data missing version field")
    return false
```

## Autoload Reference Card

| Autoload | Module | Purpose |
|----------|--------|---------|
| SceneManager | 7 | Scene transitions with fade effects |
| InventoryManager | 12 | Item storage, add/remove, signals |
| GameManager | 20 | Game flags, world state tracking |
| QuestManager | 20 | Quest tracking, objective checking |
| PartyManager | 21 | Party roster, recruitment, stats |
| **SaveManager** | **22** | **Save/load game state to JSON** |

> **Note:** `load_game()` uses `tree.change_scene_to_file()` directly instead of `SceneManager.change_scene()`. This is intentional. The save system needs to bypass SceneManager's spawn point logic and instead restore the exact player position from the save file. If you want a fade effect around `load_game()`, expose public `fade_out()` / `fade_in()` methods on `SceneManager` (or a `change_scene_to_position()` helper) rather than calling `_anim_player` directly from outside `SceneManager`.

### On Save Schema Design

As your game grows, you'll add new things that need saving (new autoloads, new systems, new character fields). Each addition means updating `to_save_data()` and `from_save_data()` for the affected objects. This works, but here is the architectural tradeoff:

Some RPG architectures use a **declarative save schema**, a single data structure that describes *what* to save, separate from *how* to save it. Instead of each autoload knowing how to serialize itself, a central schema says "from PartyManager, save these fields; from InventoryManager, save these fields." The save system walks the schema, extracts the data, and writes it. Loading walks the same schema in reverse.

The advantage: adding a new saveable field means adding one line to the schema, not editing the autoload. The disadvantage: more upfront complexity.

Our approach (`to_save_data()` per autoload) is the right call for Crystal Saga's scope. Each autoload owns its own serialization, which is easy to understand and debug. But if you build a larger RPG with 15+ autoloads and hundreds of saveable fields, consider consolidating into a schema.

Another thing to plan for: **save migration**. When you add a new field (say, a `reputation` system), old save files won't have it. Your `from_save_data()` methods should always use `.get("key", default_value)` rather than direct dictionary access. This way, loading an old save that lacks the `reputation` key gracefully falls back to the default instead of crashing.

Here is a concrete migration hook you can grow later:

```gdscript
func _migrate_save_data(save_data: Dictionary) -> Dictionary:
    var version: int = save_data.get("version", 1)
    if version < 2:
        save_data["settings"] = save_data.get("settings", {})
        save_data["version"] = 2
    return save_data
```

Call this after parsing and validating the JSON root, before restoring autoload state. For Crystal Saga, the default values are enough; the important habit is that version upgrades happen in one explicit place.

## Engineering Contract

`SaveManager` orchestrates JSON persistence while each autoload owns its own `to_save_data()` / `from_save_data()` fragment. Save and load schemas stay symmetric, versioned, and validated before restoring any manager; missing or corrupt files, non-Dictionary JSON roots, and canceled slot `0` return `false` or exit cleanly without touching live game state. Plain Dictionaries and Arrays serialize directly, while Resources save by `resource_path` (with `CACHE_MODE_IGNORE` plus an `id`-based path fallback for mutable `CharacterData` instances).

## Engine Gotcha

JSON parsing returns a `Variant` root (even valid JSON can be an array or string), and Godot parses all JSON numbers as floats via `String.to_float()`, so validate `parsed is Dictionary` and cast integer fields like gold, level, HP, and counts with `int(...)` at the load boundary. Also remember `ResourceLoader.CACHE_MODE_IGNORE` bypasses the global `ResourceCache` so `resource_path` can read empty on subsequent saves unless you keep a path fallback.

## What We've Learned

- **JSON** is the save format: human-readable, no class coupling, simple API.
- **`to_save_data()` / `from_save_data()`** on each autoload exports/imports state as Dictionaries.
- **`user://`** is the writable save directory; `FileAccess` handles file I/O.
- **Save crystals** trigger the save flow; `load_game()` is designed to be reused by UI flows like the title screen's Continue button in Module 25.
- **Save slot cancellation** returns slot `0`, so callers can `return` cleanly instead of waiting forever on a separate cancel signal.
- **World-object state** such as opened chests and one-shot bosses can live in saved `GameManager` flags when each object has a stable scene key and object ID.
- Resources are referenced by **path** in saves (`resource_path`), not by value. For mutable party members, `ResourceLoader.CACHE_MODE_IGNORE` rebuilds a fresh runtime copy from the `.tres` definition before saved state is applied.
- Always validate JSON before using it. Corrupt saves shouldn't crash the game.
- Use `.get("key", default)` for future-proof save loading; old saves missing new fields won't crash.

## What You Should See

- Interacting with the save crystal writes a JSON file to `user://saves/`
- Loading restores the player's position, inventory, quests, party, flags, and one-shot world-object state stored in `GameManager`
- The game continues exactly where you left off

## Next Module

The game is fully playable and saveable. **Module 23** is a breather: a Part V review and cheat sheet pulling together quests, party, equipment, and saving. Then in **Module 24: Audio**, we'll add background music, sound effects, and a volume settings system, bringing sound to Crystal Saga.
