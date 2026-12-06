# Module 6: Bringing the Player to Life

## What We Have So Far

A tiled town (Willowbrook) with collision, a camera that follows the player, and physics-based movement. But the player is still the Godot icon, sliding around without animation.

## What We're Building This Module

A fully animated player character with four-directional walk cycles, a proper state machine to manage behavior, and Y-sorting for correct depth rendering. By the end, the player character will have proper walk cycles and depth sorting. It'll look like an actual JRPG.

## Sprite Sheets and Walk Cycles

JRPG characters are typically drawn as **sprite sheets**, single images containing all animation frames arranged in a grid. A standard 4-direction character has frames like this:

```
Row 0: Walk Down:  frame 0, 1, 2, 3
Row 1: Walk Left:  frame 0, 1, 2, 3
Row 2: Walk Right: frame 0, 1, 2, 3
Row 3: Walk Up:    frame 0, 1, 2, 3
```

Each row is a direction, each column is a frame of the walk animation. Most JRPG characters use 3-4 frames per direction.

You have two options for the character sprite. **Option A** is fastest and works without downloading anything. **Option B** looks better if you have time.

### Option A: Godot Icon Fallback (recommended for first playthrough)

Use Godot's built-in `icon.svg` as your character sprite. This is the fastest way to keep moving without downloading external art. You'll still complete the node swap, feet-only hitbox resize, and `SpriteFrames` setup right below, then follow the **"Adding Single-Frame Animations (Option A)"** subsection to populate all 8 animations (`idle_down`, `idle_up`, `idle_left`, `idle_right`, `walk_down`, `walk_up`, `walk_left`, `walk_right`) with `icon.svg`. The walk animations won't visually animate, but the state machine code works identically, and you can drop in real art later.

### Option B: Download a sprite sheet

Download a free 4-direction character sprite sheet from one of these sources:

