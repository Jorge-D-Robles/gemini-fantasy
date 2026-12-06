# Module 30: AnimationPlayer Cutscene Choreography

## What We Have So Far

Across the 27-module vertical slice and the first two extended modules of Part VII, Crystal Saga grew from a blank cursor into a complete tutorial JRPG vertical slice with data-driven magic, status effects, shaders, and GPU particles. Yet walk into the boss chamber of `crystal_cavern.tscn` right now and look closely at what happens when the player crosses Module 17's `BossTrigger`: the hero freezes in place, a single `DialogueBox` line pops open over the static dungeon camera, and the game cuts abruptly into `SceneManager.start_battle()`.

We already know how to animate individual sprites with `AnimatedSprite2D` (Module 6), crossfade audio or bounce damage numbers with `Tween` (Modules 15 and 24), and fade a single `ColorRect` alpha channel with `AnimationPlayer` (Module 7). What we have not built yet is synchronized multi-node choreography: locking input, sliding in cinematic letterbox bars, panning and zooming the camera onto the Crystal Guardian, pulsing the boss's sprite and sound effects in lockstep, pausing mid-timeline for dramatic dialogue, and letting impatient players skip straight to the fight without leaking state or double-starting the battle.

## What We're Building This Module

- A clear decision framework for **`AnimatedSprite2D` vs. `Tween` vs. `AnimationPlayer`** in a JRPG
- A **`CutsceneLayer`** (`CanvasLayer`, layer `12`) with top and bottom black letterbox `ColorRect` bars and a dedicated **`CutsceneCamera`** (`Camera2D`) inside `crystal_cavern.tscn`
- A 5-second, 5-track **`guardian_awakening`** animation (`Camera2D`, `Letterbox`, `BossSprite`, `Audio`, and `Call Method Track`) plus a mandatory **`RESET`** safety track
- **`CutscenePlayer`** (`res://systems/cutscene_player.gd`), a reusable director that handles `pause_for_dialogue()`, `await dialogue_box.dialogue_finished`, `ui_cancel` skipping via `_anim.seek(len, true)`, and single-shot guarded completion
- A clean update to Module 17's **`BossTrigger`** (`res://entities/interactable/boss_trigger.gd`) that `await`s `cutscene_player.play_cutscene("guardian_awakening")` before launching the Crystal Guardian fight

## Choosing the Right Animation Tool: `AnimatedSprite2D` vs. `Tween` vs. `AnimationPlayer`

Think of the iconic pre-boss entrances in *Chrono Trigger* (walking up to Magus as blue torches ignite one by one while the cape billows and the camera pans upward) or *Final Fantasy VI* (the Magitek armor march across Narshe). Nobody hand-codes five chained `Tween` callbacks with nested timers to keep torches, camera pan, music cues, and dialogue lines synchronized to the tenth of a second. Conversely, nobody opens a timeline editor just to lunge an enemy sprite 12 pixels toward a randomized battle target.

As a software engineer, you can treat Godot's three animation tools like three distinct runtime models:

- **`AnimatedSprite2D` (Flipbook State Machine):** Maps named keys like `"walk_down"` to fixed-FPS lists of texture frames. It excels at character locomotion cycles, and it cannot animate positions, camera zoom, audio cues, or method calls.
- **`Tween` (Imperative Promise/Builder):** Constructs interpolations dynamically in GDScript against runtime targets that do not exist at design time (for instance, sliding toward whichever battler the player just picked in Module 15 or crossfading two `AudioStreamPlayer`s in Module 24). Its weakness is multi-actor coordination: scrubbing backwards is impossible, previewing in the editor requires running the game, and pausing mid-sequence to wait for user input quickly turns into callback spaghetti.
- **`AnimationPlayer` (Declarative Keyframe Timeline):** Stores reusable `Animation` resources containing parallel property, audio, and method tracks addressed by relative `NodePath`. You can scrub the entire scene in the Godot editor without pressing Play, pause and resume the cursor mid-flight, trigger GDScript functions on exact timestamps, and jump straight to the final state with `seek(length, true)`.

