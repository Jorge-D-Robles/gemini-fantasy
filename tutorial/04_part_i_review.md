# Module 4: Part I Review and Cheat Sheet

This module is your quick-reference and self-check for **Part I (Modules 1–3)**. Bookmark it whenever you want to look up a Godot 4.6.2 shortcut, lifecycle rule, or node pattern without re-reading the full lessons.

## Part I in Review

You started Part I with an empty screen and no Godot background. Three modules later, you have a working **Godot 4.6.2** project (`CrystalSaga`) configured for crisp `640x360` pixel-art rendering, a solid grasp of GDScript's static types and lifecycle callbacks, and a reusable, physics-driven `Player` scene built on `CharacterBody2D` and signals.

- **Module 1 (Project & Mental Model):** Installed Godot 4.6.2, created `CrystalSaga` with the Mobile renderer, learned the **node + scene tree** model (analogous to UI component trees), configured `640x360` → `1280x720` `canvas_items` scaling with `Nearest` filtering, and met the Local/Remote Scene dock and `.import`/`.uid` metadata.
- **Module 2 (GDScript & Debugging):** Attached your first script, unpacked the deterministic lifecycle (`_init` → top-down `_enter_tree` → bottom-up `_ready`), used `delta` for frame-rate independence, bound `ui_*` input actions, and explored `print()`, breakpoints (`F9` / `Cmd+Shift+B`), the Debugger panel, and the **Remote** Scene Tree.
- **Module 3 (Scenes, Physics & Signals):** Built `res://player/player.tscn` (`CharacterBody2D` in **Floating** mode + `Sprite2D` + `CollisionShape2D`), moved `Player` in fixed-timestep `_physics_process(_delta)` with `move_and_slide()`, applied **"call down, signal up"** with local vs `global_position`, and connected `Area2D.body_entered` through the **Signals** dock.

## Key Concepts

```mermaid
graph TD
    subgraph "Part I Architecture"
        direction TD
        Project["Godot Project\n(project.godot)"]
        Scene["Scene (.tscn)\nSaved node tree"]
        Node["Node\nAtomic building block"]
        Script["Script (.gd)\nBehavior via callbacks"]
        Tree["SceneTree\nRuntime hierarchy"]

        Project --> Scene
        Scene --> Node
        Node --> Script
        Scene --> |"instanced into"| Tree
        Script --> |"_ready, _process,\n_physics_process"| Tree
    end

    style Project fill:#8e44ad,color:#fff
    style Scene fill:#3498db,color:#fff
    style Node fill:#2ecc71,color:#fff
    style Script fill:#e67e22,color:#fff
    style Tree fill:#e74c3c,color:#fff
```

```mermaid
sequenceDiagram
    participant E as Engine
    participant N as Node

    E->>N: _init()
    Note over N: Object allocated, no tree access
    E->>N: _enter_tree()
    Note over N: Top-down: parent before child
    E->>N: _ready()
    Note over N: Bottom-up: children ready, @onready set
    loop Fixed physics ticks (60 Hz)
        E->>N: _physics_process(delta)
    end
    loop Rendered frames (variable Hz)
        E->>N: _process(delta)
    end
    E->>N: _exit_tree()
    Note over N: Removed, signals auto-disconnected
```

