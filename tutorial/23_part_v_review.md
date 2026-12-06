# Module 23: Part V Review and Cheat Sheet

This module is your reference for everything covered in Part V: Progression and Persistence (Modules 20-22). Use it to review what you built, look up syntax you have forgotten, or sanity-check your implementation before moving on.

## Part V in Review

Part V connected Crystal Saga's isolated systems into a game with actual progression. Before these three modules, the player could explore, fight, and collect items, but nothing tied those actions together into a story arc, and nothing survived closing the game.

Module 20 introduced two foundational concepts: game flags and quests. Game flags gave every system in the project a shared language for tracking what has happened in the world, while the quest system built on top of those flags to create structured objectives with rewards. The trick was a reactive signal (`flag_changed`) that lets quest completion happen automatically when the world state changes, rather than through manual checking. This also made NPCs responsive: Fynn remembers whether you have spoken to him, whether you found his pendant, and whether you already returned it.

Module 21 added the remaining progression systems. PartyManager gave us a roster (and Lira, the first companion), the equipment system made gear meaningful by modifying effective stats, and the shop system let the player buy upgrades or sell extras. It also completed the quest XP loop by routing turn-in rewards through the same leveling helper battles already use. Finally, Module 22 closed the loop by persisting every piece of game state to JSON files. The `to_save_data()` / `from_save_data()` pattern gave each autoload a clean serialization boundary, and the save slot UI gave players the classic three-slot experience. With save and load in place, Crystal Saga became a game you can actually put down and come back to.

### Module 20: The Quest System and Game Flags
- Built the **GameManager** autoload: a dictionary of boolean flags (`flag_name -> true/false`) with a `flag_changed` signal that lets any system react when the world state changes.
- Created the **QuestData** Resource class with objectives defined as flag names, so a quest completes automatically when all its objective flags are set.
- Built the **QuestManager** autoload to track active, completed, and turned-in quests, grant gold/items on turn-in, and emit signals for quest state transitions.
- Implemented **reactive NPC dialogue** where characters like Fynn say different things depending on flags and quest progress, creating the illusion of a living world.
- Added a **quest log UI** that lists active quests and shows per-objective checkmarks based on current flag state.

### Module 21: Party Management, Equipment, and Shops
- Built the **PartyManager** autoload to manage the party roster, with signals for join/leave events and a lookup-by-ID method.
- Implemented **Lira's recruitment** as a flag-gated dialogue sequence: first meeting sets `lira_intro_seen`, second conversation sets `lira_ready_to_join`, and dialogue completion triggers `add_member()` exactly once.
- Added **party-wide quest XP routing** via `PartyManager.award_xp_to_party()`, so quest rewards and battle rewards both flow through `CharacterData.grant_xp()`.
- Extended **CharacterData** with equipment slots (weapon, armor, accessory) and `get_effective_*()` methods that add equipment bonuses to base stats, wired directly into battle through BattlerData.
- Created the **ShopData** Resource and **shop UI**: a CanvasLayer that pauses the game, lists buy/sell entries with prices, validates gold, and routes transactions through InventoryManager.
- Added the **innkeeper pattern**: a dialogue choice that costs gold and restores HP/MP for the entire party via PartyManager.

### Module 22: Save and Load
- Identified **what needs saving** by auditing every autoload for mutable state: flags, inventory, party members (including levels, stats, and equipment), quest arrays, scene path, and player position.
- Implemented the **`to_save_data()` / `from_save_data()` pattern** on each autoload: export state as a plain Dictionary, import it back from one. Resources are referenced by file path, not serialized by value.
- Built the **SaveManager** autoload with `save_game(slot)` and `load_game(slot)`: writes JSON to `user://saves/`, reads it back, restores all autoload state, and changes to the saved scene with the correct player position.
- Created a **save slot selection UI** with three slots that display the saved location and wire into both save crystals and the title screen's Continue button.
- Added **error handling guidance** for corrupt or missing save files: JSON parse validation in the main flow, plus recommended Dictionary type checks and version verification.

## Key Concepts

```mermaid
graph TD
    SVM["SaveManager\npersistence coordinator"]
    Managers["Saved managers\nGameManager flags\nQuestManager quests\nPartyManager roster\nInventoryManager items + gold"]
    Flags["GameManager emits flag_changed"]
    Quests["QuestManager updates quests"]
    Rewards["Rewards route to\nInventoryManager and PartyManager"]
    Scenes["SceneManager uses party/world state\nwhile changing scenes"]

    SVM -->|"to/from_save_data()"| Managers
    Managers --> Flags
    Flags --> Quests
    Quests --> Rewards
    Rewards --> Scenes

    style Managers fill:#3498db,color:#fff
    style Flags fill:#e74c3c,color:#fff
    style Quests fill:#9b59b6,color:#fff
    style Rewards fill:#f39c12,color:#000
    style Scenes fill:#2ecc71,color:#fff
    style SVM fill:#1abc9c,color:#fff
```