| Dimension | `AnimatedSprite2D` | `Tween` | `AnimationPlayer` |
|-----------|--------------------|---------|-------------------|
| Primary job | Frame-by-frame sprite sheets | Dynamic runtime interpolation | Multi-node, time-synced choreography |
| Targets | One sprite's `SpriteFrames` | Computed runtime values (`target.position`) | Fixed scene hierarchy (`Camera2D`, UI, SFX, sprites) |
| Editor preview | Per-animation play button | None (code-only at runtime) | Live timeline scrubbing in the 2D viewport |
| Pause & resume | Basic `pause()` | `pause()` / `play()` (no timeline seek) | `pause()`, `play()`, and `seek(sec, true)` |
| Trigger methods/audio | `frame_changed` signal only | `tween_callback()` in code | Native **Audio Playback** & **Call Method** tracks |
| Best JRPG fit | Overworld walk cycles, idle loops | Attack lunges, damage popups, BGM fades | Boss intros, chest openings, ending cinematics |

> **Spiral:** Notice how each tool stays in its lane across Crystal Saga: `AnimatedSprite2D` still drives Aiden's 8-directional locomotion from Module 6, `Tween` still powers combat lunges and `DialogueBox` typing from Modules 11 and 15, and `AnimationPlayer` graduates from Module 7's 2-keyframe `fade_out` into full multi-track cutscene direction.