| Concept | What It Is | Why It Matters | First Seen |
|---------|-----------|----------------|------------|
| **Node** | Single-purpose building block (`Sprite2D`, `Area2D`, etc.) | Everything in Godot is composed from specialized nodes | Module 1 |
| **Scene (`.tscn`)** | Saved tree of nodes that can be instanced inside other scenes | Encapsulated, testable components ("prefabs" or UI components) | Module 1 |
| **SceneTree** | Runtime node hierarchy rooted at `root` (`Window`) | Drives lifecycle callbacks, physics ticks, and `$Child` paths | Module 1 |
| **`res://` & `.uid`** | Virtual project root plus `.import`/`.uid` sidecars | Keeps paths portable; always move/delete files inside Godot | Module 1 |
| **Static typing** | `: Type`, `:=`, `-> void`, and `Array[T]` contracts | Catches wrong node/Resource shapes at edit time | Module 2 |
| **Lifecycle order** | `_enter_tree()` top-down; `_ready()` bottom-up | Parent `_ready()` safely relies on all child `@onready` refs | Module 2 |
| **Delta time** | Seconds since previous tick (`delta`) | Makes `_process()` motion frame-rate independent | Module 2 |
| **Input Map** | Named actions (`ui_up`, `ui_accept`) decoupling keys/pads | One code path supports arrows, WASD, and gamepads | Module 2 |
| **`@export` / `@onready`** | Inspector props (`@export`) and `_ready()`-cached refs (`@onready`) | Reuse one script across instances; avoid per-frame lookups | Module 2 |
| **Composition** | Building entities from child nodes instead of deep inheritance | Keeps `Player`, NPCs, and triggers modular and small | Module 3 |
| **`CharacterBody2D`** | Code-driven body using `velocity` + `move_and_slide()` | Deterministic top-down movement with smooth wall sliding | Module 3 |
| **`_physics_process()`** | Fixed 60 Hz callback (use `_delta` if `delta` is unused) | Prevents physics tunneling when render FPS fluctuates | Module 3 |
| **Call down, signal up** | Parents use `$Child`; children emit `signal`s upward | Keeps child scenes decoupled from whoever mounts them | Module 3 |
| **`queue_free()`** | Safe end-of-frame deletion that auto-disconnects signals | Eliminates dangling listeners across scene changes | Module 3 |

## Cheat Sheet

### The Godot 4.6.2 Editor

| Area | Location | Purpose |
|------|----------|---------|
| **Viewport** | Center | 2D/3D/Script canvas; use **2D** workspace for Crystal Saga |
| **Scene dock** | Top-left | Active node hierarchy (**Local** and **Remote** tabs while running) |
| **Inspector** | Right | Properties and `@export` variables on the selected node |
| **Signals / Groups docks** | Right (next to Inspector) | Standalone docks in 4.6 (formerly tabs under the **Node** dock) |
| **FileSystem dock** | Bottom-left | `res://` asset browser; move, rename, and delete files here |
| **Output / Debugger** | Bottom | `print()` logs, warnings, breakpoints, stack frames, and live locals |

**Keyboard shortcuts used in Part I:**

| Shortcut (Win / Linux) | macOS | Action |
|------------------------|-------|--------|
| `F5` | `Cmd+B` | Run Project (Main Scene) |
| `F6` | `Cmd+R` | Run Current Scene |
| `Ctrl+Shift+F5` | `Cmd+Shift+R` | Run Specific Scene |
| `F8` | `Cmd+.` | Stop running game |
| `Ctrl+N` | `Cmd+N` | New Scene |
| `Ctrl+S` | `Cmd+S` | Save current scene or script |
| `Ctrl+A` | `Cmd+A` | Add child node |
| `Ctrl+Shift+A` | `Cmd+Shift+A` | Instantiate Child Scene |
| `Ctrl+Space` | `Ctrl+Space` | Autocomplete symbol in Script Editor |
| `Ctrl+Click` | `Cmd+Click` | Jump to symbol definition |
| `Ctrl+K` | `Cmd+K` | Toggle line comment (`#`) |
| `Ctrl+Alt+Down` | `Cmd+Shift+Down` | Duplicate Lines (`Ctrl+Shift+D` / `Cmd+Shift+C` duplicates selection) |
| `F9` | `Cmd+Shift+B` | Toggle breakpoint |
| `F1` | `F1` | Open built-in offline API docs |

### GDScript Essentials

**Variables, constants, and common types:**

```gdscript
var speed: float = 200.0              # Explicit annotation (preferred on members)
var current_speed := 200.0            # Type inference (great for locals)
const MAX_SPEED: float = 300.0        # Immutable constant
```

