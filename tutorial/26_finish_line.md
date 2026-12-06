# Module 26: Finish Line (Polish, Export, and Next Steps)

## What We Have

Crystal Saga is a playable JRPG vertical slice with a complete start-to-credits loop. Let that sink in. Across twenty-five modules, you've built:

- A tile-based overworld with three connected areas
- An animated player character with an enum state machine
- Scene transitions with fade effects
- NPCs with dialogue, a typewriter text effect, and branching choices
- A data-driven architecture using custom `Resource` classes
- An inventory system with consumable items
- A turn-based battle system with a node-based state machine
- Player actions: attack, defend, item use, and a disabled Magic slot reserved for a future ability system
- Enemy AI with three behavior personalities
- Random encounters with weighted probability
- A dungeon with treasure chests, a save crystal, and a boss fight
- XP, leveling, stat growth, and loot drops
- A quest system with game flags and reactive dialogue
- Party management with a recruitable companion
- Equipment that modifies combat stats
- Shops and an inn
- Save and load with JSON serialization
- Background music with crossfading and one-shot SFX via audio buses
- A title screen, pause menu, Game Over screen, ending, and scrolling credits

Crystal Saga is a tutorial JRPG vertical slice rather than a commercial 40-hour campaign, yet every major RPG subsystem is wired and its architecture scales cleanly as you add content.

```mermaid
graph TD
    Title["Title Screen"]
    Explore["Explore Overworld\nWillowbrook and Whisperwood"]
    Dungeon["Crystal Cavern\nsave crystal, treasure, encounters"]
    Battle["Battle\nrandom encounters and Boss Fight"]
    Result{"Battle result"}
    Victory["Victory\nXP, gold, loot"]
    BossWin["Boss Defeated\nEnding and Credits"]
    Defeat["Game Over"]
    LoadSave["Load Save"]
    Systems["Persistent autoloads\nScene, game flags, inventory,\nparty, quests, saves, music, pause"]

    Title -->|"New Game / Continue"| Explore
    Explore -->|"Exit Zone"| Dungeon
    Dungeon -->|"Encounter / BossTrigger"| Battle
    Battle --> Result
    Result -->|"Normal win"| Victory
    Victory --> Dungeon
    Result -->|"Boss win"| BossWin
    BossWin -->|"Credits finish / skip"| Title
    Result -->|Lose| Defeat
    Defeat -->|"Load Last Save"| LoadSave
    LoadSave --> Explore
    Defeat -->|"Return to Title"| Title
    Systems -. support .-> Explore
    Systems -. support .-> Dungeon
    Systems -. support .-> Battle

    style Title fill:#8e44ad,color:#fff
    style Battle fill:#e74c3c,color:#fff
    style Victory fill:#2ecc71,color:#fff
    style Defeat fill:#c0392b,color:#fff
    style BossWin fill:#f39c12,color:#fff
```

Intentional exclusions for this slice: Magic (`AbilityData`) remains a future extension, status effects are limited to the Defend-style temporary buff pattern, and the starter quest log shows active quests only. Those are natural next additions, not missing prerequisites for the title-to-credits loop.

## Playtesting Walkthrough

Play through Crystal Saga from start to finish and verify each checkpoint:

### 1. Title Screen
- [ ] Title screen appears on launch with **New Game** focused
- [ ] "New Game" starts with correct initial state (3 Potions, 100 gold, Aiden only)
- [ ] "Continue" is disabled when no saves exist, and opens `SaveSlotDialog` when saves exist

### 2. Willowbrook
- [ ] Player spawns in town center
- [ ] Town music plays
- [ ] Walking into NPCs shows the interaction prompt
- [ ] Shopkeeper opens the shop (buy Potions, equipment)
- [ ] Shopkeeper can buy from and sell to the player
- [ ] Innkeeper offers rest for 10 gold
- [ ] Elder Maren starts the Crystal Resonance quest
- [ ] Fynn mentions his lost pendant (starts quest)
- [ ] Lira can be recruited after two conversations