1. Browse [kenney.nl/assets](https://kenney.nl/assets) for packs with character sheets such as **Tiny Dungeon** or **Roguelike Characters** (note that **Tiny Town** from Module 5 is environment-only and does not include animated walk cycles).

2. Alternatively, search [opengameart.org](https://opengameart.org) for "JRPG character sprite sheet 16x16". Look for a sheet with **4 rows** (one per direction: down, left, right, up) and **3–4 columns** (frames per walk cycle).

> **Note:** If your sprite sheet has a different layout (e.g., 3 frames instead of 4, or rows in a different order like down/up/left/right), that's fine. Just adjust the frame selection when setting up animations below. The script we write works with any 4-direction animation names.

Save your sprite sheet to `res://player/player_spritesheet.png`.

## Setting Up AnimatedSprite2D

In the original Final Fantasy on NES, characters barely animated (they shuffled two frames when walking) and the world still felt more alive than a static sprite sliding across the screen like a chess piece. Walk cycle animation transforms a game object into a character. It conveys weight, personality, and direction. When Crono walks in Chrono Trigger, his cape bounces and his legs pump, even though it is only 4 frames of animation, it sells the illusion of a living person.

Open `player/player.tscn`. We're going to replace the `Sprite2D` with an `AnimatedSprite2D`, which handles frame-based animation natively.

1. **Delete** the existing `Sprite2D` node.
2. Add an **AnimatedSprite2D** node as a child of Player.
3. Rename it to `Sprite`.

Your scene tree:
```
Player (CharacterBody2D)
├── Sprite (AnimatedSprite2D)
├── CollisionShape2D
└── Camera2D
```

In Module 5, we resized the collision shape to `Vector2(14, 10)` so the Godot icon could squeeze down 16-pixel corridors. Now that we're moving to a real character sprite, we'll tighten that hitbox into a **feet-only collision shape**: shorter than the sprite (roughly the bottom third) and shifted downward to sit over the character's feet. Almost every top-down JRPG uses feet-only collision so your head and torso can overlap slightly with walls, tables, and tree trunks above you, letting you stand right up against a counter instead of stopping a full character-width away.

Select `CollisionShape2D` in `res://player/player.tscn` and update its footprint:
- Set the `RectangleShape2D` **Size** to roughly `Vector2(12, 8)` (the Godot icon was wider than a typical 16×16 character sprite, so tightening from `Vector2(14, 10)` matches a character's stance).
- Under **Node2D → Transform**, keep the `CollisionShape2D` node's **Position** at `Vector2(0, 4)` so the box covers just the feet.

### Creating a SpriteFrames Resource

A SpriteFrames resource is the animation library for a character. Think of it like a named dictionary of frame sequences (`"walk_down"` → `[frame0, frame1, ...]`) decoupled from the movement logic. In games like Pokemon, every character implements the same animation keys, so you can swap a hero's outfit or reuse the same NPC controller script simply by assigning a different `SpriteFrames` resource in the Inspector.

1. Select the `Sprite` (`AnimatedSprite2D`) node.
2. In the Inspector, find **Sprite Frames** and click to create a **New SpriteFrames**.
3. Click the new `SpriteFrames` resource if the bottom panel doesn't open automatically; the **SpriteFrames** panel appears at the bottom of the editor.

### Adding Single-Frame Animations (Option A)

If you chose **Option A** (the `icon.svg` fallback), wire up the eight required animation keys right here, then skip past the sprite-sheet section below and rejoin the main flow at **The State Machine Pattern**:

1. In the SpriteFrames panel, rename the `default` animation to `idle_down`.
2. Click **Add Animation** seven more times for `idle_up`, `idle_left`, `idle_right`, `walk_down`, `walk_up`, `walk_left`, and `walk_right`.
3. For each animation, drag `icon.svg` from the FileSystem dock into the frames list.
4. Set **FPS** to `8` and enable looping (the circular arrow icon) for the four `walk_*` animations.

Once all eight animations exist, jump directly to **The State Machine Pattern** below.

### Adding Animations from a Sprite Sheet (Option B)

In the SpriteFrames panel:

1. You'll see a `default` animation. Rename it to `idle_down`.
2. Click the **Add frames from Sprite Sheet** button (it has a grid pattern icon; hover over the buttons near the top of the SpriteFrames panel to find it).
3. Select your sprite sheet image.
4. Set the grid size to match your sheet (e.g., 4 columns × 4 rows for a 4-direction, 4-frame sheet).
5. Click the frames for the "facing down idle" pose (usually just the first frame of the down row).
6. Click **Add Frames**.

Repeat for each animation:
- `idle_down`: the standing frame facing down
- `idle_up`: standing facing up
- `idle_left`: standing facing left
- `idle_right`: standing facing right
- `walk_down`: all frames of the down walk cycle
- `walk_up`: all frames of the up walk cycle
- `walk_left`: all frames of the left walk cycle
- `walk_right`: all frames of the right walk cycle

Here's a reference table for a 4-column × 4-row sprite sheet (down/left/right/up):

| Animation | Row | Frames to Select |
|-----------|-----|-----------------|
| `idle_down` | 0 | Frame 0 only |
| `idle_left` | 1 | Frame 0 only |
| `idle_right` | 2 | Frame 0 only |
| `idle_up` | 3 | Frame 0 only |
| `walk_down` | 0 | Frames 0, 1, 2, 3 |
| `walk_left` | 1 | Frames 0, 1, 2, 3 |
| `walk_right` | 2 | Frames 0, 1, 2, 3 |
| `walk_up` | 3 | Frames 0, 1, 2, 3 |

For each walk animation, set the **FPS** to 8-10 (the number field at the top of the SpriteFrames panel, next to the loop toggle, the circular arrow icon). Also enable looping for walk animations by clicking that loop toggle. Idle animations can stay at the default speed since they're typically a single frame (or 2-3 frames for a breathing animation).

> **Warning:** Animation names must match **exactly** what the script expects. The code constructs names like `"walk_down"` and `"idle_left"` dynamically. If you name an animation `Walk_Down` or `walkdown`, it won't be found. Use all lowercase with an underscore: `idle_down`, `walk_up`, etc.

> **See:** [2D sprite animation](https://docs.godotengine.org/en/stable/tutorials/2d/2d_sprite_animation.html), covering both AnimatedSprite2D and AnimationPlayer approaches to 2D animation.

> **See:** [AnimatedSprite2D](https://docs.godotengine.org/en/stable/classes/class_animatedsprite2d.html), the full API reference.

### The Alternative: Sprite2D + AnimationPlayer

There's another way to animate sprites in Godot: using a regular `Sprite2D` with an `AnimationPlayer` that keyframes the `frame` property or `region_rect`. Think of `AnimatedSprite2D` as a lightweight flipbook (frame list + FPS + loop), whereas `AnimationPlayer` is a multi-track timeline: it can animate any node property, invoke GDScript methods, trigger sound effects, and toggle hitbox shapes on exact frames.

For character walk cycles, `AnimatedSprite2D` is simpler and keeps our scene lean. We'll bring in `AnimationPlayer` starting in Module 7 for screen fades, and later for UI transitions and battle effects where multiple properties animate together.

> **See:** [AnimationPlayer](https://docs.godotengine.org/en/stable/classes/class_animationplayer.html), for when you need to animate arbitrary properties.

## The State Machine Pattern

Right now, our player script is simple: check input, set velocity, move. But as we add features, the logic gets tangled:

- Can the player move during dialogue? (No.)
- Can the player open the inventory while walking? (Yes, but movement should stop.)
- What happens when the player interacts with an NPC? (Face the NPC, stop moving, wait for dialogue to finish.)
- Can the player move during a cutscene? (No.)

Without structure, you end up with a mess of boolean flags: `is_talking`, `is_in_menu`, `can_move`, `is_cutscene_active`. Each new feature adds another flag, and the interactions between them become impossible to reason about.

The solution is a **state machine**: the player is always in exactly one state, and each state defines what the player can and can't do.

### Our Four States

```
IDLE:       standing still, can accept input
WALK:       moving, playing walk animation
INTERACT:   talking to NPC or object, movement disabled
DISABLED:   cutscene, battle transition, or menu, movement disabled
```

### The Rules

| From | To | When |
|------|----|------|
| IDLE | WALK | Movement input detected |
| WALK | IDLE | Movement input released |
| IDLE | INTERACT | Player presses interact near an NPC |
| INTERACT | IDLE | Dialogue finishes |
| Any | DISABLED | Cutscene starts / battle starts / menu opens |
| DISABLED | IDLE | Cutscene ends / battle ends / menu closes |

The key insight: **each state is a self-contained behavior.** The IDLE state checks for movement and interact input. The WALK state plays the walk animation and moves. The INTERACT state does nothing; it waits for a signal that dialogue is finished. The DISABLED state is completely inert.

This enum-based state machine is the right size for player movement: one script owns all states, and every state is only a few lines. In Module 14, battle flow gets complex enough that we switch to a node-based state machine, where each state is its own script. Same idea, different scale.

```mermaid
stateDiagram-v2
    [*] --> IDLE

    IDLE --> WALK : Movement input
    WALK --> IDLE : No input
    IDLE --> INTERACT : start_interaction()
    WALK --> INTERACT : start_interaction()
    INTERACT --> IDLE : end_interaction()
    IDLE --> DISABLED : set_disabled(true)
    WALK --> DISABLED : set_disabled(true)
    INTERACT --> DISABLED : set_disabled(true)
    DISABLED --> IDLE : set_disabled(false)
```

### Implementation

Replace the entire contents of `res://player/player.gd` with this state machine version:

```gdscript
extends CharacterBody2D
## The player character with state-machine-driven movement and animation.

# GDScript enums define a set of named integer constants.
# This creates State.IDLE = 0, State.WALK = 1, State.INTERACT = 2, State.DISABLED = 3.
# We use them instead of raw integers so the code reads as words, not magic numbers.
enum State { IDLE, WALK, INTERACT, DISABLED }

@export var speed: float = 200.0

var current_state: State = State.IDLE
var facing_direction: Vector2 = Vector2.DOWN  # Vector2(0, 1), positive Y is downward in Godot

@onready var sprite: AnimatedSprite2D = $Sprite


func _physics_process(_delta: float) -> void:
    match current_state:
        State.IDLE:
            _state_idle()
        State.WALK:
            _state_walk()
        State.INTERACT:
            _state_interact()
        State.DISABLED:
            _state_disabled()


func _state_idle() -> void:
    velocity = Vector2.ZERO
    _play_animation("idle")

    var direction := _get_input_direction()
    if direction != Vector2.ZERO:
        facing_direction = direction
        _change_state(State.WALK)


func _state_walk() -> void:
    var direction := _get_input_direction()

    if direction == Vector2.ZERO:
        _change_state(State.IDLE)
        return

    facing_direction = direction
    velocity = direction.normalized() * speed
    _play_animation("walk")
    move_and_slide()


func _state_interact() -> void:
    velocity = Vector2.ZERO
    # Waiting for interaction to complete. Controlled externally.


func _state_disabled() -> void:
    velocity = Vector2.ZERO
    # Completely inert: cutscene, menu, or battle transition.


func _change_state(new_state: State) -> void:
    current_state = new_state


func _get_input_direction() -> Vector2:
    return Vector2(
        Input.get_axis("ui_left", "ui_right"),
        Input.get_axis("ui_up", "ui_down"),
    )


func _play_animation(action: String) -> void:
    var direction_name := _direction_to_string(facing_direction)
    var anim_name := action + "_" + direction_name
    if sprite.sprite_frames.has_animation(anim_name) and sprite.animation != anim_name:
        sprite.play(anim_name)


func _direction_to_string(direction: Vector2) -> String:
    # Determine the dominant axis for 4-directional facing
    if abs(direction.x) > abs(direction.y):
        return "right" if direction.x > 0 else "left"
    else:
        return "down" if direction.y >= 0 else "up"


## Call this from external systems to disable/enable the player.
func set_disabled(disabled: bool) -> void:
    if disabled:
        _change_state(State.DISABLED)
    else:
        _change_state(State.IDLE)


## Call this when the player starts interacting with something.
func start_interaction() -> void:
    _change_state(State.INTERACT)


## Call this when the interaction is complete.
func end_interaction() -> void:
    _change_state(State.IDLE)
```

Here's why we made these choices:

### The `match` Statement

```gdscript
match current_state:
    State.IDLE:
        _state_idle()
    State.WALK:
        _state_walk()
```

The `match` statement routes each `_physics_process()` tick to the active state handler, keeping every state's logic in its own small function rather than a web of nested `if/elif` flags.

### Continuous Input in `_physics_process()`

```gdscript
func _get_input_direction() -> Vector2:
    return Vector2(
        Input.get_axis("ui_left", "ui_right"),
        Input.get_axis("ui_up", "ui_down"),
    )
```

`Input.get_axis(negative, positive)` subtracts opposing actions cleanly (`-1.0` to `1.0`), so holding left and right together cancels to `0.0` instead of drifting. Polling continuous movement state inside `_physics_process()` is ideal because `CharacterBody2D.move_and_slide()` steps on the fixed 60 Hz physics tick. Discrete one-shot presses (like talking to an NPC or opening a menu) do **not** belong in `_physics_process()`, where a quick tap can miss or double-fire across tick boundaries; we'll handle discrete interaction events in `_unhandled_input()` in Module 10.

> **Spiral:** In Module 3 we introduced `_physics_process()` and `move_and_slide()` for collision-safe movement. Notice how our state machine builds directly on that same fixed-tick loop, while delegating rendering interpolation to `AnimatedSprite2D` and `Camera2D` on render frames.

### Facing Direction & Dynamic Animation Lookup

`facing_direction` is a `Vector2` that remembers which way the player last moved so idle poses (`idle_down`, `idle_left`, etc.) keep facing the right way when input stops.

`_direction_to_string()` maps a `Vector2` into `"up"`, `"down"`, `"left"`, or `"right"` by comparing `abs(direction.x) > abs(direction.y)`:
- With an analog stick (or slight directional lean), whichever axis has larger magnitude wins.
- On a keyboard, `Input.get_axis()` returns exact integers (`-1`, `0`, or `1`), so a 45-degree diagonal like Right+Down produces `Vector2(1, 1)` where `abs(x) == abs(y)`. Because `>` is false on a tie, the `else` branch wins and the player faces `"down"` (or `"up"`), matching classic top-down JRPGs where vertical facing takes priority on diagonals.

`_play_animation()` then builds `action + "_" + direction_name`, verifies `sprite.sprite_frames.has_animation(anim_name)` so a typo never crashes at runtime, and checks `sprite.animation != anim_name` before calling `sprite.play()`. (Godot 4's `AnimatedSprite2D.play()` already avoids restarting an animation that's currently playing, but guarding `sprite.animation != anim_name` makes the intent explicit and skips redundant calls every physics tick.)

### Public Methods for External Control

`set_disabled()`, `start_interaction()`, and `end_interaction()` are **public methods** that other systems call to control the player's state. The dialogue system will call `start_interaction()` when a conversation begins and `end_interaction()` when it ends. The battle system will call `set_disabled(true)` during transitions.

This keeps the state machine's logic internal while providing a clean API for the rest of the game.

> **Spiral:** We'll revisit state machines in Module 14 when we build the battle system. The battle state machine is more complex (7+ states with complex transitions), so we'll upgrade from this enum-based approach to a **node-based** state machine. The enum approach works great for the player's 4 simple states.

## Y-Sorting: Correct Depth Ordering

Without Y-sorting, you get a common visual bug: the player walks south past a tree and the tree renders on top of them, but walking north past the same tree puts the player on top. In Final Fantasy VI, Y-sorting is what makes towns feel three-dimensional despite being flat 2D art. When Terra walks behind a market stall, the stall's roof covers her sprite. When she walks in front of it, she covers the stall. The engine draws objects sorted by their Y position: objects higher on the screen (further away) are drawn first, objects lower (closer) are drawn on top.

In a top-down 2D game, objects lower on the screen should appear in front of objects higher on the screen. This creates the illusion of depth. The player walks "behind" a tree when they're above it, and "in front of" a tree when they're below it.

Godot handles this with **Y-sort**. When enabled on a parent node, its children are drawn sorted by their Y position: lower Y values are drawn first (behind), higher Y values are drawn last (in front).

```mermaid
graph TD
    subgraph "Y-Sort Rendering Order"
        direction TB
        Top["Tree (Y = 100)\nLower Y = Drawn First = Behind"]
        Mid["Player (Y = 120)\nMiddle Y = Drawn Second = Between"]
        Bot["Well (Y = 140)\nHigher Y = Drawn Last = In Front"]
        
        Top --> Mid
        Mid --> Bot
    end
    
    style Top fill:#2ecc71,color:#fff
    style Mid fill:#3498db,color:#fff
    style Bot fill:#95a5a6,color:#fff
```

### Setting Up Y-Sort

Before rearranging nodes in Willowbrook, keep two Godot Y-sorting rules in mind:
1. **Direct children only:** Enabling `y_sort_enabled` on a `Node2D` sorts its *direct* children against each other. If a child is a `TileMapLayer`, that layer must *also* enable `y_sort_enabled` so Godot sorts individual tiles against sibling nodes instead of treating the entire layer as one flat slab.
2. **Matching `z_index`:** Y-sorting only orders nodes that share the same `z_index` (default `0`). Any node with a higher or lower `z_index` always renders above or below the sorted group regardless of Y position.

In the Willowbrook scene:

> **Note:** To reparent a node, drag it in the Scene dock and drop it onto the new parent node. The node moves in the tree hierarchy. You'll use this technique in the steps below.

1. Add a new **Node2D** as a child of `Willowbrook`. Rename it to `YSortGroup`.
2. In the Inspector, find **CanvasItem → Ordering → Y Sort Enabled** and turn it **on**.
3. Drag the `Objects` TileMapLayer onto `YSortGroup` to reparent it (it becomes a child of YSortGroup instead of Willowbrook).
4. Drag the `Player` instance onto `YSortGroup` the same way.
5. Select the `Objects` TileMapLayer. In the Inspector, find **CanvasItem → Ordering → Y Sort Enabled** and turn it **on** for this node too.

> **Warning:** This step is essential. Without `y_sort_enabled` on the `Objects` TileMapLayer itself, the individual tiles within the layer won't sort against the player. The entire layer renders as a single block, causing the player to appear always in front of or always behind all objects. If your trees and buildings are sorting incorrectly, this is the first thing to check.

Now let's check **Y Sort Origin** so tiles and the player compare matching vertical anchor points:
- In Godot 4, each tile in a `TileMapLayer` is positioned at its **center** (`8` pixels down from the top of a 16×16 tile), **not** its top-left corner (`0`). `TileMapLayer.y_sort_origin` adds an integer pixel offset to that center.
- Because `Player`'s `AnimatedSprite2D` also has `Centered` enabled at `(0, 0)`, the `Player` node's origin sits at the vertical center of the character sprite (`8` pixels above the bottom edge). Leaving `Objects` **Y Sort Origin** at `0` matches both centers directly! (If you ever set `y_sort_origin = 16`, Godot would sort 16×16 tiles at `8 + 16 = 24` pixels — a full 8 pixels *below* the tile's bottom edge, making the player walk behind trees even when standing south of them.)
- When you later add tall 16×32 objects or shift a character's sprite upward by `(0, -8)` so the node origin sits at their feet, set **Y Sort Origin** to `+8` (half a 16px tile) on those tiles or layers so both anchors meet at ground level.

<figure>
  <img src="diagrams/m06-ysort-origin.svg" alt="Cross-section of a 16x16 tree tile and centered Player sprite comparing tile sort anchor at y_sort_origin = 0 (y=8 center), y_sort_origin = +8 (y=16 ground feet for shifted sprites), and the y_sort_origin = 16 trap (y=24, 8 pixels below the tile)" width="800" height="1096" loading="lazy">
  <figcaption>Comparing <code>TileMapLayer.y_sort_origin</code> against the centered Player sprite: matching centers at <code>0</code> keeps depth ordering accurate, while <code>+8</code> shifts the sort line down to ground level for foot-anchored sprites.</figcaption>
</figure>

The `AbovePlayer` layer should **not** be Y-sorted with the player; it should always draw on top. Keep it outside `YSortGroup`.

> **See:** [CanvasItem](https://docs.godotengine.org/en/stable/classes/class_canvasitem.html), covering the `y_sort_enabled` property and how it affects rendering order.

Try dragging the player's vertical position across the tree's sort line below to watch draw order flip in real time, then toggle `y_sort_origin` between `0` and `+8` to see how shifting the tile's anchor changes where the flip happens.

<div class="interactive-widget" data-widget="ysort-playground"></div>

### A Practical Scene Structure

```
Willowbrook (Node2D)
├── Ground (TileMapLayer)
├── Detail (TileMapLayer)
├── YSortGroup (Node2D, y_sort_enabled = true)
│   ├── Objects (TileMapLayer, y_sort_enabled = true, y_sort_origin = 0)
│   └── Player (player.tscn instance)
└── AbovePlayer (TileMapLayer)
```

The `YSortGroup` node sorts the `Objects` layer tiles and the `Player` by their Y positions. `Ground` and `Detail` stay below everything, and `AbovePlayer` stays on top.

> **Spiral:** Notice how this builds on Module 5's four-layer stack without changing your painted tiles: moving `Objects` and `Player` under `YSortGroup` inserts the player dynamically between layers 3 and 4 at runtime.

## Grid-Based vs Free Movement

We've implemented **free movement**: the player moves smoothly in any direction at any time. This is what most modern JRPGs use (and what Crystal Saga will use).

The alternative is **grid-based movement**, where the player snaps from one tile to the next in discrete steps. This is what classic JRPGs (Final Fantasy I-VI, Dragon Quest I-V, Pokemon) use.

| Aspect | Free Movement | Grid-Based |
|--------|--------------|------------|
| Feel | Smooth, modern | Crisp, retro |
| Implementation | Simpler (what we've built) | More complex (tween between grid cells) |
| Collision | Per-pixel via physics | Per-tile via grid lookup |
| NPC interaction | Distance + facing direction | Adjacent tile check |
| Map alignment | Objects can be anywhere | Everything aligns to grid |

Grid-based movement is elegant for tile-heavy games but requires a different architecture (tweening between positions, checking the grid for obstacles before moving). We're using free movement because it's more flexible and natural-feeling for our scope.

## Engineering Contract

- **Ownership & state:** Player movement and animation state live locally on each `Player` scene instance; there is no global player state yet.
- **Public API:** External systems (dialogue in Module 11, battles in Module 14) control the hero exclusively through `set_disabled()`, `start_interaction()`, and `end_interaction()` rather than mutating `current_state` directly. The player joins the `"player"` group in Module 7.
- **Invariants & failure handling:** Each `_physics_process()` tick computes one normalized velocity and resolves wall/water collisions via `move_and_slide()`. Missing animations or unbound input actions produce safe no-ops rather than crashes.
- **Copy semantics:** `player.tscn` can be instanced into every area scene; each instance owns its own runtime state.

## Engine Gotcha

A common `CharacterBody2D` surprise is setting `position` directly or forgetting to call `move_and_slide()`: direct `position` writes teleport right through TileMap walls, and setting `velocity` without `move_and_slide()` leaves the player frozen. Always assign `velocity` in pixels per second and let `move_and_slide()` handle `delta` and sliding inside `_physics_process()`. Also watch out for Y-sorting mismatches: if your player pops behind a 16×16 tree even when standing south of it, check that `Objects.y_sort_origin` matches the player's sprite origin (`0` for centered sprites) and that `Objects` itself has `y_sort_enabled = true`.

## What We've Learned

- **Sprite sheets** contain animation frames; **AnimatedSprite2D** plays named sequences from a **SpriteFrames** resource.
- A **state machine** organizes player behavior into discrete states (`IDLE`, `WALK`, `INTERACT`, `DISABLED`), preventing conflicting boolean flags.
- The **enum + match** pattern fits small actor state machines cleanly, while **public methods** (`set_disabled`, `start_interaction`, `end_interaction`) expose safe external hooks.
- Continuous directional input (`Input.get_axis()`) pairs with `_physics_process()`, whereas discrete one-shot actions belong in `_unhandled_input()`.
- **Y-sorting** draws children of `YSortGroup` by Y coordinate (requires `y_sort_enabled = true` on `Objects` too, matching `z_index = 0`, and aligned center/feet origins).
- **Feet-only collision** (`Vector2(12, 8)` at `Vector2(0, 4)`) lets the player's upper body overlap naturally with objects above them.
- **Free movement** is smoother and simpler than grid-based movement; Crystal Saga uses free movement.
- **Facing direction** persists so idle animations face the last movement direction.

## What You Should See

When you press F6 (running the Willowbrook scene):
- The player has animated walk cycles in four directions
- The player stands idle facing the last direction they moved
- Y-sorting works: the player walks behind trees and in front of paths
- Collision with the tilemap works (player stops at walls, can't walk through water)
- The feet-only collision allows the player's head to overlap slightly with objects

## Next Module

We have a living player in a real town, but there's nowhere to go. In **Module 7: Connecting Worlds**, we'll build a second area (Whisperwood Forest), create exit zones that trigger scene transitions, and build our first autoload (the SceneManager) that handles fade-to-black transitions between locations.