| Type | Example | Notes |
|------|---------|-------|
| `int` | `42` | Whole numbers (HP, XP, damage) |
| `float` | `3.14` | Decimals (speed, timers, `delta`) |
| `bool` | `true` / `false` | Flags and states |
| `String` | `"hello"` | Double quotes by convention |
| `Vector2` | `Vector2(10, 20)` | 2D positions, directions, velocities |
| `Array[T]` | `var nums: Array[int] = [1, 2, 3]` | Typed array (bare `[1, 2, 3]` is untyped `Array`) |
| `Dictionary` | `{"hp": 100}` | Key-value maps for payloads and save JSON |
| `NodePath` | `^"Sprite2D"` | Pre-parsed node path literal (`^` sigil) |
| `Resource` | `load("res://data/items/potion.tres")` | Serialized data asset loaded from disk |

**Functions & `match` dispatch:**

```gdscript
func calculate_damage(attack: int, defense: int) -> int:
	return maxi(1, attack - defense)


func heal(amount: int = 10) -> void:
	health = mini(health + amount, max_health)


func _apply_direction(dir: String) -> void:
	match dir:
		"up":
			velocity.y = -speed
		"down":
			velocity.y = speed
		_:
			velocity = Vector2.ZERO
```

**Style rules:** Tabs for indentation, double quotes for strings, two blank lines between top-level functions, `and`/`or`/`not` over `&&`/`||`/`!`, `_` prefix on private members and intentionally unused parameters (`_delta`), and `##` for F1/Inspector doc comments.

### Node Paths, Signals & Movement Patterns

**Navigating the scene tree:**

```gdscript
@onready var sprite: Sprite2D = $Sprite2D   # Cached in _ready(); safe child lookup
var ui_label: Label = %StatusLabel          # Scene Unique Name (current scene only)
get_parent()                                # Avoid calling upward; emit signals instead
get_tree()                                  # Access SceneTree APIs
```

**Connecting signals visually (Signals dock):**
1. Select the emitting node (e.g., `Area2D`), open the **Signals** dock next to the Inspector.
2. Double-click the signal (`body_entered`), pick the receiving node, and click **Connect**.
3. Godot generates `func _on_<node>_<signal>(...) -> void:` in the receiver script.

**Module 2 (Sprite2D) vs Module 3 (`CharacterBody2D`) movement:**

```gdscript
# Module 3 Player movement pattern (res://player/player.gd)
extends CharacterBody2D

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

| | Module 2 (`Sprite2D`) | Module 3 (`CharacterBody2D`) |
|---|---|---|
| Callback | `_process(delta)` | `_physics_process(_delta)` |
| Motion | `position += direction * speed * delta` | `velocity = direction * speed` + `move_and_slide()` |
| Delta handling | Manual (`* delta`) | Automatic inside `move_and_slide()` |
| Collision | None | Swept against `CollisionShape2D` (**Floating** mode for top-down) |

*(Tip: `Input.get_vector("ui_left", "ui_right", "ui_up", "ui_down")` is Godot 4's one-line equivalent of `_get_input_direction()` + `.normalized()` with analog deadzones built in.)*

### Project Settings Checklist

Enable **Advanced Settings** (top-right of **Project → Project Settings**) before configuring overrides and filtering:

| Setting | Path in Project Settings | Value | Why |
|---------|--------------------------|-------|-----|
| Viewport Width / Height | Display → Window → Size | `640` / `360` | Internal pixel-art coordinate space |
| Window Width / Height Override | Display → Window → Size | `1280` / `720` | 2x desktop preview window |
| Stretch Mode / Aspect | Display → Window → Stretch | `canvas_items` / `keep` | Sharp 2x scaling with 16:9 proportions |
| Default Texture Filter | Rendering → Textures → Canvas Textures | `Nearest` | Prevents blurry pixel interpolation |
| Main Scene | Application → Run → Main Scene | `res://main.tscn` | Launch target for `F5` |