### 3. Whisperwood
- [ ] Music crossfades when entering the forest
- [ ] Scene transitions to and from Willowbrook work smoothly
- [ ] The forest reads clearly as an exploration connector, not a battle arena
- [ ] The pendant can be found in Whisperwood (the `PendantChest` you placed in Module 20); returning it to Fynn completes the Lost Pendant quest

### 4. Crystal Cavern
- [ ] Dungeon music plays
- [ ] Treasure chests give items and persist opened state across saves
- [ ] Save crystal saves the game
- [ ] Encounter zones trigger random battles
- [ ] Boss room door requires the Crystal Key (if you created this item; otherwise leave `required_item_id` empty)
- [ ] Crystal Guardian dialogue plays before the fight

### 5. Boss Battle
- [ ] Boss has higher stats and feels like a tougher fight
- [ ] Defeating the boss triggers the ending
- [ ] Losing a battle fades out music and opens the Game Over screen with Load Last Save and Return to Title options

### 6. Ending and Credits
- [ ] Ending text displays after defeating the Crystal Guardian
- [ ] Credits scroll centered across the screen and return to the title screen without double-firing
- [ ] "Continue" opens `SaveSlotDialog` and loads the selected save (if you saved before the boss)

### 7. Systems Integration
- [ ] Save/load preserves flags, quests, inventory, party stats, equipment, scene path, and player position
- [ ] Quest log shows correct objective states for active quests
- [ ] Equipment changes are reflected in battle stats
- [ ] Pause menu opens Inventory, Equipment, Quest Log, and Settings during gameplay while music keeps playing
- [ ] Pause menu stays inactive on battle, title, game over, ending, and credits screens
- [ ] Audio volume controls persist across restarts via `user://settings.cfg`

## Common Bugs and Fixes

### "Player walks through walls"
- **Cause:** `TileSet` tiles don't have physics collision painted on **Physics Layer 0**.
- **Fix:** Select the wall tiles in the `TileSet` Paint tab, choose **Physics Layer 0**, and paint their collision polygons.

### "Scene change crashes with null reference"
- **Cause:** Code runs on a node that was just freed during a scene swap (or a deferred `await` resumes after freeing).
- **Fix:** Guard async callbacks with `if not is_instance_valid(node): return`, and keep cross-scene transitions inside persistent autoloads like `SceneManager`.

### "Dialogue box doesn't advance"
- **Cause:** Input event was consumed earlier, or the `TransitionLayer` `ColorRect` is set to `MOUSE_FILTER_STOP`.
- **Fix:** Ensure `DialogueBox` uses `_unhandled_input()` with `get_viewport().set_input_as_handled()`, and verify `SceneManager`'s `ColorRect` has **Mouse → Filter = Ignore**.

### "Enemy HP goes negative"
- **Cause:** `take_damage()` doesn't clamp HP to zero.
- **Fix:** `current_hp = maxi(0, current_hp - actual_damage)`.

### "Save file loads wrong data"
- **Cause:** Resource paths changed after the save was written, or a save schema changed without `.get()` defaults.
- **Fix:** Keep `.tres` paths stable, use `.get("key", default)` in `from_save_data()`, and bump the save `"version"` field when migrating schemas.

### "Music plays over itself"
- **Cause:** `MusicManager.play_music()` doesn't return early when the requested track is already active.
- **Fix:** Check `if track_path == _current_track_path: return` before loading and crossfading.

### "Inventory shows stale data after using an item in battle"
- **Cause:** `_items` was mutated directly without emitting `inventory_changed`, or the inventory UI wasn't connected to `InventoryManager.inventory_changed`.
- **Fix:** Always mutate inventory through `InventoryManager` methods (`add_item()`, `remove_item()`, `use_item_on_member()`) so `inventory_changed` fires, and refresh slots on that signal.

## Performance Basics and Profiling

2D JRPGs are rarely GPU-bound, so performance work mostly means keeping per-frame scripting tidy and avoiding memory leaks across dozens of battle-to-overworld scene swaps.

### Quick Scripting Habits

