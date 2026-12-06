# Module 2: GDScript for Programmers

## What We Have So Far

A Godot 4.6.2 project called **Crystal Saga** with a temporary `main.tscn` sandbox containing a single `Sprite2D`, configured for `640x360` pixel-perfect rendering.

## What We're Building This Module

A script attached to that sprite that responds to keyboard or gamepad input and glides smoothly around the screen. Along the way, you'll learn the GDScript idioms that matter for experienced programmers, how Godot's node lifecycle executes, how the Input Map decouples controls, and how to debug with breakpoints and the Remote Scene Tree.

## GDScript at a Glance

This module assumes you already know how to program. Instead of explaining variables or `for` loops from scratch, we'll focus on the **deltas between general-purpose languages and GDScript**: the engine-aware features that tie your code directly to Godot's scene tree.

Think of GDScript as a statically type-checkable, Python-flavored scripting language wired directly into the engine's object model:

```gdscript
extends Sprite2D

var speed: float = 200.0
var health: int = 100


func _ready() -> void:
	print("Hello from Crystal Saga!")


func _process(delta: float) -> void:
	if health <= 0:
		print("Game over!")
```

Five key ideas separate GDScript from standalone Python or TypeScript:

- **Every `.gd` file is a class extending one Godot type.** `extends Sprite2D` means this script *is* a `Sprite2D` subclass with direct access to `position`, `texture`, and every `Sprite2D` method.
- **Static typing is optional, but treated as a contract here.** Explicit types on exports, signatures, and member fields catch API mismatches at edit time instead of mid-battle.
- **The engine owns the main loop.** You override virtual callbacks like `_ready()` and `_process(delta)` rather than writing a `while running:` loop.
- **Node references are runtime tree lookups.** `$ChildNode` is shorthand for `get_node("ChildNode")`, paired with `@onready` so lookups wait until child nodes exist.
- **Editor and code share data.** `@export` surfaces properties right in the Inspector so you can tune instances without duplicating scripts.

