# Module 25: Title Screen and Game Flow

## What We Have So Far

Every core system is built: exploration, combat, quests, party, inventory, save/load, and audio. Right now, though, pressing F5 drops the player straight into Willowbrook with no title screen, no pause menu, and no credits. Time to close the complete game loop.

## What We're Building This Module

A title screen (New Game / Continue / Settings), a global pause menu, a proper Game Over decision screen, a victory ending, scrolling credits, and the complete start-to-finish game flow.

## The Title Screen

The title screen is the first thing every player sees. *Final Fantasy VII*'s iconic opening (the logo fading in over the reactor hum, a clean Continue/New Game choice) set the tone for a 40-hour adventure before the player pressed a single button. A title screen establishes mood, gives clear entry points, and signals that this is a finished game rather than a raw level test.

<figure>
  <img src="images/concepts/title-screen-mockup.jpg" alt="16-bit pixel-art title screen backdrop showing a floating crystal sanctuary with waterfalls suspended above misty pine valleys, snow-capped peaks, and a distant illuminated village beneath a twilight starry sky, without overlaid text or menu buttons" width="960" height="536" loading="lazy">
  <figcaption>Visual backdrop for <code>TitleScreen</code>'s <code>Background</code> <code>TextureRect</code>: the floating crystal sanctuary sits behind your overlaid <code>Crystal Saga</code> logo, New Game / Continue / Settings menu, and <code>v1.0</code> label.</figcaption>
</figure>

Create `res://ui/title_screen/title_screen.tscn`:

```
TitleScreen (Control, Layout: Full Rect)
├── Background (TextureRect or ColorRect, Layout: Full Rect)
├── Logo (Label: "Crystal Saga", anchored Top Center or Top Wide)
├── MenuContainer (VBoxContainer, anchored Center)
│   ├── NewGameButton (Button: "New Game")
│   ├── ContinueButton (Button: "Continue")
│   └── SettingsButton (Button: "Settings")
└── VersionLabel (Label: "v1.0", anchored Bottom Right)
```

Save the script as `res://ui/title_screen/title_screen.gd`:

```gdscript
extends Control
## The game's title screen.

@onready var _new_game_btn: Button = $MenuContainer/NewGameButton
@onready var _continue_btn: Button = $MenuContainer/ContinueButton
@onready var _settings_btn: Button = $MenuContainer/SettingsButton


func _ready() -> void:
    MusicManager.play_music("res://audio/music/title_theme.ogg")

    _new_game_btn.pressed.connect(_on_new_game)
    _continue_btn.pressed.connect(_on_continue)
    _settings_btn.pressed.connect(_on_settings)

    # Disable Continue if no saves exist
    _continue_btn.disabled = not _any_saves_exist()

    _new_game_btn.grab_focus()


func _on_new_game() -> void:
    _initialize_fresh_state()
    SceneManager.change_scene("res://scenes/willowbrook/willowbrook.tscn")


func _on_continue() -> void:
    # Show save slot dialog from Module 22
    var dialog_scene := preload("res://ui/save_slot_dialog/save_slot_dialog.tscn")
    var dialog: CanvasLayer = dialog_scene.instantiate()
    dialog.load_mode = true
    add_child(dialog)
    var slot: int = await dialog.slot_selected
    dialog.queue_free()
    if slot == 0:
        _continue_btn.grab_focus()
        return
    SaveManager.load_game(slot)


func _on_settings() -> void:
    # Show the persistent volume settings panel from Module 24
    var settings_scene := preload("res://ui/settings/settings_panel.tscn")
    var panel: PanelContainer = settings_scene.instantiate()

    # CenterContainer fills the screen, centers the panel, and blocks background clicks.
    var center := CenterContainer.new()
    center.set_anchors_preset(Control.PRESET_FULL_RECT)
    center.mouse_filter = Control.MOUSE_FILTER_STOP
    add_child(center)
    center.add_child(panel)

    panel.closed.connect(func() -> void:
        center.queue_free()
        _settings_btn.grab_focus()
    )

    # Focus the slider so keyboard and gamepad navigation work immediately.
    panel.get_node("VBox/MusicSlider").grab_focus.call_deferred()


func _initialize_fresh_state() -> void:
    # Reset all autoloads to starting state
    GameManager.from_save_data({})

    # Reset inventory
    InventoryManager.from_save_data({gold = 100, items = []})
    var potion: ItemData = load("res://data/items/potion.tres")
    if potion:
        InventoryManager.add_item(potion, 3)

    # Reset party to just the hero
    PartyManager.from_save_data({members = []})
    var aiden := ResourceLoader.load(
        "res://data/characters/aiden.tres", "", ResourceLoader.CACHE_MODE_IGNORE,
    ) as CharacterData
    if aiden:
        aiden.current_hp = aiden.max_hp
        aiden.current_mp = aiden.max_mp
        aiden.current_xp = 0
        PartyManager.add_member(aiden)

    # Reset quests
    QuestManager.from_save_data({active = [], completed = [], turned_in = []})


func _any_saves_exist() -> bool:
    for i in range(1, SaveManager.MAX_SLOTS + 1):
        if SaveManager.slot_exists(i):
            return true
    return false
```

