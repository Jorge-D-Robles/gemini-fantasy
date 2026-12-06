# Module 10: NPCs and Interaction

## What We Have So Far

A two-area game world with scene transitions, a data layer with Resource classes for items, characters, and NPCs, and an animated player with a state machine.

## What We're Building This Module

NPCs that stand in Willowbrook, face the player when approached, and respond to an interaction button press. We'll build a reusable NPC scene driven by `NPCData` resources, and create the interaction detection system.

## The Interaction Pattern

NPCs are how an RPG world comes alive. In Chrono Trigger, talking to the people of Guardia Castle tells you about the Millennial Fair, hints at the kingdom's history, and sets up plot points that pay off 20 hours later. Without NPCs, the player is just walking through empty geometry. The interaction system we're building here is the foundation for everything social in the game: shops, inns, quest-givers, lore-keepers, and story-critical characters all start with "walk up and press a button."

Most JRPGs use the same interaction flow:

1. Player walks near an NPC
2. A visual prompt appears (a floating "!" or "A" icon)
3. Player presses the interact button
4. The NPC faces the player
5. Something happens (dialogue starts, shop opens, quest updates)

We need three things to make this work:
- A way to **detect** nearby interactable objects
- A way to **signal** "the player wants to interact"
- A way for each interactable to **respond** differently

## Setting Up the Interact Input Action

First, define a custom input action for interaction.

1. Go to **Project → Project Settings → Input Map**.
2. At the top, type `interact` in the "Add New Action" field and click **Add**.
3. Click the **+** button next to the new `interact` action.
4. Press the key you want to use. **Z** is traditional for JRPGs, or use **Enter/Space**.
5. Add a second binding for gamepad: click **+** again, choose **Joypad Button**, and select the **A/Cross** button.

Now `event.is_action_pressed("interact")` inside event callbacks (and `Input.is_action_just_pressed("interact")` if polling) works identically for both keyboard and gamepad.