- **Avoid empty `_process()` callbacks:** Nodes with `_process()` defined still incur a virtual dispatch every frame. Delete the template `_process()` method from scripts that only react to signals or input.
- **Cache node references with `@onready`:** Calling `get_node()` or `$Sprite` inside `_process()` walks the tree every frame. Cache references once at `@onready`.
- **Object pool for floating damage numbers:** If your game spawns dozens of damage popups in rapid multi-hit combos, consider reusing a small pool of `Label` nodes instead of calling `instantiate()` and `queue_free()` on every hit.
- **`TileMapLayer` optimization:** Large `TileMapLayer` grids with thousands of tiles are fast because Godot batches static tiles into rendering quadrants. Avoid calling `set_cell()` every frame in `_process()`, and note that Y-sorted `TileMapLayer` nodes (`YSortGroup/Objects`) sort tiles individually by Y position rather than batching into quadrants, so keep Y-sorted layers reserved for objects that actually overlap the player.

### Profiling and Leak Hunting in the Debugger

Before guessing why a transition stutters or memory creeps up, measure it in Godot's **Debugger** bottom panel while the game is running:

- **Profiler tab:** Click **Start** to record per-frame CPU time broken down by GDScript function. If a frame spikes, the Profiler pinpoints whether it came from your `_process()` code, physics, or audio.
- **Monitors tab:** Watch **FPS**, **Static Memory**, **Draw Calls**, and especially **Object → Orphan Nodes**. An *orphan node* is a `Node` that was created (or `remove_child()`ed) without being attached to the scene tree or freed via `queue_free()`. If your Orphan Nodes count climbs after every battle or Settings open/close, you found a leak (such as an unfreed wrapper container or looping `AudioStreamPlayer`).
- **ObjectDB Profiler tab (Godot 4.6):** Take a snapshot before entering a battle and another snapshot after returning to the dungeon, then diff them to spot leaked `Resource`s or `Node`s that survived scene cleanup.

