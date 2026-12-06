# Module 3: Thinking in Scenes

## What We Have So Far

A temporary `main.tscn` sandbox with a `Sprite2D` (`res://sprite_2d.gd`) that glides smoothly with keyboard or gamepad input. Right now, it's just a floating image: no collision hitbox, no physics response, and if we wanted to reuse the character across towns and dungeons, we'd have to recreate its nodes by hand every time.

## What We're Building This Module

A proper, self-contained **Player scene** (`res://player/player.tscn`) backed by `CharacterBody2D` physics movement, instanced into `main.tscn`, plus your first signal connection through Godot 4.6's **Signals** dock. Along the way, you'll learn Godot's foundational architecture rule: **composition over inheritance** and **call down, signal up**.

## Why Scenes, Not Just Scripts

In many engines, you think primarily in classes: "I need a player script, an enemy script, a trigger script." In Godot, you think in **scenes**: "I need a player scene, an enemy scene, a trigger scene."

A scene is a saved `.tscn` subtree of nodes. When you instantiate one scene inside another, it appears as a single encapsulated node with its internal children folded away:

- **Encapsulation:** The `Player` scene owns its movement, sprite, and collision shape. Any town or dungeon just mounts `<Player />` in its tree.
- **Isolated testing:** You can press **F6** (`Cmd+R` on macOS) to run `player.tscn` all by itself before dropping it into a level.
- **Single source of truth:** Fix a bug or tweak `Player`'s speed once in `player.tscn`, and every level using it inherits the update.

> **Spiral:** In **Module 1**, we compared scenes to UI components. Notice how that analogy pays off here: `Player` is an encapsulated component with `@export` inputs (like `speed`) and `signal` outputs, rather than a monolithic script poking into its surroundings.

