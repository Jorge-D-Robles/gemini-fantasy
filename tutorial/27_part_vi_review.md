# Module 27: Part VI Review and Cheat Sheet

This module is both a quick-lookup companion for Part VI (Modules 24-26) and a capstone architecture map for the entire 27-module Crystal Saga series. Use it when you want to double-check a pattern, verify how the eight autoloads fit together, or test your Godot instincts before building your next feature.

## Part VI in Review

Part VI turned twenty-three modules of core RPG systems into a cohesive, shippable game from title screen to credits.

- **Module 24 (Audio):** Built the `MusicManager` autoload (`PROCESS_MODE_ALWAYS`) with A/B `AudioStreamPlayer` crossfading via `volume_linear`, battle track remember/resume, and scene-safe one-shot SFX (`play_sfx()`). Configured `Master`, `Music`, and `SFX` buses (`res://default_bus_layout.tres`), bridged `0.0..1.0` sliders to decibels with `linear_to_db()`, and persisted preferences to `user://settings.cfg` applied on boot.
- **Module 25 (Title Screen and Game Flow):** Built `TitleScreen` (New Game fresh singleton + `CACHE_MODE_IGNORE` reset, Continue via `SaveSlotDialog`, modal `SettingsPanel`), the `PauseMenu` autoload (`PROCESS_MODE_ALWAYS`, `pause_allowed` group, delegating to `open_from_pause()`), `GameOver` (Load Last Save or Return to Title), `Ending`, and `Credits`—closing every loop without dead ends.
- **Module 26 (Finish Line):** Walked through an end-to-end playtest, added Debugger profiling (`Profiler`, `Monitors` Orphan Nodes, `ObjectDB Profiler`), covered real-world export packaging (`res://` read-only, `ResourceLoader.list_directory()`, macOS `.app`/Gatekeeper, `user://` OS paths), verified economy/combat math via `EditorScript`, and mapped out extension paths.

## Key Concepts

```mermaid
graph TD
    MusicPlayers["MusicManager (PROCESS_MODE_ALWAYS)\nPlayerA + PlayerB"]
    Music["Music Bus\nBGM and crossfade"]
    OneShot["MusicManager.play_sfx()\nOne-shot AudioStreamPlayer"]
    SFX["SFX Bus\nmenu and battle effects"]
    Master["Master Bus"]

    MusicPlayers --> Music
    Music --> Master
    OneShot --> SFX
    SFX --> Master

    style Master fill:#e74c3c,color:#fff
    style Music fill:#3498db,color:#fff
    style SFX fill:#2ecc71,color:#fff
```

```mermaid
graph TD
    Title["Title Screen"]
    Start{"Start option"}
    Gameplay["Gameplay\nOverworld and Dungeon"]
    Pause["Pause Menu\nResume, inventory, equipment,\nquest log, settings"]
    Encounter["Battle Encounter"]
    BattleResult{"Battle result"}
    Boss["Boss Fight"]
    BossResult{"Boss result"}
    Ending["Ending"]
    Credits["Credits"]
    GameOver["Game Over"]
    Recover{"Recover?"}

    Title --> Start
    Start -->|New Game| Gameplay
    Start -->|Continue| Gameplay
    Start -->|Settings| Title
    Gameplay -->|Escape| Pause
    Pause -->|Resume| Gameplay
    Gameplay -->|Random encounter| Encounter
    Encounter --> BattleResult
    BattleResult -->|Victory| Gameplay
    BattleResult -->|Defeat| GameOver
    Gameplay -->|Boss Room| Boss
    Boss --> BossResult
    BossResult -->|Boss defeated| Ending
    BossResult -->|Defeat| GameOver
    Ending --> Credits
    Credits --> Title
    GameOver --> Recover
    Recover -->|Load Save| Gameplay
    Recover -->|Return to Title| Title

    style Title fill:#8e44ad,color:#fff
    style Encounter fill:#e74c3c,color:#fff
    style Boss fill:#c0392b,color:#fff
    style Ending fill:#f39c12,color:#000
```