> **See:** [AnimationPlayer](https://docs.godotengine.org/en/stable/classes/class_animationplayer.html), [Tween](https://docs.godotengine.org/en/stable/classes/class_tween.html), [AnimatedSprite2D](https://docs.godotengine.org/en/stable/classes/class_animatedsprite2d.html), and [Introduction to the animation features](https://docs.godotengine.org/en/stable/tutorials/animation/introduction.html) in the official Godot documentation.

## Building the Cutscene Rig in `crystal_cavern.tscn`

Before authoring any keyframes, we need stage pieces for `AnimationPlayer` to direct. Open `res://scenes/crystal_cavern/crystal_cavern.tscn` (built in Module 16 and expanded with `BossTrigger` in Module 17) and add the following nodes:

```text
CrystalCavern (Node2D)
├── Ground (TileMapLayer)
├── Detail (TileMapLayer)
├── YSortGroup (Node2D, y_sort_enabled)
│   ├── Objects (TileMapLayer)
│   ├── Player (instance)
│   ├── BossDoor (instance)
│   └── CrystalGuardianSprite (Sprite2D)   # New: boss visual inside the chamber
├── AbovePlayer (TileMapLayer)
├── Exits (Node2D)
├── EncounterZones (Node2D)
├── EncounterSystem (Node)
├── CutsceneCamera (Camera2D)              # New: enabled = false until cutscene starts
├── CutsceneSFX (AudioStreamPlayer)        # New: bus = "SFX"
├── CutsceneLayer (CanvasLayer, layer = 12)# New: letterbox bars above DialogueBox (10)
│   ├── TopBar (ColorRect)
│   └── BottomBar (ColorRect)
├── AnimationPlayer                        # New: root_node defaults to ".." (CrystalCavern)
├── CutscenePlayer (Node)                  # New: res://systems/cutscene_player.gd
├── BossTrigger (Area2D)                   # Existing from Module 17
├── DialogueBox (instance, layer = 10)     # Existing
└── InventoryScreen (instance, layer = 20) # Existing
```

Configure the new nodes in the Inspector:

1. **`CrystalGuardianSprite` (`Sprite2D` inside `YSortGroup`):** Place it at the north end of the boss chamber beyond `BossTrigger`. Assign your boss sprite texture (or `res://icon.svg` tinted `Color(0.55, 0.85, 1.0)` as a clean placeholder matching Module 17). Keep `Position` anchored to its floor spot and animate **`Offset`** during tremors so its world position never drifts.
2. **`CutsceneCamera` (`Camera2D`):** Uncheck **Enabled** (`enabled = false`) so the player's own `Camera2D` stays active during exploration. Set **Position** near the boss room entrance as its starting point and match your cavern's **Limit** bounds if desired. Using a dedicated `CutsceneCamera` rather than mutating `Player/Camera2D` keeps the track paths decoupled from the instanced `Player` scene and avoids fighting `Position Smoothing` when the camera pans.
3. **`CutsceneSFX` (`AudioStreamPlayer`):** Set **Bus** to `SFX` so volume sliders from Module 24 control cutscene sound effects automatically.
4. **`CutsceneLayer` (`CanvasLayer`):** Set **Layer** to `12` (safely above `World` at `0` and `DialogueBox` at `10`, and below `ShopUI` at `15`, `InventoryScreen` at `20`, `PauseMenu` at `50`, and `TransitionLayer` at `100`).
5. **`TopBar` (`ColorRect` inside `CutsceneLayer`):**
   - Set **Color** to solid black (`Color(0, 0, 0, 1)`).
   - Set **Layout → Anchors Preset** to **Top Wide**, then set all four **Anchor Offsets** (`Left`, `Top`, `Right`, `Bottom`) to `0` so the bar starts collapsed at height `0px`.
   - Set **Control → Mouse → Filter** to **Ignore** (`MOUSE_FILTER_IGNORE`).
6. **`BottomBar` (`ColorRect` inside `CutsceneLayer`):**
   - Set **Color** to solid black (`Color(0, 0, 0, 1)`).
   - Set **Layout → Anchors Preset** to **Bottom Wide**, then set all four **Anchor Offsets** to `0`.
   - Set **Control → Mouse → Filter** to **Ignore** (`MOUSE_FILTER_IGNORE`).
7. **`AnimationPlayer`:** Keep it as a direct child of `CrystalCavern` so its default **Root Node** (`..`) points to `CrystalCavern`, making every track path short and readable.

> **Warning:** Just like `TransitionLayer` in Module 7, any full-width `ColorRect` left at Godot's default `MOUSE_FILTER_STOP` silently eats mouse clicks and hover events. Always verify `Mouse → Filter → Ignore` on both `TopBar` and `BottomBar`.

> **See:** [Camera2D](https://docs.godotengine.org/en/stable/classes/class_camera2d.html) and [CanvasLayer](https://docs.godotengine.org/en/stable/classes/class_canvaslayer.html) for camera priority (`make_current()`) and screen-space layer ordering.

## Multi-Track Choreography and the Mandatory `RESET` Track

With the rig in place, select `AnimationPlayer` and open the **Animation** bottom panel. Think of the timeline like an orchestral score: every instrument (`Camera2D`, `Letterbox`, `BossSprite`, `Audio`, and `Call Method`) reads from the same shared 5.0-second clock so beats align without manual timers.

<figure>
  <img src="diagrams/m30-cutscene-timeline.svg" alt="Five-track AnimationPlayer timeline for guardian_awakening from 0.0s to 5.0s showing Camera2D pan and zoom, CutsceneLayer layer 12 letterbox bars, BossSprite glow and tremor, Audio SFX cues, a Call Method Track at 2.0s pausing playback for DialogueBox and resuming on dialogue_finished, plus RESET track and ui_cancel seek skip guards" width="800" height="960" loading="lazy">
  <figcaption>The five-track <code>guardian_awakening</code> choreography: <code>Call Method</code> pauses the timeline at <code>2.0s</code> for <code>DialogueBox</code> without resetting state, while <code>RESET</code> and <code>seek(len, true)</code> protect editor and skip teardown.</figcaption>
</figure>

<div class="interactive-widget" data-widget="cutscene-timeline-lab">
  <p>Interactive AnimationPlayer cutscene timeline lab requires JavaScript.</p>
</div>

### Authoring `guardian_awakening` (`5.0` Seconds)

Click **Animation → New**, name the animation `guardian_awakening`, and set its length (the clock icon field on the right of the Animation toolbar) to `5.0`. Add the five tracks below:

1. **Letterbox Property Tracks (`CutsceneLayer/TopBar:offset_bottom` & `CutsceneLayer/BottomBar:offset_top`):**
   - At `0.0s`: `TopBar:offset_bottom = 0.0`, `BottomBar:offset_top = 0.0`.
   - At `0.5s`: `TopBar:offset_bottom = 36.0`, `BottomBar:offset_top = -36.0` (select both keyframes in the timeline and set **Easing** in the Inspector to an ease-out curve such as `0.4` so the black bars glide smoothly into frame).
2. **Camera2D Property Tracks (`CutsceneCamera:position` & `CutsceneCamera:zoom`):**
   - At `0.0s`: `position` near the boss room doorway (so the pan begins cleanly from the entrance; if you omit the `0.0s` position key instead, Godot interpolates from `CutsceneCamera`'s runtime starting position set by `_activate_cutscene_camera()`), `zoom = Vector2(1.0, 1.0)`.
   - At `1.5s`: `position` centered on `CrystalGuardianSprite.position`, `zoom = Vector2(1.45, 1.45)` with smooth cubic easing. The camera holds this dramatic close-up through `5.0s`.
3. **BossSprite Property Tracks (`YSortGroup/CrystalGuardianSprite:modulate` & `:offset`):**
   - Glow build-up: `1.2s` at `Color(1, 1, 1, 1)` -> `2.0s` at `Color(1.4, 1.8, 2.5, 1.0)` (HDR values above `1.0` brighten the crystal silhouette cleanly).
   - Awakening tremor (after dialogue resumes!): from `2.1s` to `3.6s`, insert rapid `offset` keys every `0.08s` alternating `Vector2(-3, 0)`, `Vector2(3, 1)`, `Vector2(-2, -1)`, `Vector2(2, 0)`, then settle back to `Vector2.ZERO` at `4.2s`.
   - Surge flash: peak `modulate` at `2.6s` (`Color(1.9, 2.3, 3.0, 1.0)`), then settle back to `Color(1, 1, 1, 1)` at `4.6s` before the battle swap.
4. **Audio Playback Track (`CutsceneSFX`):**
   - Click **Add Track → Audio Playback Track** and pick `CutsceneSFX`.
   - Right-click at `1.2s` (**Insert Key**) and assign a low crystal rumble `.wav`/`.ogg` stream (`res://audio/sfx/crystal_rumble.wav` or any short placeholder sound from Module 24).
   - Insert a second key at `2.3s` for the guardian's roar right after the dialogue resumes.
5. **Call Method Track (`CutscenePlayer`):**
   - Click **Add Track → Call Method Track** and pick `CutscenePlayer` (attach `res://systems/cutscene_player.gd` in the next section first so the method appears in the picker).
   - Right-click at `2.0s`, choose **Insert Key**, and select `pause_for_dialogue`.
   - Select that diamond keyframe and set its two arguments in the Inspector:
     - Argument 0 (`String`): `"Crystal Guardian"`
     - Argument 1 (`String`): `"You dare disturb the crystals? Prepare yourself!"`

### The Mandatory `RESET` Safety Track

Whenever you insert the first keyframe on a property in Godot 4, the editor asks if you want to create a **`RESET` track** (an animation literally named `RESET` of length `0.001`). **Always click Create.**

Why does `RESET` matter so much? When you scrub `AnimationPlayer` to `2.5s` in the editor to tweak the Crystal Guardian's glow and press `Ctrl+S` / `Cmd+S`, Godot does not automatically revert those live node properties before writing `crystal_cavern.tscn` unless a `RESET` animation exists. Without `RESET`, you will launch the game and find `TopBar` and `BottomBar` stuck on screen, `CutsceneCamera` zoomed in permanently, or the boss tinted bright cyan before the player even enters the room. Keeping `RESET` populated with every animated property's resting value (`offset_bottom = 0.0`, `offset_top = 0.0`, `zoom = Vector2(1, 1)`, `modulate = Color.WHITE`, `offset = Vector2.ZERO`, `enabled = false`) ensures Godot restores the pristine scene on save and lets `CutscenePlayer` reset non-battle cutscenes in one line.

> **See:** [Animation Track types](https://docs.godotengine.org/en/stable/tutorials/animation/animation_track_types.html) for Property, Audio Playback, and Call Method tracks, plus how Godot applies `RESET` animations automatically.

## Call Method Track + Dialogue Pause/Resume (`CutscenePlayer`)

In *Final Fantasy X* or *Chrono Trigger*, a boss cutscene never rushes past a line of dialogue on a fixed 1.5-second timer; fast readers tap through immediately while careful readers take their time, and the camera holds its dramatic close-up until the final line closes.

From an SWE perspective, this is a classic **coroutine suspension handshake** around a timeline cursor:

1. `AnimationPlayer` reaches `2.0s` and invokes `pause_for_dialogue(speaker, text)`.
2. We call `_anim.pause()` (never `stop()`, which would clear the playback cursor or reset state!).
3. Because `CutsceneLayer` sits at `layer = 12` and `DialogueBox` sits at `layer = 10`, we temporarily lower `CutsceneLayer.layer = 9` while `DialogueBox` is open so the bottom letterbox bar frames the viewport *behind* the dialogue box instead of clipping the bottom line of text.
4. We start `DialogueBox` and `await dialogue_box.dialogue_finished`.
5. Once the player finishes reading, we restore `CutsceneLayer.layer = 12` and call `_anim.play()` with no arguments, which resumes `guardian_awakening` cleanly from `2.0s` toward `5.0s`.

First, add one tiny helper to `res://ui/dialogue_box/dialogue_box.gd` (from Module 11) so that if a player skips a cutscene *while* `DialogueBox` is open, we can abort the typewriter tween and emit `dialogue_finished` cleanly without leaving the panel stuck on screen:

```gdscript
# Add to res://ui/dialogue_box/dialogue_box.gd (Module 11)
func force_close() -> void:
    if not _panel.visible:
        return
    if _current_tween and _current_tween.is_valid():
        _current_tween.kill()
    _is_typing = false
    _close()
```

Now create `res://systems/cutscene_player.gd` and attach it to the `CutscenePlayer` node in `crystal_cavern.tscn`. In the Inspector, drag `AnimationPlayer`, `CutsceneLayer`, `CutsceneCamera`, and `DialogueBox` into its exported slots:

```gdscript
class_name CutscenePlayer
extends Node
## Directs multi-track AnimationPlayer cutscenes with dialogue pause/resume and safe skipping.

signal cutscene_finished

@export var anim_player: AnimationPlayer
@export var cutscene_layer: CanvasLayer
@export var cutscene_camera: Camera2D
@export var dialogue_box: CanvasLayer
@export var skip_action: StringName = &"ui_cancel"

const CUTSCENE_LAYER_DEFAULT: int = 12
const CUTSCENE_LAYER_BEHIND_DIALOGUE: int = 9

var _is_playing: bool = false
var _is_skipping: bool = false
var _is_in_dialogue: bool = false
var _restore_after_finish: bool = false
var _active_anim: StringName = &""
var _previous_camera: Camera2D = null


func _ready() -> void:
    set_process_unhandled_input(false)
    if anim_player:
        anim_player.animation_finished.connect(_on_animation_finished)


## Plays a named AnimationPlayer cutscene and suspends the caller until it finishes or skips.
func play_cutscene(anim_name: StringName, restore_after: bool = false) -> void:
    if _is_playing:
        return
    if not anim_player or not anim_player.has_animation(anim_name):
        push_warning("CutscenePlayer: animation '%s' not found." % anim_name)
        cutscene_finished.emit()
        return

    _is_playing = true
    _is_skipping = false
    _is_in_dialogue = false
    _restore_after_finish = restore_after
    _active_anim = anim_name
    set_process_unhandled_input(true)

    _lock_player(true)
    _activate_cutscene_camera()

    if cutscene_layer:
        cutscene_layer.layer = CUTSCENE_LAYER_DEFAULT
        cutscene_layer.visible = true

    anim_player.play(anim_name)
    await cutscene_finished


## Invoked by an AnimationPlayer Call Method Track keyframe mid-cutscene.
func pause_for_dialogue(speaker: String, text: String) -> void:
    if not _is_playing or _is_skipping or not anim_player:
        return

    anim_player.pause()

    if not dialogue_box:
        anim_player.play()
        return

    if cutscene_layer:
        cutscene_layer.layer = CUTSCENE_LAYER_BEHIND_DIALOGUE

    var line := DialogueLine.new()
    line.speaker_name = speaker
    line.text = text

    var lines: Array[DialogueLine] = [line]
    _is_in_dialogue = true
    dialogue_box.start_dialogue(lines)
    await dialogue_box.dialogue_finished
    _is_in_dialogue = false

    if cutscene_layer:
        cutscene_layer.layer = CUTSCENE_LAYER_DEFAULT

    if _is_skipping or not _is_playing:
        return

    # Calling play() with no arguments resumes from the paused timestamp.
    anim_player.play()


func _unhandled_input(event: InputEvent) -> void:
    if not _is_playing:
        return
    if event.is_action_pressed(skip_action):
        get_viewport().set_input_as_handled()
        _skip_cutscene()


func _skip_cutscene() -> void:
    if not _is_playing or _is_skipping:
        return
    _is_skipping = true

    if _is_in_dialogue and dialogue_box and dialogue_box.has_method("force_close"):
        dialogue_box.force_close()

    if anim_player and anim_player.has_animation(_active_anim):
        var anim_len: float = anim_player.get_animation(_active_anim).length
        # Passing update = true evaluates final keyframes immediately before completing.
        anim_player.seek(anim_len, true)
        anim_player.pause()

    _complete_cutscene()


func _on_animation_finished(anim_name: StringName) -> void:
    if anim_name == _active_anim:
        _complete_cutscene()


func _complete_cutscene() -> void:
    # Single-shot guard: skipping and animation_finished can never emit twice.
    if not _is_playing:
        return

    _is_playing = false
    _is_in_dialogue = false
    set_process_unhandled_input(false)

    if _restore_after_finish:
        _restore_gameplay_state()

    cutscene_finished.emit()


func _lock_player(disabled: bool) -> void:
    var player := get_tree().get_first_node_in_group("player")
    if player and player.has_method("set_disabled"):
        player.set_disabled(disabled)


func _activate_cutscene_camera() -> void:
    if not cutscene_camera:
        return
    _previous_camera = get_viewport().get_camera_2d()
    if _previous_camera:
        cutscene_camera.global_position = _previous_camera.global_position
    cutscene_camera.enabled = true
    cutscene_camera.make_current()


func _restore_gameplay_state() -> void:
    if anim_player and anim_player.has_animation(&"RESET"):
        anim_player.play(&"RESET")
        anim_player.advance(0.0)
    if cutscene_layer:
        cutscene_layer.visible = false
    if cutscene_camera:
        cutscene_camera.enabled = false
    if _previous_camera and is_instance_valid(_previous_camera):
        _previous_camera.make_current()
        _previous_camera.reset_smoothing()
    _lock_player(false)
```

Let's unpack the non-obvious pieces of `cutscene_player.gd`:

- **`class_name CutscenePlayer`:** Registers a global type name so `BossTrigger` can declare `@export var cutscene_player: CutscenePlayer` with full static type checking in the Inspector.
- **`anim_player.pause()` followed by `anim_player.play()`:** Calling `play()` without an animation name resumes from the exact paused position (`2.0s`). Calling `play("guardian_awakening")` with the name would restart from `0.0s` (creating an infinite dialogue loop!).
- **`CutsceneLayer.layer` swap (`12` -> `9` -> `12`):** Keeps `CutsceneLayer` at `12` during cinematic camera pans while letting `DialogueBox` (`layer = 10`) draw crisply above the bottom letterbox bar during dialogue.

> **Note:** Notice why `CutscenePlayer` enables `_unhandled_input` only while `_is_playing` is `true` and lives inside `CrystalCavern` rather than `/root`. In Module 25, `PauseMenu` sits on `/root` listening for `ui_cancel` (`Escape`) in `_unhandled_input()`. Because Godot delivers `_unhandled_input()` bottom-up from the deepest active scene child before reaching `/root` autoloads, `CutscenePlayer` intercepts `ui_cancel` and calls `get_viewport().set_input_as_handled()`, so pressing `Escape` skips the cutscene without popping open `PauseMenu`.

## Input Locking, Skip Cutscene, and Safe Teardown

Skipping a cutscene looks simple on paper until you hit the edge cases that break real JRPGs:

1. **Why `_anim.seek(anim_len, true)` needs `true`:** `AnimationPlayer.seek(seconds, update)` defaults `update` to `false`. Calling `seek(anim_len)` without `true` moves the playhead to `5.0s` without evaluating the tracks at that timestamp, leaving the camera mid-pan or the boss glowing. Passing `true` forces Godot to sample and apply every property track at `5.0s` immediately.
2. **Why `_skip_cutscene()` calls `anim_player.pause()` before `_complete_cutscene()`:** Jumping to `anim_len` puts a non-looping `AnimationPlayer` at the end of its timeline, where its next internal tick emits `animation_finished`. Pausing the cursor and calling `_complete_cutscene()` directly ensures deterministic same-frame completion, while the `if not _is_playing: return` guard inside `_complete_cutscene()` makes double-emission mathematically impossible even if `animation_finished` fires on the edge of a frame.
3. **Why `restore_after` defaults to `false` for boss intros:** When `guardian_awakening` finishes, `BossTrigger` immediately hands off to `SceneManager.start_battle()`. Keeping `restore_after = false` holds the dramatic zoomed-in framing and black letterbox bars all the way through `TransitionLayer`'s fade-out instead of snapping back to Aiden for one jarring frame. For non-battle story cutscenes inside a town or dungeon, pass `play_cutscene("story_beat", true)` so `RESET`, camera handoff, and `player.set_disabled(false)` clean everything up automatically.

> **Spiral:** Remember Module 25's `_is_leaving` guard on `Ending` and `Credits` that stopped double `Escape`/`Enter` presses from calling `SceneManager.change_scene()` twice? `_is_playing` + `_is_skipping` in `CutscenePlayer` applies that exact same idempotent state-guard pattern to `AnimationPlayer` playback.

## Rewiring Module 17's `BossTrigger`

Now open `res://entities/interactable/boss_trigger.gd` from Module 17 and replace its inline `DialogueLine` boilerplate with a single `await` on `CutscenePlayer`:

```gdscript
extends Area2D
## Triggers the Crystal Guardian awakening cutscene and boss battle.

@export var boss_data: EnemyData
@export var cutscene_player: CutscenePlayer
@export var animation_name: StringName = &"guardian_awakening"

var _triggered: bool = false


func _ready() -> void:
    body_entered.connect(_on_body_entered)


func _on_body_entered(body: Node2D) -> void:
    if body.is_in_group("player") and not _triggered:
        _triggered = true
        _start_boss_sequence()


func _start_boss_sequence() -> void:
    if cutscene_player:
        await cutscene_player.play_cutscene(animation_name)
    else:
        # Fallback to Module 17's minimal lock + dialogue if CutscenePlayer isn't wired.
        var player := get_tree().get_first_node_in_group("player")
        if player and player.has_method("set_disabled"):
            player.set_disabled(true)

    _start_boss_battle()


func _start_boss_battle() -> void:
    if boss_data == null:
        push_error("BossTrigger: boss_data is not assigned. Drag crystal_guardian.tres into the Boss Data field.")
        return

    var party_list: Array[BattlerData] = []
    for char_data in PartyManager.get_members():
        var battler := BattlerData.new()
        battler.character_data = char_data
        battler.is_player_controlled = true
        party_list.append(battler)

    var boss := BattlerData.from_enemy(boss_data)
    var enemy_list: Array[BattlerData] = [boss]

    SceneManager.start_battle({
        party = party_list,
        enemies = enemy_list,
        can_flee = false,
    })
```

Select `BossTrigger` in `crystal_cavern.tscn` and drag your `CutscenePlayer` node into the new **Cutscene Player** slot in the Inspector (while keeping `res://data/enemies/crystal_guardian.tres` in **Boss Data**). Notice how clean `BossTrigger` becomes: it owns only encounter triggering and `SceneManager.start_battle()` handoff, while `CutscenePlayer` owns camera framing, letterbox bars, dialogue pausing, and skipping.

## Engineering Contract

`CutscenePlayer` (`res://systems/cutscene_player.gd`) is a scene-local director inside `crystal_cavern.tscn` rather than a new autoload. Its public surface is `play_cutscene(anim_name: StringName, restore_after: bool = false)` (an async coroutine callers `await`), `pause_for_dialogue(speaker: String, text: String)` (targeted by `AnimationPlayer` Call Method tracks), and `signal cutscene_finished`. It owns player input locking via `player.set_disabled()`, camera handoff onto `CutsceneCamera`, `CutsceneLayer` (`layer = 12`, dropping to `9` during dialogue), and `ui_cancel` skip handling. Its invariants guarantee that skipping via `seek(len, true)` or finishing naturally can emit `cutscene_finished` at most once, so `BossTrigger` never invokes `SceneManager.start_battle()` twice, and missing animations or unwired `dialogue_box` references log a warning and still complete cleanly without deadlocking progression.

## Engine Gotcha

**Saving a scene after scrubbing `AnimationPlayer` leaves black letterbox bars or a zoomed-in camera baked into the `.tscn`, and `seek(len)` without `true` leaves sprites frozen mid-tween:** Whenever you preview an animation at `t > 0` in the editor and save, Godot serializes those live property values directly unless an animation named `RESET` exists to revert them on save; likewise, calling `anim_player.seek(length)` at runtime with the default `update = false` moves the playhead without applying the final keyframes. Always create the `RESET` track with resting defaults at `0.0s`, and always pass `true` (`anim_player.seek(anim_len, true)`) when fast-forwarding a skipped cutscene.

## What We've Learned

- **`AnimatedSprite2D`, `Tween`, and `AnimationPlayer` complement each other:** sprite sheets drive walk cycles, `Tween` handles dynamic runtime interpolation, and `AnimationPlayer` orchestrates synchronized multi-node timelines.
- **Screen-space `CanvasLayer` letterbox bars (`layer = 12`)** stay crisp across camera pans and zooms when both `ColorRect` nodes use `MOUSE_FILTER_IGNORE`.
- **The mandatory `RESET` track** protects `.tscn` files from serialized mid-cutscene editor state and powers instant cleanup for reusable cutscenes.
- **Call Method Track + `_anim.pause()` / `await dialogue_finished` / `_anim.play()`** lets players read cutscene dialogue at their own pace without losing timeline state.
- **Deterministic skipping (`seek(len, true)` + single-shot completion guard + `get_viewport().set_input_as_handled()`)** prevents `PauseMenu` collisions and duplicate `SceneManager.start_battle()` calls.

## What You Should See

Run Crystal Saga and walk Aiden down to the Crystal Guardian's chamber in `crystal_cavern.tscn` (or play `crystal_cavern.tscn` directly from the editor with `F6`):

1. **Full playback:** Entering `BossTrigger` locks Aiden's movement, slides black letterbox bars into the top and bottom edges, smoothly pans and zooms `CutsceneCamera` onto `CrystalGuardianSprite`, plays the crystal rumble SFX as the boss glows, pauses cleanly at `2.0s` while `DialogueBox` displays `"You dare disturb the crystals? Prepare yourself!"` unclipped, resumes on your button press as the boss roars and trembles, and transitions once into the Crystal Guardian battle.
2. **Skip playback (`Escape` / `ui_cancel`):** Reload, enter `BossTrigger`, and press `Escape` either mid-pan or while `DialogueBox` is open. The dialogue closes cleanly, `PauseMenu` does not appear, the scene snaps to the final awakened frame, and `SceneManager.start_battle()` launches exactly once.
3. **Editor safety:** Scrub `guardian_awakening` to `2.5s` in the Animation dock, save `crystal_cavern.tscn`, close and reopen the scene, and confirm `TopBar`, `BottomBar`, `CutsceneCamera`, and `CrystalGuardianSprite` all open in their clean `RESET` state.

## Where to Go from Here

With Module 30 complete, you have finished every single lesson in Crystal Saga's 30-module curriculum—from an empty Godot window and GDScript's `Vector2` basics in Part I, through tilemaps, custom `Resource` pipelines, dialogue, inventory, turn-based combat, dungeons, quests, party management, JSON saves, audio buses, and export packaging across Parts II through VI, all the way through Part VII's elemental magic, status ticks, 2D shaders, GPU particles, and multi-track `AnimationPlayer` cutscenes.

You now hold a complete, idiomatic Godot 4 toolkit: decoupled signals ("Call Down, Signal Up"), `Resource`-backed data definitions, finite state machines, `CanvasLayer` budgets, shader uniforms, and timeline choreography. Whether you expand Crystal Saga with new towns, side-quests, and multi-phase bosses or start your next original 2D or 3D project from scratch, keep experimenting, keep profiling, and keep shipping.
