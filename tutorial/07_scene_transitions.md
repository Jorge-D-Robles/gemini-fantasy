# Module 7: Connecting Worlds: Scene Transitions

## What We Have So Far

An animated player character with a state machine, walking around the town of Willowbrook with proper collision and Y-sorting. But the town is an island, and there's no way to leave.

## What We're Building This Module

A second area (Whisperwood Forest), exit zones that detect when the player walks to the edge of a map, and a **SceneManager** autoload that handles smooth fade-to-black transitions between locations. By the end, Crystal Saga will have two areas you can walk between.

## Why Scenes Map to Locations

In a JRPG, each location is typically one scene:

- Willowbrook (town) → `willowbrook.tscn`
- Whisperwood (forest) → `whisperwood.tscn`
- Crystal Cavern (dungeon) → `crystal_cavern.tscn`
- Battle Screen → `battle.tscn`

When the player walks to the edge of town, the game transitions to the forest. When they walk to the forest entrance, it transitions back to town. This is a **scene change**: the current scene is freed (removed from memory), and the new scene is loaded and instanced.

The challenge: how do we manage these transitions cleanly? Who handles the fade effect? How does the new scene know where to spawn the player?

The answer is our first **autoload**.

## Autoloads: Your First Project Singleton

You've been using Godot's built-in **Engine Singletons** since Module 2: `Input`, `Engine`, `Time`, `Performance`, and `AudioServer` are C++ subsystems wired directly into the engine and exposed globally by name.

Now we're going to create our first project **autoload**. While Engine Singletons live in C++ outside the scene tree, an **autoload** is a `.tscn` scene or `.gd` script that Godot automatically instantiates as a child of `/root` at startup:
1. It loads automatically before the main scene enters the tree
2. It persists across scene changes (it is never freed when levels swap)
3. Its root node name becomes globally accessible from any GDScript

This makes autoloads ideal for app-scoped systems: scene transitions, inventory, audio, quest tracking, and save state. Think of them as persistent service singletons sitting alongside the active level under `/root`.