> **See:** [GDScript reference](https://docs.godotengine.org/en/stable/tutorials/scripting/gdscript/gdscript_basics.html), the full language specification covering syntax, annotations, and type rules.

## Creating and Attaching a Script

Let's attach our first script to the `Sprite2D` in `main.tscn`:

1. Open `res://main.tscn`.
2. Select the `Sprite2D` node in the **Scene** dock.
3. Click the **Attach Script** button (the scroll icon with a green `+` at the top of the Scene dock), or right-click `Sprite2D` and choose **Attach Script**.
4. Leave **Language** as `GDScript`, **Path** as `res://sprite_2d.gd`, and **Template** as `Node: Default`.
5. Click **Create**.

Godot switches to the **Script** workspace and generates a starter file:

```gdscript
extends Sprite2D


# Called when the node enters the scene tree for the first time.
func _ready() -> void:
	pass # Replace with function body.


# Called every frame. 'delta' is the elapsed time since the previous frame.
func _process(delta: float) -> void:
	pass
```

Let's unpack what those two virtual callbacks actually mean at runtime.

## The Node Lifecycle: `_ready()` and `_process()`

In most desktop or backend apps, `main()` owns execution order. In Godot, the `SceneTree` drives the lifecycle by invoking **virtual functions** on each node at deterministic moments.

### `_init()`, `_enter_tree()`, and `_ready()`

When a scene loads or a node is added via `add_child()`, Godot runs initialization in a strict two-pass traversal:

1. **`_init()`**: Runs when the object is allocated in memory, before it has a parent or children. No scene tree access exists yet.
2. **`_enter_tree()` (top-down)**: Runs as each node joins the `SceneTree`, **parent before children**.
3. **`_ready()` (bottom-up)**: Runs once a node *and all of its children* are inside the tree, **children before parent**.

That bottom-up `_ready()` order is one of Godot's smartest design choices: inside a parent's `_ready()`, you are guaranteed that every child node has already initialized its own `@onready` variables and finished its own `_ready()`.

<figure>
  <img src="diagrams/m02-lifecycle-order.svg" alt="Two-pass tree initialization diagram showing _init() running at allocation, _enter_tree() traversing top-down from Parent to Child A and Child B, and _ready() firing bottom-up from children to Parent before the frame loop and _exit_tree()" width="800" height="946" loading="lazy">
  <figcaption>How Godot walks a multi-node tree: <code>_enter_tree()</code> descends top-down as nodes attach, then <code>_ready()</code> unwinds bottom-up so parents can safely access initialized children.</figcaption>
</figure>

```gdscript
func _ready() -> void:
	print("I'm alive! My position is: ", position)
```

Replace `pass` in `_ready()` with that `print()` call, save (`Ctrl+S` / `Cmd+S`), and press **F5** (`Cmd+B` on macOS). You'll see the message appear in the **Output** panel at the bottom of the editor. Press **F8** (`Cmd+.` on macOS) to stop.

> **Spiral:** Remember from **Module 1** how a character is a `CharacterBody2D` parent with `Sprite2D` and `CollisionShape2D` children? Bottom-up `_ready()` is why the parent can safely read its children's state the moment the scene starts.

### `_process(delta)` and Frame-Rate Independence

`_process(delta)` runs once every rendered frame (60+ times per second depending on the display). The `delta` float is the elapsed seconds since the previous frame.

Why multiply motion by `delta`? Suppose your monitor renders at 120 FPS while a player's laptop runs at 30 FPS. Moving a flat `5` pixels per frame makes the character travel four times faster on the 120 FPS machine. Multiplying velocity (`200.0` pixels/sec) by `delta` integrates distance over real time, keeping speed identical on every display:

```gdscript
func _process(delta: float) -> void:
	# Without delta: 5 pixels per frame (speed varies with FPS)
	# position.x += 5

	# With delta: 200 pixels per second (consistent regardless of FPS)
	position.x += 200.0 * delta
```

```mermaid
sequenceDiagram
    participant Engine as Godot Engine
    participant Node as Your Node

    Engine->>Node: _init()
    Note right of Node: Object allocated (no tree yet)
    Engine->>Node: _enter_tree()
    Note right of Node: Top-down: parent before child
    Engine->>Node: _ready()
    Note right of Node: Bottom-up: children ready first,<br/>@onready vars populated
    loop Fixed physics ticks (60 Hz default)
        Engine->>Node: _physics_process(delta)
        Note right of Node: Collision and movement
    end
    loop Rendered frames (variable Hz)
        Engine->>Node: _process(delta)
        Note right of Node: Visuals, timers, UI updates
    end
    Engine->>Node: _exit_tree()
    Note right of Node: Removed from tree
```

Notice `_physics_process(delta)` in the diagram: it ticks at a fixed rate (60 Hz by default) regardless of render frame rate. We'll switch to `_physics_process()` in Module 3 when we introduce physics collision.

> **See:** [Idle and physics processing](https://docs.godotengine.org/en/stable/tutorials/scripting/idle_and_physics_processing.html) and [Overridable functions](https://docs.godotengine.org/en/stable/tutorials/scripting/overridable_functions.html) for the full lifecycle callback table.

## Three GDScript Shapes You'll Write Every Day

Before making our sprite interactive, let's lock in the three language idioms you'll use in almost every Crystal Saga script: typed data, contract-checked functions, and `match` dispatch.

### 1. Variables, Constants, and Engine Types

GDScript lets you choose between explicit annotations, inference (`:=`), or dynamic variables. In this series, always type member variables and function signatures so the editor catches mismatched nodes or dictionaries early:

```gdscript
# Option 1: Explicit type annotation (preferred for public fields and exports)
var speed: float = 200.0
var player_name: String = "Aiden"

# Option 2: Type inference with := (great for local variables)
var current_speed := 200.0  # inferred as float
var hero := "Aiden"         # inferred as String

# Option 3: Dynamic typing (valid GDScript, but avoided in this series)
var untyped_speed = 200.0

# Constants (immutable, UPPER_SNAKE_CASE)
const MAX_SPEED: float = 300.0
```

Notice those three `var` styles are alternatives—you wouldn't declare the same variable all three ways in one script.

Here are the built-in types you'll reach for constantly:

| Type | Example | Notes |
|------|---------|-------|
| `int` | `42` | Whole numbers (HP, XP, gold) |
| `float` | `3.14` | Decimals (speed, timers, `delta`) |
| `bool` | `true`, `false` | Flags and conditions |
| `String` | `"hello"` | Always use double quotes by convention |
| `Vector2` | `Vector2(10, 20)` | 2D position, direction, or velocity |
| `Array[T]` | `var scores: Array[int] = [10, 20]` | Typed array; bare `[10, 20]` is an untyped `Array` |
| `Dictionary` | `{"hp": 100}` | Key-value maps for payloads and JSON saves |
| `NodePath` | `^"Sprite2D"` | Pre-parsed node path literal (note the `^` prefix) |
| `Resource` | `load("res://data/items/potion.tres")` | Serialized data asset loaded from disk |

Two quick syntax notes on that table:
- **Typed arrays don't auto-coerce:** A bare literal `[1, 2, 3]` or the return value of `Array.filter()` is an untyped `Array`, not an `Array[int]`. When a function returns `Array[T]`, build or copy into a typed variable (or use `typed_arr.assign(untyped_arr)`).
- **Sigil prefixes (`^` and `&`):** Prefixing a string with `^"..."` creates a `NodePath` literal (used in animations and `get_node()` paths), while `&"..."` creates an interned `StringName` literal for fast dictionary/signal/input-action comparisons.

### 2. Typed Functions as Module Contracts

Function signatures look like Python type hints, using `-> void` when nothing is returned:

```gdscript
func calculate_damage(attack: int, defense: int) -> int:
	return maxi(1, attack - defense)


func take_damage(amount: int) -> void:
	health -= amount
	if health <= 0:
		die()


func heal(amount: int = 10) -> void:
	health = mini(health + amount, max_health)
```

In Crystal Saga, return types are part of the contract: if `InventoryManager.remove_item()` returns `-> bool`, callers can trust `false` means inventory state didn't change.

### 3. Control Flow and `match` Dispatch

Branches and loops read cleanly, using `and`, `or`, `not` instead of `&&`, `||`, `!`, and adding `match` (pattern matching with `_` as the wildcard default):

```gdscript
if health <= 0:
	print("Dead")
elif health < 20:
	print("Critical!")
else:
	print("Fine")

for i in range(5):  # 0, 1, 2, 3, 4
	print(i)

match direction:
	"up":
		velocity.y = -speed
	"down":
		velocity.y = speed
	_:
		velocity = Vector2.ZERO
```

> **Spiral:** `match` becomes our workhorse for clean state transitions in **Module 6** (player states) and **Module 15** (battle command dispatch).

## Connecting Editor and Tree: `@export` and `@onready`

### `@export`: Edit Values per Scene Instance

Think about Dragon Quest's towns. Every villager shares the same basic script (stand around, turn toward the hero, open dialogue on interact), yet each villager needs a different name, sprite, and script line. Without `@export`, you'd maintain dozens of near-identical `.gd` files. With `@export`, you write one reusable script and configure each instance in the **Inspector** (just like passing props to a React component):

```gdscript
@export var speed: float = 200.0
@export var player_name: String = "Aiden"
```

Select the node in the Scene dock and check the Inspector: **Speed** and **Player Name** appear right at the top as editable fields.

### `@onready`: Cache Child Lookups Safely

In a JRPG battle like Chrono Trigger's, UI bars and character sprites update continuously. Calling `get_node()` every frame walks the scene tree by string path over and over. `@onready` defers initialization until `_ready()` runs, caching child references once when the subtree is guaranteed to exist:

```gdscript
@onready var sprite: Sprite2D = $Sprite2D
@onready var health_bar: ProgressBar = $UI/HealthBar
```

The `$` operator is shorthand for `get_node()`: `$UI/HealthBar` resolves child `UI`, then its child `HealthBar`.

> **Warning:** Plain member initializers (`var sprite = $Sprite2D` without `@onready`) evaluate during `_init()`, *before* the node enters the tree or has children. That causes an immediate null crash at startup. Always mark `$Child` fields with `@onready`.

```mermaid
graph TD
    subgraph "Design Time (Inspector)"
        Export["@export var speed = 200\n→ Editable in Inspector"]
    end
    subgraph "Runtime Setup"
        Enter["Node enters SceneTree"]
        Onready["@onready var sprite = $Sprite\n→ Cached node reference"]
    end

    Export --> |"value exists before _ready()"| Enter
    Enter --> |"children are ready"| Onready
    Onready --> |"safe to use each tick/frame"| GameLoop["_physics_process / _process"]

    style Export fill:#e67e22,color:#fff
    style Onready fill:#3498db,color:#fff
    style Enter fill:#7b68ee,color:#fff
    style GameLoop fill:#2ecc71,color:#fff
```

There's also `%UniqueName` for reaching deeply nested nodes without brittle relative paths like `../../../VBox/Label`. Right-click any node in the Scene dock and enable **Access as Unique Name** (a `%` badge appears next to it), then grab it anywhere **inside that same scene** with `%Label`.

## Input: Making Things Move

### The Input Map

When Undertale shipped, players immediately wanted WASD, arrow keys, or controller bindings. Hard-coding `KEY_Z` or `KEY_RIGHT` across dozens of scripts makes rebinding painful. Godot puts a semantic **action name** between hardware keys and your gameplay code.

Every new project starts with built-in UI actions mapped to keyboard and gamepad inputs:

| Action | Default Keyboard | Default Gamepad |
|--------|------------------|-----------------|
| `ui_up` | Arrow Up | D-pad Up, Left Stick Up |
| `ui_down` | Arrow Down | D-pad Down, Left Stick Down |
| `ui_left` | Arrow Left | D-pad Left, Left Stick Left |
| `ui_right` | Arrow Right | D-pad Right, Left Stick Right |
| `ui_accept` | Enter, Keypad Enter, Space | Face Button Bottom (A / Cross) |
| `ui_cancel` | Escape | Face Button Right (B / Circle) |

Inspect or edit these under **Project → Project Settings → Input Map**.

> **Note:** `ui_*` actions do **not** bind WASD by default. To add WASD now: open **Project → Project Settings → Input Map**, click the **+** next to `ui_up`, press `W`, and click **OK**. Repeat for `ui_down` (`S`), `ui_left` (`A`), and `ui_right` (`D`).

> **Note:** `Input` is a built-in C++ **engine singleton** globally available in every script. In **Module 7**, we'll build our own project **autoload** (`SceneManager`), which is a GDScript node mounted under `/root` that persists across scene swaps.

### Polling Input in Code

For continuous movement, poll the `Input` singleton each frame:

```gdscript
# True every frame the action is held down
Input.is_action_pressed("ui_up")

# True only on the single frame the action was pressed
Input.is_action_just_pressed("ui_accept")

# True only on the frame released
Input.is_action_just_released("ui_accept")

# Returns -1.0 to 1.0 across two opposing actions (supports analog sticks)
Input.get_axis("ui_left", "ui_right")
```

> **See:** [Input examples](https://docs.godotengine.org/en/stable/tutorials/inputs/input_examples.html), covering polling and event-driven input patterns.

### Moving the Sprite

Replace `res://sprite_2d.gd` with this movement script:

```gdscript
extends Sprite2D

@export var speed: float = 200.0


func _process(delta: float) -> void:
	var direction := Vector2.ZERO

	if Input.is_action_pressed("ui_right"):
		direction.x += 1.0
	if Input.is_action_pressed("ui_left"):
		direction.x -= 1.0
	if Input.is_action_pressed("ui_down"):
		direction.y += 1.0
	if Input.is_action_pressed("ui_up"):
		direction.y -= 1.0

	# Normalize so diagonal movement isn't ~41% faster than cardinal movement
	if direction != Vector2.ZERO:
		direction = direction.normalized()

	position += direction * speed * delta
```

Let's unpack what's happening:
1. Using four independent `if` checks (rather than `elif`) lets opposite keys cancel out and perpendicular keys combine into diagonals.
2. Calling `direction.normalized()` scales a diagonal vector like `(1, 1)` (length $\sqrt{2} \approx 1.414$) back down to unit length `1.0` so diagonal movement isn't 41% faster.
3. `position += direction * speed * delta` integrates velocity into pixels moved for this frame.

Save (`Ctrl+S` / `Cmd+S`) and press **F5** (`Cmd+B` on macOS). Use arrow keys (or WASD if bound) to slide the Godot icon around the viewport.

> **Note:** This smooth, pixel-level motion is "free movement." Some JRPGs use tile-snapped grid movement instead. We'll build free movement for Crystal Saga in Part II so towns and forests feel fluid and responsive.

<div class="interactive-widget" data-widget="movement-vector-lab">
  <p>Interactive movement vector and delta-time lab requires JavaScript.</p>
</div>

## Debugging: `print()`, Breakpoints, and the Remote Scene Tree

**Module 1** mentioned that **Output** is your primary console until breakpoints come into play. Let's put all three layers of Godot's debugging toolkit in your hands right now.

### 1. Structured Logging

```gdscript
func _ready() -> void:
	print("Game started! Position: ", position)
	push_warning("Low HP test warning")   # Yellow warning in Debugger -> Errors
	push_error("Invalid item test error")  # Red error (logged without crashing)
```

> **Warning:** Avoid leaving `print()` inside `_process()` or `_physics_process()` once you finish diagnosing an issue. Flooding the Output panel 60 times a second slows down the editor.

### 2. Breakpoints and the Debugger Panel

Because GDScript is integrated into the editor, you get a real step-through debugger:

1. In the **Script** workspace, click the left margin gutter next to a line number inside `_process()` (a red dot appears), press **F9** (`Cmd+Shift+B` on macOS), or temporarily write the `breakpoint` keyword on its own line.
2. Run the project (**F5** / `Cmd+B`). Execution pauses the instant that line is reached, and a green arrow marks the active line.
3. Open the **Debugger** panel at the bottom of the editor. Under the **Debugger** tab, inspect **Stack Frames** on the left and **Locals / Members** on the right (including `direction`, `delta`, and `position`).
4. Use the toolbar buttons (**Step Over**, **Step Into**, **Continue**, or **Break**) to step line by line, then click the red gutter dot to remove the breakpoint.

### 3. The Remote Scene Tree

While the game is running (without even pausing at a breakpoint), look at the top of the **Scene** dock on the left and click the **Remote** tab:

- You see the *live* runtime hierarchy (`root` → `Main` → `Sprite2D`).
- Click `Sprite2D` under **Remote** and watch its `Position` update in real time in the Inspector as you move around the game window.

You'll rely on **Remote** constantly once we spawn enemies, UI overlays, and autoloads dynamically.

> **See:** [Overview of debugging tools](https://docs.godotengine.org/en/stable/tutorials/scripting/debug/overview_of_debugging_tools.html), covering breakpoints, the Debugger panel, and the Remote Scene Tree.

## Essential Script Editor Shortcuts

A few default Godot 4.6 editor shortcuts save huge amounts of time:

- **Ctrl+Click** (`Cmd+Click` on macOS) on any symbol: jump to its declaration.
- **F1**: open Godot's built-in offline API docs for any class, property, or method.
- **Ctrl+Space**: trigger autocompletion.
- **Ctrl+K** (`Cmd+K` on macOS): toggle line comment (`#`).
- **Ctrl+Alt+Down** (`Cmd+Shift+Down` on macOS): **Duplicate Lines** (`Ctrl+Shift+D` / `Cmd+Shift+C` duplicates only the active selection).
- **F9** (`Cmd+Shift+B` on macOS): toggle breakpoint on the current line.

## Language Gotchas for Experienced Engineers

### From Python
- **GDScript is not Python:** No list comprehensions, `self` is optional (only needed to disambiguate shadowed local variables), and `for`/`if` blocks use tabs by default.
- **Dictionaries:** Prefer JSON/Python style `{"key": value}` (with quotes on string keys). Godot also supports Lua-style `{key = value}` shorthand without quotes, though mixing the two styles gets confusing fast.

### From JavaScript / TypeScript
- **Indentation is syntax:** Tabs and spaces cannot be mixed on the same block. No braces, no semicolons.
- **`null` vs zero values:** Unassigned object references are `null`, while value types like `Vector2`, `int`, and `String` are never `null` (`Vector2.ZERO`, `0`, `""`).

### From C# / Java
- **Implicit file classes:** You don't wrap a file in `class MyClass { ... }`: every `.gd` script is implicitly a class. When you *do* want a globally named type (as we will for custom `Resource` schemas in **Module 9**), add `class_name ItemData` at the top of the file; GDScript also supports nested `class Helper:` blocks inside a file.
- **Access & collections:** There are no `public`/`private` keywords; prefix internal helpers and fields with `_` by convention. Alongside typed arrays (`Array[int]`), Godot 4.4+ also supports typed dictionaries (`Dictionary[String, int]`), though plain `Dictionary` remains the go-to for mixed-type payloads.

> **See:** [GDScript style guide](https://docs.godotengine.org/en/stable/tutorials/scripting/gdscript/gdscript_styleguide.html), the official formatting, naming, and ordering conventions.

## Putting It Together: A Clean First Script

Replace the contents of `res://sprite_2d.gd` with this refactored version:

```gdscript
extends Sprite2D
## A simple movable sprite, our Part I sandbox for testing input and delta time.

@export var speed: float = 200.0


func _ready() -> void:
	print("Crystal Saga: sprite loaded at ", position)


func _process(delta: float) -> void:
	var direction := _get_input_direction()

	if direction != Vector2.ZERO:
		direction = direction.normalized()

	position += direction * speed * delta


func _get_input_direction() -> Vector2:
	return Vector2(
		Input.get_axis("ui_left", "ui_right"),
		Input.get_axis("ui_up", "ui_down"),
	)
```

Let's unpack the three upgrades in this listing:

1. **`##` doc comments:** Unlike `#` regular comments, `##` attaches documentation directly to the class or variable below it. Press **F1** and search or hover over `speed` in the Inspector and Godot displays your `##` description automatically.
2. **`Input.get_axis()`:** Replaces four `is_action_pressed` branches with two opposing-action axes returning `-1.0` to `1.0`, handling both digital keys and analog sticks cleanly.
3. **`_get_input_direction()` helper:** Isolates input reading behind a `_`-prefixed private method, keeping `_process()` readable at a glance.

> **Note:** Godot 4 also provides an even shorter one-liner that combines both axes, deadzone filtering, and circular length clamping in one call: `Input.get_vector("ui_left", "ui_right", "ui_up", "ui_down")`. Learning `get_axis()` + `.normalized()` first makes what `get_vector()` does under the hood transparent, and both patterns are idiomatic in Godot 4.6.

> **See:** [InputEvent](https://docs.godotengine.org/en/stable/tutorials/inputs/inputevent.html), explaining how discrete input events propagate through the scene tree (which we'll use for dialogue and menus in Part III).

## Engineering Contract

`res://sprite_2d.gd` extends `Sprite2D`, exposes `@export var speed: float = 200.0` in the Inspector, and updates `position` in pixels per second inside `_process(delta)` using named `ui_*` input actions rather than hard-coded keys. Bad node paths or type mismatches surface immediately in the editor or Debugger panel.

## Engine Gotcha

`@onready` variables are populated right before `_ready()` fires, once all child nodes exist. Plain member initializers run earlier during `_init()`, so writing `var sprite = $Sprite2D` without `@onready` will always fail with a null reference at startup.

## What We've Learned

- **GDScript** combines Python-like syntax with static typing (`: Type`, `:=`), `-> void` contracts, and engine annotations (`@export`, `@onready`).
- **Node lifecycle order:** `_init()` allocates the object, `_enter_tree()` walks top-down (parent before child), and `_ready()` walks bottom-up (children before parent).
- **`_process(delta)`** ticks per rendered frame; multiplying speed by `delta` keeps motion frame-rate independent.
- **Input Map actions** (`ui_*`) abstract keyboard and gamepad hardware behind semantic names (`Input.get_axis()`, `Input.get_vector()`).
- **`%UniqueName`** (via **Access as Unique Name**) reaches any tagged node inside the same scene without brittle relative paths.
- **Breakpoints (`F9` / `Cmd+Shift+B`), the Debugger panel, and the Remote Scene Tree** let you inspect live runtime state alongside `print()`.

## What You Should See

When you press **F5** (`Cmd+B` on macOS):
- The Godot icon moves smoothly in all 8 directions with arrow keys (and WASD if bound)
- Diagonal speed matches horizontal and vertical speed
- The **Output** panel logs `Crystal Saga: sprite loaded at (320, 180)`
- Switching to the **Remote** tab in the Scene dock shows `Sprite2D`'s live `Position` updating as you move

## Next Module

Right now our sprite slides across an empty void with no walls or collision. In **Module 3: Thinking in Scenes**, we'll replace this throwaway test sprite with a proper, reusable `Player` scene built on `CharacterBody2D`, switch to fixed-timestep `_physics_process()`, and connect our first signal through Godot 4.6's **Signals** dock.