Let's unpack what is happening in `title_screen.gd`:

- **Initial and restored focus:** `_new_game_btn.grab_focus()` ensures keyboard and gamepad users can press Enter or arrow keys immediately on launch. When the player cancels `SaveSlotDialog` (`slot == 0`) or dismisses `SettingsPanel` (`panel.closed`), we restore focus back to `_continue_btn` or `_settings_btn` so keyboard navigation never gets stranded on a freed node.
- **Modal `CenterContainer` cleanup:** `SettingsPanel` emits `closed` before calling `queue_free()` on itself. Connecting `panel.closed` to `center.queue_free()` prevents empty `CenterContainer` wrappers from leaking across repeated Settings visits, and `MOUSE_FILTER_STOP` keeps stray clicks outside the settings box from hitting the title buttons behind it.
- **`_any_saves_exist()`:** Scanning `1..SaveManager.MAX_SLOTS` disables **Continue** on a brand-new installation so players aren't sent into an empty save slot menu.
- **Resetting in-memory singletons on New Game:** If you come from web or backend services, you might assume starting a New Game begins with a clean process. In Godot, changing back to `title_screen.tscn` frees the old level, **but all 8 autoloads and `ResourceLoader`'s path cache stay alive in RAM.** `_initialize_fresh_state()` therefore wipes `GameManager`, `InventoryManager`, `PartyManager`, and `QuestManager`, and loads `aiden.tres` with `ResourceLoader.CACHE_MODE_IGNORE` so Aiden's stats, HP/MP, XP, and equipment don't carry over from an earlier playthrough.