```mermaid
stateDiagram-v2
    [*] --> NOT_STARTED
    NOT_STARTED --> ACTIVE : start_quest()
    ACTIVE --> COMPLETE : All objective flags set
    COMPLETE --> TURNED_IN : turn_in_quest()
    TURNED_IN --> [*]
```

```mermaid
graph TD
    Crystal["Save Crystal"]
    Save["SaveManager.save_game(slot)"]
    Pack["Managers export dictionaries"]
    File["FileAccess writes JSON\nuser://saves/"]
    Load["SaveManager.load_game(slot)"]
    Parse["FileAccess reads JSON"]
    Restore["Managers restore dictionaries"]

    Crystal --> Save
    Save --> Pack
    Pack --> File
    File -->|"later"| Load
    Load --> Parse
    Parse --> Restore

    style Save fill:#3498db,color:#fff
    style Load fill:#8e44ad,color:#fff
    style File fill:#e67e22,color:#fff
```

| Concept | What It Is | Why It Matters | First Seen |
|---------|-----------|----------------|------------|
| Game flag | A boolean key-value pair in GameManager (`"pendant_found" = true`) | Universal state tracking that every system can read and react to | Module 20 |
| `flag_changed` signal | Emitted by GameManager when any flag value changes | Enables reactive systems: quests auto-complete, NPCs update dialogue, doors unlock, without polling | Module 20 |
| QuestData | A Resource class defining a quest's objectives, descriptions, and rewards | Data-driven quest definitions that live in `.tres` files and can be created in the editor | Module 20 |
| Quest state machine | Manager-inferred lifecycle: NOT_STARTED -> ACTIVE -> COMPLETE -> TURNED_IN | Prevents invalid transitions like turning in a quest that was never completed | Module 20 |
| Objective flags | An array of flag names on QuestData that map 1:1 to objectives | Quests complete automatically when all objective flags are set, no manual checking needed | Module 20 |
| Reactive dialogue | NPC dialogue functions that branch on flag/quest state | Makes the world feel responsive to the player's actions without complex scripting | Module 20 |
| PartyManager | An autoload holding the array of CharacterData for current party members | Centralized roster that battle, UI, save, and equipment systems all reference | Module 21 |
| Equipment slots | `equipped_weapon`, `equipped_armor`, `equipped_accessory` vars on CharacterData | Gear modifies effective stats, creating meaningful progression from shops and loot | Module 21 |
| Effective stats | `get_effective_attack()` = base stat + equipment bonus | Separates permanent character growth from temporary equipment bonuses | Module 21 |
| ShopData | A Resource class listing items available for purchase | Data-driven shops: change inventory by editing a `.tres` file, no code changes | Module 21 |
| `to_save_data()` | A method on each autoload that exports its state as a Dictionary | Clean serialization boundary: each system owns its own save format | Module 22 |
| `from_save_data()` | A method on each autoload that restores state from a Dictionary | Symmetric with `to_save_data()`, making save/load a simple round-trip | Module 22 |
| `user://` path | Godot's platform-specific writable directory for user data | Save files go here because `res://` is read-only in exported builds | Module 22 |
| Save slot | A numbered JSON file (`save_1.json`, `save_2.json`, `save_3.json`) | The classic JRPG pattern: players maintain multiple save states | Module 22 |
| Resource path referencing | Saving `resource_path` strings instead of serializing entire Resources | Keeps save files small and resilient; the `.tres` file is the source of truth | Module 22 |

## Cheat Sheet

### Game Flags System

The GameManager autoload stores boolean flags that any system can set and check. The `flag_changed` signal makes the system reactive rather than poll-based.

```gdscript
# Setting flags
GameManager.set_flag("talked_to_elder")          # Sets to true
GameManager.set_flag("door_locked", false)        # Explicitly set to false
GameManager.clear_flag("temporary_buff")          # Same as set_flag(..., false)

# Checking flags
if GameManager.has_flag("pendant_found"):
    # Player found the pendant
    pass

var is_unlocked: bool = GameManager.get_flag("crystal_cavern_unlocked")

# Reacting to flag changes from anywhere
GameManager.flag_changed.connect(_on_flag_changed)

func _on_flag_changed(flag_name: String, value: bool) -> void:
    if flag_name == "boss_defeated" and value:
        # The boss was just defeated, update the world
        pass

# Bulk operations (used by save/load)
var all_flags: Dictionary = GameManager.get_all_flags()
GameManager.load_flags(saved_flags_dictionary)        # direct reset/helper
GameManager.from_save_data(saved_flags_dictionary)    # Module 22 save/load path

# Stable world-object flags saved through GameManager
var chest_flag := GameManager.make_world_flag("crystal_cavern", "potion_chest", "opened")
GameManager.set_flag(chest_flag)
```

Register GameManager as an autoload at **Project → Project Settings → Globals → Autoload → add `res://autoloads/game_manager.gd` as `GameManager`**. (And remember `GameManager` must sit above `QuestManager` so `QuestManager._ready()` can connect to `GameManager.flag_changed`.)