> **See:** [Input examples](https://docs.godotengine.org/en/stable/tutorials/inputs/input_examples.html), setting up and using custom input actions.

## The NPC Scene

Create a reusable NPC scene that can represent any character (a shopkeeper, an innkeeper, a traveler) by swapping out data.

### Scene Structure

Create a `res://npcs/` folder (this holds reusable entity scenes, separate from the area scenes in `scenes/`). Create `res://npcs/npc.tscn`:

```
NPC (CharacterBody2D)
├── Sprite (AnimatedSprite2D)
├── CollisionShape2D
├── InteractionZone (Area2D)
│   └── InteractionShape (CollisionShape2D)
└── InteractionPrompt (Label)
```

**Why CharacterBody2D?** Even though NPCs don't move, using CharacterBody2D makes them solid. The player collides with them and can't walk through them. StaticBody2D would also work, but CharacterBody2D is more flexible if we later want NPCs to wander.

### Node Configuration

**NPC (CharacterBody2D):** Add the root `NPC` node to the `npcs` group right inside `npc.tscn`: select `NPC` → open the **Groups** dock next to the Inspector (formerly the **Node** tab in older Godot 4 releases) → type `npcs` → click **Add**. That way every NPC instance you drop into a town or dungeon joins the group automatically.

**Sprite (AnimatedSprite2D):** The NPC's visual. For now, if you don't have NPC sprite sheets, set up single-frame animations using the Godot icon, just like we did for the player fallback in Module 6. Create `idle_down`, `idle_up`, `idle_left`, `idle_right` animations with the icon as the single frame. You can replace these with real NPC sprites later.

**CollisionShape2D:** The NPC's physical body. Same "feet-only" approach as the player.
- Shape: `RectangleShape2D`, small (e.g., 12x8)
- Offset downward to align with the sprite's feet

**InteractionZone (Area2D):** A larger area around the NPC that detects when the player is nearby.
- Its CollisionShape should be **larger** than the body. A circle with radius ~24px works well.
- This is the "can interact" range.

**InteractionPrompt (Label):** A text label showing "!" that appears above the NPC when the player is in range. Using a Label instead of a Sprite2D means we don't need any art assets.
- Set **Text** to `!`
- Set **Horizontal Alignment** to `Center`
- Position it above the sprite (e.g., `Vector2(-4, -20)`)
- Set **Visible** to `false` initially
- Optionally increase the font size in Theme Overrides

### The NPC Script

Create `res://npcs/npc.gd`:

```gdscript
extends CharacterBody2D
class_name NPC
## A non-player character that can be interacted with.

signal interacted(npc: NPC)

@export var npc_data: NPCData

var _player_in_range: bool = false

@onready var _sprite: AnimatedSprite2D = $Sprite
@onready var _interaction_prompt: Label = $InteractionPrompt
@onready var _interaction_zone: Area2D = $InteractionZone


func _ready() -> void:
    _interaction_zone.body_entered.connect(_on_player_entered)
    _interaction_zone.body_exited.connect(_on_player_exited)
    _interaction_prompt.visible = false

    if npc_data:
        _apply_npc_data()
    else:
        push_warning("NPC '%s' has no NPCData assigned; interaction disabled." % name)


func _unhandled_input(event: InputEvent) -> void:
    if not npc_data or not _player_in_range:
        return

    if event.is_action_pressed("interact"):
        _face_player()
        get_viewport().set_input_as_handled()
        interacted.emit(self)


func _apply_npc_data() -> void:
    if npc_data.sprite_frames:
        _sprite.sprite_frames = npc_data.sprite_frames

    # Set initial facing direction
    var dir_name := _direction_to_string(npc_data.facing_direction)
    var idle_anim := "idle_" + dir_name
    if _sprite.sprite_frames and _sprite.sprite_frames.has_animation(idle_anim):
        _sprite.play(idle_anim)


func _face_player() -> void:
    var player := get_tree().get_first_node_in_group("player") as Node2D
    if not player:
        return

    var direction: Vector2 = (player.global_position - global_position).normalized()
    var dir_name := _direction_to_string(direction)
    var idle_anim := "idle_" + dir_name
    if _sprite.sprite_frames and _sprite.sprite_frames.has_animation(idle_anim):
        _sprite.play(idle_anim)


func _direction_to_string(direction: Vector2) -> String:
    if abs(direction.x) > abs(direction.y):
        return "right" if direction.x > 0 else "left"
    else:
        return "down" if direction.y >= 0 else "up"


func _on_player_entered(body: Node2D) -> void:
    if not npc_data:
        return
    if body.is_in_group("player"):
        _player_in_range = true
        _interaction_prompt.visible = true


func _on_player_exited(body: Node2D) -> void:
    if body.is_in_group("player"):
        _player_in_range = false
        _interaction_prompt.visible = false
```

Here's why we made these choices:

### Godot's Input Pipeline & `_unhandled_input()`

Notice we didn't poll `Input.is_action_just_pressed("interact")` inside `_process()`, and we didn't override `_input()`. Imagine playing Secret of Mana and opening the ring menu: you press Confirm to pick an item, and that same press swings your sword at the NPC standing behind you. That happens when world code reads input without respecting UI focus.

Godot routes every `InputEvent` through a strict 5-stage pipeline (stopping as soon as any stage marks the event handled):

1. **`_input(event)`** — Runs first on every node, before UI. Reserve this for global debug keys or hardware capture.
2. **`Control._gui_input(event)`** — Gives focused or hovered UI controls first dibs on clicks and accept presses.
3. **`_shortcut_input(event)`** — Handles keyboard/gamepad UI shortcuts.
4. **`_unhandled_key_input(event)`** — Handles remaining key events not claimed by UI.
5. **`_unhandled_input(event)`** — Fires for any remaining gameplay input (keyboard, gamepad, or mouse), followed finally by `CollisionObject2D._input_event()` for physics picking.

Within `_input()` and `_unhandled_input()`, Godot also walks the scene tree in **reverse depth-first order** (bottom-most children in the Scene dock receive the event *before* nodes higher up). That detail becomes critical in Module 11 when our dialogue UI and NPCs both listen for `interact`.

`_unhandled_input()` is ideal for world interaction because:
- UI menus and focused buttons consume events in `_gui_input()` or earlier `_unhandled_input()` nodes before the NPC ever sees them
- Calling `get_viewport().set_input_as_handled()` stops propagation immediately so two overlapping NPCs don't both trigger on one press
- It is event-driven (fires once on key-down, with `allow_echo = false` by default) rather than polled every frame in `_process()`

> **See:** [Using InputEvent](https://docs.godotengine.org/en/stable/tutorials/inputs/inputevent.html), the complete diagram of Godot's input propagation order.

### The `interacted` Signal: Triggers vs Actions

Notice how `npc.gd` separates the **trigger** from the **action**: the `Area2D` zone plus `_unhandled_input()` detect *when* and *where* the player interacts, then emit `interacted(self)`. The NPC doesn't know or care *what* happens next: dialogue, a shop, an inn rest, or a quest turn-in. Whatever scene or manager connects to `interacted` owns the action, so the exact same `npc.tscn` scene powers every character in Crystal Saga.

> **Spiral:** Notice "Call Down, Signal Up" from Module 3 and `Area2D` proximity detection from Module 7 working together here: `NPC` emits `interacted` upward to `Willowbrook`, which calls `player.start_interaction()` downward into Module 6's state machine.

```mermaid
graph TD
    subgraph "NPC Scene"
        NPC["NPC\n(CharacterBody2D)"]
        IZ["InteractionZone\n(Area2D)"]
        Prompt["InteractionPrompt\n(Label)"]
        NPC --> IZ
        NPC --> Prompt
    end

    Player["Player (in 'player' group)"]
    Show["Show prompt"]
    Hide["Hide prompt"]
    Face["NPC faces player"]
    Signal["Emit interacted(self)"]
    Handler["Scene handles response"]

    Player -->|enters zone| IZ
    IZ -->|body_entered| Show
    Show --> Prompt
    Player -->|exits zone| IZ
    IZ -->|body_exited| Hide
    Hide --> Prompt
    Show -->|interact pressed| Face
    Face -->|emit| Signal
    Signal -->|connected in scene| Handler

    style NPC fill:#4a90d9,color:#fff
    style Player fill:#2ecc71,color:#fff
    style Signal fill:#e74c3c,color:#fff
    style Handler fill:#3498db,color:#fff
```

### `@export var npc_data: NPCData`

Each NPC instance in the editor gets an `NPCData` resource assigned through the Inspector. Different data = different NPC. Same scene, different behavior.

## Placing NPCs in Willowbrook

Open `willowbrook.tscn` and instance the NPC scene four times:

1. Drag `npc.tscn` into the **YSortGroup** node in the scene tree (or use Instance Child Scene with YSortGroup selected). NPCs must be inside YSortGroup alongside the Player and Objects layer so they sort correctly by Y position.
2. Rename each instance: `Shopkeeper`, `Innkeeper`, `ElderMaren`, `Fynn`.
3. Position them in appropriate spots: shopkeeper near a market stall, innkeeper by a house, Elder Maren near the village center, Fynn on the path. (Each instance automatically inherits the `npcs` group you added to `npc.tscn`.)

For each NPC, create an NPCData `.tres` file in `res://data/npcs/` (create the folder first). Follow the same Inspector workflow from Module 9: right-click the folder → **New Resource** → search for `NPCData` → **Create**. Assign each to the corresponding NPC's `npc_data` export in the Inspector.

**`res://data/npcs/shopkeeper.tres`:**
- id: "shopkeeper"
- display_name: "Merchant Hilda"
- facing_direction: Vector2.DOWN
- dialogue_lines: ["Welcome to my shop!", "I have potions and gear for sale.", "Be careful in those woods."]

**`res://data/npcs/innkeeper.tres`:**
- id: "innkeeper"
- display_name: "Old Brennan"
- facing_direction: Vector2.DOWN
- dialogue_lines: ["Need a rest? 10 gold for a night.", "You look like you've seen some trouble."]

**`res://data/npcs/elder_maren.tres`:**
- id: "elder_maren"
- display_name: "Elder Maren"
- facing_direction: Vector2.DOWN
- dialogue_lines: ["The crystals have grown restless.", "If you are brave, seek the old cavern beyond Whisperwood."]

**`res://data/npcs/fynn.tres`:**
- id: "fynn"
- display_name: "Wandering Fynn"
- facing_direction: Vector2.LEFT
- dialogue_lines: ["I lost something precious in the Whisperwood...", "A pendant, silver with a blue stone.", "If you find it, I'd be forever grateful."]

> **Note:** Notice how Wandering Fynn's dialogue sets up a side quest. We're not implementing the quest system yet (that's Module 20), but the dialogue seeds the idea in the player's mind. Classic JRPGs do this constantly: NPCs hint at things that become important later.

### Using the Player's INTERACT State

When the player interacts with an NPC, we should transition the player to the INTERACT state (Module 6). For now, we'll connect this in the Willowbrook scene script.

Create `res://scenes/willowbrook/willowbrook.gd` and attach it to the root `Willowbrook` node (if you already have a script attached from a previous module, replace its contents):

```gdscript
extends Node2D
## The town of Willowbrook, Crystal Saga's starting village.


func _ready() -> void:
    # Connect NPC interaction signals
    for npc in get_tree().get_nodes_in_group("npcs"):
        npc.interacted.connect(_on_npc_interacted)


func _on_npc_interacted(npc: NPC) -> void:
    var player := get_tree().get_first_node_in_group("player")
    if player and player.has_method("start_interaction"):
        player.start_interaction()

    # For now, just print the dialogue. Module 11 will add the real dialogue UI.
    if npc.npc_data:
        for line in npc.npc_data.dialogue_lines:
            print(npc.npc_data.display_name + ": " + line)

    # End interaction after a short delay (placeholder)
    await get_tree().create_timer(0.5).timeout
    if player and player.has_method("end_interaction"):
        player.end_interaction()
```

That `class_name NPC` line is doing real work here. Because the NPC script declares it, you can type the handler's parameter as `npc: NPC` and reach for `npc.npc_data` straight away. Drop the class name and the parameter falls back to a plain `CharacterBody2D`, which knows nothing about `npc_data`, so Godot flags the property access with an `UNSAFE_PROPERTY_ACCESS` warning.

This is a temporary placeholder. In Module 11, we'll replace the `print()` calls with a proper dialogue box. But it demonstrates the flow: NPC detects interaction → emits signal → scene script handles it → player enters INTERACT state → interaction completes → player returns to IDLE.

## Interaction Detection: RayCast2D Alternative

We used Area2D on the NPC for detection. There's an alternative approach: a **RayCast2D** on the player that points in the facing direction.

```
Player (CharacterBody2D)
├── Sprite
├── CollisionShape2D
├── Camera2D
└── InteractRay (RayCast2D)   ← points forward, detects NPCs
```

The RayCast approach:
- Points in the player's facing direction
- Checks if it hits an interactable
- The interact button only works if the ray is hitting something

**Pros:** More precise, since you can only interact with what you're facing. No "interacting with the NPC behind you" situations.
**Cons:** More setup, requires updating the ray direction when the player turns.

Both approaches are valid. We're using the Area2D approach because it's simpler to set up and understand. If you want to switch later, the NPC's `interacted` signal works the same either way.

> **See:** [RayCast2D](https://docs.godotengine.org/en/stable/classes/class_raycast2d.html), for the ray-based detection approach.

## Engineering Contract

Each `NPC` instance owns its own proximity state, prompt visibility, and `NPCData` reference; it exposes the `interacted(npc: NPC)` signal and refuses to activate if `npc_data` is missing or a non-`"player"` body overlaps the `InteractionZone`. `NPCData` stays read-only content data shared across scenes, while scene scripts like `willowbrook.gd` decide what response runs on interaction.

## Engine Gotcha

`Area2D` overlap signals depend on collision layers and masks, and your `Player` root node must belong to the `"player"` group. If walking up to an NPC never shows `"!"`, verify `Player` is in `"player"` (Groups dock) and check that `InteractionZone`'s Collision Mask includes the player's Collision Layer before touching any GDScript.

## What We've Learned

- **Custom input actions** (`interact`) work with both keyboard and gamepad via `Project Settings → Input Map`.
- **Triggers vs actions:** `NPC` owns the trigger (`Area2D` + `_unhandled_input()` → `interacted` signal); scene scripts own the action (dialogue, shops, quests).
- **Godot's 5-stage input pipeline** (`_input` → `_gui_input` → `_shortcut_input` → `_unhandled_key_input` → `_unhandled_input`) runs in reverse scene-tree order so UI consumes events before world nodes see them.
- **`get_viewport().set_input_as_handled()`** stops an input event from reaching other overlapping interactables on the same press.
- **`@export var npc_data: NPCData`** lets one `npc.tscn` scene power every NPC in the game.
- The player's **INTERACT state** (Module 6) freezes movement during interactions.

## What You Should See

When you press F6 (running Willowbrook):
- Four NPCs stand in town
- Walking near an NPC shows an interaction prompt icon
- Walking away hides the prompt
- Pressing the interact key near an NPC:
  - The NPC faces the player
  - Dialogue lines print to the Output panel
  - The player stops moving for a moment
  - The player resumes normal movement after the interaction

## Next Module

We can interact with NPCs, but the dialogue is just `print()` output. In **Module 11: The Dialogue System**, we'll build a proper dialogue box UI with a typewriter text effect, speaker names, multi-page conversations, and choice/branching dialogue. The NPCs will finally talk like real JRPG characters.