> **See:** [Singletons (Autoload)](https://docs.godotengine.org/en/stable/tutorials/scripting/singletons_autoload.html), the official guide to autoloads, including when and why to use them.

> **Warning:** Autoloads are powerful but easy to overuse. Not everything needs to be global. If a system only matters within a single scene (like the layout of a specific room), keep it local. We'll use autoloads for systems that genuinely need to persist across the entire game.

## Building the SceneManager

The SceneManager handles scene transitions: fading out, loading the new scene, fading in, and positioning the player at the correct spawn point.

### Step 1: Create the Script

We'll write the script first, then build the nodes it references (`$TransitionLayer/ColorRect` and `$TransitionLayer/AnimationPlayer`) in Step 2. Don't worry if `await` and groups look new right here; we'll unpack both right after setting up the scene.

Create a new folder `res://autoloads/` and a new script `res://autoloads/scene_manager.gd`:

```gdscript
extends Node
## Manages scene transitions with fade effects.
## Registered as an autoload. Accessible as SceneManager from anywhere.

signal transition_started
signal transition_finished

@onready var _color_rect: ColorRect = $TransitionLayer/ColorRect
@onready var _anim_player: AnimationPlayer = $TransitionLayer/AnimationPlayer

var _target_scene_path: String = ""
var _target_spawn_point: String = ""
var _is_transitioning: bool = false


func change_scene(scene_path: String, spawn_point: String = "default") -> void:
    if _is_transitioning:
        return

    _is_transitioning = true
    _target_scene_path = scene_path
    _target_spawn_point = spawn_point

    var outgoing_player := get_tree().get_first_node_in_group("player")
    if outgoing_player and outgoing_player.has_method("set_disabled"):
        outgoing_player.set_disabled(true)

    transition_started.emit()
    _anim_player.play("fade_out")
    await _anim_player.animation_finished

    # change_scene_to_file() is deferred until the end of the current frame so
    # Godot never frees nodes mid-physics callback (such as body_entered).
    var err := get_tree().change_scene_to_file(_target_scene_path)
    if err != OK:
        push_error("SceneManager: failed to load '%s' (error %d)." % [_target_scene_path, err])
        if outgoing_player and is_instance_valid(outgoing_player) and outgoing_player.has_method("set_disabled"):
            outgoing_player.set_disabled(false)
        _anim_player.play("fade_in")
        await _anim_player.animation_finished
        _is_transitioning = false
        transition_finished.emit()
        return

    # Wait for the new scene to be instantiated, added to the tree, and _ready().
    await get_tree().scene_changed

    _place_player_at_spawn()

    _anim_player.play("fade_in")
    await _anim_player.animation_finished

    _is_transitioning = false
    transition_finished.emit()


func _place_player_at_spawn() -> void:
    var player := get_tree().get_first_node_in_group("player")
    if not player:
        return

    # Find the matching spawn point marker in the new scene
    var spawn_markers := get_tree().get_nodes_in_group("spawn_points")
    for marker in spawn_markers:
        if marker.name == _target_spawn_point:
            _teleport_player(player, marker.global_position)
            return

    # If no matching spawn point, fall back to "default"
    for marker in spawn_markers:
        if marker.name == "default":
            _teleport_player(player, marker.global_position)
            return

    # Neither the requested spawn point nor a "default" marker exists.
    push_warning("SceneManager: no spawn point '%s' and no 'default' in %s; player position unchanged." % [_target_spawn_point, _target_scene_path])


func _teleport_player(player: Node, target_pos: Vector2) -> void:
    player.global_position = target_pos
    var camera := player.get_node_or_null("Camera2D") as Camera2D
    if camera:
        camera.reset_smoothing()
```

Notice three safeguards in that script:
- **Checking the `Error` return of `change_scene_to_file()`:** If a path has a typo, `change_scene_to_file()` returns an error code and `scene_changed` never emits. Without checking `err != OK`, `_is_transitioning` would stay `true` forever and softlock every exit in the game.
- **Calling `camera.reset_smoothing()` after teleporting:** Remember `Position Smoothing` on `Camera2D` from Module 5? If you move `player.global_position` to a spawn point across the map without resetting smoothing, the camera visibly pans across the level during `fade_in` instead of starting centered on the hero.
- **Disabling the player during `fade_out`:** Calling `set_disabled(true)` (from Module 6's state machine) stops the hero from walking around blindly during the 0.3-second fade to black.

> **Spiral:** Notice how `SceneManager` calls `outgoing_player.set_disabled(true)` without touching `player.gd`'s internal enum; that's the public state-machine API we designed in Module 6 paying off immediately.

<figure>
  <img src="diagrams/m07-scene-transition-timeline.svg" alt="Two-lane horizontal timeline showing persistent /root/SceneManager surviving while Willowbrook is freed at frame-end and replaced by Whisperwood before spawn placement and fade-in" width="800" height="966" loading="lazy">
  <figcaption>Because <code>change_scene_to_file()</code> frees the outgoing scene at the end of the frame, keeping the transition coroutine on persistent <code>/root/SceneManager</code> ensures spawn placement and <code>fade_in</code> finish cleanly.</figcaption>
</figure>

```mermaid
graph TD
    Exit["ExitZone calls\nSceneManager.change_scene(path, spawn)"]
    Lock["_is_transitioning = true"]
    FadeOut["AnimationPlayer\nplay fade_out"]
    Swap["SceneTree\nchange_scene_to_file(path)"]
    Wait["await get_tree().scene_changed"]
    Spawn["_place_player_at_spawn()"]
    FadeIn["AnimationPlayer\nplay fade_in"]
    Unlock["_is_transitioning = false\ntransition_finished emitted"]

    Exit --> Lock
    Lock --> FadeOut
    FadeOut --> Swap
    Swap --> Wait
    Wait --> Spawn
    Spawn --> FadeIn
    FadeIn --> Unlock

    style Exit fill:#2ecc71,color:#fff
    style FadeOut fill:#8e44ad,color:#fff
    style Swap fill:#3498db,color:#fff
    style FadeIn fill:#8e44ad,color:#fff
```

### Step 2: Create the Scene

In every JRPG, fade effects and dialogue boxes must render on top of the game world regardless of where the camera is pointing. In Earthbound, the swirling battle transition overlay covers everything: the map, the enemies, and the party. A regular `Node2D` would move with the camera and sort against world sprites. A **CanvasLayer** creates a separate rendering surface immune to camera transforms and draws strictly by its integer `Layer` number. We'll reserve **Layer `100`** for `TransitionLayer` so our screen fades always sit above dialogue boxes (`10`), menus (`20`), and pause overlays (`50`) that we build in later modules.

The SceneManager needs visible nodes (a `ColorRect` for the black overlay and an `AnimationPlayer` for the fade):

1. Create a new scene with `Node` as root. Rename it to `SceneManager`.
2. Set the root node's **Process → Mode** to **Always** in the Inspector. This ensures the SceneManager continues working even when the game is paused (which we'll use for the inventory screen in Module 12 and the pause menu in Module 25).
3. Add a **CanvasLayer** child. Rename it to `TransitionLayer`. Set its **Layer** to `100` in the Inspector so it draws on top of everything.
4. Inside `TransitionLayer`, add a **ColorRect** child. Set its **Color** to black (`Color(0, 0, 0, 1)`).
5. Set the `ColorRect` to cover the full screen: click **Anchors Preset → Full Rect** in the toolbar (or Inspector under Layout).
6. Under **CanvasItem → Visibility → Modulate**, keep RGB at `255` (white) and set **A** (alpha) to `0` so the black rectangle starts fully transparent.
7. Under **Control → Mouse → Filter**, set it to **Ignore** (`MOUSE_FILTER_IGNORE`).
8. Add an **AnimationPlayer** as a child of `TransitionLayer`.

> **Warning:** Do **not** skip step 7 (`Mouse → Filter → Ignore`). Every `Control` node (including `ColorRect`) defaults to `Stop` (`MOUSE_FILTER_STOP`), which consumes all mouse clicks and hover events within its bounds even when `Modulate` alpha is `0`. Leaving a full-screen `ColorRect` on `CanvasLayer` 100 set to `Stop` will silently block every button click in dialogue, inventory, shops, and title screens later in the series!

### Step 3: Create the Fade Animations

Select the AnimationPlayer and create two animations. Here's the step-by-step for the first one:

**`fade_out`** (0.3 seconds):
1. In the Animation panel at the bottom, click **Animation → New**. Name it `fade_out`.
2. Set the animation length to `0.3` (the number field next to the timeline).
3. Click **Add Track → Property Track**. Select the `ColorRect` node.
4. Choose the **`modulate`** property from the list.
5. Right-click the timeline at time `0.0` and choose **Insert Key**. Set the value's alpha to `0.0` (transparent).
6. Right-click at time `0.3` and insert another key. Set alpha to `1.0` (fully opaque/black).

> **See:** [Introduction to animations](https://docs.godotengine.org/en/stable/tutorials/animation/introduction.html), explaining how to create animations with property tracks in AnimationPlayer.

**`fade_in`** (0.3 seconds):
Same process, but reversed:
- At time 0: `modulate` alpha = `1.0` (fully black)
- At time 0.3: `modulate` alpha = `0.0` (transparent)

Attach the `scene_manager.gd` script to the root `SceneManager` node. Save the scene as `res://autoloads/scene_manager.tscn`.

> **Note:** We use a CanvasLayer with a high layer number (100) so the fade overlay draws on top of everything: UI, game world, particles, all of it. CanvasLayer nodes exist outside the normal rendering order.

> **See:** [CanvasLayer](https://docs.godotengine.org/en/stable/classes/class_canvaslayer.html), explaining how CanvasLayer works and why it's essential for UI and overlays.

### Step 4: Register the Autoload

1. Go to **Project → Project Settings → Globals → Autoload**.
2. Click the folder icon and select `res://autoloads/scene_manager.tscn`.
3. The name will auto-fill as `SceneManager`. Keep it.
4. Click **Add**.

Now `SceneManager` is globally accessible. Any script in the game can call `SceneManager.change_scene(...)`.

> **See:** [Change scenes manually](https://docs.godotengine.org/en/stable/tutorials/scripting/change_scenes_manually.html), covering the built-in `change_scene_to_file()` and why a wrapper autoload is often needed.

## Understanding `await`

The SceneManager uses `await`, a GDScript keyword that pauses the function until a signal is emitted, then resumes.

```gdscript
_anim_player.play("fade_out")
await _anim_player.animation_finished  # Pause here until the animation finishes
# ...this code runs after the animation is done
```

This makes async sequences (fade out → change scene → fade in) readable as linear code. Without `await`, you'd need callbacks or a state machine just for the transition.

Note two important engine details about why this coroutine lives on `SceneManager` rather than `exit_zone.gd`:
1. **Why `change_scene_to_file()` is deferred:** `body_entered` fires during the physics step. If Godot deleted the old scene synchronously inside a collision callback, any subsequent physics checks or pending callbacks in that frame would hit freed pointers. Deferring the swap queues teardown for the end of the current frame, and `SceneTree.scene_changed` notifies you once the new scene has entered the tree and run `_ready()`.
2. **Why the coroutine must live on an autoload:** If `exit_zone.gd` itself ran `await get_tree().scene_changed`, `ExitZone` would be freed when `Willowbrook` unloads, orphaning the coroutine mid-await so the code after `await` never executes. Because `SceneManager` lives under `/root` and survives the swap, its coroutine resumes reliably.

```mermaid
sequenceDiagram
    participant Code as Your Script
    participant Anim as AnimationPlayer
    
    Code->>Anim: play("fade_out")
    Code-->>Code: await animation_finished
    Note right of Code: Execution pauses here.<br/>Other nodes keep running.
    
    loop Every frame
        Anim->>Anim: update alpha
    end
    
    Anim-->>Code: emit signal "animation_finished"
    Note right of Code: Execution resumes!
    Code->>Code: Run next line
```

`await` can wait for any signal:
```gdscript
await get_tree().create_timer(1.0).timeout  # Wait 1 second
await some_node.some_signal                  # Wait for a custom signal
```

## Exit Zones

In every JRPG from Dragon Quest to Pokemon, walking to the edge of a town smoothly transitions you to the next area. The player never clicks a "leave town" button; they just walk south and the game detects that they have crossed an invisible boundary. The alternative, checking the player's position every frame with `if position.x > map_width` is fragile, hard-coded, and needs rewriting for every map shape. Exit zones are reusable: the same script works on every map edge, every door, and every warp point.

An **exit zone** is an Area2D that detects when the player enters it and triggers a scene change. We'll set up bidirectional exits between Willowbrook and Whisperwood.

### Creating an Exit Zone

In the Willowbrook scene, add an Area2D:

1. Add an **Area2D** child to `Willowbrook`. Rename it to `ExitToWhisperwood`.
2. Add a **CollisionShape2D** child to the Area2D.
3. Set the shape to a `RectangleShape2D` and position/size it at the map edge where the forest exit should be (e.g., along the south edge of the map).

Create a script for exit zones. Save as `res://scenes/exit_zone.gd`:

```gdscript
extends Area2D
## A zone that triggers a scene transition when the player enters.

@export_file("*.tscn") var target_scene: String
@export var target_spawn_point: String = "default"


func _ready() -> void:
    # In Module 3, we connected signals through the editor UI. That works when both
    # sender and receiver are in the same scene and you are placing nodes manually.
    # But the exit zone script is designed to be reusable: attach it to any Area2D
    # in any scene and it just works. Connecting the signal in code means the
    # connection is self-contained. As your game grows, code-based connections
    # become the standard for reusable components.
    body_entered.connect(_on_body_entered)


func _on_body_entered(body: Node2D) -> void:
    if body.is_in_group("player"):
        SceneManager.change_scene(target_scene, target_spawn_point)
```

> **Note:** The Area2D's default collision mask monitors layer 1, which is the same layer the player's CharacterBody2D is on by default. If you changed collision layers in Module 5, make sure the exit zone's **Collision → Mask** includes the player's layer.

Attach this script to `ExitToWhisperwood`. In the Inspector, set:
- **Target Scene:** `res://scenes/whisperwood/whisperwood.tscn`
- **Target Spawn Point:** `from_town`

> **Note:** `@export_file("*.tscn")` creates a filtered file picker in the Inspector that only shows `.tscn` files. Starting in Godot 4.4, picking a file through `@export_file` stores a `uid://` resource identifier inside the `.tscn` file rather than a plain `res://` path string, so moving or renaming a scene in the FileSystem dock won't break your exit. `get_tree().change_scene_to_file()` resolves both `uid://` and `res://` strings automatically.

### Player Groups

The exit zone checks `body.is_in_group("player")`. We need to add the player to this group.

**Groups** are tags you can assign to any node. A node can belong to multiple groups, and you can find all nodes in a group with `get_tree().get_nodes_in_group("name")` or get the first match with `get_tree().get_first_node_in_group("name")`. Think of them as labels for querying; they let systems find nodes without hard-coded paths.

1. Open `res://player/player.tscn`.
2. Select the `Player` (CharacterBody2D) root node.
3. Open the **Groups** dock next to the Inspector *(formerly a section inside the **Node** tab in older Godot 4.x releases)*.
4. Click **+** (or type `player` into the group field) and add the `player` group.

> **See:** [Groups](https://docs.godotengine.org/en/stable/tutorials/scripting/groups.html): Godot's node tagging system. We'll use groups again in later modules for encounter zones, UI elements, and save points.

### Spawn Points

In Pokemon, walking from Route 1 into Viridian City places you at the south entrance. Flying to Viridian City places you at the Pokemon Center. Same destination, different spawn position depending on how you arrived. This is why spawn points need names: the SceneManager doesn't just load a scene, it loads a scene and places you at a specific named location.

A spawn point is a simple **Marker2D** node that marks where the player should appear. Add them to your scenes:

In `willowbrook.tscn`:
1. Add a **Marker2D** node. Rename it to `default`.
2. Position it where the player should start (town center).
3. Add it to the `spawn_points` group.
4. Add another Marker2D named `from_forest`, positioned near the south exit.
5. Add it to the `spawn_points` group too.

The SceneManager's `_place_player_at_spawn()` finds these markers by group and name, and teleports the player to the matching one.

## Building Whisperwood Forest

Create a second area to connect to:

1. Create a new folder: `res://scenes/whisperwood/`
2. Create a new scene: `Node2D` root, rename to `Whisperwood`.
3. Save as `res://scenes/whisperwood/whisperwood.tscn`.

Reuse the same TileSet from Module 5 (`town_tileset.tres`). Add TileMapLayers using the same workflow (Ground, Detail, Objects, AbovePlayer) and assign the TileSet to each. In Module 16, we'll create a dedicated dungeon tileset with a different aesthetic.

Design a simple forest area (at least 20x15 tiles). Use grass tiles for ground, tree tiles for borders, and path tiles through the center:
- Ground layer: paint grass everywhere, then carve a 3-tile-wide path winding through the middle
- Objects layer: build the north and south borders out of tree trunks, rocks, and shrubs; collision belongs on the trunk/rock tiles, not on the grass path
- AbovePlayer layer: add canopy tiles above the tree line so the player can walk "under" the leaves
- An entrance on the north side (connecting to Willowbrook)
- Leave a visual path gap on the south side for the future Crystal Cavern entrance (do **not** attach an `ExitZone` there yet; `crystal_cavern.tscn` won't exist until Module 16)

<figure>
  <img src="images/concepts/whisperwood-forest.jpg" alt="Top-down 16-bit pixel-art concept mockup of Whisperwood Forest showing a sunlit misty evergreen clearing, tall pine trees, a winding dirt path lined with glowing cyan lanterns, mossy boulders, ferns, wildflowers, and a wooden treasure chest on the left" width="960" height="536" loading="lazy">
  <figcaption>Visual target for Whisperwood Forest: a winding dirt path framed by dense pines and mossy boulders, with canopy tiles on <code>AbovePlayer</code> overhanging the trail.</figcaption>
</figure>

**Whisperwood scene structure checklist** (make sure you have all of these):

1. `Whisperwood` (Node2D), root
2. `Ground` (TileMapLayer), grass, paths
3. `Detail` (TileMapLayer), small decorations
4. `YSortGroup` (Node2D, `y_sort_enabled = true`)
   - `Objects` (TileMapLayer, `y_sort_enabled = true`), trees, rocks
   - Player instance (`player.tscn`)
5. `AbovePlayer` (TileMapLayer), treetop canopy
6. Spawn points (Marker2D nodes, added to `spawn_points` group):
   - `from_town`: near the north entrance
   - `default`: same position as `from_town`
7. Exit zone:
   - `ExitToWillowbrook` (Area2D + `exit_zone.gd`) at the north edge, pointing to `res://scenes/willowbrook/willowbrook.tscn` with spawn point `from_forest`

If you test and see an empty forest with no player, check that you instanced `player.tscn` into the YSortGroup (not the root).

### Per-Area Camera Limits

In Module 5, we tested `Camera2D` limits (`0, 0, 640, 480`) directly on `player.tscn` and promised to revisit them once Whisperwood arrived. Here is why that matters now: `player.tscn` is shared across every map. If `player.tscn` hardcodes Willowbrook's `640×480` limits, then a smaller `20×15` (`320×240`) Whisperwood lets the camera show black void, while a larger forest clamps the camera halfway across the map.

Keep `player.tscn` map-agnostic by resetting its `Camera2D` limits back to Godot's unlimited defaults (`-10000000` / `10000000`; click the circular **Reset** arrow next to each **Limit** field in `player.tscn`). Then set limits *per map* using either pattern:
- **Quick editor override:** Right-click the `Player` instance inside `willowbrook.tscn` (and `whisperwood.tscn`), enable **Editable Children**, select its `Camera2D`, and set only that scene's `Limit` values.
- **Automatic code pattern (recommended):** Call `Ground.get_used_rect()` from a small map script's `_ready()` so the area computes its own pixel bounds directly from the tiles you painted:
  ```gdscript
  var used: Rect2i = $Ground.get_used_rect()
  var tile_size: Vector2i = $Ground.tile_set.tile_size
  var cam := get_tree().get_first_node_in_group("player").get_node("Camera2D") as Camera2D
  cam.limit_left = used.position.x * tile_size.x
  cam.limit_top = used.position.y * tile_size.y
  cam.limit_right = used.end.x * tile_size.x
  cam.limit_bottom = used.end.y * tile_size.y
  ```
  Each area now frames itself without duplicating pixel counts in the Inspector.

> **Note:** For now, we're placing the Player instance directly in each scene. This means there are technically multiple Player instances across scenes. That's fine because only one scene is loaded at a time.

## Signal Lifecycle Across Scene Changes

An important detail to understand: when `get_tree().change_scene_to_file()` swaps scenes, the outgoing scene is **freed**, and all its nodes are removed from the tree and deleted. This means:

1. All signal connections between nodes inside that scene are cleaned up automatically (as we covered in Module 3).
2. The SceneManager's own signals (`transition_started`, `transition_finished`) still work because `SceneManager` is an autoload and is never freed.
3. Connecting a named method on a scene node to an autoload signal (such as `SceneManager.transition_finished.connect(_on_transition_done)`) is also cleaned up automatically when the scene node is freed, leaving no dangling references.

> **Warning:** Watch out for **lambdas capturing scene nodes** when connecting to an autoload! A named method (`_on_transition_done`) tracks its owning node, so Godot auto-disconnects it on `queue_free()`. By contrast, an inline lambda attached to a persistent autoload (`SceneManager.transition_finished.connect(func(): label.show())`) keeps a closure alive inside the autoload's signal list even after the scene swaps, causing freed-object errors unless you guard with `is_instance_valid()` or manually disconnect in `_exit_tree()`. Prefer named methods for autoload connections.

> **Spiral:** Remember signal auto-disconnection from Module 3? Autoload persistence is the other half of that model: level scenes are ephemeral, while `/root/SceneManager` stays anchored in the tree across swaps.

## Testing the Flow (and Inspecting the Remote Scene Tree)

1. Set `res://scenes/willowbrook/willowbrook.tscn` as the main scene (**Project → Project Settings → Application → Run → Main Scene**).
2. Press **F5**.
3. Walk the player to the south exit.
4. The screen should fade to black, then the forest appears, with the player at the `from_town` spawn point.
5. While the game is still running, switch back to the Godot editor and click the **Remote** tab at the top of the **Scene** dock (next to **Local**):
   - Under `root`, you'll see **both** `SceneManager` (your persistent autoload) and `Whisperwood` (the active level).
   - Walk back north into `ExitToWillowbrook` while watching **Remote**: `Whisperwood` disappears and `Willowbrook` takes its place, while `SceneManager` never leaves `/root`.
   - Expand `Willowbrook → YSortGroup → Player` to verify `Player` sits inside `YSortGroup` and inspect its live `global_position` after spawning.

If both transitions work and **Remote** confirms `SceneManager` persists across the swap, congratulations: you have a connected game world.

### Troubleshooting

| Problem | Likely Cause |
|---------|-------------|
| Player doesn't trigger the exit zone | Player not in `player` group, or exit zone collision shape is missing |
| Scene changes but player is at wrong position | Spawn point name doesn't match, or spawn point isn't in `spawn_points` group |
| Fade effect not visible | CanvasLayer layer not high enough, or ColorRect not covering the screen |
| UI buttons unclickable after adding SceneManager | `TransitionLayer/ColorRect` `Mouse → Filter` left at `Stop` instead of `Ignore` |
| Missing scene error / no transition | Target scene path is wrong. Check for typos in the Inspector and Output panel |
| Player stuck after transition | `_is_transitioning` flag not reset. Check `await` chain and `err != OK` guard |

## Autoload Reference Card

We'll maintain this running table throughout the tutorial, adding each new autoload as we build it:

| Autoload | Module | Purpose |
|----------|--------|---------|
| **SceneManager** | 7 | Scene transitions with fade effects |

*Updated in future modules as we add more autoloads.*

## Engineering Contract

- **Ownership & state:** `SceneManager` lives under `/root/SceneManager` across every scene swap, owning `_is_transitioning` and the layer-100 fade overlay.
- **Public API:** Call `SceneManager.change_scene(scene_path, spawn_point)`, listen to `transition_started` / `transition_finished`, and place `Marker2D` nodes in `"spawn_points"`.
- **Invariants & failure handling:** Scene paths and spawn IDs form a stable contract shared by exits, maps, and save/load. Missing scenes log `push_error()` and recover cleanly without softlocking `_is_transitioning`, while missing spawn IDs fall back to `"default"` with `push_warning()`.
- **Copy semantics:** `change_scene_to_file()` frees the outgoing level tree completely; any state that must survive a map transition must live in an autoload rather than on scene nodes.

## Engine Gotcha

`change_scene_to_file()` is deferred until the end of the current frame, so calling it from `body_entered` never frees nodes mid-physics step. Always `await get_tree().scene_changed` before looking up `"player"` or `"spawn_points"`, call `camera.reset_smoothing()` after moving the hero so the camera doesn't pan across the map, and set `TransitionLayer/ColorRect` **Mouse → Filter** to **Ignore** so your invisible overlay doesn't block clicks across the game.

## What We've Learned

- **Autoloads** are `.tscn` or `.gd` singletons mounted under `/root` that persist across scene changes. `SceneManager` is our first custom one, distinct from C++ **Engine Singletons** like `Input`, `Engine`, `Time`, and `AudioServer`.
- **`get_tree().change_scene_to_file()`** swaps scenes at frame end; wrapping it in `SceneManager` adds fade transitions, error recovery, spawn placement, and `Camera2D.reset_smoothing()`.
- **`await`** pauses a coroutine until a signal fires, letting async transitions read like linear code without blocking the engine.
- **Area2D exit zones** detect `"player"` group bodies and trigger transitions.
- **Spawn points** (`Marker2D` nodes in `"spawn_points"`) tell `SceneManager` where to place the hero after `scene_changed`.
- **CanvasLayer** (layer `100`) draws overlays above cameras and UI; full-screen `Control` overlays must use `Mouse → Filter → Ignore` when inactive.
- Named-method signal connections **auto-disconnect** on `queue_free()`, whereas lambdas capturing scene nodes on autoload signals must be avoided or guarded.
- The **Remote** Scene Tree tab lets you inspect `/root/SceneManager` and swapped levels live while the game runs.
- **`@export_file("*.tscn")`** creates a filtered file picker in the Inspector (storing `uid://` references in Godot 4.4+).

## What You Should See

When you press F5:
- Playing in Willowbrook, walking to the south edge triggers a fade-to-black
- The Whisperwood forest fades in with the player at the entrance
- Walking north in the forest fades back to Willowbrook
- Transitions are smooth (0.3s fade out, 0.3s fade in)
- Player appears at the correct spawn point each time

## Next Module

We can explore two areas now, but the world feels empty. First, **Module 8** pulls together everything from Part II with cheat sheets and common mistakes. After that, before we add NPCs and dialogue, we need to establish our **data architecture**. In **Module 9: Resources, The Data Layer**, we'll learn how to define game data (items, characters, NPC info) as reusable, editor-friendly Resource classes. This is the foundation every system from inventory to combat will build on.
