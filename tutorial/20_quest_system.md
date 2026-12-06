# Module 20: The Quest System and Game Flags

## What We Have So Far

Combat with rewards and leveling, a dungeon, NPCs with dialogue. The game has systems, but nothing connecting the player's actions into a progression.

## What We're Building This Module

Two things: a **game flags** system for tracking boolean world state, and a **quest system** built on top of it. Together, they make the world react to what the player does: NPCs say different things, doors open, new areas unlock.

## Game Flags: The Boolean Backbone

Think about what happens in Final Fantasy VI when you first meet Shadow in the bar at South Figaro. The game remembers whether you talked to him, whether you recruited him, and whether he ran away in your last battle. Dozens of tiny yes-or-no questions like these are tracked behind the scenes. Without them, every NPC would repeat the same line forever and the world would feel frozen. Game flags are how a JRPG makes the world remember what you did.

Game flags are the simplest and most universal state tracking in JRPGs. A flag is a boolean: something either has or hasn't happened.

```
"lira_intro_seen" = true
"crystal_cavern_unlocked" = false
"boss_defeated" = false
"pendant_found" = false
```

Create `res://autoloads/game_manager.gd`:

```gdscript
extends Node
## Tracks global game state via boolean flags. Autoload as GameManager.

signal flag_changed(flag_name: String, value: bool)

var _flags: Dictionary = {}


func set_flag(flag_name: String, value: bool = true) -> void:
    var old_value: bool = _flags.get(flag_name, false)
    _flags[flag_name] = value
    if old_value != value:
        flag_changed.emit(flag_name, value)


func get_flag(flag_name: String) -> bool:
    return _flags.get(flag_name, false)


func has_flag(flag_name: String) -> bool:
    return _flags.get(flag_name, false)


func clear_flag(flag_name: String) -> void:
    set_flag(flag_name, false)


func make_world_flag(scene_key: String, object_id: String, state: String) -> String:
    return "world.%s.%s.%s" % [scene_key, object_id, state]


func get_all_flags() -> Dictionary:
    return _flags.duplicate()


func load_flags(data: Dictionary) -> void:
    _flags = data.duplicate()
```

Register as autoload `GameManager` (**Project → Project Settings → Globals → Autoload**).

Let's unpack a few deliberate details in this 40-line store:

- **Idempotent emit guard:** `set_flag()` compares `old_value != value` before emitting `flag_changed`. Setting an already-true flag to `true` won't spam listeners with redundant events.
- **`get_flag()` vs. `has_flag()`:** Both return `_flags.get(flag_name, false)` (treating an unset key as `false`). Having both lets call sites read naturally: `if GameManager.has_flag("pendant_found"):` for boolean conditions, or `GameManager.get_flag("door_unlocked")` when you want a getter/setter pair.
- **Namespaced world keys:** `make_world_flag()` builds keys like `world.whisperwood.pendant_chest.opened`. You won't call it yet, but Module 22's save system uses these keys to remember which chests and one-shot world objects the player has already opened.

> **Spiral:** Just like `SceneManager` (Module 7) and `InventoryManager` (Module 12), `GameManager` is an app-scoped singleton mounted under `/root` that communicates outward through signals instead of polling.

Flags are used everywhere:
- NPCs check flags to choose dialogue
- Doors check flags to decide if they're locked
- Quest objectives check flags to track completion
- The save system saves and loads flags

## QuestData Resource

Dragon Quest has hundreds of quests, and each one tracks the same things: a description, a list of objectives, and a reward. If each quest were a unique script with custom logic, the codebase would be unmanageable. Defining quests as data (a Resource with fields for title, objectives, and rewards) means adding a new quest is filling out a form, not writing new code.

Save as `res://resources/quest_data.gd`:

```gdscript
extends Resource
class_name QuestData
## Defines a quest with objectives, rewards, and state.

enum QuestState { NOT_STARTED, ACTIVE, COMPLETE, TURNED_IN }

@export var id: String = ""
@export var title: String = ""
@export_multiline var description: String = ""

@export_group("Objectives")
@export var objectives: Array[String] = []         # Human-readable descriptions
@export var objective_flags: Array[String] = []     # Flag names that mark completion

@export_group("Rewards")
@export var xp_reward: int = 0
@export var gold_reward: int = 0
@export var reward_items: Array[ItemData] = []
@export var completion_flag: String = ""  # Flag set when quest is turned in
```

Notice what is *not* on `QuestData`: there is no `var current_state: QuestState` field. Keeping lifecycle state out of the `.tres` resource means `QuestData` stays an immutable configuration asset, while `QuestManager` owns which quests are active, completed, or turned in.

> **Spiral:** Remember from Module 9 that Resources loaded with `load()` are shared by reference. Unlike `CharacterData` (which carries mutable runtime stats like `current_hp`), keeping `QuestData` read-only makes it safe to share across UI, dialogue, and save/load without accidental mutations.

## QuestManager Autoload

Save as `res://autoloads/quest_manager.gd` and register as autoload `QuestManager` (**Project → Project Settings → Globals → Autoload** → add the script path, name it `QuestManager`).

Order matters here. Godot runs autoload `_ready()` callbacks top to bottom in the Autoload list, and `QuestManager._ready()` immediately connects to `GameManager.flag_changed`. Put `GameManager` above `QuestManager` in the list so `GameManager` is guaranteed to exist before `QuestManager._ready()` runs. (In Module 21, `QuestManager` will also call `PartyManager`, but only inside `turn_in_quest_by_id()` at call time rather than in `_ready()`, keeping the startup dependency graph acyclic.)

```gdscript
extends Node
## Tracks active quests and checks objectives. Autoload as QuestManager.

signal quest_started(quest: QuestData)
signal quest_completed(quest: QuestData)
signal quest_turned_in(quest: QuestData)

var _active_quests: Array[QuestData] = []
var _completed_quests: Array[QuestData] = []
var _turned_in_quests: Array[QuestData] = []


func _ready() -> void:
    GameManager.flag_changed.connect(_on_flag_changed)


func start_quest(quest: QuestData) -> void:
    if _is_quest_active(quest.id) or is_quest_complete(quest.id) or _is_quest_done(quest.id):
        return
    _active_quests.append(quest)
    quest_started.emit(quest)


func is_quest_active(quest_id: String) -> bool:
    return _is_quest_active(quest_id)


func is_quest_complete(quest_id: String) -> bool:
    for q in _completed_quests:
        if q.id == quest_id:
            return true
    return false


func get_quest_state(quest_id: String) -> QuestData.QuestState:
    if _is_quest_done(quest_id):
        return QuestData.QuestState.TURNED_IN
    if is_quest_complete(quest_id):
        return QuestData.QuestState.COMPLETE
    if is_quest_active(quest_id):
        return QuestData.QuestState.ACTIVE
    return QuestData.QuestState.NOT_STARTED


func turn_in_quest(quest: QuestData) -> bool:
    if not quest:
        return false
    return turn_in_quest_by_id(quest.id)


func turn_in_quest_by_id(quest_id: String) -> bool:
    var quest: QuestData = null
    for candidate in _completed_quests:
        if candidate.id == quest_id:
            quest = candidate
            break

    if not quest:
        return false

    _completed_quests.erase(quest)
    _turned_in_quests.append(quest)

    # Grant rewards
    if quest.gold_reward > 0:
        InventoryManager.add_gold(quest.gold_reward)
    for item in quest.reward_items:
        InventoryManager.add_item(item)
    if not quest.completion_flag.is_empty():
        GameManager.set_flag(quest.completion_flag)

    quest_turned_in.emit(quest)
    return true


func get_active_quests() -> Array[QuestData]:
    return _active_quests.duplicate()


func get_completed_quests() -> Array[QuestData]:
    return _completed_quests.duplicate()


func get_turned_in_quests() -> Array[QuestData]:
    return _turned_in_quests.duplicate()


func _on_flag_changed(_flag_name: String, _value: bool) -> void:
    # Check if any active quest's objectives are now all met
    # Collect completed quests first; don't modify the array during iteration
    var newly_completed: Array[QuestData] = []
    for quest in _active_quests:
        if _all_objectives_met(quest):
            newly_completed.append(quest)
    for quest in newly_completed:
        _active_quests.erase(quest)
        _completed_quests.append(quest)
        quest_completed.emit(quest)


func _all_objectives_met(quest: QuestData) -> bool:
    for flag in quest.objective_flags:
        if not GameManager.has_flag(flag):
            return false
    return true


func _is_quest_active(quest_id: String) -> bool:
    return _active_quests.any(func(q: QuestData) -> bool: return q.id == quest_id)


func _is_quest_done(quest_id: String) -> bool:
    return _turned_in_quests.any(func(q: QuestData) -> bool: return q.id == quest_id)
```