> **See:** [Performance best practices](https://docs.godotengine.org/en/stable/tutorials/performance/general_optimization.html) and [The Profiler](https://docs.godotengine.org/en/stable/tutorials/scripting/debug/the_profiler.html), for measuring frame budgets and memory.

## Exporting the Game

Until you export, Crystal Saga only runs inside the Godot editor. Exporting packages your scenes, scripts, and assets into a standalone build anyone can launch without installing Godot, just as indie hits like *Cave Story* went from personal folder projects to downloadable executables.

### Step 1: Install Export Templates

Go to **Editor → Manage Export Templates → Download and Install**. Godot downloads the precompiled runtime templates for your installed engine version (`4.6.2`).

### Step 2: Create an Export Preset

1. Go to **Project → Export**.
2. Click **Add...** and choose your target platform (**Windows Desktop**, **macOS**, or **Linux**).
3. Set the preset name and **Export Path**.

### Step 3: Build

Click **Export Project** and choose where to save the build.

### Distribution and Runtime Pitfalls

Once you export a build, a few platform and filesystem differences catch almost every first-time Godot developer:

1. **Platform packaging differs by OS:**
   - **Windows & Linux** produce an executable alongside a `.pck` archive containing your game assets (or a single standalone binary if you toggle **Binary → Embed PCK** in the preset).
   - **macOS** produces a `.app` bundle (with the `.pck` tucked inside `Contents/Resources/`). If you share an unsigned `.app` over the internet, macOS Gatekeeper quarantines it as "damaged" or from an unidentified developer; for local playtests you can clear quarantine with `xattr -cr CrystalSaga.app`, and for public distribution you will need Apple Developer code signing and notarization.
2. **Non-resource files are stripped by default:** Godot exports `.tscn`, `.tres`, `.gd`, and imported assets automatically, but skips unrecognized files (like raw `.json` or `.txt` data tables) unless you add patterns like `*.json, *.txt` under the preset's **Resources → Filters to export non-resource files/folders**.
3. **Directory scanning breaks with `DirAccess`:** In an exported `.pck`, `.tscn` and `.tres` files are converted or remapped (`.remap` / `.import`), so scanning `res://data/items/` with `DirAccess` returns unexpected filenames or misses files. In Godot 4.4+, use `ResourceLoader.list_directory("res://data/items/")` instead, which returns the original editor filenames inside exported builds too.
4. **Always verify `user://` paths on exported builds:** `res://` is read-only after export, so saves and `settings.cfg` must stay under `user://`. To inspect or back up your exported saves on desktop OSes (or print `OS.get_user_data_dir()` in code), look in:
   - **Windows:** `%APPDATA%\Godot\app_userdata\[project_name]`
   - **macOS:** `~/Library/Application Support/Godot/app_userdata/[project_name]`
   - **Linux:** `~/.local/share/godot/app_userdata/[project_name]`

> **Spiral:** `user://` isn't just a save-system convention from Module 22 (`SaveManager`) and Module 24 (`ConfigFile`): it is a hard OS packaging boundary once `res://` is packed inside a read-only `.pck`.

> **See:** [Exporting projects](https://docs.godotengine.org/en/stable/tutorials/export/exporting_projects.html) and [File paths in Godot projects](https://docs.godotengine.org/en/stable/tutorials/io/data_paths.html), for export filters, `.pck` packaging, and `user://` paths.

## Balancing Your Game

You've built all the systems. Now comes the part that separates a frustrating game from a satisfying one: balance. No formula or system matters if the numbers don't feel right.

### Economy Balance

Your game has a gold economy: enemies drop gold, shops charge gold, inns cost gold. These form a loop:

```
Fight enemies → earn gold → buy equipment → fight harder enemies → earn more gold
```

Check this loop by doing the math on paper:

1. **How much gold does the player earn per dungeon run?** Average fights per run * average gold per fight. Across Crystal Cavern's encounter table (from Module 17: 3 Cave Bats = 9 gold, 2 Crystal Slimes = 12 gold, 1 Stone Golem = 15 gold), ~8 fights averages ~80-90 gold per run (roughly 64+ gold even on bat-heavy runs).
2. **How much does the starter upgrade set cost?** Iron Sword = 100 gold, Leather Armor = 80 gold (from Module 21). Total to equip one character = 180 gold.
3. **How many runs to afford a full equipment set?** `180 / ~80` = ~2 to 3 dungeon runs. That feels about right: the player can gear up without tedious grinding.

If the answer to #3 is "10+ runs," your economy is too tight. If it's "buy everything after one fight," equipment upgrades don't feel meaningful. Aim for 1-3 dungeon runs per gear tier.

The inn is a pressure valve. At 10 gold per rest versus ~9-15 gold per fight, healing between dungeon runs costs roughly one encounter's worth of gold, which is a fair tax.

### Combat Simulation

Here is a trick from professional RPG development: before playtesting manually, write a quick headless simulation and print the results. In Godot, you can run a snippet without creating a scene by using an `EditorScript` (**File → New Script**, inherit `EditorScript`, add `@tool`, and run with **File → Run** in the Script Editor, or `Cmd+Shift+X` / `Ctrl+Shift+X`):

```gdscript
@tool
extends EditorScript


func _run() -> void:
    var wins := 0
    var total_turns := 0
    for i in range(1000):
        var res := simulate_battle(10, 100, 3, 8, 35, 5)
        if res.player_won:
            wins += 1
        total_turns += res.turns
    print("Win rate: %.1f%%, Avg turns: %.1f" % [wins / 10.0, total_turns / 1000.0])


func simulate_battle(
    attacker_atk: int, attacker_hp: int, attacker_def: int,
    defender_atk: int, defender_hp: int, defender_def: int,
) -> Dictionary:
    var turns: int = 0
    var a_hp := attacker_hp
    var d_hp := defender_hp
    while a_hp > 0 and d_hp > 0:
        turns += 1
        d_hp -= maxi(1, attacker_atk - defender_def + randi_range(-2, 2))
        if d_hp <= 0:
            break
        a_hp -= maxi(1, defender_atk - attacker_def + randi_range(-2, 2))
    return {player_won = a_hp > 0, turns = turns, remaining_hp = a_hp}
```

Run it 1,000 times with your actual stat values and check:
- **Win rate against regular enemies** should be 85-95%. Below 80% means the player will wipe too often. Above 98% means fights have no tension.
- **Average turns to win** should be 2-4 for regular enemies. Longer and fights feel like a slog; shorter and enemies are just XP piñatas with no threat.
- **Remaining HP** after a fight tells you how many consecutive fights the player can survive before needing a Potion or Inn rest.

## Where to Go from Here

Crystal Saga is a foundation. Here is what you can build next, in rough order of complexity:

### More Content (Easy)
- New areas, NPCs, and quests using the existing systems
- More enemy types and encounter groups
- Additional items and equipment
- Extended dialogue for existing NPCs

### Status Effects System (Medium)
Generalize the Defend buff from Module 15 into a full system. The modifier pattern from Module 21 is the natural foundation: each status effect is a modifier with a duration.
- **Poison:** Lose HP each turn (3 turns). Implement as a tick effect that fires in `CheckResult`.
- **Sleep:** Skip turn, wakes on damage. Implement by intercepting the turn in `TurnStart`.
- **Stun:** Skip one turn. Same interception, auto-clearing after one skip.
- **Regen:** Heal HP each turn. Tick effect, opposite of Poison.
- **Buff/Debuff:** Temporary stat modifiers (the `add`/`mult` pattern from Module 21). Use unique IDs to prevent stacking the same buff twice; re-casting refreshes duration instead of doubling the bonus.

### Elemental Weakness / Resistance (Medium)
Add elements to a future `AbilityData` resource and to `EnemyData`:
- Fire, Ice, Lightning, Earth, Light, Dark
- Weakness = `2.0x` damage, Resistance = `0.5x` damage
- Gives players a tactical reason to switch targets and spend MP

### Limit Breaks (Medium)
Special abilities that charge as a character takes damage:
- A limit gauge filling from 0 to 100
- At 100, unlocking a character's signature ability

### Advanced Dialogue (Medium-Hard)
- Animated speaker portraits during dialogue
- BBCode text effects (`[shake]`, `[wave]`, color tags)
- Cutscene choreography with camera pans and character movement

### More Party Members (Medium)
Each new companion needs a `CharacterData` `.tres`, an `NPCData` `.tres` (if recruited in the world), and a recruitment flag. `PartyManager` and `SaveManager` already handle variable-length rosters.

### Procedural Dungeons (Hard)
Generate cave layouts from small `TileMapLayer` room templates connected by corridors, placing chests and encounters procedurally.

### Controller Support Polish (Easy-Medium)
- Detect connected controller type (Xbox, PlayStation, Switch)
- Show matching button prompts in UI
- Tune analog stick deadzones and add hit vibration

### Mobile Export (Medium)
- Touch controls (virtual D-pad and action buttons)
- Responsive scaling across phone aspect ratios and safe areas

> **Spiral:** Notice how every major extension—status effects, elemental magic via `AbilityData`, and new party members—reuses the exact three pillars you built across Parts I–VI: `Resource` definitions, node/enum state machines, and decoupled autoload singletons.

## Recommended Resources

### Learning
- **[GDQuest](https://www.gdquest.com/):** High-quality Godot tutorials and open-source demos
- **[KidsCanCode](https://kidscancode.org/godot_recipes/):** Godot recipes and patterns
- **[Official Godot docs](https://docs.godotengine.org/):** The primary API and architecture reference cited throughout this series
- **[Godot community forums](https://forum.godotengine.org/):** Help and discussion

### Assets
- **[Kenney](https://kenney.nl/):** Free, public-domain 2D/3D game assets and audio
- **[OpenGameArt](https://opengameart.org/):** Community-contributed free art and music
- **[itch.io asset packs](https://itch.io/game-assets):** Free and paid 2D art, including JRPG sprite and tileset packs
- **[Time Fantasy](https://finalbossblues.com/timefantasy/):** Commercial JRPG tile and sprite packs

### Tools
- **[Aseprite](https://www.aseprite.org/):** Pixel art and sprite-sheet editor
- **[Tiled](https://www.mapeditor.org/):** External tilemap editor
- **[Audacity](https://www.audacityteam.org/):** Free cross-platform audio editor

## Engineering Contract

This capstone module audits existing runtime state rather than introducing new autoloads. It establishes the end-to-end verification checklist, Debugger profiling workflow, export packaging steps, and economy/combat balance checks. Every core loop path (title, exploration, combat, save/load, audio, Game Over recovery, and ending/credits) connects cleanly without dead ends, and all runtime persistence stays under `user://` while exported `res://` packages remain read-only.

## Engine Gotcha

**Saves work in the editor, then silently fail or `DirAccess` finds zero items after export:** Inside an exported `.pck` or `.app`, `res://` is completely read-only and resources are remapped (`.remap`/`.import`). Always write runtime saves and settings to `user://`, use `ResourceLoader.list_directory()` instead of `DirAccess` to scan resource folders, and add non-resource extensions (`.json`, `.txt`) to your export preset's include filters before testing the standalone build separately from the editor.

## What We've Learned

- A finished game is more than isolated features: title, save/load, audio, ending, and Game Over recovery must all connect cleanly.
- Playtesting follows the player's actual journey rather than the order systems were built.
- Godot's **Profiler**, **Monitors** (especially **Orphan Nodes**), and **ObjectDB Profiler** catch frame spikes and leaked nodes/resources across repeated scene swaps.
- Exporting has real platform rules: macOS `.app` bundles and Gatekeeper, **Embed PCK**, non-resource export filters, `ResourceLoader.list_directory()`, and read-only `res://` vs `user://`.
- Paper economy math and headless `EditorScript` combat simulations let you tune difficulty in seconds instead of grinding manually.

## What You Should See

After working through this module, Crystal Saga should pass the entire playtesting walkthrough above:

- The title screen loads with New Game, Continue, and Settings buttons
- New Game starts in Willowbrook with Aiden, 3 Potions, and 100 gold
- You can explore all three areas, talk to NPCs, complete quests, recruit Lira, buy gear, and save at the crystal
- Random encounters trigger in Crystal Cavern, leading to turn-based battles
- Defeating the Crystal Guardian plays the ending and credits before returning to the title screen
- Losing a battle opens the Game Over screen with Load Last Save and Return to Title
- Continue opens `SaveSlotDialog` and restores saved state, while audio volumes persist via `user://settings.cfg`
- The project exports to a standalone build that runs cleanly outside the Godot editor

If any checkpoint fails, check the Common Bugs section above and the troubleshooting tables in the review modules (08, 13, 19, 23, 27).

## What You've Accomplished

You started with an empty Godot project and a blinking cursor. Twenty-six modules later, you have:

- **Thousands of lines of GDScript** across scenes, resources, and state machines
- **8 autoloads** managing global state and UI (`SceneManager`, `InventoryManager`, `GameManager`, `QuestManager`, `PartyManager`, `SaveManager`, `MusicManager`, `PauseMenu`)
- **3 game areas** built with layered `TileMapLayer` maps
- **A turn-based battle system** with node states, AI, and tweened feedback
- **Interlocking RPG systems** (inventory, quests, party, equipment, shops, save/load, audio)
- **A complete tutorial JRPG vertical slice** with a beginning, middle, and end

More importantly, you've internalized the **patterns** that scale. State machines drive player movement, combat phases, quests, and dialogue. Custom `Resource` classes separate data from behavior. Autoload singletons and signals wire global systems without tight coupling. These patterns repeat across every genre you will build next.

## Closing Thoughts

JRPGs are a labor of love. They demand patience: wiring systems, shaping dungeons, writing dialogue, balancing numbers, and playtesting every seam together. They are also one of the most rewarding genres to build, because every subsystem feeds the others until the whole world feels alive.

Crystal Saga is compact by commercial standards, but its architecture is solid enough to grow: more towns, deeper dungeons, new party members, magic spells, and richer stories all plug straight into what you already built.

## Next Module

In **Module 27: Part VI Review and Cheat Sheet**, we'll consolidate Part VI's audio, game-flow, export, and final architecture patterns into a quick-reference capstone—and test your architectural instincts before you strike out on your own.

The most important thing you can do now is **keep building**. Pick one idea from "Where to Go from Here" that excites you, ship it, then pick the next. Good luck—the world always needs more JRPGs.