## Common Mistakes and Fixes

| Mistake | Symptom | Fix |
|---------|---------|-----|
| **Advanced Settings** toggle left off | Can't find `Window Width Override` or `Default Texture Filter` | Turn on **Advanced Settings** in top-right of **Project Settings** |
| Texture filter left on `Linear` | Sprites look soft or smudged when scaled | **Rendering → Textures → Canvas Textures → Default Texture Filter** → `Nearest` |
| `$NodeName` used without `@onready` | Null reference crash at startup (`_init()` runs before children exist) | Prefix with `@onready var sprite: Sprite2D = $Sprite2D` |
| `CollisionShape2D` has no shape | Yellow warning triangle in Scene dock; no collisions fire | Assign a `RectangleShape2D` (e.g., `Vector2(64, 64)` inner box on `128x128` `icon.svg`) |
| Using `_process()` with `move_and_slide()` | Physics stutter or wall tunneling during frame drops | Move `move_and_slide()` calls into `_physics_process(_delta)` |
| Multiplying `velocity` by `delta` before `move_and_slide()` | Player crawls at ~1/60th normal speed | Assign `velocity = direction * speed` in px/sec; `move_and_slide()` applies tick delta |
| Unused `delta` warning in `_physics_process` | Editor warns `UNUSED_PARAMETER` on `delta` | Name the parameter `_delta: float` |
| Instanced `Player` clipped at top-left | Only bottom-right corner of sprite visible at `(0, 0)` | Select `Player` in `main.tscn` and set `Position` to `(320, 180)` |
| Looking for the legacy **Node** tab | Can't find signal list in Godot 4.6.2 | Use the standalone **Signals** dock next to the **Inspector** |
| WASD keys do nothing | Arrow keys move the hero; WASD doesn't | Add `W`/`A`/`S`/`D` under **Project Settings → Input Map** (`ui_up`/`left`/`down`/`right`) |

## Official Godot Documentation