Notice a few Godot and GDScript patterns working together here:

- **Two-pass completion in `_on_flag_changed()`:** Modifying `_active_quests` while iterating over it would skip entries or corrupt iteration. Collecting matches into `newly_completed` first and moving them in a second loop keeps the transition safe.
- **Inline lambdas with `.any()`:** `_active_quests.any(func(q: QuestData) -> bool: return q.id == quest_id)` checks whether any element satisfies a predicate without a manual loop.
- **Separate completion vs. turn-in:** Completing all objectives moves a quest to `_completed_quests` and emits `quest_completed`, while `turn_in_quest_by_id()` is a separate guarded step that grants rewards only from `_completed_quests` before moving the quest to `_turned_in_quests`.
- **Staged quest XP:** `turn_in_quest_by_id()` does **not** award `quest.xp_reward` yet. Module 20 comes before `PartyManager` exists, so this version stays self-contained and safe to run right now. In Module 21, once the party roster exists, we'll revisit this function and route quest XP through the same leveling helper battles already use.

```mermaid
stateDiagram-v2
    [*] --> NOT_STARTED

    NOT_STARTED --> ACTIVE : start_quest()
    ACTIVE --> COMPLETE : all objective_flags set
    COMPLETE --> TURNED_IN : turn_in_quest()
    TURNED_IN --> [*]
```

## Crystal Saga Quests

### Creating Quest `.tres` Files

Create the `res://data/quests/` folder (right-click `res://data/` → New Folder → `quests`).

**Main Quest: "The Crystal Resonance"**

1. Right-click `res://data/quests/` → New Resource → select **QuestData**
2. Save as `crystal_resonance.tres`
3. In the Inspector, set these fields:
   - `id`: "crystal_resonance"
   - `title`: "The Crystal Resonance"
   - `description`: "Investigate the crystal disturbances in the cave."
   - **Objectives:** Click the array, add 4 entries:
     - "Talk to Elder Maren in Willowbrook"
     - "Explore Whisperwood"
     - "Find the Crystal Cavern"
     - "Defeat the Crystal Guardian"
   - **Objective Flags:** Click the array, add 4 matching entries:
     - "talked_to_elder"
     - "reached_whisperwood"
     - "entered_crystal_cavern"
     - "boss_defeated"
   - `xp_reward`: 200
   - `gold_reward`: 100

**Side Quest: "The Lost Pendant"**

1. Right-click `res://data/quests/` → New Resource → **QuestData**
2. Save as `lost_pendant.tres`
3. Set fields:
   - `id`: "lost_pendant"
   - `title`: "The Lost Pendant"
   - `description`: "Find Fynn's pendant in the Whisperwood."
   - **Objectives:** "Talk to Wandering Fynn", "Find the pendant in Whisperwood"
   - **Objective Flags:** "talked_to_fynn", "pendant_found"
   - `completion_flag`: "pendant_returned"
   - `xp_reward`: 50
   - `gold_reward`: 30
   - **Reward Items:** Click **Add Element** twice and drag `ether.tres` into both slots. In this tutorial, `reward_items` is a plain `Array[ItemData]`, so duplicate entries represent multiple copies.