> **Spiral:** This is the same `CACHE_MODE_IGNORE` pattern from Module 22 (`SaveManager`). Any mutable character definition loaded later in a run (such as `lira.tres` in Module 21's `_recruit_lira()`) needs the same cache-bypass load so recruiting Lira in a second New Game doesn't hand you last run's leveled-up stats.

Set `res://ui/title_screen/title_screen.tscn` as the project's **Main Scene**: go to **Project → Project Settings → General → Application → Run → Main Scene** and select the title screen `.tscn` file.

## The Pause Menu

In every *Zelda* game since the original, pressing Start opens a status and gear screen. A JRPG pause menu is more than a freeze button: it is the player's home base for checking inventory, swapping equipment, reading quests, and tweaking audio settings between battles.

Because our pause menu needs to work in Willowbrook, Whisperwood, and Crystal Cavern without duplicating UI in every scene, we'll build `PauseMenu` as our 8th and final autoload. At the same time, we don't want players pausing on the Title Screen, during Victory/Defeat sequences, or mid-battle. We'll gate it with a `pause_allowed` group on gameplay scene roots.

### Step 1: Tag Gameplay Scenes and UI Groups

Before building `PauseMenu`, set up the groups it queries across scenes. In **each area scene** (`willowbrook.tscn`, `whisperwood.tscn`, and `crystal_cavern.tscn`):

1. Confirm the scene already contains an **InventoryScreen** instance (Module 12), a **QuestLog** instance (Module 20), and an **EquipmentPanel** instance (Module 21) as direct children of the scene root, with `process_mode` set to **Always** on each.
2. Select **InventoryScreen** → open the **Groups** dock (next to Inspector) → type `inventory_screens` → click **Add**.
3. Select **QuestLog** → **Groups** dock → add to `quest_logs`.
4. Select **EquipmentPanel** → **Groups** dock → add to `equipment_panels`.
5. Select the area scene root (`Willowbrook`, `Whisperwood`, or `CrystalCavern`) → **Groups** dock → add to `pause_allowed`.

`PauseMenu` uses `get_tree().get_first_node_in_group()` to find whichever gameplay scene's UI is currently loaded.

### Step 2: Create `pause_menu.tscn` and Register the Autoload

Create `res://ui/pause_menu/pause_menu.tscn` with this tree:

```
PauseMenu (CanvasLayer, layer = 50, process_mode = Always)
└── Background (ColorRect, Layout: Full Rect, semi-transparent black)
    └── Panel (PanelContainer, Layout: Center)
        └── VBox (VBoxContainer)
            ├── ResumeButton (Button: "Resume")
            ├── InventoryButton (Button: "Inventory")
            ├── EquipmentButton (Button: "Equipment")
            ├── QuestLogButton (Button: "Quest Log")
            ├── SettingsButton (Button: "Settings")
            └── QuitButton (Button: "Quit to Title")
```

Attach `res://ui/pause_menu/pause_menu.gd`:

```gdscript
extends CanvasLayer
## The in-game pause menu. Autoload as PauseMenu.

var _is_open: bool = false

@onready var _background: ColorRect = $Background
@onready var _resume_btn: Button = $Background/Panel/VBox/ResumeButton
@onready var _settings_btn: Button = $Background/Panel/VBox/SettingsButton
@onready var _quit_btn: Button = $Background/Panel/VBox/QuitButton


func _ready() -> void:
    _background.visible = false
    process_mode = Node.PROCESS_MODE_ALWAYS

    _resume_btn.pressed.connect(close)
    _quit_btn.pressed.connect(_quit_to_title)
    $Background/Panel/VBox/InventoryButton.pressed.connect(_open_inventory)
    $Background/Panel/VBox/EquipmentButton.pressed.connect(_open_equipment)
    $Background/Panel/VBox/QuestLogButton.pressed.connect(_open_quest_log)
    _settings_btn.pressed.connect(_open_settings)


func _unhandled_input(event: InputEvent) -> void:
    if not event.is_action_pressed("ui_cancel"):
        return
    if not _can_pause_current_scene() and not _is_open:
        return

    if _is_open:
        close()
    else:
        open()
    get_viewport().set_input_as_handled()


func open() -> void:
    if not _can_pause_current_scene():
        return
    _is_open = true
    _background.visible = true
    get_tree().paused = true
    _resume_btn.grab_focus()


func close() -> void:
    _is_open = false
    _background.visible = false
    get_tree().paused = false


func _can_pause_current_scene() -> bool:
    var current_scene := get_tree().current_scene
    return current_scene and current_scene.is_in_group("pause_allowed")


func _hide_for_submenu() -> void:
    _is_open = false
    _background.visible = false


func _open_inventory() -> void:
    # Use Module 12's public API instead of toggling visibility directly.
    var inv := get_tree().get_first_node_in_group("inventory_screens")
    if inv and inv.has_method("open_from_pause"):
        _hide_for_submenu()
        inv.call("open_from_pause")


func _open_equipment() -> void:
    # Use Module 21's public API instead of toggling visibility directly.
    var equipment := get_tree().get_first_node_in_group("equipment_panels")
    if equipment and equipment.has_method("open_from_pause"):
        _hide_for_submenu()
        equipment.call("open_from_pause")


func _open_quest_log() -> void:
    # Use Module 20's public API instead of toggling visibility directly.
    var log_panel := get_tree().get_first_node_in_group("quest_logs")
    if log_panel and log_panel.has_method("open_from_pause"):
        _hide_for_submenu()
        log_panel.call("open_from_pause")


func _open_settings() -> void:
    # Show the settings panel from Module 24
    var settings_scene := preload("res://ui/settings/settings_panel.tscn")
    var panel: PanelContainer = settings_scene.instantiate()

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


func _quit_to_title() -> void:
    close()
    SceneManager.change_scene("res://ui/title_screen/title_screen.tscn")
```

Register `res://ui/pause_menu/pause_menu.tscn` as an autoload: **Project → Project Settings → Globals → Autoload** → browse to `pause_menu.tscn` (NOT `pause_menu.gd`), name it `PauseMenu`, and click **Add**.

### How `process_mode` Inheritance Works

Every `Node` in Godot has a `process_mode` property that defaults to `PROCESS_MODE_INHERIT`. When `get_tree().paused = true` runs, Godot checks each node by walking up its parent chain until it hits a non-`INHERIT` mode (or falls back to the `SceneTree`, which pauses `PAUSABLE` nodes):

| Mode | Runs when unpaused? | Runs when paused? | Use in Crystal Saga |
|------|---------------------|-------------------|---------------------|
| `INHERIT` (default) | Follows parent | Follows parent | Children of `PauseMenu`, `Willowbrook`, etc. |
| `PAUSABLE` | Yes | No | Gameplay root behavior |
| `WHEN_PAUSED` | No | Yes | Pause-only widgets (won't intercept input while playing) |
| `ALWAYS` | Yes | Yes | `SceneManager`, `MusicManager`, `PauseMenu`, pause-capable UIs |
| `DISABLED` | No | No | Temporarily deactivated subtrees |

Because `PauseMenu` sets `process_mode = Node.PROCESS_MODE_ALWAYS`, its children (`Background`, buttons, and any `SettingsPanel` added under it) automatically inherit `ALWAYS` too. Notice why `PauseMenu` uses `ALWAYS` rather than `WHEN_PAUSED`: it must listen for Escape in `_unhandled_input()` while the game is *unpaused* in order to open in the first place! Meanwhile, because `MusicManager` also uses `ALWAYS` (from Module 24), opening **Settings** while paused lets you hear your music volume adjustments live.

<figure>
  <img src="diagrams/m25-pause-inheritance.svg" alt="SceneTree process_mode inheritance diagram when get_tree().paused is true, showing Willowbrook and INHERIT children frozen while PauseMenu, MusicManager, SceneManager, and pause-capable UIs marked ALWAYS remain active" width="800" height="960" loading="lazy">
  <figcaption><code>process_mode</code> inheritance under <code>get_tree().paused = true</code>: nodes walk up the tree until they hit a non-<code>INHERIT</code> mode or fall back to <code>/root</code>'s <code>PAUSABLE</code> default.</figcaption>
</figure>

> **Note:** When you open Inventory, Equipment, or Quest Log from `PauseMenu`, `_hide_for_submenu()` hides the pause overlay while keeping `get_tree().paused = true`, and hands control to that panel's `open_from_pause()` API. Pressing Escape inside that submenu calls its `close()` method, which sets `get_tree().paused = false` and returns you directly to gameplay.

> **See:** [Pausing games](https://docs.godotengine.org/en/stable/tutorials/scripting/pausing_games.html). Covers `process_mode` inheritance and `get_tree().paused`.

> **Spiral:** Notice how `PauseMenu` stays decoupled from each area scene: `InventoryScreen` (Module 12), `QuestLog` (Module 20), and `EquipmentPanel` (Module 21) live in the area scene and register in groups, while `PauseMenu` simply calls their `open_from_pause()` entry points instead of mutating `.visible` directly.

Toggle `get_tree().paused` and click nodes in the simulator below to watch `INHERIT`, `PAUSABLE`, `WHEN_PAUSED`, and `ALWAYS` propagate through the Crystal Saga scene tree:

<div class="interactive-widget" data-widget="pause-tree-sim"></div>

## The Game Over Screen

*Dragon Quest* popularized the gentle game over: instead of erasing progress, the king revives you at the last church for half your gold. A Game Over screen is a critical piece of player experience design because it decides whether failure feels punishing or fair. Offering **Load Last Save** alongside **Return to Title** gives the player immediate recovery after defeat.

Module 18's `defeat_state.gd` sent the player straight back to Willowbrook as a temporary placeholder. Let's replace that with a proper Game Over decision screen.

Create `res://ui/game_over/game_over.tscn`:

```
GameOver (Control, Layout: Full Rect)
└── VBox (VBoxContainer, Layout: Center)
    ├── GameOverLabel (Label: "Game Over", font_size: 32)
    ├── Spacer (Control, custom_minimum_size: y=20)
    ├── RetryButton (Button: "Load Last Save")
    └── TitleButton (Button: "Return to Title")
```

Attach `res://ui/game_over/game_over.gd`:

```gdscript
extends Control
## The Game Over screen. Shown when the party is wiped.

@onready var _retry_btn: Button = $VBox/RetryButton
@onready var _title_btn: Button = $VBox/TitleButton


func _ready() -> void:
    MusicManager.stop_music(1.0)
    _retry_btn.pressed.connect(_on_retry)
    _title_btn.pressed.connect(_on_title)

    # Disable retry if no save exists
    var has_save: bool = false
    for i in range(1, SaveManager.MAX_SLOTS + 1):
        if SaveManager.slot_exists(i):
            has_save = true
            break
    _retry_btn.disabled = not has_save
    if has_save:
        _retry_btn.grab_focus()
    else:
        _title_btn.grab_focus()


func _on_retry() -> void:
    # Show save slot dialog so the player picks which save to load
    var dialog_scene := preload("res://ui/save_slot_dialog/save_slot_dialog.tscn")
    var dialog: CanvasLayer = dialog_scene.instantiate()
    dialog.load_mode = true
    add_child(dialog)
    var slot: int = await dialog.slot_selected
    dialog.queue_free()
    if slot == 0:
        _retry_btn.grab_focus()
        return
    SaveManager.load_game(slot)


func _on_title() -> void:
    SceneManager.change_scene("res://ui/title_screen/title_screen.tscn")
```

Notice two subtle UX touches here: `MusicManager.stop_music(1.0)` fades out the upbeat battle track instead of letting it loop over a defeat screen, and if the player has no save files yet (or cancels `SaveSlotDialog`), focus routes cleanly to whichever button makes sense (`_title_btn` when no saves exist, or back to `_retry_btn` on cancel).

Now update `res://systems/battle/states/defeat_state.gd` to route defeat here instead of Module 18's Willowbrook reload:

```gdscript
extends BattleState
## Party wiped. Show Game Over screen.


func enter(_context: Dictionary = {}) -> void:
    print("DEFEAT")
    print("The party has fallen...")
    battle_manager.battle_lost.emit()

    await get_tree().create_timer(2.0).timeout

    # Show the Game Over screen instead of reloading Willowbrook
    SceneManager.change_scene("res://ui/game_over/game_over.tscn")
```

## The Ending

The ending of a JRPG is the emotional payoff for every battle and quest along the way. *Chrono Trigger* has thirteen different endings, and players chase them for narrative closure with the characters they traveled with. Even a short text epilogue turns "you beat the boss" into "you finished the story."

When the Crystal Guardian falls, trigger the ending instead of returning to the cavern. Open `res://systems/battle/states/victory_state.gd` and add this check at the top of `enter()`, right before the normal reward calculation:

```gdscript
# Add at the top of victory_state.gd enter() method:
# Check if this was the final boss fight
var is_boss_fight: bool = false
for enemy in battle_manager.enemies:
    if enemy.enemy_data and enemy.enemy_data.id.is_empty():
        push_warning("EnemyData missing id: " + enemy.enemy_data.resource_path)
    if enemy.enemy_data and enemy.enemy_data.id == "crystal_guardian":
        is_boss_fight = true
        break

if is_boss_fight:
    battle_manager.sync_party_to_character_data()
    GameManager.set_flag("boss_defeated")
    GameManager.set_flag("world.crystal_cavern.crystal_guardian.defeated")
    battle_manager.battle_won.emit()
    await get_tree().create_timer(2.0).timeout
    if not is_inside_tree():
        return
    SceneManager.change_scene("res://ui/ending/ending.tscn")
    return  # Skip normal victory flow
```

Notice how `victory_state.gd` checks `enemy.enemy_data.id == "crystal_guardian"` (warning loudly if any `EnemyData` forgot its `id`!) and sets both `"boss_defeated"` and the canonical `"world.crystal_cavern.crystal_guardian.defeated"` flag before fading to the ending scene.

Create `res://ui/ending/ending.tscn`:

```
Ending (Control, Layout: Full Rect)
└── StoryText (RichTextLabel, Layout: Full Rect, BBCode Enabled)
```

Attach `res://ui/ending/ending.gd`:

```gdscript
extends Control
## The victory ending scene.

var _can_skip: bool = false
var _is_leaving: bool = false


func _ready() -> void:
    MusicManager.play_music("res://audio/music/ending_theme.ogg")

    var label := $StoryText as RichTextLabel
    label.text = "[center]The Crystal Guardian falls, and the cavern fills with light.\n\n"
    label.text += "The ancient crystals hum with renewed energy.\n\n"
    label.text += "Aiden and Lira emerge from the cavern,\n"
    label.text += "the fragments of memory swirling around them.\n\n"
    label.text += "The world is safe... for now.\n\n"
    label.text += "[b]Thank you for playing Crystal Saga.[/b][/center]"

    # Allow skipping after a brief delay
    await get_tree().create_timer(2.0).timeout
    _can_skip = true
    await get_tree().create_timer(6.0).timeout
    _go_to_credits()


func _unhandled_input(event: InputEvent) -> void:
    if _can_skip and (event.is_action_pressed("ui_accept") or event.is_action_pressed("ui_cancel")):
        _go_to_credits()


func _go_to_credits() -> void:
    if _is_leaving:
        return
    _is_leaving = true
    set_process_unhandled_input(false)
    SceneManager.change_scene("res://ui/credits/credits.tscn")
```

Notice `_is_leaving`: because `SceneManager.change_scene()` plays a 0.3-second fade-out before freeing `Ending`, pressing Enter twice or hitting the 6-second auto-advance timer mid-fade would otherwise call `change_scene()` twice. Guarding `_go_to_credits()` with `_is_leaving` guarantees a single clean transition.

## Credits

Credits serve two purposes: they honor everyone who contributed, and they give the player a moment to decompress after the climax. *Final Fantasy VI*'s scrolling credits medley is remembered as one of the finest endings in gaming because of the breathing room it creates. Even for a solo project, credits signal a complete work.

Create `res://ui/credits/credits.tscn`:

```
Credits (Control, Layout: Full Rect)
└── CreditsLabel (Label, Layout: Top Wide, Horizontal Alignment: Center)
```

> **Note:** Set `CreditsLabel`'s **Layout → Anchors Preset** to **Top Wide** (not Top Left). Without a full-width anchor, a `Label` shrinks to the width of its text at `x = 0`, and `Horizontal Alignment: Center` only centers lines within that narrow box along the left edge of the screen.

Attach `res://ui/credits/credits.gd`:

```gdscript
extends Control
## Scrolling credits.

var _is_leaving: bool = false

@onready var _credits_label: Label = $CreditsLabel


func _ready() -> void:
    _credits_label.text = "CRYSTAL SAGA\n\n"
    _credits_label.text += "Created with Godot Engine\n\n"
    _credits_label.text += "Game Design & Programming\nYour Name\n\n"
    _credits_label.text += "Art Assets\n[Your source]\n\n"
    _credits_label.text += "Music\n[Your source]\n\n"
    _credits_label.text += "Built following the JRPG in Godot tutorial\n\n"
    _credits_label.text += "Thank you for playing!"

    _credits_label.position.y = get_viewport_rect().size.y

    # Wait one frame so the label's size is calculated after setting text
    await get_tree().process_frame

    var tween := create_tween()
    tween.tween_property(
        _credits_label, "position:y",
        -_credits_label.size.y,
        15.0,  # 15 seconds to scroll
    )
    tween.finished.connect(_return_to_title)


func _unhandled_input(event: InputEvent) -> void:
    if event.is_action_pressed("ui_accept") or event.is_action_pressed("ui_cancel"):
        _return_to_title()


func _return_to_title() -> void:
    if _is_leaving:
        return
    _is_leaving = true
    set_process_unhandled_input(false)
    SceneManager.change_scene("res://ui/title_screen/title_screen.tscn")
```

Two details make `credits.gd` work reliably:

- **`await get_tree().process_frame` before reading `_credits_label.size.y`:** `Control` nodes recalculate their minimum and rendered size during layout passes, not synchronously on the line where you assign `.text`. Waiting one frame ensures `_credits_label.size.y` reflects the full multi-line block so the scroll target (`-_credits_label.size.y`) clears the top edge of the viewport cleanly.
- **Continuing `ending_theme.ogg` + `_is_leaving` guard:** Because `Credits` does not call `MusicManager.play_music()`, `ending_theme.ogg` keeps playing smoothly from `Ending` through `Credits` until `TitleScreen._ready()` crossfades back to `title_theme.ogg`. Just like `ending.gd`, `_is_leaving` prevents skip input and `tween.finished` from racing.

## The Complete Game Loop

```
┌──────────────────────────────────────────────┐
│                TITLE SCREEN                   │
│  New Game → Initialize fresh state            │
│  Continue → Load save slot                    │
│  Settings → Volume controls                  │
└──────────────┬───────────────────┬────────────┘
               ↓                   ↓
        [Fresh Start]        [Load Save]
               ↓                   ↓
          Willowbrook  ←──── Restored Scene
               ↓
          Whisperwood (explore, pendant quest)
               ↓
         Crystal Cavern (dungeon, random battles, boss)
               ↓
       ┌── BOSS FIGHT ──┐
       ↓                 ↓
    Victory           Defeat
       ↓                 ↓
    Ending           Game Over
       ↓                 ↓
    Credits      Load Save or Title Screen
       ↓
  Title Screen

At any time during gameplay:
  Escape → Pause Menu
    → Resume / Inventory / Equipment / Quest Log / Settings / Quit to Title
  Save Crystal → Save Game
```

There are no dead ends now. Victory rolls through ending and credits back to the title screen, while defeat routes through a Game Over screen that lets the player load a save or return to the title.

```mermaid
graph TD
    Title["Title Screen"]
    Choice{"Player chooses"}
    Fresh["New Game\ninitialize fresh state"]
    Continue["Continue\nload save slot"]
    Explore["Gameplay scenes\nWillowbrook → Whisperwood → Crystal Cavern"]
    Pause["Pause Menu\nResume / Inventory / Equipment / Quest Log / Settings"]
    Save["Save Crystal\nSave Game"]
    Boss["Boss Fight"]
    Outcome{"Boss outcome"}
    Ending["Ending"]
    Credits["Credits"]
    GameOver["Game Over"]
    Recovery{"Recover?"}

    Title --> Choice
    Choice -->|New Game| Fresh
    Choice -->|Continue| Continue
    Fresh --> Explore
    Continue --> Explore
    Explore --> Pause
    Pause --> Explore
    Explore --> Save
    Save --> Explore
    Explore --> Boss
    Boss --> Outcome
    Outcome -->|win| Ending
    Ending --> Credits
    Credits --> Title
    Outcome -->|lose| GameOver
    GameOver --> Recovery
    Recovery -->|Load Save| Continue
    Recovery -->|Return to Title| Title

    style Title fill:#8e44ad,color:#fff
    style Boss fill:#e74c3c,color:#fff
    style Ending fill:#f39c12,color:#fff
    style GameOver fill:#c0392b,color:#fff
    style Credits fill:#3498db,color:#fff
```

## Autoload Reference Card (Final)

| Autoload | Module | Purpose |
|----------|--------|---------|
| SceneManager | 7 | Scene transitions with fade effects |
| InventoryManager | 12 | Item storage, add/remove, signals |
| GameManager | 20 | Game flags, world state tracking |
| QuestManager | 20 | Quest tracking, objective checking |
| PartyManager | 21 | Party roster, recruitment, stats |
| SaveManager | 22 | Save/load game state to JSON |
| MusicManager | 24 | BGM crossfading, battle music, SFX, audio settings boot |
| **PauseMenu** | **25** | **Global pause menu (UI autoload)** |

## Engineering Contract

`PauseMenu` is a persistent UI autoload (`CanvasLayer` layer `50`) governing pause gating (`pause_allowed` group), submenu delegation (`inventory_screens`, `equipment_panels`, `quest_logs`), and modal settings, while `TitleScreen`, `GameOver`, `Ending`, and `Credits` act as scene-flow endpoints. Every modal overlay (`SaveSlotDialog`, `SettingsPanel`) guarantees a cancellation path (`slot == 0`, `closed` signal) that frees wrapper containers and restores focus, while `Ending` and `Credits` guard against duplicate scene-change calls via `_is_leaving`. Starting a New Game resets all mutable autoloads and loads fresh character definitions via `ResourceLoader.CACHE_MODE_IGNORE`.

## Engine Gotcha

**Escape does nothing on the Pause Menu, or background music stops when you pause:** By default, nodes use `PROCESS_MODE_INHERIT`, which stops processing (`_process`, `_unhandled_input`, and bound `Tween`s) whenever `get_tree().paused = true`. Set `process_mode = Node.PROCESS_MODE_ALWAYS` on `PauseMenu`, `SceneManager`, `MusicManager`, and every pause-capable submenu (`InventoryScreen`, `EquipmentPanel`, `QuestLog`) so UI input, scene fades, and music continue working while gameplay is frozen.

## What We've Learned

- The **title screen** initializes fresh state across all autoloads and `CACHE_MODE_IGNORE` character resources for New Game, or opens `SaveSlotDialog` for Continue.
- **Process mode inheritance** cascades down the tree from `SceneTree` unless a branch overrides it with `PROCESS_MODE_ALWAYS` or `PROCESS_MODE_WHEN_PAUSED`.
- The **pause menu** gates itself to `pause_allowed` gameplay scenes and opens Inventory, Equipment, and Quest Log through their public `open_from_pause()` APIs.
- **Modal cleanup and focus restoration** (`panel.closed` freeing `CenterContainer`, plus re-focusing buttons after cancel) keep keyboard and gamepad navigation intact.
- **Game Over** fades out battle music and lets the player load a saved slot or return to the title screen instead of dropping progress.
- **Ending and Credits** guard against double transitions (`_is_leaving`) and wait one `process_frame` so `Label.size.y` is measured before tweening.

## What You Should See

- Game launches to the title screen with **New Game** focused (and **Continue** disabled if no saves exist)
- "New Game" starts fresh in Willowbrook with Aiden, 3 Potions, and 100 gold, even after playing and quitting to title
- "Continue" opens `SaveSlotDialog` and loads the selected save (and canceling restores focus to Continue)
- "Settings" opens centered over the title or pause screen, updates volume live, and cleans up cleanly when closed
- Escape opens the pause menu during gameplay scenes, but not on title, battle, game over, ending, or credits screens
- Defeating the Crystal Guardian shows the ending and scrolling credits, returning cleanly to the title screen
- Losing a battle fades out battle music and opens the Game Over screen with Load Last Save and Return to Title

## Next Module

The game loop is closed from start to finish. In **Module 26: Finish Line**, we'll run a full playtest walkthrough, profile performance and orphan nodes in the Debugger, export Crystal Saga as a standalone build, and map out where to take your JRPG architecture next.