### Getting Started & Editor
- [Introduction to Godot](https://docs.godotengine.org/en/stable/getting_started/introduction/introduction_to_godot.html): engine overview and design philosophy
- [First look at Godot's interface](https://docs.godotengine.org/en/stable/getting_started/introduction/first_look_at_the_editor.html): editor panels and layout
- [Creating and importing projects](https://docs.godotengine.org/en/stable/tutorials/editor/project_manager.html): Project Manager workflow
- [Nodes and Scenes](https://docs.godotengine.org/en/stable/getting_started/step_by_step/nodes_and_scenes.html): core node/scene mental model

### GDScript & Debugging
- [GDScript reference](https://docs.godotengine.org/en/stable/tutorials/scripting/gdscript/gdscript_basics.html): syntax, types, and annotations
- [GDScript style guide](https://docs.godotengine.org/en/stable/tutorials/scripting/gdscript/gdscript_styleguide.html): official naming and formatting conventions
- [Overridable functions](https://docs.godotengine.org/en/stable/tutorials/scripting/overridable_functions.html): `_init`, `_enter_tree`, `_ready`, `_process`, `_physics_process`
- [Overview of debugging tools](https://docs.godotengine.org/en/stable/tutorials/scripting/debug/overview_of_debugging_tools.html): breakpoints, Debugger panel, Remote Scene Tree, and Visible Collision Shapes

### Architecture, Input & Physics
- [Nodes and scene instances](https://docs.godotengine.org/en/stable/tutorials/scripting/nodes_and_scene_instances.html): instancing scenes and composition
- [Scene tree](https://docs.godotengine.org/en/stable/tutorials/scripting/scene_tree.html): runtime hierarchy and traversal
- [Idle and physics processing](https://docs.godotengine.org/en/stable/tutorials/scripting/idle_and_physics_processing.html): `_process()` vs `_physics_process()`
- [Instancing with signals](https://docs.godotengine.org/en/stable/tutorials/scripting/instancing_with_signals.html): decoupled signal patterns
- [Input examples](https://docs.godotengine.org/en/stable/tutorials/inputs/input_examples.html) & [InputEvent](https://docs.godotengine.org/en/stable/tutorials/inputs/inputevent.html): polling vs event propagation
- [Physics introduction](https://docs.godotengine.org/en/stable/tutorials/physics/physics_introduction.html): physics body types and collision layers/masks

### Class References
- [`Node`](https://docs.godotengine.org/en/stable/classes/class_node.html) | [`Node2D`](https://docs.godotengine.org/en/stable/classes/class_node2d.html) | [`Sprite2D`](https://docs.godotengine.org/en/stable/classes/class_sprite2d.html) | [`CharacterBody2D`](https://docs.godotengine.org/en/stable/classes/class_characterbody2d.html) | [`RigidBody2D`](https://docs.godotengine.org/en/stable/classes/class_rigidbody2d.html) | [`StaticBody2D`](https://docs.godotengine.org/en/stable/classes/class_staticbody2d.html) | [`Area2D`](https://docs.godotengine.org/en/stable/classes/class_area2d.html) | [`CollisionShape2D`](https://docs.godotengine.org/en/stable/classes/class_collisionshape2d.html) | [`RectangleShape2D`](https://docs.godotengine.org/en/stable/classes/class_rectangleshape2d.html) | [`Camera2D`](https://docs.godotengine.org/en/stable/classes/class_camera2d.html) | [`Label`](https://docs.godotengine.org/en/stable/classes/class_label.html) | [`AudioStreamPlayer`](https://docs.godotengine.org/en/stable/classes/class_audiostreamplayer.html) | [`AnimatedSprite2D`](https://docs.godotengine.org/en/stable/classes/class_animatedsprite2d.html) | [`TileMapLayer`](https://docs.godotengine.org/en/stable/classes/class_tilemaplayer.html) | [`Vector2`](https://docs.godotengine.org/en/stable/classes/class_vector2.html) | [`Input`](https://docs.godotengine.org/en/stable/classes/class_input.html)

## Check Your Understanding

Test your mental models before moving to Part II:

1. **Lifecycle order:** If `Player` (`CharacterBody2D`) has a child `Sprite2D`, whose `_ready()` runs first, and why does Godot enforce that order?
   - *Answer:* `Sprite2D._ready()` runs first (bottom-up), right after top-down `_enter_tree()`. That guarantees `Player._ready()` and its `@onready` references see fully initialized children.
2. **Double-delta bug:** Why does setting `velocity = direction * speed * delta` before `move_and_slide()` make the character barely creep forward?
   - *Answer:* `move_and_slide()` expects `velocity` in pixels per second and multiplies by the physics tick internally; multiplying by `delta` yourself shrinks speed by ~60x.
3. **Architecture:** Why shouldn't `Player` or an `Area2D` call `get_parent().open_door()` directly?
   - *Answer:* Hardcoding `get_parent()` couples a reusable scene to a specific parent hierarchy. Following **call down, signal up** lets any level listen to `body_entered` or custom signals cleanly.

## Try Extending It

Before starting Part II, try this 5-minute challenge in `res://player/player.gd`:

- **Add a Sprint key:** Add an `@export var sprint_multiplier: float = 1.6` and check `Input.is_key_pressed(KEY_SHIFT)` (or create a custom `sprint` action in **Project Settings → Input Map**!) to boost speed while held. Bonus: swap `_get_input_direction()` + `.normalized()` for `Input.get_vector()` and verify with the **Remote** Scene Tree that `Player.position` moves 60% faster while sprinting.

## What's Next

Now that you think in scenes, signals, and physics bodies, **Part II: Building the World** puts those foundations into action. In **Module 5: The Overworld: TileMaps and Terrain**, you'll slice a sprite sheet into a `TileSet`, layer four `TileMapLayer` nodes to build the village of **Willowbrook**, attach a following `Camera2D`, and give your hero solid walls and water to collide with.