Keep these quest-facing IDs aligned with the Module 9 registry: Elder Maren is `elder_maren`, Wandering Fynn is `fynn`, the final boss is `crystal_guardian`, and the pendant chest is `pendant_chest`.

## Setting Quest Flags from Gameplay

The quest objectives rely on flags being set when things happen. Here's where to add flag-setting calls:

**In `res://scenes/willowbrook/willowbrook.gd`** (the elder NPC interaction; `_make_lines()` is added in the Reactive Dialogue section below):
```gdscript
# Elder Maren was created in Module 10 with npc_data.id = "elder_maren".
# Talking to her starts the main quest and sets its first objective flag.
func _get_elder_dialogue() -> Array[DialogueLine]:
    if not QuestManager.is_quest_active("crystal_resonance") and not QuestManager.is_quest_complete("crystal_resonance"):
        var quest: QuestData = load("res://data/quests/crystal_resonance.tres")
        if quest:
            QuestManager.start_quest(quest)
    GameManager.set_flag("talked_to_elder")
    return _make_lines("Elder Maren", [
        "The crystals have grown restless.",
        "Their song points beyond Whisperwood, to the old cavern.",
        "Please, find the source before the resonance breaks.",
    ])
```

**In `res://scenes/whisperwood/whisperwood.gd`** (scene entry):