### Quest Architecture

Quests are data-driven: a QuestData [Resource](https://docs.godotengine.org/en/stable/classes/class_resource.html) defines what a quest is, and QuestManager tracks its lifecycle.

```gdscript
# QuestData Resource (res://resources/quest_data.gd)
extends Resource
class_name QuestData

enum QuestState { NOT_STARTED, ACTIVE, COMPLETE, TURNED_IN }

@export var id: String = ""
@export var title: String = ""
@export_multiline var description: String = ""

@export_group("Objectives")
@export var objectives: Array[String] = []         # Human-readable text
@export var objective_flags: Array[String] = []     # Flag names for completion

@export_group("Rewards")
@export var xp_reward: int = 0
@export var gold_reward: int = 0
@export var reward_items: Array[ItemData] = []   # Add the same item twice for two copies
@export var completion_flag: String = ""  # Flag set on turn-in
```

```gdscript
# Starting a quest
var quest: QuestData = load("res://data/quests/crystal_resonance.tres")
if quest:
    QuestManager.start_quest(quest)

# Checking quest state
if QuestManager.is_quest_active("lost_pendant"):
    pass
if QuestManager.is_quest_complete("lost_pendant"):
    pass
if QuestManager.get_quest_state("lost_pendant") == QuestData.QuestState.TURNED_IN:
    pass

# Turning in a quest (grants rewards automatically)
QuestManager.turn_in_quest_by_id("lost_pendant")

# Listing quests
var active: Array[QuestData] = QuestManager.get_active_quests()
var completed: Array[QuestData] = QuestManager.get_completed_quests()
var turned_in: Array[QuestData] = QuestManager.get_turned_in_quests()

# Quest signals
QuestManager.quest_started.connect(_on_quest_started)
QuestManager.quest_completed.connect(_on_quest_completed)
QuestManager.quest_turned_in.connect(_on_quest_turned_in)
```

Quest completion is automatic: QuestManager listens for `GameManager.flag_changed` and checks whether all `objective_flags` for each active quest are now set. When they are, it moves the quest to the completed list and emits `quest_completed`. Turn-in is a separate guarded transition: `turn_in_quest_by_id()` only grants rewards when the ID is currently in the completed list.

This first quest log stays focused on **active** quests. Completed and turned-in quests are still tracked separately in `QuestManager` for reward handling, save/load, and future UI expansion, but they are not shown in this starter journal.

### Quest Log UI

The quest log is a [CanvasLayer](https://docs.godotengine.org/en/stable/classes/class_canvaslayer.html) (`layer = 20`) wrapping a [PanelContainer](https://docs.godotengine.org/en/stable/classes/class_panelcontainer.html) with a list of quest buttons and a detail label, keeping it pinned to screen space even when `Camera2D` moves.

```
QuestLog (CanvasLayer, layer = 20)
└── Panel (PanelContainer, centered)
    └── MarginContainer
        └── VBoxContainer
            ├── QuestList (VBoxContainer)       # Buttons, one per active quest
            └── DetailLabel (RichTextLabel)      # Quest description + objectives
```

```gdscript
func open_from_pause() -> void:
    _is_open = true
    visible = true
    get_tree().paused = true
    refresh()

# Refreshing the quest list (guarded against rapid re-entry and mid-frame closes)
func refresh() -> void:
    if not is_inside_tree():
        return
    _refresh_token += 1
    var token := _refresh_token

    for child in _quest_list.get_children():
        child.queue_free()
    _detail_label.text = ""
    await get_tree().process_frame
    if token != _refresh_token or not is_inside_tree() or not _is_open:
        return

    var active := QuestManager.get_active_quests()
    if active.is_empty():
        _detail_label.text = "No active quests."
        return

    for quest in active:
        var button := Button.new()
        button.text = quest.title
        button.pressed.connect(_show_detail.bind(quest))
        _quest_list.add_child(button)

# Showing objectives with checkmarks (avoid [x] because bbcode_enabled parses tags; escape with [lb] if needed)
func _show_detail(quest: QuestData) -> void:
    var text := "[b]" + quest.title + "[/b]\n\n"
    text += quest.description + "\n\n[b]Objectives:[/b]\n"
    for i in quest.objectives.size():
        var done: bool = false
        if i < quest.objective_flags.size():
            done = GameManager.has_flag(quest.objective_flags[i])
        var marker: String = "✔" if done else "•"
        text += marker + " " + quest.objectives[i] + "\n"
    _detail_label.text = text
```

### Reactive NPC Dialogue

NPCs check flags and quest state to choose which dialogue lines to show. The pattern is a function that returns different `Array[DialogueLine]` based on the current world state, checking from most-progressed to least-progressed.

```gdscript
func _get_fynn_dialogue() -> Array[DialogueLine]:
    # Check most-progressed state first
    if GameManager.has_flag("pendant_returned"):
        return _make_lines("Fynn", ["Thank you again for finding my pendant!"])
    elif GameManager.has_flag("pendant_found"):
        return _make_lines("Fynn", [
            "You found it! My pendant! Thank you so much!",
            "Please, take this as a reward.",
        ])
    elif GameManager.has_flag("talked_to_fynn"):
        return _make_lines("Fynn", ["Any luck finding my pendant in the Whisperwood?"])
    else:
        # First meeting: set the flag and start the quest
        GameManager.set_flag("talked_to_fynn")
        var quest: QuestData = load("res://data/quests/lost_pendant.tres")
        if quest:
            QuestManager.start_quest(quest)
        return _make_lines("Fynn", [
            "I lost something precious in the Whisperwood...",
            "A pendant, silver with a blue stone.",
            "If you find it, I'd be forever grateful.",
        ])


func _on_fynn_turn_in_dialogue_finished() -> void:
    if QuestManager.turn_in_quest_by_id("lost_pendant"):
        var pendant := load("res://data/items/pendant.tres") as ItemData
        if pendant:
            InventoryManager.remove_item(pendant)

# Helper to create dialogue line arrays
func _make_lines(speaker: String, texts: Array[String]) -> Array[DialogueLine]:
    var lines: Array[DialogueLine] = []
    for text in texts:
        var line := DialogueLine.new()
        line.speaker_name = speaker
        line.text = text
        lines.append(line)
    return lines
```

The key pattern: check flags from **most progressed to least progressed** (post-quest, mid-quest, pre-quest, first meeting). The first branch that matches wins.

### PartyManager

The PartyManager [autoload](https://docs.godotengine.org/en/stable/tutorials/scripting/singletons_autoload.html) manages who is in the party. It starts with the hero and grows through recruitment events.

```gdscript
# Core API
PartyManager.add_member(character)          # CharacterData
PartyManager.remove_member(character)
var members: Array[CharacterData] = PartyManager.get_members()
var lira: CharacterData = PartyManager.get_member_by_id("lira")

# Signals
PartyManager.party_member_joined.connect(_on_member_joined)
PartyManager.party_member_removed.connect(_on_member_removed)
```

Recruitment is triggered by dialogue and gated by flags:

```gdscript
func _on_npc_interacted(npc: NPC) -> void:
    # ... dialogue logic ...
    # After Lira's second conversation:
    if npc.npc_data.id == "lira" and GameManager.has_flag("lira_ready_to_join") \
            and not GameManager.has_flag("lira_joined"):
        _dialogue_box.dialogue_finished.connect(_recruit_lira, CONNECT_ONE_SHOT)

func _recruit_lira() -> void:
    GameManager.set_flag("lira_joined")
    var lira := ResourceLoader.load(
        "res://data/characters/lira.tres", "", ResourceLoader.CACHE_MODE_IGNORE,
    ) as CharacterData
    if lira:
        lira.current_hp = lira.max_hp
        lira.current_mp = lira.max_mp
        lira.current_xp = 0
        PartyManager.add_member(lira)
```

Lira takes two resources, the same split you did for Aiden and Elder Maren back in Module 10. One is `res://data/characters/lira.tres`, a CharacterData with her battle stats, and that's the file `_recruit_lira()` loads. The other is `res://data/npcs/lira.tres`, an NPCData (id `lira`) you attach to a `npc.tscn` instance standing in Willowbrook. That's the one the check `npc.npc_data.id == "lira"` actually reads. Skip the overworld NPCData and the gate never fires, so Lira never joins you. Module 21 builds both.

Building party battler data for combat:

```gdscript
var party_battlers: Array[BattlerData] = []
for char_data in PartyManager.get_members():
    var battler := BattlerData.new()
    battler.character_data = char_data
    battler.is_player_controlled = true
    party_battlers.append(battler)
SceneManager.start_battle({party = party_battlers, enemies = enemy_battlers})
```

### Equipment System

Equipment is stored directly on the CharacterData [Resource](https://docs.godotengine.org/en/stable/classes/class_resource.html) and modifies effective stats.

```gdscript
# Equipment slots on CharacterData
var equipped_weapon: ItemData = null
var equipped_armor: ItemData = null
var equipped_accessory: ItemData = null

# Effective stat calculation
func get_effective_attack() -> int:
    var bonus: int = equipped_weapon.attack_bonus if equipped_weapon else 0
    bonus += equipped_accessory.attack_bonus if equipped_accessory else 0
    return attack + bonus

func get_effective_defense() -> int:
    var bonus: int = equipped_armor.defense_bonus if equipped_armor else 0
    bonus += equipped_accessory.defense_bonus if equipped_accessory else 0
    return defense + bonus

func get_effective_speed() -> int:
    var bonus: int = 0
    if equipped_accessory:
        bonus += equipped_accessory.speed_bonus
    return speed + bonus
```

The equip/unequip flow always returns the previous item so you can put it back in inventory:

```gdscript
# Equip returns the item that was in that slot (or null)
func equip(item: ItemData) -> ItemData:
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

# Full equip flow: remove new item first, equip, then return old item to inventory
func _equip_item_on_character(character: CharacterData, item: ItemData) -> void:
    if not InventoryManager.remove_item(item):
        return
    var previous: ItemData = character.equip(item)
    if previous:
        InventoryManager.add_item(previous)
```

Battle integration uses effective stats:

```gdscript
func initialize_from_character() -> void:
    if not character_data:
        return
    current_hp = character_data.current_hp if character_data.current_hp > 0 else character_data.max_hp
    current_mp = character_data.current_mp if character_data.current_mp > 0 else character_data.max_mp
    current_attack = character_data.get_effective_attack()
    current_defense = character_data.get_effective_defense()
    current_speed = character_data.get_effective_speed()
```

The EquipmentPanel is scene-local UI wrapped in a `CanvasLayer` (`layer = 20`) with member switching (`<` / `>`) and an Unequip All action. It is opened through the global PauseMenu in Module 25: each gameplay scene adds its EquipmentPanel instance to the `equipment_panels` group, and the panel exposes `open_from_pause()` so PauseMenu can call the public API instead of toggling visibility directly.

### Shop System

Shops use a ShopData [Resource](https://docs.godotengine.org/en/stable/classes/class_resource.html) and a [CanvasLayer](https://docs.godotengine.org/en/stable/classes/class_canvaslayer.html)-based UI.

```gdscript
# ShopData Resource (res://resources/shop_data.gd)
extends Resource
class_name ShopData

@export var shop_name: String = ""
@export var items_for_sale: Array[ItemData] = []
```

Create `.tres` files in `res://data/shops/` via the editor: right-click, New Resource, select ShopData, and drag item resources into the `items_for_sale` array.

```gdscript
# Opening the shop from an NPC interaction
func _on_npc_interacted(npc: NPC) -> void:
    if npc.npc_data.id == "shopkeeper":
        var shop_data: ShopData = load("res://data/shops/willowbrook_shop.tres")
        if shop_data:
            _open_shop(shop_data)
            return
    # ... normal dialogue ...
```

```gdscript
# Shop UI core logic
func open_shop(shop_data: ShopData) -> void:
    _shop_data = shop_data
    _mode = "buy"
    visible = true
    get_tree().paused = true       # Pause the game behind the shop
    _refresh()

func close_shop() -> void:
    visible = false
    get_tree().paused = false
    shop_closed.emit()

func _buy_item(item: ItemData) -> void:
    if InventoryManager.spend_gold(item.buy_price):
        InventoryManager.add_item(item)
        _refresh()                  # Update gold display and button states

func _sell_item(item: ItemData) -> void:
    if InventoryManager.remove_item(item):
        InventoryManager.add_gold(item.sell_price)
        _refresh()
```

The shop UI sets `process_mode = Node.PROCESS_MODE_ALWAYS` so it can receive input while the game is paused. Buttons are disabled when the player cannot afford an item. Selling uses the same transaction shape in reverse: remove one inventory item, then add `sell_price` gold.

```gdscript
func _open_shop(shop_data: ShopData) -> void:
    _shop_ui.open_shop(shop_data)
    if not _shop_ui.shop_closed.is_connected(_on_shop_closed):
        _shop_ui.shop_closed.connect(_on_shop_closed, CONNECT_ONE_SHOT)


func _on_shop_closed() -> void:
    var player := get_tree().get_first_node_in_group("player")
    if player and player.has_method("end_interaction"):
        player.end_interaction()
```

Closing a shop is the end of the NPC interaction. Without this signal cleanup, the player can remain stuck in the interaction state after the modal closes.

The innkeeper is a simpler variant that uses dialogue choices instead of a full shop UI. Because `DialogueBox._on_choice_pressed()` emits `dialogue_finished` *before* `choice_made`, any follow-up `await dialogue_finished` must sit strictly inside `if choice == 0:` so declining never deadlocks:

```gdscript
func _handle_inn(npc: NPC) -> void:
    var speaker: String = npc.npc_data.display_name if npc.npc_data else "Innkeeper"
    var lines := _make_lines(speaker, ["Rest for the night? That'll be 10 gold."])
    lines[0].choices = ["Yes (10g)", "No thanks"]
    _dialogue_box.start_dialogue(lines)
    var choice: int = await _dialogue_box.choice_made

    if choice == 0:
        var player := get_tree().get_first_node_in_group("player")
        if player and player.has_method("start_interaction"):
            player.start_interaction()
        if InventoryManager.spend_gold(10):
            for member in PartyManager.get_members():
                member.current_hp = member.max_hp
                member.current_mp = member.max_mp
            _dialogue_box.start_dialogue(_make_lines(speaker, ["Rest well, traveler."]))
        else:
            _dialogue_box.start_dialogue(_make_lines(speaker, ["Seems you're a bit short."]))
        await _dialogue_box.dialogue_finished
```

### Save System Architecture

SaveManager gathers state from every autoload, serializes it as JSON, and writes it to disk. Loading reverses the process.

**What gets saved:**

| Autoload | Saved Data |
|----------|-----------|
| GameManager | All flags (Dictionary of String -> bool), including world-object flags such as opened chests and defeated one-shot bosses |
| InventoryManager | Items array (id, resource path, count) + gold |
| QuestManager | Active/completed/turned-in quest resource paths |
| PartyManager | Member paths, levels, XP, all stats, equipment paths |
| SceneManager | Current scene file path |
| (Player node) | Global position (x, y) |

**Save file structure (`user://saves/save_1.json`):**

```json
{
    "version": 1,
    "timestamp": "2025-03-15T14:30:00",
    "scene_path": "res://scenes/willowbrook/willowbrook.tscn",
    "player_position": {"x": 128.0, "y": 256.0},
    "game_flags": {
        "talked_to_elder": true,
        "pendant_found": true,
        "world.crystal_cavern.potion_chest.opened": true
    },
    "inventory": {"gold": 150, "items": [{"item_id": "potion", "item_path": "res://data/items/potion.tres", "count": 3}]},
    "party": {"members": [{"id": "aiden", "path": "res://data/characters/aiden.tres", "level": 5}]},
    "quests": {"active": ["res://data/quests/crystal_resonance.tres"], "completed": [], "turned_in": []}
}
```

**The save & load recipe (`SaveManager`):**

```gdscript
# Save flow: gather autoload dicts -> atomic write (.tmp + rename)
func save_game(slot: int) -> bool:
    if DirAccess.make_dir_recursive_absolute(SAVE_DIR) != OK:
        return false

    var tree := get_tree()
    var player := tree.get_first_node_in_group("player") if tree else null
    var save_data: Dictionary = {
        version = 1,
        timestamp = Time.get_datetime_string_from_system(),
        scene_path = tree.current_scene.scene_file_path if tree and tree.current_scene else "",
        player_position = {x = player.global_position.x, y = player.global_position.y} if player else {x = 0.0, y = 0.0},
        game_flags = GameManager.to_save_data(),
        inventory = InventoryManager.to_save_data(),
        party = PartyManager.to_save_data(),
        quests = QuestManager.to_save_data(),
    }

    var path := SAVE_DIR + "save_" + str(slot) + ".json"
    var tmp_path := path + ".tmp"
    var file := FileAccess.open(tmp_path, FileAccess.WRITE)
    if not file:
        return false
    file.store_string(JSON.stringify(save_data, "\t"))
    file.close()
    return DirAccess.rename_absolute(tmp_path, path) == OK

# Load flow: parse & validate Dictionary -> restore managers -> swap scene -> await scene_changed -> place player
func load_game(slot: int) -> bool:
    var path := SAVE_DIR + "save_" + str(slot) + ".json"
    if not FileAccess.file_exists(path):
        return false

    var file := FileAccess.open(path, FileAccess.READ)
    if not file:
        return false
    var text := file.get_as_text()
    file.close()

    var json := JSON.new()
    if json.parse(text) != OK or not (json.data is Dictionary):
        return false

    var save_data: Dictionary = json.data
    GameManager.from_save_data(save_data.get("game_flags", {}))
    InventoryManager.from_save_data(save_data.get("inventory", {}))
    PartyManager.from_save_data(save_data.get("party", {}))
    QuestManager.from_save_data(save_data.get("quests", {}))

    var scene_path: String = save_data.get("scene_path", "")
    if not scene_path.is_empty():
        var tree := get_tree()
        tree.paused = false
        tree.change_scene_to_file(scene_path)
        await tree.scene_changed
        var pos_data: Dictionary = save_data.get("player_position", {})
        var player := tree.get_first_node_in_group("player")
        if player:
            player.global_position = Vector2(pos_data.get("x", 0.0), pos_data.get("y", 0.0))
    return true
```

### The Saveable Pattern

Each autoload implements a symmetric pair of methods: `to_save_data()` exports state as a plain Dictionary, and `from_save_data()` restores it.

- **GameManager:** `_flags.duplicate()` in and out (silently, without emitting `flag_changed` mid-load).
- **InventoryManager:** Stores `{item_id, item_path, count}` + `gold`; uses `.get("item_path", "")` safely on load and emits `inventory_changed` + `gold_changed`.
- **QuestManager:** Maps `_active_quests`, `_completed_quests`, and `_turned_in_quests` to `resource_path` arrays and reloads them.
- **PartyManager:** Saves stats + equipment paths and reloads fresh `CharacterData` instances using `ResourceLoader.CACHE_MODE_IGNORE` (with a `"res://data/characters/%s.tres" % member.id` fallback when saving so detached instances never emit an empty `resource_path`):

```gdscript
# PartyManager.from_save_data() core pattern
var char_path: String = entry.get("path", "")
if not char_path.is_empty():
    var character := ResourceLoader.load(
        char_path, "", ResourceLoader.CACHE_MODE_IGNORE,
    ) as CharacterData
    if character:
        character.level = int(entry.get("level", 1))
        # ... restore current_xp, stats, current_hp/mp, and equipment paths ...
        members.append(character)
```

Since JSON parses numbers via `String.to_float()`, always cast integer fields back with `int(...)` at the load boundary.

### Save Slots

Three save slots stored at `user://saves/save_1.json` through `save_3.json`. `SaveSlotDialog` extends `CanvasLayer` (`layer = 30`, `process_mode = ALWAYS`) with a `load_mode` export that disables empty slots on Continue/Retry, `ui_cancel` (`Escape`) emitting slot `0`, and `grab_focus.call_deferred()` on the first active button:

```gdscript
# In SaveCrystal (res://entities/interactable/save_crystal.gd)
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
    if slot != 0:
        for member in PartyManager.get_members():
            member.current_hp = member.max_hp
            member.current_mp = member.max_mp
        SaveManager.save_game(slot)
```

## Common Mistakes and Fixes

| Mistake | Symptom | Fix |
|---------|---------|-----|
| Forgetting to register an autoload in Project Settings | `Identifier "GameManager" not declared in the current scope` error | Open **Project → Project Settings → Globals → Autoload** and add the script path with the correct name |
| Putting `QuestLog`, `EquipmentPanel`, or `SaveSlotDialog` under `Node2D` without `CanvasLayer` | UI spawns at world `(0, 0)` and disappears off-screen when `Camera2D` moves | Use a `CanvasLayer` root (`layer = 20` or `30`) so UI stays pinned to screen space |
| Using cached `load()` instead of `ResourceLoader.CACHE_MODE_IGNORE` for party members | Loading a save or starting a New Game keeps mutated stats from the previous run | Reload `CharacterData` with `CACHE_MODE_IGNORE`, and keep an `id`-based path fallback on `to_save_data()` |
| Checking flags in the wrong order in reactive dialogue | NPC always says the first-meeting line, or skips to the end | Check from most-progressed state to least-progressed: `pendant_returned` before `pendant_found` before `talked_to_fynn` before the `else` |
| Not setting `process_mode = PROCESS_MODE_ALWAYS` on shop/quest/equipment/save UI | Menu opens but buttons or Escape do not respond while `get_tree().paused = true` | Set `process_mode = Node.PROCESS_MODE_ALWAYS` in `_ready()` on modal UI roots |
| Equipping an item without removing it from inventory first | Item duplicated: it appears both equipped and in the inventory | First require `InventoryManager.remove_item(item)` to return true, then equip, then return the previous item to inventory |
| Saving Resource objects directly to JSON instead of their paths | JSON contains nested object data that cannot be parsed back into typed Resources | Save `resource_path` strings. On load, call `load(path) as ResourceType` to get the actual Resource |
| Modifying `_active_quests` array while iterating over it | Quest completion skips entries or throws errors | Collect newly completed quests into a separate array first, then process them after the iteration (as QuestManager does with `newly_completed`) |
| Missing `await tree.scene_changed` after `change_scene_to_file()` | Player position restoration fails because the new scene has not loaded yet | `change_scene_to_file()` is deferred. `await tree.scene_changed` waits for the new scene to be fully loaded before restoring position |
| Not emitting signals after `from_save_data()` in InventoryManager | UI displays stale data after loading a save | Call `inventory_changed.emit()` and `gold_changed.emit(gold)` at the end of `from_save_data()` so listeners update |

## Official Godot Documentation

### Core Classes

- [Node](https://docs.godotengine.org/en/stable/classes/class_node.html): base class for all autoloads (GameManager, QuestManager, PartyManager, SaveManager)
- [Resource](https://docs.godotengine.org/en/stable/classes/class_resource.html): base class for QuestData, ShopData, CharacterData, ItemData
- [ResourceLoader](https://docs.godotengine.org/en/stable/classes/class_resourceloader.html): `load()`, `CACHE_MODE_IGNORE`, `CACHE_MODE_IGNORE_DEEP`
- [SceneTree](https://docs.godotengine.org/en/stable/classes/class_scenetree.html): `change_scene_to_file()`, `paused`, `get_first_node_in_group()`, `scene_changed` signal

### File I/O and Serialization

- [FileAccess](https://docs.godotengine.org/en/stable/classes/class_fileaccess.html): `open()`, `store_string()`, `get_as_text()`, `file_exists()`, `close()`
- [DirAccess](https://docs.godotengine.org/en/stable/classes/class_diraccess.html): `make_dir_recursive_absolute()`, `rename_absolute()` for atomic save writes
- [JSON](https://docs.godotengine.org/en/stable/classes/class_json.html): `stringify()`, `parse()`, `get_error_message()`
- [Time](https://docs.godotengine.org/en/stable/classes/class_time.html): `get_datetime_string_from_system()` for save timestamps

### UI Classes

- [PanelContainer](https://docs.godotengine.org/en/stable/classes/class_panelcontainer.html): panel frame for quest log, equipment panel, save slot dialog
- [VBoxContainer](https://docs.godotengine.org/en/stable/classes/class_vboxcontainer.html): vertical layout for item lists, quest lists, slot buttons
- [MarginContainer](https://docs.godotengine.org/en/stable/classes/class_margincontainer.html): interior padding for panels
- [Button](https://docs.godotengine.org/en/stable/classes/class_button.html): quest selection, shop items, equipment slots, save slots
- [Label](https://docs.godotengine.org/en/stable/classes/class_label.html): gold display, character names, slot labels
- [RichTextLabel](https://docs.godotengine.org/en/stable/classes/class_richtextlabel.html): quest detail view with BBCode formatting (`[b]`, `[/b]`, `[lb]`)
- [CanvasLayer](https://docs.godotengine.org/en/stable/classes/class_canvaslayer.html): screen-space layers for shop, quest log, equipment, and save dialogs
- [Control](https://docs.godotengine.org/en/stable/classes/class_control.html): base class for all UI nodes, `grab_focus()`, `visible`

### Signals and Input

- [Signal](https://docs.godotengine.org/en/stable/classes/class_signal.html): `connect()`, `emit()`, `CONNECT_ONE_SHOT`
- [InputEvent](https://docs.godotengine.org/en/stable/classes/class_inputevent.html): `is_action_pressed()` for shop and dialog cancel handling

### Key Tutorials

- [Saving Games](https://docs.godotengine.org/en/stable/tutorials/io/saving_games.html): the official guide to save system approaches
- [Data Paths](https://docs.godotengine.org/en/stable/tutorials/io/data_paths.html): explains `user://` and `res://` paths
- [Singletons (Autoload)](https://docs.godotengine.org/en/stable/tutorials/scripting/singletons_autoload.html): the autoload pattern used by all managers
- [Resources](https://docs.godotengine.org/en/stable/tutorials/scripting/resources.html): custom Resource classes, `@export`, `.tres` files
- [GUI Containers](https://docs.godotengine.org/en/stable/tutorials/ui/gui_containers.html): layout for shop, equipment, and quest UIs

### GDScript

- [GDScript Basics](https://docs.godotengine.org/en/stable/tutorials/scripting/gdscript/gdscript_basics.html): `match`, `Dictionary`, `Array`, typed arrays, lambdas
- [GDScript Exports](https://docs.godotengine.org/en/stable/tutorials/scripting/gdscript/gdscript_exports.html): `@export`, `@export_group`, `@export_multiline`
- [Awaiting Signals](https://docs.godotengine.org/en/stable/tutorials/scripting/gdscript/gdscript_basics.html#awaiting-signals-or-coroutines): `await` used in shop cancel, slot selection, scene loading

## Check Your Understanding

1. **Why does `GameManager.from_save_data()` write `_flags` silently without emitting `flag_changed`, while `InventoryManager.from_save_data()` emits `inventory_changed` and `gold_changed`?**
   *Answer:* Emitting `flag_changed` during deserialization would trigger `QuestManager._on_flag_changed()` before `QuestManager` restores its own quest lists; `QuestManager` loads its exact arrays directly and newly loaded scenes read flags in `_ready()`. UI listeners for inventory, by contrast, need immediate redraw signals.
2. **Why does `PartyManager` reload `CharacterData` with `ResourceLoader.CACHE_MODE_IGNORE` AND keep an `id`-based path fallback in `to_save_data()`?**
   *Answer:* `CACHE_MODE_IGNORE` reads a fresh runtime copy from `.tres` without pulling from (or overwriting) Godot's global cache, preventing stale run state from leaking across loads or New Game. Because detached instances may have an empty `resource_path` on subsequent saves, the `id` fallback keeps round-trip saving intact.
3. **Why did `QuestLog`, `EquipmentPanel`, and `SaveSlotDialog` need `CanvasLayer` roots even though `PanelContainer` is already a `Control`?**
   *Answer:* A `Control` parented under a `Node2D` map renders in world coordinates and scrolls off-screen with `Camera2D`. A `CanvasLayer` creates an independent screen-space layer immune to camera transforms.

## Try Extending It

Add an **Accessory item** (`res://data/items/swift_ring.tres`, `equip_slot = ACCESSORY`, `speed_bonus = 4`, `buy_price = 120`, `sell_price = 50`) and add it to `willowbrook_shop.tres`. Verify that equipping it on Lira in `EquipmentPanel` updates `get_effective_speed()`, changes turn order in Crystal Cavern battles, and survives a save/load round-trip at the Save Crystal.

## What's Next

All the core systems are built and game state persists across sessions. In **Part VI: Finishing the Game**, we add music and sound effects, build the title screen with New Game and Continue flows, and tie everything together into a playable vertical slice.
