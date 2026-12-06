# Module 9: Resources, the Data Layer

## What We Have So Far

A connected two-area game world (Willowbrook and Whisperwood) with scene transitions, a SceneManager autoload, and a player character with animation and a state machine.

## What We're Building This Module

The data architecture that powers everything from here forward. We'll learn Godot's **Resource** system and create custom data types for items, characters, and NPC information, all editable in the Inspector, all saved as `.tres` files, all type-safe.

This might seem like a detour from "making the game," but it's not. Every system we build after this (dialogue, inventory, combat, quests) will use Resources as their data backbone. Getting this right now saves us from painful refactors later.

## What is a Resource?

Every RPG you have ever played runs on a hidden spreadsheet. When the original Final Fantasy team designed their game in 1987, they kept binders full of handwritten tables: which weapon gives +5 attack, which spell costs 8 MP, which enemy has 120 HP. The game code didn't contain those numbers directly; it read them from data tables. This separation of data from code is what let the designers tune balance without rewriting programs. Godot's Resource system is the modern version of those binders: a structured, editor-friendly way to define game data that your code reads at runtime.

A **Resource** is Godot's universal data container. You've already used several without thinking about it:

- The `SpriteFrames` you built in Module 6 is a Resource
- The `TileSet` from Module 5 is a Resource
- The `RectangleShape2D` on your `CollisionShape2D` is a Resource
- Even GDScript files (`.gd`) are Resources

Notice where `Resource` sits in Godot's class hierarchy: it inherits from **`RefCounted`**, not `Node`. Like smart pointers (`shared_ptr` in C++ or reference-counted objects in Swift/Python), a `Resource` is automatically freed when nothing holds a reference to it, so you never call `queue_free()` on one. Unlike Nodes, Resources:

- Are not part of the scene tree and have no `_ready()` or `_process()` lifecycle
- Can be shared across multiple nodes (the same `TileSet` used by four `TileMapLayer`s)
- Can be saved to disk as `.tres` files (human-readable text) or `.res` files (binary)
- Can be loaded and unloaded at any time, and edited directly in the Inspector

```mermaid
graph TD
    Obj["Object\n(base of everything)"]
    Node["Node\n🌳 In scene tree\n_ready(), _process(), queue_free()"]
    Ref["RefCounted\n♻️ Reference-counted\nAuto-freed when unreferenced"]
    Res["Resource\n📦 Data container\nSaved as .tres"]
    
    Obj --> Node
    Obj --> Ref
    Ref --> Res
    
    Node --> N2D["Node2D, Control,\nCharacterBody2D..."]
    Res --> Custom["ItemData, CharacterData,\nNPCData, TileSet..."]
    
    style Node fill:#3498db,color:#fff
    style Ref fill:#16a085,color:#fff
    style Res fill:#e67e22,color:#fff
    style N2D fill:#2980b9,color:#fff
    style Custom fill:#d35400,color:#fff
```

> **Spiral:** Remember `SpriteFrames` (Module 6) and `TileSet` (Module 5)? Those were your first Resources: pure data containers plugged into Nodes (`AnimatedSprite2D` and `TileMapLayer`) that know how to render them.