> **See:** [Nodes and scene instances](https://docs.godotengine.org/en/stable/tutorials/scripting/nodes_and_scene_instances.html), the official guide to scene instancing and composition.

## Physics Bodies: Choosing the Right One

Why not keep moving a `Sprite2D` by adding to `position` directly? In a JRPG like *A Link to the Past* or *Chrono Trigger*, bumping diagonally into a house wall shouldn't teleport you inside the wall or halt your movement dead—your character should collide cleanly and slide along the wall edge. That requires a physics body.

Godot 2D gives you three physics body types plus one overlap sensor:

### `CharacterBody2D`

A body driven directly by your code through `velocity` and `move_and_slide()`. It never bounces unpredictably or gets shoved around by forces unless you explicitly program that. **This is what we use for the player and movable NPCs.**

Use when: You want crisp, deterministic character movement with automatic wall sliding. (For stationary NPCs like a shopkeeper behind a counter, a `StaticBody2D` with an `Area2D` talk zone works too, though `CharacterBody2D` keeps the door open for cutscenes and walking paths later.)

### `RigidBody2D`

A body simulated by Godot's physics solver with mass, gravity, and friction. It tumbles, bounces, and gets pushed on impact.

Use when: You want emergent physical simulation (a rolling boulder, a falling crate).

### `StaticBody2D`

An immovable collider that blocks other bodies without ever moving itself.

Use when: You need solid barriers, counters, or closed doors. (For terrain walls, we'll bake collision directly onto our `TileSet` in Module 5.)

### `Area2D`

Not a solid body at all, but an **overlap detector**. It never blocks movement; instead, it emits signals when bodies or other areas enter or exit its shape. We'll use `Area2D` heavily for level exits, NPC interaction ranges, treasure chests, and boss triggers.

> **See:** [Physics introduction](https://docs.godotengine.org/en/stable/tutorials/physics/physics_introduction.html), covering all 2D body types, shapes, and collision layers.

```mermaid
graph TD
    Start["Common 2D physics nodes"]
    CB["CharacterBody2D\nBlocks and moves by code\nUse for players and NPCs"]
    RB["RigidBody2D\nBlocks and moves by physics\nUse for boulders and crates"]
    SB["StaticBody2D\nBlocks and never moves\nUse for walls and barriers"]
    A2["Area2D\nDetects overlap only\nUse for exits and triggers"]

    Start --> CB
    Start --> RB
    Start --> SB
    Start --> A2

    style CB fill:#3498db,color:#fff
    style RB fill:#e67e22,color:#fff
    style SB fill:#7f8c8d,color:#fff
    style A2 fill:#2ecc71,color:#fff
```

## Building the Player Scene

Let's assemble `res://player/player.tscn` cleanly from the ground up.

### Step 1: Create a New Scene

1. Choose **Scene → New Scene** (`Ctrl+N` / `Cmd+N` on macOS).
2. Click **Other Node** in the **Scene** dock.
3. Search for `CharacterBody2D` and click **Create**.
4. Rename the root node from `CharacterBody2D` to `Player`.
5. In the **Inspector**, set **Motion Mode** to **Floating**. (The default, **Grounded**, is tuned for side-scrollers with floors, slopes, and ceilings; **Floating** treats every collision surface as a wall, which is what top-down JRPG movement needs.)

### Step 2: Add Child Nodes

With `Player` selected, add two children (`+` or `Ctrl+A` / `Cmd+A` on macOS):

1. `Sprite2D` (displays the character graphic)
2. `CollisionShape2D` (defines the solid hitbox)

Your Scene dock should read:

```
Player (CharacterBody2D)
├── Sprite2D
└── CollisionShape2D
```

### Step 3: Configure the Sprite

Select `Sprite2D` and assign **Texture** to `res://icon.svg` in the Inspector. (We'll swap this placeholder for animated 4-directional sprites in Module 6.)

### Step 4: Configure the Collision Shape

Select `CollisionShape2D`:

1. Click **Shape** (`<empty>`) in the Inspector and choose **New RectangleShape2D**.
2. Click the `RectangleShape2D` resource to expand its **Size**.
3. Godot's default `icon.svg` is `128x128` pixels, so `Vector2(128, 128)` covers the full graphic, while `Vector2(64, 64)` gives a slightly smaller, more forgiving inner hitbox (we'll shrink it further to `14x10` in Module 5 to match 16×16 tile corridors). Set **Size** to `Vector2(64, 64)`.

> **Warning:** A `CollisionShape2D` without an assigned `Shape` shows a yellow warning triangle in the Scene dock and will never register collisions. Always assign a shape resource.

### Step 5: Save the Scene

In the **FileSystem** dock, right-click `res://`, choose **Create New → Folder**, and name it `player`. Press `Ctrl+S` (`Cmd+S` on macOS) and save the scene as `res://player/player.tscn`.

> **Note:** Follow Godot's `snake_case` naming convention for files and folders, and give each scene and its primary script matching names (`player.tscn` + `player.gd`).

## `move_and_slide()`: Physics-Based Movement

Directly mutating `position` ignores walls and obstacles. `CharacterBody2D.move_and_slide()` advances the body along its `velocity` vector, sweeps for collisions, and slides smoothly along surfaces.

Select the `Player` root node, click **Attach Script**, save it as `res://player/player.gd`, and replace its contents with:

```gdscript
extends CharacterBody2D
## The player character. Handles input-based movement with collision.

@export var speed: float = 200.0


func _physics_process(_delta: float) -> void:
	var direction := _get_input_direction()

	if direction != Vector2.ZERO:
		direction = direction.normalized()

	velocity = direction * speed
	move_and_slide()


func _get_input_direction() -> Vector2:
	return Vector2(
		Input.get_axis("ui_left", "ui_right"),
		Input.get_axis("ui_up", "ui_down"),
	)
```

Let's unpack what changed from Module 2's sprite script:

### 1. `_physics_process(_delta)` and the `_` Convention

- **Fixed timestep vs render frame:** `_process(delta)` runs every rendered frame (variable rate), whereas `_physics_process(_delta)` runs on a deterministic fixed tick (60 Hz by default). Collision sweeps and `move_and_slide()` belong in `_physics_process()` so slow frames never cause characters to tunnel through walls.
- **Why `_delta` has a leading underscore:** GDScript turns on an `UNUSED_PARAMETER` warning by default. Prefixing `delta` as `_delta` tells the compiler "this override requires the signature parameter, and we intentionally don't read it."

> **Spiral:** Look back at the lifecycle diagram in **Module 2**: `_physics_process()` ticks independently of `_process()`, and `move_and_slide()` reads `Engine.physics_ticks_per_second` internally so you never multiply `velocity` by `delta`.

> **See:** [Idle and physics processing](https://docs.godotengine.org/en/stable/tutorials/scripting/idle_and_physics_processing.html) and [CharacterBody2D](https://docs.godotengine.org/en/stable/classes/class_characterbody2d.html) for the full API.

### 2. Visualizing Collisions at Runtime

Right now our `CollisionShape2D` is invisible when the game runs. To inspect hitboxes live during testing, open the editor's top menu and enable **Debug → Visible Collision Shapes**. When you run the project, Godot draws translucent overlays over every active `CollisionShape2D` and `Area2D` shape.

## Instancing the Player into `main.tscn`

Now let's replace our old throwaway `Sprite2D` in `main.tscn` with an instance of our new `Player` scene:

1. Open `res://main.tscn`.
2. Delete the old `Sprite2D` child node (`Delete` key or right-click → **Delete Node(s)**).
3. In the **FileSystem** dock, right-click `res://sprite_2d.gd` and choose **Delete** (deleting inside Godot removes its `.uid` sidecar cleanly too).
4. With `Main` selected in the Scene dock, click the chain-link **Instantiate Child Scene** button (`Ctrl+Shift+A` / `Cmd+Shift+A` on macOS) or right-click `Main` → **Instantiate Child Scene**, and choose `res://player/player.tscn`.
5. Select the new `Player` instance and set its **Transform → Position** in the Inspector to `Vector2(320, 180)` so it starts centered in the `640x360` viewport instead of clipped at `(0, 0)`.

Your Scene dock now shows:

```
Main (Node2D)
└── Player (player.tscn instance)
```

Notice the clapperboard/scene icon next to `Player` (plus a **+ / link** badge): `Player`'s internal children are hidden by default because they belong to `player.tscn`, not `main.tscn`.

Press **F5** (`Cmd+B` on macOS) to verify `Player` moves smoothly in `main.tscn`.

## The Scene Tree at Runtime: Transforms and Ownership

When the game runs, Godot mounts your scene under `root` (`Window`):

```
root (Window)
└── Main (Node2D)
    └── Player (CharacterBody2D)
        ├── Sprite2D
        └── CollisionShape2D
```

Three mental models govern how nodes interact inside this tree:

1. **Local vs Global Transforms (`position` vs `global_position`):** Every `Node2D`'s `position` is relative to its parent. Because `Sprite2D` and `CollisionShape2D` sit at `(0, 0)` inside `Player`, moving `Player` to `(320, 180)` moves its visual sprite and hitbox together automatically. Use `position` for local offsets inside a component and `global_position` when comparing world coordinates across different branches (like spawning a player at a map marker).
2. **Tree Navigation:**
   ```gdscript
   get_tree()                     # The SceneTree controller
   get_tree().root                # The root Window node
   get_node("/root/Main/Player")  # Absolute path (avoid hardcoding!)
   get_parent()                   # Parent node (use sparingly)
   $Sprite2D                      # Child lookup relative to self
   $"Long Node Name"              # Quotes required when names contain spaces
   ```
3. **Call Down, Signal Up:** A parent owns its children and can call methods or read `$ChildNode` directly (`@onready`). A child should **never** assume what parent owns it (`get_parent().something()`); instead, children emit **signals** upward so any parent scene can subscribe without tight coupling.

<figure>
  <img src="diagrams/m03-call-down-signal-up.svg" alt="Two-panel diagram illustrating Godot's Call Down, Signal Up dependency rule on the left and local position versus global_position transform inheritance on the right" width="800" height="946" loading="lazy">
  <figcaption>Call down into owned children with direct references; signal up to decouple reusable child scenes from whatever parent mounts them. Child transforms add onto their parent's world position automatically.</figcaption>
</figure>

> **See:** [Scene tree](https://docs.godotengine.org/en/stable/tutorials/scripting/scene_tree.html), covering node traversal, tree order, and groups.

## Signals: Decoupled Event Communication

Signals are Godot's built-in observer/PubSub pattern. A node broadcasts an event ("a body entered my zone") without knowing or caring who is listening.

Let's wire up a temporary `Area2D` test zone in `main.tscn` to see signals in action:

1. Open `res://main.tscn`, select `Main`, and add a child `Area2D` named `TestZone`.
2. Add a `CollisionShape2D` child to `TestZone`, assign a `RectangleShape2D` with **Size** `Vector2(100, 100)`, and position `TestZone` near `(160, 180)` so the player can walk into it.
3. Attach a temporary script to `Main` (`res://main.gd` is fine).
4. Select `TestZone` (`Area2D`), then open the **Signals** dock on the right sidebar next to the **Inspector** (in older Godot 4.x releases, this lived inside the **Node** tab).
5. Double-click `body_entered(body: Node2D)`.
6. Choose `Main` as the receiver node and click **Connect**.

Godot switches to `main.gd` and generates the callback method:

```gdscript
func _on_test_zone_body_entered(body: Node2D) -> void:
	print("Something entered the zone: ", body.name)
```

Press **F5** (`Cmd+B` on macOS) and walk `Player` into the zone. The **Output** panel prints `Something entered the zone: Player`. (If **Debug → Visible Collision Shapes** is enabled, you'll see both rectangles overlap visually too.)

> **Note:** This triggers because both `Player` (`CharacterBody2D`) and `TestZone` (`Area2D`) default to **Collision → Layer 1** and **Mask 1**. Think of **Layer** as "what category I belong to" and **Mask** as "what categories I scan for." You only adjust these bitmasks when separating channels (for instance, letting ghosts pass through low fences while blocking the hero).

<div class="interactive-widget" data-widget="collision-signal-lab">
  <p>Interactive collision layer, mask, and signal lab requires JavaScript.</p>
</div>

This exact signal pattern scales across Crystal Saga:
- Exit zones emit `body_entered` → `SceneManager` fades to the next area (Module 7)
- NPCs emit a custom `interacted` signal → the town script opens `DialogueBox` (Modules 10–11)
- Battle states emit `state_changed` → combat UI updates (Module 14)

```mermaid
graph TD
    Enter["Player enters Area2D"]
    BodySignal["body_entered signal"]
    Cache["NPC stores _player_in_range = true"]
    Press["Player presses interact"]
    CustomSignal["NPC emits interacted"]
    SceneHandles["Scene script decides the response"]

    Enter --> BodySignal
    BodySignal --> Cache
    Cache --> Press
    Press --> CustomSignal
    CustomSignal --> SceneHandles

    style BodySignal fill:#e67e22,color:#fff
    style CustomSignal fill:#e74c3c,color:#fff
    style SceneHandles fill:#3498db,color:#fff
```

### Signal Auto-Disconnection and `queue_free()`

When Godot removes a node from the game, you almost always call `node.queue_free()` instead of freeing it synchronously mid-frame. Immediate deletion in the middle of an active frame can crash if other signals or callbacks in the same tick haven't finished running on that node. `queue_free()` marks the node for safe deletion at the end of the current frame.

Even better: the moment a node is freed, Godot **automatically disconnects every signal** to or from that node.

> **Spiral:** In **Module 7**, calling `get_tree().change_scene_to_file()` frees the entire outgoing town scene cleanly, so every signal wired inside that town tears itself down automatically with zero dangling references.

> **See:** [Instancing with signals](https://docs.godotengine.org/en/stable/tutorials/scripting/instancing_with_signals.html), showing how instanced scenes communicate cleanly via signals.

## Scene Files: `.tscn` Under the Hood

Every `.tscn` file is plain text, so it diffs cleanly in Git. Here is a simplified view of `player.tscn`:

```ini
[gd_scene load_steps=3 format=3]

[ext_resource type="Script" path="res://player/player.gd" id="1"]
[ext_resource type="Texture2D" path="res://icon.svg" id="2"]

[node name="Player" type="CharacterBody2D"]
motion_mode = 1
script = ExtResource("1")
speed = 200.0

[node name="Sprite2D" type="Sprite2D" parent="."]
texture = ExtResource("2")

[node name="CollisionShape2D" type="CollisionShape2D" parent="."]
shape = SubResource("RectangleShape2D_abc12")
```

You rarely edit `.tscn` files by hand, though knowing the format makes resolving Git merge conflicts or searching for stale node paths trivial.

## Organizing Your Project

Crystal Saga groups each feature into its own folder alongside its scene and scripts:

```
CrystalSaga/
├── project.godot         # Project configuration
├── icon.svg              # Default icon (placeholder for now)
├── player/
│   ├── player.tscn       # Reusable Player scene
│   └── player.gd         # Player movement script
├── main.tscn             # Temporary Part I test scene (replaced by Willowbrook in Part II)
└── main.gd               # Temporary TestZone signal test script
```

As we expand the game, we'll add `scenes/`, `tilesets/`, `autoloads/`, `resources/`, `npcs/`, and `ui/`.

## Engineering Contract

`res://player/player.tscn` and `res://player/player.gd` now form a reusable `CharacterBody2D` scene using **Floating** motion mode, a `RectangleShape2D` hitbox, and fixed-timestep `move_and_slide()` movement. Levels shouldn't hardcode paths like `/root/Main/Player`; in Module 7 we'll tag `Player` in the `player` group so any area scene or exit zone can identify the hero safely.

## Engine Gotcha

Setting `velocity` on a `CharacterBody2D` does nothing on its own; movement and collision sliding only occur when you call `move_and_slide()` inside `_physics_process()`. And remember not to multiply `velocity` by `delta`, because `move_and_slide()` already applies the physics step internally.

## What We've Learned

- **Scenes** encapsulate reusable node subtrees in `.tscn` text files; instancing lets any level mount `Player` cleanly.
- **`CharacterBody2D`** (with **Floating** motion mode) gives deterministic top-down movement and wall sliding via `velocity` + `move_and_slide()`.
- **`_physics_process(_delta)`** runs on a fixed 60 Hz tick for reliable collision; prefix unused parameters with `_` to avoid compiler warnings.
- **Local vs `global_position`:** Child nodes inherit their parent's transform automatically.
- **"Call down, signal up":** Parents talk down to children via `$Child`; children broadcast events up via **signals** (wired in Godot 4.6's **Signals** dock).
- **`queue_free()`** safely defers node deletion to the end of the frame and automatically disconnects all signals on the freed node.

## What You Should See

Press **F5** (`Cmd+B` on macOS) with `main.tscn` as your Main Scene:
- The `Player` icon starts centered at `(320, 180)` and moves smoothly in 8 directions
- Walking into `TestZone` prints `Something entered the zone: Player` in the **Output** panel
- With **Debug → Visible Collision Shapes** enabled, you can see both collision rectangles overlap

### Clean Up the Temporary `TestZone`

Once you've confirmed the `body_entered` print works, clean up the temporary test nodes so `main.tscn` stays tidy:
1. Delete the `TestZone` node from `main.tscn` and press `Ctrl+S` (`Cmd+S`).
2. Right-click `Main` → **Detach Script**, then delete `res://main.gd` from the **FileSystem** dock so no unused `_on_test_zone_body_entered()` callback lingers.

## Next Module

We have a reusable, collision-ready `Player` scene, and that wraps up Part I! Next, **Module 4: Part I Review and Cheat Sheet** pulls together everything from the editor and GDScript to scenes and signals, with quick exercises to lock in the mental models. Then in **Part II (Module 5: The Overworld: TileMaps and Terrain)**, we'll build the town of **Willowbrook** with `TileMapLayer`s and give our hero actual walls and water to collide with.