Module 7 built `whisperwood.tscn` without a scene script. Create `res://scenes/whisperwood/whisperwood.gd`, attach it to the `Whisperwood` root node, and mark the area visited in `_ready()` (we'll wire the pendant chest into this same script in the next section):

```gdscript
extends Node2D
## Whisperwood Forest overworld area.


func _ready() -> void:
    GameManager.set_flag("reached_whisperwood")
```

**In `res://scenes/crystal_cavern/crystal_cavern.gd`** (scene entry, adding to your Module 17 script):
```gdscript
func _ready() -> void:
    GameManager.set_flag("entered_crystal_cavern")
    # ... existing encounter system connection ...
```

The `boss_defeated` flag is set in Module 25's ending trigger. The `talked_to_fynn` flag is set in the reactive dialogue below.

If you skipped Elder Maren in Module 10, create the NPC now: instance `npc.tscn` into Willowbrook's `YSortGroup`, name it `ElderMaren`, assign `res://data/npcs/elder_maren.tres`, and verify that resource has `id = "elder_maren"`.

### The Pendant Pickup

The side quest needs a pendant object in Whisperwood. Use the treasure chest pattern from Module 16 to create a pickup:

1. Create `res://data/items/pendant.tres` (ItemData, `id`: "pendant", type: KEY_ITEM, display_name: "Silver Pendant")
2. Place a treasure chest instance in the Whisperwood scene near a memorable landmark:

```
Whisperwood
└── YSortGroup
    └── PendantChest (TreasureChest)
```

3. Set `PendantChest.chest_id = "pendant_chest"` and set its `item` export to `pendant.tres` in the Inspector. (Module 22 adds a `scene_key` export and `GameManager` persistence so opened chests stay open across scene reloads; until then, avoid looting the chest twice in one run.)
4. Update `res://scenes/whisperwood/whisperwood.gd` to connect the chest's `opened` signal:

```gdscript
extends Node2D
## Whisperwood Forest overworld area.

@onready var _pendant_chest: StaticBody2D = $YSortGroup/PendantChest


func _ready() -> void:
    GameManager.set_flag("reached_whisperwood")
    _pendant_chest.opened.connect(_on_pendant_chest_opened)


func _on_pendant_chest_opened() -> void:
    GameManager.set_flag("pendant_found")
```

For Fynn's turn-in, run the reward logic after the "You found it!" dialogue finishes. Finding the pendant completes the objective; returning it is the turn-in action:
```gdscript
func _on_fynn_turn_in_dialogue_finished() -> void:
    if QuestManager.turn_in_quest_by_id("lost_pendant"):
        var pendant := load("res://data/items/pendant.tres") as ItemData
        if pendant:
            InventoryManager.remove_item(pendant)
```

## Reactive Dialogue

In Chrono Trigger, every NPC in every town updates their dialogue after each major story event. After you rescue Queen Leene, the castle guards stop asking for help and start thanking you. This is what makes the world feel alive; characters acknowledge what you have done. Without reactive dialogue, NPCs are just repeating billboards, and the player never feels like their actions matter.

NPCs should say different things based on quest state and flags. Update NPC dialogue to check flags.

```mermaid
graph TD
    Talk["Player talks to Fynn"]
    Returned{"pendant_returned?"}
    Found{"pendant_found?"}
    Met{"talked_to_fynn?"}
    Thanks["Thanks again dialogue"]
    TurnIn["Turn-in dialogue\nconnect dialogue_finished once"]
    Waiting["Any luck finding it?"]
    First["First meeting dialogue\nset talked_to_fynn\nstart lost_pendant quest"]

    Talk --> Returned
    Returned -->|yes| Thanks
    Returned -->|no| Found
    Found -->|yes| TurnIn
    Found -->|no| Met
    Met -->|yes| Waiting
    Met -->|no| First

    style TurnIn fill:#2ecc71,color:#fff
    style First fill:#3498db,color:#fff
```

Now update `res://scenes/willowbrook/willowbrook.gd`. In Module 11, `_on_npc_interacted()` guarded dialogue behind `if npc.npc_data and not npc.npc_data.dialogue.is_empty():`. Replace that entire check with a call to `_get_dialogue_for_npc(npc)` so NPCs whose `.tres` `dialogue` array is empty (including story NPCs and Module 21's recruitable companion) still run dynamic dialogue, and return before freezing the player if `lines` is empty:

```gdscript
func _on_npc_interacted(npc: NPC) -> void:
    var lines := _get_dialogue_for_npc(npc)
    if lines.is_empty():
        return

    var player := get_tree().get_first_node_in_group("player")
    if player and player.has_method("start_interaction"):
        player.start_interaction()

    _dialogue_box.start_dialogue(lines)
    if npc.npc_data and npc.npc_data.id == "fynn" and GameManager.has_flag("pendant_found") and not GameManager.has_flag("pendant_returned"):
        _dialogue_box.dialogue_finished.connect(_on_fynn_turn_in_dialogue_finished, CONNECT_ONE_SHOT)


func _get_dialogue_for_npc(npc: NPC) -> Array[DialogueLine]:
    if not npc.npc_data:
        return []
    match npc.npc_data.id:
        "elder_maren":
            return _get_elder_dialogue()
        "fynn":
            return _get_fynn_dialogue()
        _:
            return npc.npc_data.dialogue


func _get_fynn_dialogue() -> Array[DialogueLine]:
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
        GameManager.set_flag("talked_to_fynn")
        var quest: QuestData = load("res://data/quests/lost_pendant.tres")
        if quest:
            QuestManager.start_quest(quest)
        return _make_lines("Fynn", [
            "I lost something precious in the Whisperwood...",
            "A pendant, silver with a blue stone.",
            "If you find it, I'd be forever grateful.",
        ])


func _make_lines(speaker: String, texts: Array[String]) -> Array[DialogueLine]:
    var lines: Array[DialogueLine] = []
    for text in texts:
        var line := DialogueLine.new()
        line.speaker_name = speaker
        line.text = text
        lines.append(line)
    return lines
```

Notice the `CONNECT_ONE_SHOT` flag on `dialogue_finished.connect()`. Passing `CONNECT_ONE_SHOT` tells Godot to disconnect `_on_fynn_turn_in_dialogue_finished` automatically the moment it fires once, so talking to another NPC later won't accidentally re-run Fynn's turn-in logic. Notice also the branch order in `_get_fynn_dialogue()`: checking from most-progressed (`pendant_returned`) down to first meeting guarantees later story states aren't shadowed by earlier flags.

> **Spiral:** The `lines.is_empty()` guard before `player.start_interaction()` builds on Module 10 and 11's interaction contract: if `DialogueBox.start_dialogue()` receives an empty array it returns early without emitting `dialogue_finished`, which would trap the player in `INTERACT` state.

## Quest Log UI

The moment a JRPG has more than one quest, players start forgetting what they were doing. Earthbound lets you call your dad to get a hint, but most RPGs solve this with a quest journal. Even a simple log with checkable objectives prevents the frustration of wandering aimlessly because you forgot which NPC to talk to next.

Because Willowbrook, Whisperwood, and Crystal Cavern are `Node2D` world scenes with a moving `Camera2D`, a bare `PanelContainer` child would sit in world space at `(0, 0)` and scroll off-screen as soon as the player walks away. Wrap the quest log in a `CanvasLayer` (`layer = 20`, matching Module 12's `InventoryScreen`) so it stays pinned to the screen regardless of camera position.

Create `res://ui/quest_log/quest_log.tscn`:

### Scene Tree

```
QuestLog (CanvasLayer, layer = 20)
└── Panel (PanelContainer, centered)
    └── MarginContainer
        └── VBoxContainer
            ├── QuestList (VBoxContainer)
            └── DetailLabel (RichTextLabel, bbcode_enabled)
```

Set `Panel`'s **Anchors Preset** to **Center** (or wrap it in a `Full Rect` `CenterContainer`) and give it a **Custom Minimum Size** such as `Vector2(420, 260)` so the list and details have room to breathe.

### Script

Save as `res://ui/quest_log/quest_log.gd` and attach to the `QuestLog` root node:

```gdscript
extends CanvasLayer
## Displays quest objectives and current progress.

var _is_open: bool = false
var _refresh_token: int = 0

@onready var _quest_list: VBoxContainer = $Panel/MarginContainer/VBoxContainer/QuestList
@onready var _detail_label: RichTextLabel = $Panel/MarginContainer/VBoxContainer/DetailLabel


func _ready() -> void:
    visible = false
    process_mode = Node.PROCESS_MODE_ALWAYS


func _unhandled_input(event: InputEvent) -> void:
    if event.is_action_pressed("ui_cancel") and _is_open:
        close()
        get_viewport().set_input_as_handled()


func open_from_pause() -> void:
    _is_open = true
    visible = true
    get_tree().paused = true
    refresh()


func close() -> void:
    _is_open = false
    visible = false
    get_tree().paused = false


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

    if _quest_list.get_child_count() > 0:
        await get_tree().process_frame
        if token != _refresh_token or not is_inside_tree() or not _is_open or _quest_list.get_child_count() == 0:
            return
        _quest_list.get_child(0).grab_focus()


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

Why does `refresh()` await `get_tree().process_frame` twice? `queue_free()` marks old buttons for deletion at the end of the current frame, so the first `await` clears them before new buttons are added (otherwise `get_child(0)` could grab a doomed button). The second `await` lets the newly added buttons enter layout before `grab_focus()` focuses the first entry, and clearing `_detail_label.text` prevents stale objectives from lingering when no quests are active.

Why a check mark and a bullet instead of the obvious `[x]` and `[ ]`? This label has `bbcode_enabled` turned on, which means square brackets get read as formatting tags. Type `[x]` and Godot treats it as a tag, then quietly drops it. If you really want bracket markers, escape the opening bracket with the `[lb]` tag.

> **Spiral:** Look at `button.pressed.connect(_show_detail.bind(quest))`. It uses the same `.bind()` pattern from Module 11's dialogue choices, attaching each `QuestData` object directly to its button callback.

After creating the scene, instance `quest_log.tscn` into each gameplay scene you currently have (`Willowbrook`, `Whisperwood`, and `CrystalCavern`) as a direct child of the scene root, alongside your other UI nodes. Select each `QuestLog` instance, open the **Groups** dock next to the Inspector (formerly the **Node** tab in older 4.x releases), and add it to the `quest_logs` group. Leave it hidden by default. Module 25's `PauseMenu` will find it through that group and call `open_from_pause()`, just like it opens the inventory through Module 12's public API.

This first quest log keeps the presentation simple: it only lists **active** quests. `QuestManager` still tracks completed and turned-in quests separately for reward handling, save/load, and future journal tabs, but we are not surfacing those lists in the UI yet.

## Autoload Reference Card

| Autoload | Module | Purpose |
|----------|--------|---------|
| SceneManager | 7 | Scene transitions with fade effects |
| InventoryManager | 12 | Item storage, add/remove, signals |
| **GameManager** | **20** | **Game flags, world state tracking** |
| **QuestManager** | **20** | **Quest tracking, objective checking** |

<figure>
  <img src="diagrams/m20-autoload-dag.svg" alt="Directed acyclic dependency graph of all eight Crystal Saga autoloads in registration order from SceneManager to PauseMenu, separating startup _ready() dependencies from runtime method calls" width="800" height="1000" loading="lazy">
  <figcaption>Registration order and dependency DAG for all eight Crystal Saga autoloads: startup <code>_ready()</code> hooks must point upward to already-initialized singletons.</figcaption>
</figure>

> **See:** [Singletons (Autoload)](https://docs.godotengine.org/en/stable/tutorials/scripting/singletons_autoload.html). GameManager and QuestManager are both autoloads. This tutorial covers when and why to use the autoload pattern.

> **See:** [Resources](https://docs.godotengine.org/en/stable/tutorials/scripting/resources.html). QuestData extends Resource. This guide covers custom Resources, `@export` properties, and `.tres` file creation.

## Engineering Contract

`GameManager` owns the global boolean flag dictionary, while `QuestManager` owns the active, completed, and turned-in quest arrays so `QuestData` resources remain shared read-only definitions. Callers interact through `set_flag()`, `make_world_flag()`, `start_quest()`, `get_quest_state()`, and `turn_in_quest_by_id()`. Completion and turn-in are separate states: rewards are granted only when a quest is in `_completed_quests`, and turning in an unknown, active, or already turned-in quest returns `false`. The list getters return shallow copies of the manager arrays so UI code can iterate safely without mutating manager state.

## Engine Gotcha

Custom autoloads are not the same thing as C++ engine singletons. `GameManager` and `QuestManager` are project nodes mounted under `/root`, while `Input` and `AudioServer` are built-in engine singletons, so engine singleton lookup helpers return `false` for your own autoloads (use `get_node_or_null("/root/AutoloadName")` if you ever need a dynamic lookup). Also remember that any `Control` UI like `QuestLog` instanced directly into a `Node2D` map needs a `CanvasLayer` root, or it will stay behind at world origin `(0, 0)` when `Camera2D` moves.

## What We've Learned

- **Game flags** are boolean key-value pairs tracking world state (`flag_name → bool`).
- **`GameManager.flag_changed` signal** lets any system react when the world state changes.
- **QuestData** defines objectives as flag names; a quest completes when all its flags are set.
- **Reactive dialogue** checks flags to choose what an NPC says, creating the illusion of a living world.
- **Quest rewards** are granted on turn-in: gold, items, and a completion flag. The `xp_reward` field is defined now and gets wired into PartyManager in Module 21.
- The first quest log shows **active** quests with objectives and checkmarks based on current flag state.

## What You Should See

- Talking to Fynn starts the "Lost Pendant" quest
- The quest log shows active quests with checkable objectives
- Finding the pendant in Whisperwood marks the objective
- Returning to Fynn triggers different dialogue and grants rewards
- NPCs react to your progress throughout the game

## Next Module

In **Module 21: Party Management, Equipment, and Shops**, we'll recruit Lira the mage, add equipment that modifies stats, and build the shop system, the final progression systems before save/load.