| Concept | What It Is | Why It Matters | First Seen |
|---------|-----------|----------------|------------|
| `AudioStreamPlayer` | Non-positional audio playback node | BGM, UI clicks, and fanfares play at full volume regardless of camera position | Module 24 |
| `AudioStreamPlayer2D` | 2D positional audio playback node | World ambience (waterfalls, footsteps) fades with distance | Module 24 |
| Audio Bus | Mixing channel routing audio streams (`res://default_bus_layout.tres`) | Lets players scale Music and SFX independently | Module 24 |
| `linear_to_db()` / `volume_linear` | Converts `0.0..1.0` linear amplitude to logarithmic decibels | Keeps volume sliders and crossfades smooth to human ears | Module 24 |
| `ConfigFile` | INI-style file saved to `user://settings.cfg` | Persists audio preferences outside save slots and applies them at boot | Module 24 |
| `get_tree().paused` | Global `SceneTree` pause toggle | Freezes gameplay simulation when menus open | Module 25 |
| `process_mode` | Inherited per-node pause policy (`INHERIT`, `PAUSABLE`, `WHEN_PAUSED`, `ALWAYS`) | Keeps `PauseMenu`, `SceneManager`, `MusicManager`, and pause submenus alive when paused | Module 25 |
| Game Loop | Full flow from title through play, Game Over/ending, credits, and back | Guarantees clean recovery and fresh New Game resets in a persistent-autoload process | Module 25 |
| Export Preset & Templates | Platform build configuration and runtime binaries | Packages your project into standalone builds (`exe + .pck`, `.app`, etc.) | Module 26 |

## Cheat Sheet

### MusicManager Pattern (Crossfade, Pause-Safe, Boot Volume, SFX)

Register `res://autoloads/music_manager.tscn` (with `PlayerA` and `PlayerB` children) in **Project → Project Settings → Globals → Autoload**:

```gdscript
# res://autoloads/music_manager.gd (key pattern recipes)
func _ready() -> void:
    process_mode = Node.PROCESS_MODE_ALWAYS  # Keep BGM + tweens alive while paused
    _active_player = _player_a
    _player_a.bus = "Music"
    _player_b.bus = "Music"
    apply_saved_volumes()  # Read user://settings.cfg on boot


func _crossfade_to(new_stream: AudioStream) -> void:
    _kill_crossfade_tween()
    var old_player := _active_player
    var new_player := _inactive_player()

    new_player.stream = new_stream
    new_player.volume_linear = 0.0
    new_player.play()

    _crossfade_tween = create_tween()
    _crossfade_tween.set_parallel(true)
    _crossfade_tween.tween_property(old_player, "volume_linear", 0.0, _crossfade_duration)
    _crossfade_tween.tween_property(new_player, "volume_linear", 1.0, _crossfade_duration)
    _crossfade_tween.chain().tween_callback(old_player.stop)
    _active_player = new_player


func play_sfx(stream: AudioStream) -> void:
    if not stream:
        return
    var player := AudioStreamPlayer.new()
    player.stream = stream
    player.bus = "SFX"
    add_child(player)
    player.play()
    player.finished.connect(player.queue_free)
```

Battle music uses remember/resume inside `SceneManager`:

```gdscript
# Before entering battle:
MusicManager.remember_track()
MusicManager.play_music("res://audio/music/battle_theme.ogg")

# After leaving battle:
MusicManager.resume_previous_track()
```

> **Note:** Only connect `finished.connect(player.queue_free)` for non-looping one-shot SFX; looping streams never emit `finished`. Keep `play_sfx()` on `MusicManager` so clicks or hit sounds aren't cut off when scenes unload.