> **See:** [Resources](https://docs.godotengine.org/en/stable/tutorials/scripting/resources.html), the official guide to Godot's Resource system.

> **See:** [Resource class](https://docs.godotengine.org/en/stable/classes/class_resource.html), the full API reference.

## Why Resources Over Dictionaries

Before we write our first custom Resource class, a natural question comes up for any software engineer: "Why not just use a `Dictionary` (or JSON) for item stats?" You certainly can, and many tutorials do. Think of a custom `Resource` class as a **typed dataclass or protobuf schema** that also ships with a built-in editor UI and serialization format:

| Feature | Dictionary | Resource |
|---------|-----------|----------|
| Editor integration | None (must edit in code) | Full Inspector UI |
| Type safety | None (any key, any value) | Typed `@export` properties |
| Autocompletion | None | Full IDE support |
| Reference & caching | Reference type (manual sharing) | Reference type + global `ResourceLoader` path cache |
| Saving to disk | Manual JSON serialization | Built-in `.tres`/`.res` format |
| Validation | Manual checking | Editor validates types and enum values |

Both `Dictionary` and `Resource` are passed by reference in GDScript, so neither copies on assignment. What `Resource` adds is schema enforcement, IDE autocompletion, Inspector dropdowns, and automatic disk serialization. Game designers (including future you) can tune item stats, enemy HP, and quest rewards in the Inspector without touching code.

## Custom Resource Classes

Let's turn that schema idea into concrete data types for Crystal Saga. Instead of packing raw dictionaries into scripts, we'll define structured Resource classes with named, typed fields that both GDScript and the Godot editor understand.

### Defining a Resource Class

First, create two new folders for our data architecture: `res://resources/` (for Resource class definitions) and `res://data/` with subdirectories `items/` and `characters/` (for data instances). Right-click in the FileSystem dock → **New Folder** to create each.

Create a new file at `res://resources/item_data.gd`:

```gdscript
extends Resource
class_name ItemData
## Data definition for an inventory item.

enum ItemType { CONSUMABLE, EQUIPMENT, KEY_ITEM }
enum EquipSlot { NONE, WEAPON, ARMOR, ACCESSORY }

@export var id: String = ""  ## Unique identifier; match the .tres filename (e.g., "potion")
@export var display_name: String = ""
@export_multiline var description: String = ""
@export var icon: Texture2D  ## Leave empty for now; we'll add item icons later
@export var item_type: ItemType = ItemType.CONSUMABLE
@export var equip_slot: EquipSlot = EquipSlot.NONE

@export_group("Consumable Effects")
@export var hp_restore: int = 0
@export var mp_restore: int = 0

@export_group("Equipment Stats")
@export var attack_bonus: int = 0
@export var defense_bonus: int = 0
@export var speed_bonus: int = 0

@export_group("Economy")
@export var buy_price: int = 0
@export var sell_price: int = 0
```

Save this script, and Godot immediately registers `ItemData` globally via `class_name ItemData`, making it appear as a native type in type hints, autocompletion, and the "Create New Resource" dialog. Every `@export` property becomes a typed Inspector field: `@export_group("...")` organizes related fields under collapsible headers with zero runtime cost, `@export_multiline` swaps in a multiline text box for descriptions, and exported `enum` fields render as dropdown menus so typos are impossible.

> **See:** [GDScript exports](https://docs.godotengine.org/en/stable/tutorials/scripting/gdscript/gdscript_exports.html), covering `@export`, `@export_group`, `@export_multiline`, and enum exports.

## A Warning About Resources and Shared References

Because Resources are reference-counted objects backed by **`ResourceLoader`'s path cache**, loading the same `.tres` file in two places returns the **exact same object pointer in memory**. Godot caches loaded resources by `resource_path` so 50 goblins don't allocate 50 duplicate copies of the same texture or config. If one script mutates a field on a cached Resource (e.g., `item.hp_restore = 99`), every other holder of that `.tres` sees `99` too.

This is ideal for read-only definitions (item stats, enemy templates), and dangerous for per-instance mutable state (two party members leveling up or equipping gear independently). When you need an independent copy in code, call `resource.duplicate()`:

```gdscript
var my_copy: ItemData = shared_item.duplicate()
my_copy.hp_restore = 99  # Only affects my_copy, not the original
```

<figure>
  <img src="diagrams/m09-resource-cache.svg" alt="Memory pointer diagram showing ResourceLoader's path-keyed cache returning the same shared aiden.tres (CharacterData) instance under CACHE_MODE_REUSE, cloning an independent copy via item.duplicate(true), and loading a pristine aiden.tres instance from disk with ResourceLoader.CACHE_MODE_IGNORE" width="800" height="956" loading="lazy">
  <figcaption><code>ResourceLoader</code> caches loaded <code>.tres</code> files by path so callers share one object in memory unless you explicitly clone with <code>duplicate()</code> or bypass the cache with <code>CACHE_MODE_IGNORE</code>.</figcaption>
</figure>

Keep one nuance in mind as our data model grows: `duplicate()` (default `subresources = false`) performs a **shallow copy**. Scalar fields (`int`, `String`) are independent, while nested `Array`, `Dictionary`, or sub-resource properties still point to the same underlying containers unless you pass `duplicate(true)` (or `duplicate_deep()` for nested sub-resources). Also, if you ever attach a custom Resource directly inside a `.tscn` scene and want each scene instance to own its own copy, enable **Resource → Local to Scene** (`resource_local_to_scene`) in the Inspector.

At runtime, treat `.tres` definitions as immutable unless you intentionally want a global edit. We'll revisit `ResourceLoader`'s path cache starting in Module 22 (and again in Module 25) when we bypass the cache with `ResourceLoader.CACHE_MODE_IGNORE` to give a New Game or loaded save a pristine `CharacterData` instance.

<div class="interactive-widget" data-widget="resource-cache-lab">
  <p>Interactive ResourceLoader heap cache and duplicate lab requires JavaScript.</p>
</div>

## Creating `.tres` Files

Now that we have the `ItemData` class, we'll create actual items.

### Method 1: In the Inspector

1. In the FileSystem dock, right-click on a folder (e.g., `res://data/items/`).
2. Choose **New Resource**.
3. Search for `ItemData` in the type list.
4. Click **Create**.
5. A new `.tres` file appears. Name it `potion.tres`.
6. Select it. The Inspector shows all the `@export` fields.
7. Fill in the values.

### Method 2: In Code (for testing)

```gdscript
var potion := ItemData.new()
potion.id = "potion"
potion.display_name = "Potion"
potion.description = "Restores 50 HP."
potion.item_type = ItemData.ItemType.CONSUMABLE
potion.hp_restore = 50
potion.buy_price = 25
potion.sell_price = 10
```

### Crystal Saga Items

Let's create four starter items in `res://data/items/`: two consumables (for the inventory system in Module 12) and two pieces of gear (for shops and equipment in Module 21). Right-click `res://data/items/` → **New Resource** → `ItemData` for each:

**`potion.tres`** (ItemData)
- id: "potion"
- display_name: "Potion"
- description: "Restores 50 HP to one ally."
- item_type: CONSUMABLE
- hp_restore: 50
- buy_price: 25, sell_price: 10

**`ether.tres`** (ItemData)
- id: "ether"
- display_name: "Ether"
- description: "Restores 20 MP to one ally."
- item_type: CONSUMABLE
- mp_restore: 20
- buy_price: 50, sell_price: 20

**`iron_sword.tres`** (ItemData)
- id: "iron_sword"
- display_name: "Iron Sword"
- description: "A sturdy blade forged in Willowbrook."
- item_type: EQUIPMENT
- equip_slot: WEAPON
- attack_bonus: 5
- buy_price: 100, sell_price: 40

**`leather_armor.tres`** (ItemData)
- id: "leather_armor"
- display_name: "Leather Armor"
- description: "Light protection for the road ahead."
- item_type: EQUIPMENT
- equip_slot: ARMOR
- defense_bonus: 3
- buy_price: 80, sell_price: 30

## Canonical IDs

Stable IDs are part of the game's data contract. Scenes, quests, save files, and dialogue code all compare these strings, so pick an ID once and keep it consistent. As you create data throughout the tutorial, use this registry:

| Category | Resource/File | Canonical ID |
|----------|---------------|--------------|
| Item | `potion.tres` | `potion` |
| Item | `ether.tres` | `ether` |
| Item | `iron_sword.tres` | `iron_sword` |
| Item | `leather_armor.tres` | `leather_armor` |
| Item (key item) | `pendant.tres` (added in Module 20) | `pendant` |
| Character | `aiden.tres` | `aiden` |
| NPC | `shopkeeper.tres` | `shopkeeper` |
| NPC | `innkeeper.tres` | `innkeeper` |
| NPC | `elder_maren.tres` | `elder_maren` |
| NPC | `fynn.tres` | `fynn` |
| Quest | `crystal_resonance.tres` | `crystal_resonance` |
| Quest | `lost_pendant.tres` | `lost_pendant` |
| Enemy | `crystal_guardian.tres` | `crystal_guardian` |
| World object | Pendant chest in Whisperwood | `pendant_chest` |

If a later module asks you to create or update one of these resources, keep the ID exactly as shown. The `.tres` filename and `id` should usually match.

## `preload()` vs `load()`, and When to Use Each

There are two ways to load resources in code:

### `preload()`

```gdscript
const POTION := preload("res://data/items/potion.tres")
```

- Loads at **parse/compile time**: Godot loads the resource when compiling the script and holds a reference to it (it doesn't inline raw bytes into the `.gd` text file).
- The path must be a **string literal** (no variables).
- **Fast** at runtime because the resource is already in memory before the script executes.
- Use for resources you always need: UI textures, commonly used items, sound effects.

### `load()`

```gdscript
var item: ItemData = load("res://data/items/" + item_id + ".tres") as ItemData
```

- Loads at **runtime**: the resource is read from disk when the line executes.
- The path can be a **variable** (dynamic paths).
- Slightly slower the first time (`ResourceLoader` caches it by path after the first load).
- Use for resources loaded dynamically: items based on player inventory, enemies based on encounter data.

### The Null-Check Pattern

`load()` returns `null` if the path is wrong, and GDScript's `as ItemData` safe cast also evaluates to `null` if the file exists but holds the wrong Resource type (without `as`, assigning a mismatched type raises a runtime type error). Always guard the result:

```gdscript
var item: ItemData = load(path) as ItemData
if item == null:
    push_error("Failed to load item: " + path)
    return
```

This pattern turns missing paths or mistyped `.tres` files into a clear error log instead of a null-dereference crash.

> **Note:** `preload()` produces a compile-time error if the path is wrong, so it doesn't need a null check. `load()` fails silently (returns `null`), so always check.

## CharacterData Resource

Next, a Resource for character stats:

```gdscript
extends Resource
class_name CharacterData
## Base data for a party member or NPC.

@export var id: String = ""
@export var display_name: String = ""
@export var portrait: Texture2D
@export var overworld_sprite: SpriteFrames

@export_group("Base Stats")
@export var max_hp: int = 100
@export var max_mp: int = 20
@export var attack: int = 10
@export var defense: int = 8
@export var speed: int = 10
@export var level: int = 1

@export_group("Growth per Level")
@export var hp_growth: int = 12
@export var mp_growth: int = 4
@export var attack_growth: int = 2
@export var defense_growth: int = 1
@export var speed_growth: int = 1

# Runtime state (set in code, not in the Inspector)
var current_xp: int = 0
var current_hp: int = 0
var current_mp: int = 0
```

Save this as `res://resources/character_data.gd`.

These last three variables are intentionally **not** `@export` values. They are runtime state, not authoring data. You still set Aiden's starting stats in the Inspector, but the game tracks "how much HP does Aiden have right now?" and "how much XP has he earned toward the next level?" in these plain variables while the game is running. A value of `0` means "not initialized yet"; later modules will treat that as "start at max HP/MP" for a fresh run.

> **Warning:** Always set the `id` field on every `.tres` file. The inventory system (Module 12) uses `id` to match and stack items. If two items share an `id` (or both are left empty), they'll stack together as the same item.

Create the hero's data at `res://data/characters/aiden.tres`:
- id: "aiden"
- display_name: "Aiden"
- max_hp: 120, max_mp: 15
- attack: 12, defense: 8, speed: 10
- hp_growth: 15, attack_growth: 3

We'll create Lira's data (the mage companion) in Module 21 when we implement party recruitment.

## NPCData Resource

NPCs need data too: their name, sprite, and what they say.

```gdscript
extends Resource
class_name NPCData
## Data for a non-player character in the overworld.

@export var id: String = ""
@export var display_name: String = ""
@export var sprite_frames: SpriteFrames
@export var facing_direction: Vector2 = Vector2.DOWN

@export_group("Dialogue")
@export var dialogue_lines: Array[String] = []
```

Save as `res://resources/npc_data.gd`.

This is a simple version. We'll replace `dialogue_lines: Array[String]` with a proper `DialogueLine` Resource in Module 11. When we do, you'll need to re-edit the NPC `.tres` files to use the new dialogue format, so keep your text values handy. But even this simple version is better than hardcoding NPC names and text in each scene.

> **Spiral:** We'll upgrade `NPCData` in Module 11 by replacing `dialogue_lines: Array[String]` with an array of custom `DialogueLine` Resources, nesting one Resource inside another.

## The Three-File Pattern & Data-Driven Mindset

RPGs are content-heavy systems. Dragon Quest XI has over 300 items, 200 monsters, and dozens of characters sharing the same rules with different stats. If every Potion needed its own function and every Slime needed its own script, the codebase would drown in special cases. Separating schema, data, and consumer lets a designer add a new healing herb by creating one `.tres` file with zero code changes:

```
1. Resource Class (.gd)     →  defines the schema
2. Data Instance (.tres)    →  holds specific values
3. Consumer Script (.gd)    →  executes logic against the schema
```

For items:
```
resources/item_data.gd        →  defines what an item IS (name, type, stats)
data/items/potion.tres        →  a specific item (Potion, 50 HP, 25 gold)
autoloads/inventory_manager.gd →  manages the player's collection of items (Module 12)
```

For characters:
```
resources/character_data.gd   →  defines what a character IS (stats, growth)
data/characters/aiden.tres    →  a specific character (Aiden, 120 HP, sword user)
resources/battler_data.gd     →  wraps CharacterData for battle stats (Module 14)
autoloads/party_manager.gd    →  tracks the party roster and progression (Module 21)
```

```mermaid
graph TD
    subgraph "1. Class Definition (.gd)"
        RC["ItemData\nextends Resource\nclass_name ItemData\n@export var id\n@export var hp_restore"]
    end
    subgraph "2. Data Instance (.tres)"
        DI["potion.tres\nid: potion\nhp_restore: 50\nbuy_price: 25"]
    end
    subgraph "3. Consumer Script (.gd)"
        CS["inventory_manager.gd\nfunc use_item(item):\n  heal(item.hp_restore)"]
    end

    RC --> |"defines structure"| DI
    DI --> |"read at runtime"| CS

    style RC fill:#3498db,color:#fff
    style DI fill:#e67e22,color:#fff
    style CS fill:#2ecc71,color:#fff
```

In practice, that separation looks like this:

```gdscript
# Logic-driven (data baked into code):
func use_potion(target: CharacterData) -> void:
    target.current_hp = min(target.current_hp + 50, target.max_hp)
    print("Restored 50 HP!")

# Data-driven (code reads data):
func use_item(item: ItemData, target: CharacterData) -> void:
    target.current_hp = min(target.current_hp + item.hp_restore, target.max_hp)
    print("Restored " + str(item.hp_restore) + " HP!")
```

The first version needs a new function for every item; the second works for Potion (50 HP), Hi-Potion (150 HP), or Elixir alike because `hp_restore` drives the behavior. Note that `current_hp` is runtime state on `CharacterData`, not serialized in `.tres`: Module 14 reads it to seed battle HP/MP, and from Module 18 onward we carry it forward between scenes. Whenever you catch yourself writing a giant `match` statement on item names or enemy types, that's your cue to push those differences into a Resource field.

## Project Organization

Here's our growing file structure:

```
CrystalSaga/
├── autoloads/
│   ├── scene_manager.tscn
│   └── scene_manager.gd
├── data/
│   ├── characters/
│   │   └── aiden.tres
│   └── items/
│       ├── potion.tres
│       ├── ether.tres
│       ├── iron_sword.tres
│       └── leather_armor.tres
├── player/
│   ├── player.tscn
│   └── player.gd
├── resources/
│   ├── item_data.gd
│   ├── character_data.gd
│   └── npc_data.gd
├── scenes/
│   ├── willowbrook/
│   │   └── willowbrook.tscn
│   ├── whisperwood/
│   │   └── whisperwood.tscn
│   └── exit_zone.gd
└── tilesets/
    └── town_tileset.tres
```

Notice the pattern: `resources/` holds class definitions, `data/` holds instances. This keeps things clean as the project grows to dozens of items and characters.

## Engineering Contract

In this module, the data layer owns the schemas (`ItemData`, `CharacterData`, `NPCData`) and `.tres` definitions under `res://data/`, exposing stable string IDs and paths that inventory, dialogue, party, quest, and save systems depend on. Because `ResourceLoader` caches loaded `.tres` files by path, every caller receives a shared `RefCounted` object: read definitions freely, call `duplicate()` or bypass the cache later for per-instance mutable copies, and always guard `load()` with a null check before dereferencing.

## Engine Gotcha

If you mutate a cached `.tres` Resource at runtime (like changing `potion.hp_restore` or leveling up a cached `aiden.tres` directly), every system holding that loaded resource sees the change, and those edits even survive scene swaps until the resource is unloaded or reloaded with `CACHE_MODE_IGNORE`.

## What We've Learned

- **Resources** inherit from `RefCounted` (not `Node`), so they are reference-counted data containers outside the scene tree with Inspector UI and `.tres` serialization.
- **Custom Resource classes** use `class_name` and `@export` (`@export_group()`, `@export_multiline`, enums) to give you typed, editor-validated data schemas.
- **`ResourceLoader` caches by `resource_path`**, so `duplicate()` (shallow) or `duplicate(true)` / `CACHE_MODE_IGNORE` is required whenever runtime state shouldn't leak across holders.
- **`preload()`** resolves at compile time (string literals only); **`load()`** resolves dynamically at runtime and pairs with `as Type` plus a null check.
- The **three-file pattern** separates schema (`.gd`), data (`.tres`), and behavior (consumer `.gd`).

## What You Should See

After this module:
- `ItemData`, `CharacterData`, and `NPCData` appear in the "Create New Resource" dialog
- Selecting a `.tres` file shows its typed properties in the Inspector
- Properties have appropriate editors: dropdowns for enums, texture pickers for `Texture2D`, multiline for descriptions
- No visual changes to the game yet. This module builds the foundation for everything that follows

## Next Module

We have data types. In **Module 10: NPCs and Interaction**, we'll use `NPCData` to populate Willowbrook with characters the player can approach and talk to. We'll build the interaction system: detecting nearby NPCs, showing a prompt, and handling the interaction input.