> **See:** [AudioStreamPlayer](https://docs.godotengine.org/en/stable/classes/class_audiostreamplayer.html) | [AudioStreamPlayer2D](https://docs.godotengine.org/en/stable/classes/class_audiostreamplayer2d.html) | [Tween](https://docs.godotengine.org/en/stable/classes/class_tween.html) | [AudioStream](https://docs.godotengine.org/en/stable/classes/class_audiostream.html)

### Audio Buses & Settings Persistence

Three buses in `res://default_bus_layout.tres`: `Master` ← `Music` and `Master` ← `SFX`.

```gdscript
# Runtime AudioServer control (0 dB = max, -6 dB ≈ half amplitude, -INF = silent)
var bus_index: int = AudioServer.get_bus_index("Music")
if bus_index != -1:
    AudioServer.set_bus_volume_db(bus_index, linear_to_db(slider_value))
    # Or directly in Godot 4.4+: AudioServer.set_bus_volume_linear(bus_index, slider_value)
```

`SettingsPanel` (`res://ui/settings/settings_panel.gd`) loads from `MusicManager.load_audio_settings()`, updates `AudioServer` live on `value_changed`, writes to `user://settings.cfg` via `ConfigFile`, and emits `closed` before `queue_free()` on Escape or `CloseButton` so callers clean up any `CenterContainer` wrapper and restore focus.

> **See:** [Audio buses](https://docs.godotengine.org/en/stable/tutorials/audio/audio_buses.html) | [AudioServer](https://docs.godotengine.org/en/stable/classes/class_audioserver.html) | [AudioBusLayout](https://docs.godotengine.org/en/stable/classes/class_audiobuslayout.html) | [@GlobalScope.linear_to_db()](https://docs.godotengine.org/en/stable/classes/class_@globalscope.html#class-globalscope-method-linear-to-db) | [ConfigFile](https://docs.godotengine.org/en/stable/classes/class_configfile.html)

### Title Screen & Fresh New Game Reset

Set `res://ui/title_screen/title_screen.tscn` as **Main Scene** (**Project → Project Settings → General → Application → Run → Main Scene**):

```gdscript
# res://ui/title_screen/title_screen.gd
extends Control

@onready var _new_game_btn: Button = $MenuContainer/NewGameButton
@onready var _continue_btn: Button = $MenuContainer/ContinueButton
@onready var _settings_btn: Button = $MenuContainer/SettingsButton


func _ready() -> void:
    MusicManager.play_music("res://audio/music/title_theme.ogg")
    _new_game_btn.pressed.connect(_on_new_game)
    _continue_btn.pressed.connect(_on_continue)
    _settings_btn.pressed.connect(_on_settings)
    _continue_btn.disabled = not _any_saves_exist()
    _new_game_btn.grab_focus()


func _on_new_game() -> void:
    _initialize_fresh_state()
    SceneManager.change_scene("res://scenes/willowbrook/willowbrook.tscn")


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


func _on_settings() -> void:
    var panel: PanelContainer = preload("res://ui/settings/settings_panel.tscn").instantiate()
    var center := CenterContainer.new()
    center.set_anchors_preset(Control.PRESET_FULL_RECT)
    center.mouse_filter = Control.MOUSE_FILTER_STOP
    add_child(center)
    center.add_child(panel)
    panel.closed.connect(func() -> void:
        center.queue_free()
        _settings_btn.grab_focus()
    )
    panel.get_node("VBox/MusicSlider").grab_focus.call_deferred()


func _initialize_fresh_state() -> void:
    GameManager.from_save_data({})
    InventoryManager.from_save_data({gold = 100, items = []})
    var potion: ItemData = load("res://data/items/potion.tres")
    if potion:
        InventoryManager.add_item(potion, 3)

    PartyManager.from_save_data({members = []})
    var aiden := ResourceLoader.load(
        "res://data/characters/aiden.tres", "", ResourceLoader.CACHE_MODE_IGNORE,
    ) as CharacterData
    if aiden:
        aiden.current_hp = aiden.max_hp
        aiden.current_mp = aiden.max_mp
        aiden.current_xp = 0
        PartyManager.add_member(aiden)

    QuestManager.from_save_data({active = [], completed = [], turned_in = []})


func _any_saves_exist() -> bool:
    for i in range(1, SaveManager.MAX_SLOTS + 1):
        if SaveManager.slot_exists(i):
            return true
    return false
```

> **See:** [Button](https://docs.godotengine.org/en/stable/classes/class_button.html) | [Control](https://docs.godotengine.org/en/stable/classes/class_control.html) | [VBoxContainer](https://docs.godotengine.org/en/stable/classes/class_vboxcontainer.html) | [ResourceLoader](https://docs.godotengine.org/en/stable/classes/class_resourceloader.html)

### Pause Menu Pattern

`PauseMenu` (`res://ui/pause_menu/pause_menu.tscn`, `CanvasLayer` layer `50`, registered as an autoload `.tscn`) uses `process_mode = Node.PROCESS_MODE_ALWAYS`, checks `pause_allowed` on `get_tree().current_scene`, and delegates to `open_from_pause()` on scene-local groups:

```gdscript
# res://ui/pause_menu/pause_menu.gd (core pattern)
func _can_pause_current_scene() -> bool:
    var current_scene := get_tree().current_scene
    return current_scene and current_scene.is_in_group("pause_allowed")


func _open_submenu(group_name: String) -> void:
    var node := get_tree().get_first_node_in_group(group_name)
    if node and node.has_method("open_from_pause"):
        _is_open = false
        _background.visible = false
        node.call("open_from_pause")


func _open_settings() -> void:
    var panel: PanelContainer = preload("res://ui/settings/settings_panel.tscn").instantiate()
    var center := CenterContainer.new()
    center.set_anchors_preset(Control.PRESET_FULL_RECT)
    center.mouse_filter = Control.MOUSE_FILTER_STOP
    add_child(center)
    center.add_child(panel)
    panel.closed.connect(func() -> void:
        center.queue_free()
        _settings_btn.grab_focus()
    )
    panel.get_node("VBox/MusicSlider").grab_focus.call_deferred()
```

> **See:** [Pausing games](https://docs.godotengine.org/en/stable/tutorials/scripting/pausing_games.html) | [SceneTree.paused](https://docs.godotengine.org/en/stable/classes/class_scenetree.html#class-scenetree-property-paused) | [Node.process_mode](https://docs.godotengine.org/en/stable/classes/class_node.html#class-node-property-process-mode) | [CanvasLayer](https://docs.godotengine.org/en/stable/classes/class_canvaslayer.html)

### Ending, Credits, and Export Quick Reference

- **Boss victory (`victory_state.gd`):** Check `enemy.enemy_data.id == "crystal_guardian"`, sync party HP/MP, set `"boss_defeated"` and `"world.crystal_cavern.crystal_guardian.defeated"`, emit `battle_won`, and transition to `ending.tscn`.
- **Double-transition guard (`ending.gd` & `credits.gd`):** Track `_is_leaving: bool = false` and call `set_process_unhandled_input(false)` so skip presses cannot race the auto-advance timer or `tween.finished`.
- **Credits label layout (`credits.tscn`):** Anchor `CreditsLabel` to **Top Wide** and `await get_tree().process_frame` before reading `_credits_label.size.y`.
- **Export & runtime files:** Install templates (**Editor → Manage Export Templates**), add a preset (**Project → Export**), use `ResourceLoader.list_directory()` instead of `DirAccess` on `res://`, add non-resource filters (`*.json`, `*.txt`), and store all mutable data under `user://`.

> **See:** [Exporting projects](https://docs.godotengine.org/en/stable/tutorials/export/exporting_projects.html) | [File paths in Godot projects](https://docs.godotengine.org/en/stable/tutorials/io/data_paths.html) | [Performance best practices](https://docs.godotengine.org/en/stable/tutorials/performance/general_optimization.html)

## The Complete Architecture

After twenty-six modules, Crystal Saga consists of eight autoloads, six implemented custom `Resource` classes, a node-based battle state machine, three layered areas, and modular UI screens.

### Autoloads (Global Singletons)

| Autoload | Type | Module | Responsibility |
|----------|------|--------|----------------|
| **SceneManager** | `.tscn` | 7 | Fade transitions between scenes, spawn point management |
| **InventoryManager** | `.gd` | 12 | Item storage, gold, add/remove/use items, `inventory_changed` signal |
| **GameManager** | `.gd` | 20 | Boolean flags tracking quest progress and persistent world-object state |
| **QuestManager** | `.gd` | 20 | Quest lifecycle (start, advance, complete, turn in), objective checking |
| **PartyManager** | `.gd` | 21 | Party roster, member recruitment, stat access, equipment slots |
| **SaveManager** | `.gd` | 22 | Serialize all autoload state to JSON in `user://`, load it back, slot management |
| **MusicManager** | `.tscn` | 24 | BGM playback, crossfading, battle music remember/resume, one-shot SFX, boot audio settings |
| **PauseMenu** | `.tscn` | 25 | Global pause overlay; inventory, equipment, quest log, and settings access during gameplay |

### Custom Resources (Data Layer)

| Resource Class | Module | What It Describes |
|----------------|--------|-------------------|
| `ItemData` | 9 | Name, description, type (consumable/equipment), stat effects |
| `CharacterData` | 9 | HP, MP, ATK, DEF, growth, level, XP, equipment slots |
| `NPCData` | 9 | Name, dialogue lines, portrait, interaction behavior |
| `EnemyData` | 17 | Stats, battle sprite, loot table, XP reward, AI behavior type |
| `QuestData` | 20 | Title, description, objectives, rewards |
| `EncounterData` | 17 | Enemy group composition, encounter weight |

*(Note: `AbilityData` is intentionally omitted here because Magic remains a disabled placeholder in Module 15, ready for your first post-tutorial extension.)*

### Battle System & Area Scene Structure

```
Battle (Node2D, battle_manager.gd)          AreaRoot (Node2D, group: pause_allowed)
├── Background                              ├── Ground (TileMapLayer)
├── PartyPositions / EnemyPositions         ├── Detail (TileMapLayer)
├── BattleUI (CanvasLayer)                  ├── YSortGroup (Node2D, y_sort_enabled)
│   ├── BattleMenu                          │   ├── Objects (TileMapLayer)
│   └── TargetSelect                        │   ├── Player (CharacterBody2D)
└── StateMachine (BattleStateMachine)       │   └── NPCs / chests / save crystals
    ├── Intro                               ├── AbovePlayer (TileMapLayer)
    ├── TurnStart                           ├── Exits (Node2D: ExitZones + SpawnPoints)
    ├── PlayerChoice                        ├── EncounterZones (Node2D)
    ├── ActionExecute                       ├── DialogueBox (instance)
    ├── CheckResult                         ├── InventoryScreen (instance, group: inventory_screens)
    ├── Victory                             ├── QuestLog (instance, group: quest_logs)
    └── Defeat                              └── EquipmentPanel (instance, group: equipment_panels)
```

### UI Layer Budget

| Screen | Module | Layer / Mounting | Trigger |
|--------|--------|------------------|---------|
| DialogueBox | 11 | `CanvasLayer` layer `10` (scene-local) | NPC interaction |
| ShopUI | 21 | `CanvasLayer` layer `15` (on demand) | Talking to a shopkeeper |
| InventoryScreen | 12 | `CanvasLayer` layer `20` (scene-local) | Pause menu or `menu` key |
| QuestLog | 20 | `CanvasLayer` layer `20` (scene-local) | Pause menu |
| EquipmentPanel | 21 | `CanvasLayer` layer `20` (scene-local) | Pause menu |
| SaveSlotDialog | 22 | `CanvasLayer` layer `30` (on demand) | Save crystal, Continue, Retry |
| PauseMenu | 25 | `CanvasLayer` layer `50` (autoload) | Escape key in `pause_allowed` scenes |
| SceneManager | 7 | `CanvasLayer` layer `100` (autoload) | Any scene fade transition |
| SettingsPanel | 24 | Modal `CenterContainer` (on demand) | Title screen or PauseMenu |
| TitleScreen / GameOver / Ending / Credits | 25 | Full-rect `Control` scenes | Game launch, wipe, boss defeat |

### How Systems Connect

```
Player interacts with NPC
  -> DialogueBox displays text (Module 11)
  -> Dialogue checks GameManager flags to pick lines (Module 20)
  -> Dialogue starts quests via QuestManager (Module 20), recruits via PartyManager (Module 21), or opens ShopUI (Module 21)

Player enters Crystal Cavern encounter zone
  -> EncounterSystem rolls weighted encounter (Module 17)
  -> MusicManager.remember_track() + battle_theme.ogg (Module 24)
  -> SceneManager swaps to battle.tscn (Modules 7, 14)
  -> Victory: sync stats, grant XP/gold/loot (Module 18), resume BGM, return to dungeon
  -> Boss Victory: set crystal_guardian defeated flags -> Ending -> Credits -> TitleScreen (Module 25)
  -> Defeat: GameOver -> Load Save or TitleScreen (Module 25)
```

## Common Mistakes and Fixes

| Mistake | Symptom | Fix |
|---------|---------|-----|
| Registering `MusicManager` or `PauseMenu` as `.gd` instead of `.tscn` | Null reference errors on `$PlayerA` or `$Background` | Register the `.tscn` file in **Globals → Autoload**, not the `.gd` script |
| Leaving `MusicManager` on `PROCESS_MODE_INHERIT` | BGM and crossfades freeze whenever PauseMenu or Inventory opens | Set `process_mode = Node.PROCESS_MODE_ALWAYS` in `MusicManager._ready()` |
| Loading `user://settings.cfg` only in `SettingsPanel` | Music blasts at full volume on launch until Settings is opened | Apply saved volumes at boot in `MusicManager._ready()` |
| Forgetting to free `SettingsPanel`'s `CenterContainer` wrapper | Orphaned nodes accumulate on TitleScreen/PauseMenu and focus vanishes | Emit `panel.closed` so callers free `center` and re-call `grab_focus()` |
| Gating `PauseMenu` by scene path instead of `pause_allowed` | Pause opens during battle or on Title/Ending screens | Add only gameplay area roots to `pause_allowed` and check `is_in_group("pause_allowed")` |
| Leaving `EquipmentPanel` out of `PauseMenu` | Gear exists in inventory with no way to equip it during gameplay | Add `EquipmentButton` and open `equipment_panels` via `open_from_pause()` |
| Using cached `load()` for mutable `CharacterData` on New Game / recruit | New Game carries leveled stats or gear from an earlier run | Load fresh copies with `ResourceLoader.load(path, "", ResourceLoader.CACHE_MODE_IGNORE)` |
| Passing `0.0..1.0` directly to `set_bus_volume_db()` | Volume slider feels silent across the bottom 70% | Convert with `linear_to_db(value)` (or use `set_bus_volume_linear()`) |
| Calling `DirAccess` on `res://` in an exported build | Item/resource folders appear empty because of `.remap`/`.import` packing | Use `ResourceLoader.list_directory()` for exported `res://` folders |
| Skipping `_is_leaving` guard on `Ending` / `Credits` | Pressing Enter during fade triggers multiple `change_scene()` calls | Guard transitions with `_is_leaving = true` and `set_process_unhandled_input(false)` |
| Anchoring `CreditsLabel` Top Left instead of Top Wide | Scrolling credits hug the left edge instead of centering across the screen | Set `CreditsLabel` **Anchors Preset** to **Top Wide** and `await process_frame` |

## Official Godot Documentation

### Audio
- [AudioStreamPlayer](https://docs.godotengine.org/en/stable/classes/class_audiostreamplayer.html): non-positional audio playback and `volume_linear`
- [AudioStreamPlayer2D](https://docs.godotengine.org/en/stable/classes/class_audiostreamplayer2d.html): positional 2D audio playback
- [AudioStream](https://docs.godotengine.org/en/stable/classes/class_audiostream.html): base class for audio data
- [AudioStreamOggVorbis](https://docs.godotengine.org/en/stable/classes/class_audiostreamoggvorbis.html): OGG Vorbis audio stream
- [AudioStreamWAV](https://docs.godotengine.org/en/stable/classes/class_audiostreamwav.html): WAV audio stream
- [AudioServer](https://docs.godotengine.org/en/stable/classes/class_audioserver.html): runtime bus control
- [AudioBusLayout](https://docs.godotengine.org/en/stable/classes/class_audiobuslayout.html): bus configuration resource
- [Audio buses (tutorial)](https://docs.godotengine.org/en/stable/tutorials/audio/audio_buses.html): setting up bus layout and decibel scale
- [@GlobalScope.linear_to_db()](https://docs.godotengine.org/en/stable/classes/class_@globalscope.html#class-globalscope-method-linear-to-db): linear-to-decibel conversion

### UI, Scene Flow, and Pausing
- [Control](https://docs.godotengine.org/en/stable/classes/class_control.html): anchors, focus, `mouse_filter`
- [Button](https://docs.godotengine.org/en/stable/classes/class_button.html), [HSlider](https://docs.godotengine.org/en/stable/classes/class_hslider.html), [Label](https://docs.godotengine.org/en/stable/classes/class_label.html), [RichTextLabel](https://docs.godotengine.org/en/stable/classes/class_richtextlabel.html)
- [VBoxContainer](https://docs.godotengine.org/en/stable/classes/class_vboxcontainer.html), [PanelContainer](https://docs.godotengine.org/en/stable/classes/class_panelcontainer.html), [ColorRect](https://docs.godotengine.org/en/stable/classes/class_colorrect.html), [TextureRect](https://docs.godotengine.org/en/stable/classes/class_texturerect.html), [CanvasLayer](https://docs.godotengine.org/en/stable/classes/class_canvaslayer.html)
- [SceneTree](https://docs.godotengine.org/en/stable/classes/class_scenetree.html), [SceneTree.paused](https://docs.godotengine.org/en/stable/classes/class_scenetree.html#class-scenetree-property-paused), [SceneTree.change_scene_to_file()](https://docs.godotengine.org/en/stable/classes/class_scenetree.html#class-scenetree-method-change-scene-to-file)
- [Node.process_mode](https://docs.godotengine.org/en/stable/classes/class_node.html#class-node-property-process-mode) & [Pausing games (tutorial)](https://docs.godotengine.org/en/stable/tutorials/scripting/pausing_games.html)
- [Tween](https://docs.godotengine.org/en/stable/classes/class_tween.html) & [AnimationPlayer](https://docs.godotengine.org/en/stable/classes/class_animationplayer.html)

### Persistence, Export, and Performance
- [ConfigFile](https://docs.godotengine.org/en/stable/classes/class_configfile.html), [FileAccess](https://docs.godotengine.org/en/stable/classes/class_fileaccess.html), [Resource](https://docs.godotengine.org/en/stable/classes/class_resource.html), [ResourceLoader](https://docs.godotengine.org/en/stable/classes/class_resourceloader.html)
- [Exporting projects](https://docs.godotengine.org/en/stable/tutorials/export/exporting_projects.html) & [File paths in Godot projects](https://docs.godotengine.org/en/stable/tutorials/io/data_paths.html)
- [Performance best practices](https://docs.godotengine.org/en/stable/tutorials/performance/general_optimization.html) & [The Profiler](https://docs.godotengine.org/en/stable/tutorials/scripting/debug/the_profiler.html)

## Check Your Understanding

Before you move on to expanding Crystal Saga or starting your next project, test your Godot instincts on these three real-world scenarios:

1. **You lower Music Volume to `0.2` in the Settings panel, quit the game, and reopen it, yet `title_theme.ogg` still plays at full volume until you open Settings again. Why?**
   - *Answer:* `SettingsPanel` is instantiated on demand; it isn't in the scene tree at boot. Applying saved volumes must happen inside an autoload's `_ready()` (`MusicManager.apply_saved_volumes()`) right after startup.
2. **A player completes a playthrough with Level 6 Aiden and Level 5 Lira, clicks Quit to Title, starts a New Game, and Aiden resets to Level 1—but when Lira is recruited in Willowbrook, she joins at Level 5 wearing last game's armor. What happened?**
   - *Answer:* `ResourceLoader` caches `.tres` files by path in RAM across scene changes. `TitleScreen` used `ResourceLoader.CACHE_MODE_IGNORE` for `aiden.tres`, so any other mutable character resource loaded via plain `load()` (like `lira.tres` in Module 21) returns the previously mutated instance unless it also bypasses the cache.
3. **Your dynamic item loader scans `res://data/items/` with `DirAccess.get_files()` and works in the editor, then returns nothing (or `.remap` files) in an exported `.pck` build. How do you fix it?**
   - *Answer:* Exported builds pack and remap resources inside `.pck` archives. Use `ResourceLoader.list_directory("res://data/items/")` (or an explicit `Array[ItemData]` manifest resource) so it resolves cleanly both in the editor and after export.

## Try Extending It

Wire up a **Victory Fanfare + Level-Up Chime** using everything you built in Part VI:

1. Create or drop `victory_fanfare.wav` and `level_up.wav` into `res://audio/sfx/`.
2. In `victory_state.gd`, call `MusicManager.stop_music(0.2)` and `MusicManager.play_sfx(SFX_VICTORY)` when a normal battle ends, and play `SFX_LEVEL_UP` inside `_apply_xp()` whenever `char_data.grant_xp(xp)` returns a non-empty level-up list.
3. Open **Debugger → Monitors → Object → Orphan Nodes** while fighting three consecutive battles to confirm every one-shot `AudioStreamPlayer` cleans itself up cleanly.

## Where to Go from Here

You have built a working JRPG from an empty project to a complete title-to-credits experience: three connected areas, NPCs, turn-based combat with AI, quests, party recruitment, equipment, JSON saves, crossfading audio, and a standalone exportable build. Along the way, you practiced patterns that outlive any single genre or engine: autoload singletons for global state, custom `Resource` classes for data-driven design, state machines for movement and combat, and signals for decoupled UI.

The best next step is to keep building on this foundation. Right below this review, **Part VII: Extended Systems (Modules 28–30)** picks up as a post-finale extension to Crystal Saga's shipped vertical slice—unlocking the disabled Magic slot with `AbilityData` and `StatusEffect`, 2D Shaders & `GPUParticles2D` battle VFX, and multi-track `AnimationPlayer` boss cutscenes—or you can strike out on your own with a new dungeon floor or genre. When you're ready for a fresh challenge, try a 2D platformer to sharpen physics tuning and game feel, a roguelike for procedural generation, or a visual novel for branching dialogue tools. Whenever you hit a wall, lean on the [official Godot documentation](https://docs.godotengine.org/en/stable/), the [Godot community forums](https://forum.godotengine.org/), [GDQuest](https://www.gdquest.com/), and the [Godot Discord](https://discord.gg/godotengine).

You started with a blank project and learned Godot from zero. Good luck with whatever you build next!
