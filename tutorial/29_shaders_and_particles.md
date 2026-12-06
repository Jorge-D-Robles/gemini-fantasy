# Module 29: 2D Shaders and GPU Particle VFX

## What We Have So Far

Turn-based combat with party members, enemy AI, elemental `AbilityData` spells, `MagicMenu`, and `StatusEffect` ticks. Combat math and turn choreography work cleanly, yet hits still rely on a sprite lunge and a floating `Label`, and defeated enemies simply linger or vanish without visual weight.

## What We're Building This Module

A 2D visual-effects pipeline for Crystal Saga's battle scene: a `canvas_item` hit-flash shader isolated per battler with `instance uniform`, a noise-driven defeat dissolve shader with a glowing crystal edge, a reusable `GPUParticles2D` elemental burst scene that frees itself automatically, and the `BattlerSprite` and `ActionExecute` hooks that tie them into attacks, spells, and knockouts.

## How 2D Shaders Work in Godot

In *Final Fantasy VI* and *Chrono Trigger*, magic and impacts sell their weight in fractions of a second: an enemy flashes stark white on blade impact, sparks scatter in the spell's elemental hue, and defeated bosses fracture and dissolve instead of blinking out of existence.

If you have never written shader code before, the mental model is straightforward once you contrast CPU loops with GPU pipelines. In GDScript, looping over every pixel of a `64x64` enemy sprite (`4,096` pixels) to tint it white every frame would run sequentially on the CPU and stall your framerate as soon as several battlers animated together. A **shader** is a tiny program compiled for the GPU that runs the same `fragment()` function **in parallel across every pixel** covered by a sprite on a single draw call. You do not write the `for x` / `for y` loops; the GPU rasterizer invokes your `fragment()` function once per pixel, passing that pixel's normalized texture coordinates (`UV`, from `(0.0, 0.0)` at top-left to `(1.0, 1.0)` at bottom-right) and expects you to write the final `RGBA` output to `COLOR`.

Godot 4 organizes shaders by rendering domain via a mandatory header line:

- `shader_type canvas_item;` for 2D nodes (`Sprite2D`, `Control`, `TileMapLayer`)
- `shader_type spatial;` for 3D meshes
- `shader_type particles;` for custom GPU particle physics

Every 2D effect in this module starts with `shader_type canvas_item;`.

> **See:** [CanvasItem shaders](https://docs.godotengine.org/en/stable/tutorials/shaders/shader_reference/canvas_item_shader.html) and [Shading language](https://docs.godotengine.org/en/stable/tutorials/shaders/shader_reference/shading_language.html) for the complete list of built-in variables (`TEXTURE`, `UV`, `COLOR`, `TIME`) and GLSL-style vector types.

## The Hit-Flash Shader and Per-Instance Isolation

When Aiden strikes a Crystal Slime in *Crystal Saga*, we want only the struck slime to snap to bright white and smoothly ease back to its sprite colors over `0.18` seconds.

Create `res://shaders/hit_flash.gdshader` (in the FileSystem dock, right-click `res://shaders/` → **Create New → Shader**, name it `hit_flash.gdshader`, and choose Type **CanvasItem**):

```glsl
shader_type canvas_item;

instance uniform float flash_amount : hint_range(0.0, 1.0) = 0.0;
uniform vec4 flash_color : source_color = vec4(1.0, 1.0, 1.0, 1.0);

void fragment() {
    vec4 tex = texture(TEXTURE, UV);
    vec3 mixed_rgb = mix(tex.rgb, flash_color.rgb, flash_amount);
    COLOR = vec4(mixed_rgb, tex.a);
}
```

Unpack what each line does on the GPU:

1. **`texture(TEXTURE, UV)`:** Samples the `Sprite2D`'s assigned texture at the current pixel's `UV` coordinate, returning a `vec4(r, g, b, a)` color.
2. **`mix(tex.rgb, flash_color.rgb, flash_amount)`:** Linearly interpolates only the RGB channels between the original sprite pixel and `flash_color`. At `0.0`, you see the original sprite; at `1.0`, you see solid `flash_color`.
3. **`COLOR = vec4(mixed_rgb, tex.a);`:** Preserves the original alpha channel (`tex.a`). Skipping this and mixing all four channels (`mix(tex, flash_color, flash_amount)`) would turn transparent background pixels around the sprite into a solid white rectangle.
4. **`hint_range(0.0, 1.0)` and `source_color`:** Shader annotations that render a clamped slider and a color picker inside the Godot Inspector.

### Why `instance uniform` Matters: The Shared `ShaderMaterial` Trap

Now pause and catch one of the most common Godot 4 rendering bugs before it bites you.

> **Spiral:** Remember from Module 9 and Module 22 that `Resource` assets are shared by reference in memory when loaded from the same `.tres` path. A `ShaderMaterial` is also a `Resource`.

Suppose you spawn three Crystal Slimes in `BattleManager._spawn_battler_sprites()`. Each `BattlerSprite` instances `battler_sprite.tscn`, whose `Sprite` child holds `hit_flash_material.tres`. If `flash_amount` were declared as a plain `uniform float flash_amount`, and you drove it with:

```gdscript
# BUG: Mutates the shared ShaderMaterial resource!
(_sprite.material as ShaderMaterial).set_shader_parameter("flash_amount", 1.0)
```

Then striking **Slime A** would flash **Slime A, Slime B, and Slime C** simultaneously, because all three sprites point to the exact same `ShaderMaterial` object in RAM.

Godot 4 solves this cleanly for scalars and vectors with **`instance uniform`**. Instead of storing `flash_amount` inside the shared `ShaderMaterial`, Godot stores it in a lightweight per-node instance buffer on each `CanvasItem`. You keep **one** shared `ShaderMaterial` (good for draw-call batching and memory) and update each enemy independently via `CanvasItem.set_instance_shader_parameter()`:

```gdscript
_sprite.set_instance_shader_parameter("flash_amount", value)
```

To wire up the material in the editor:

1. Open `res://entities/battle/battler_sprite.tscn` and select the `Sprite` (`Sprite2D`) child node.
2. In the Inspector under **CanvasItem → Material**, click **Empty → New ShaderMaterial**.
3. Click the new `ShaderMaterial`, drag `res://shaders/hit_flash.gdshader` into its **Shader** slot, and save it as `res://shaders/hit_flash_material.tres`.

### Knowing When to Duplicate Instead: The `sampler2D` Limit

Per-instance uniforms are fast, but Godot enforces two hardware-driven limits you must design around:

- **Maximum 16 `instance uniform` variables** per shader.
- **No `sampler2D` textures** (or arrays/matrices beyond `vec4` / `mat4` limits) can be marked `instance uniform`.

When a shader requires a per-node texture—or when you need to swap an enemy onto an entirely different shader at runtime, such as switching from hit-flash to a defeat dissolve—you isolate state at the `ShaderMaterial` level instead: either enable **Resource → Local to Scene** (`resource_local_to_scene = true`) in the Inspector on the `.tres`, or call `material.duplicate()` in GDScript when assigning it.

> **See:** [CanvasItem.set_instance_shader_parameter()](https://docs.godotengine.org/en/stable/classes/class_canvasitem.html#class-canvasitem-method-set-instance-shader-parameter) and [ShaderMaterial](https://docs.godotengine.org/en/stable/classes/class_shadermaterial.html) for per-instance uniform rules and `set_shader_parameter()`.

## Boss and Enemy Defeat Dissolve

In classic JRPGs, reducing a boss's HP to zero triggers a dramatic disintegration instead of a silent `hide()`. We can achieve a crystalline dissolve in 20 lines of shader code using a noise texture, a threshold `discard`, and `smoothstep()` for a glowing edge rim.

Create `res://shaders/dissolve.gdshader`:

```glsl
shader_type canvas_item;

uniform sampler2D noise_texture : filter_linear, repeat_enable;
uniform float dissolve_amount : hint_range(0.0, 1.0) = 0.0;
uniform float edge_width : hint_range(0.0, 0.3) = 0.08;
uniform vec4 edge_color : source_color = vec4(0.22, 0.74, 0.97, 1.0);

void fragment() {
    vec4 tex = texture(TEXTURE, UV);
    if (tex.a < 0.01) {
        discard;
    }

    float noise_val = texture(noise_texture, UV).r;
    float threshold = mix(-edge_width, 1.01, dissolve_amount);

    if (noise_val < threshold) {
        discard;
    }

    float edge_factor = 1.0 - smoothstep(threshold, threshold + edge_width, noise_val);
    vec3 final_rgb = mix(tex.rgb, edge_color.rgb, edge_factor);
    COLOR = vec4(final_rgb, tex.a);
}
```

Let's unpack the shader math carefully:

1. **Why `mix(-edge_width, 1.01, dissolve_amount)`?** If `threshold` simply equaled `dissolve_amount`, then at `dissolve_amount = 0.0` any pixel whose noise fell inside `[0.0, edge_width)` would already glow cyan before the dissolve began, and at `dissolve_amount = 1.0` pixels with `noise_val == 1.0` could survive `< 1.0`. Shifting the range from `-edge_width` to `1.01` guarantees zero rim glow at `0.0` and complete pixel erasure at `1.0`.
2. **`discard;`:** Immediately aborts rendering for that pixel without touching the framebuffer. Early-discarding `tex.a < 0.01` also prevents invisible sprite padding from glowing along noise edges.
3. **`1.0 - smoothstep(threshold, threshold + edge_width, noise_val)`:** Produces a smooth `1.0` to `0.0` gradient across a narrow band right above the cutoff threshold, painting a luminous crystal rim just before each pixel vanishes.

### Building `dissolve_material.tres` with `FastNoiseLite`

Remember that `noise_texture` is a `sampler2D` uniform, so it lives on the `ShaderMaterial` rather than an `instance uniform`. Create the material resource in the editor:

1. In the FileSystem dock, right-click `res://shaders/` → **New Resource**, search for `ShaderMaterial`, and save it as `res://shaders/dissolve_material.tres`.
2. Drag `res://shaders/dissolve.gdshader` into its **Shader** slot.
3. Expand **Shader Parameters → Noise Texture**, click **Empty → New NoiseTexture2D**.
4. Inside the `NoiseTexture2D`, set **Width** and **Height** to `128`, and under **Noise** click **Empty → New FastNoiseLite**.
5. Inside `FastNoiseLite`, choose **Noise Type: Simplex** (or **Cellular** for sharp crystal shards) and set **Frequency** around `0.03`.
6. Under **Resource** at the bottom of `dissolve_material.tres`, check **Local to Scene** (`resource_local_to_scene = true`) as a safety net—and in `BattlerSprite` we will also call `.duplicate()` when assigning it on defeat so two enemies dying to an area effect or status tick never share dissolve progress.

> **See:** [NoiseTexture2D](https://docs.godotengine.org/en/stable/classes/class_noisetexture2d.html) and [FastNoiseLite](https://docs.godotengine.org/en/stable/classes/class_fastnoiselite.html) for procedural texture generation options.

## Reusable GPU Particle Bursts

Spells and critical hits need motion: sparks bursting outward from the target in fire orange, ice cyan, lightning gold, or healing emerald.

From an engineering standpoint, you *could* spawn 24 `Sprite2D` nodes in GDScript, append them to an array, and integrate `velocity += gravity * delta` in `_process()`. For a single hit that works, yet spawning dozens of nodes every spell adds SceneTree overhead and CPU iteration. **`GPUParticles2D`** offloads the entire simulation onto the GPU. You configure a `ParticleProcessMaterial` resource (emission shape, spread angle, initial velocity range, gravity, scale, and alpha fade curve), and the GPU simulates every particle in parallel with a single node in the tree.

### Creating `res://vfx/spell_burst.tscn`

1. Create a new folder `res://vfx/`.
2. Create a new scene with a **`GPUParticles2D`** root node named **`SpellBurst`**.
3. Save the scene as `res://vfx/spell_burst.tscn`.
4. Configure these properties on `SpellBurst` in the Inspector:
   - **Emitting:** `false` (our script triggers `restart()` when spawned)
   - **Amount:** `24`
   - **Lifetime:** `0.45`
   - **One Shot:** `true` (emits a single burst instead of looping forever)
   - **Explosiveness:** `0.9` (`0.0` trickles particles evenly over `lifetime`; `0.9`–`1.0` fires nearly all particles in one crisp impact burst)
5. Under **Process Material**, create a **New ParticleProcessMaterial** and configure:
   - **Spawn → Position → Emission Shape:** `Sphere` (Radius `8.0`)
   - **Accelerations / Velocity → Direction:** `(0, -1, 0)`, **Spread:** `180.0` (full 360-degree radial burst in 2D)
   - **Initial Velocity → Min / Max:** `70.0` / `140.0`
   - **Accelerations → Gravity:** `(0, 120, 0)`
   - **Display → Scale → Min / Max:** `3.0` / `6.0` (gives crisp pixel squares even without a custom particle texture; optionally assign a small `4x4` white diamond texture to `SpellBurst.texture` later)
   - **Display → Color Ramp:** New `GradientTexture1D` fading from `Color(1, 1, 1, 1)` at `0.0` to `Color(1, 1, 1, 0)` at `1.0`

> **Note:** Leaving **Color** inside `ParticleProcessMaterial` as pure white (`Color.WHITE`) lets `SpellBurst` tint per element via `self_modulate` (or `modulate`) on the `GPUParticles2D` node itself. Because `modulate` is per-node `CanvasItem` data, every burst shares the same `ParticleProcessMaterial` without needing `.duplicate()`.

### Scripting Self-Cleaning Elemental Bursts

Create `res://vfx/spell_burst.gd` and attach it to the `SpellBurst` root node of `res://vfx/spell_burst.tscn`:

```gdscript
extends GPUParticles2D
class_name SpellBurst
## One-shot GPU particle burst tinted per AbilityData.Element.


static func color_for_element(element: AbilityData.Element) -> Color:
    match element:
        AbilityData.Element.FIRE:
            return Color(1.0, 0.45, 0.15)
        AbilityData.Element.ICE:
            return Color(0.35, 0.85, 1.0)
        AbilityData.Element.LIGHTNING:
            return Color(1.0, 0.9, 0.25)
        AbilityData.Element.HEAL:
            return Color(0.25, 0.95, 0.55)
        _:
            return Color(0.95, 0.95, 1.0)


func play(tint: Color = Color.WHITE) -> void:
    modulate = tint
    one_shot = true
    if not finished.is_connected(queue_free):
        finished.connect(queue_free)
    restart()
```

Two engine details make `play()` rock-solid:

1. **`finished.connect(queue_free)`:** Just like Module 24's one-shot `AudioStreamPlayer` cleanup, `GPUParticles2D` emits `finished` once the last particle in a `one_shot` cycle expires. Connecting `queue_free` guarantees zero leaked nodes in **Debugger → Monitors → Object → Orphan Nodes**.
2. **`restart()` vs `emitting = true`:** If you ever adapt this script into a pre-allocated object pool instead of calling `queue_free()`, setting `emitting = true` on a `one_shot` GPU emitter can silently skip emission if the emitter has not finished resetting internal GPU phase timers from its previous cycle. Calling `restart()` explicitly resets particle phase and time to zero before emitting.

> **Warning:** Never connect `finished.connect(queue_free)` on a `GPUParticles2D` with `one_shot = false`. A looping emitter never fires `finished`, and conversely a `one_shot` emitter that is freed before `finished` will simply drop its remaining particles immediately—which is why spawning `SpellBurst` under `BattleManager` (the `Battle` root) at the target's position keeps it alive during the fade out even if the target dissolves.

> **See:** [GPUParticles2D](https://docs.godotengine.org/en/stable/classes/class_gpuparticles2d.html) and [ParticleProcessMaterial](https://docs.godotengine.org/en/stable/classes/class_particleprocessmaterial.html) for emission properties, `restart()`, and the `finished` signal.

## Architecture & Interactive VFX Lab

The diagram below puts both halves of the VFX pipeline side by side: why `instance uniform` isolates `flash_amount` on a shared `ShaderMaterial` (and where `sampler2D` forces material duplication), followed by the four-step `GPUParticles2D` lifecycle from spawn to automatic `queue_free()`.

<figure>
  <img src="diagrams/m29-shader-particle-pipeline.svg" alt="Two-card vertical pipeline diagram: Card 1 compares the Shared ShaderMaterial trap flashing both Slime A and Slime B against Godot 4 instance uniform per-node isolation, with a note that sampler2D textures require duplicating the material; Card 2 traces GPUParticles2D from ActionExecute instantiation and elemental tinting through GPU simulation to finished.connect(queue_free)" width="800" height="980" loading="lazy">
  <figcaption>Per-instance shader uniform isolation vs shared <code>ShaderMaterial</code> state, paired with the self-cleaning <code>GPUParticles2D</code> burst lifecycle.</figcaption>
</figure>

Experiment directly with both traps and fixes below. Toggle between **Shared ShaderMaterial Bug** and **instance uniform Isolated** before hitting Slime A, scrub `dissolve_amount` to inspect the noise threshold and crystal rim, and fire a `one_shot` particle burst with custom `spread` and `gravity` values:

<div class="interactive-widget" data-widget="shader-particle-lab">
  <p>Interactive 2D shader and GPU particle playground requires JavaScript.</p>
</div>

## Wiring VFX into `BattlerSprite` and `ActionExecute`

Now connect both shaders and `SpellBurst` to Crystal Saga's existing combat nodes.

### Updating `BattlerSprite`

Update `res://entities/battle/battler_sprite.gd` (preserving the Module 14 `setup()` contract and `battler_sprites` group membership):

```gdscript
extends Node2D
## Visual representation of a combatant in battle, with hit-flash and dissolve VFX.

const DISSOLVE_MATERIAL := preload("res://shaders/dissolve_material.tres")

var battler_data: BattlerData
var _is_dissolving: bool = false

@onready var _sprite: Sprite2D = $Sprite


func setup(data: BattlerData) -> void:
    battler_data = data
    add_to_group("battler_sprites")
    if data.character_data and data.character_data.portrait:
        _sprite.texture = data.character_data.portrait
    else:
        _sprite.texture = preload("res://icon.svg")
    _sprite.set_instance_shader_parameter("flash_amount", 0.0)


func play_hit_flash(duration: float = 0.18) -> void:
    if _is_dissolving or not is_inside_tree():
        return
    var tween := create_tween()
    tween.tween_method(_set_flash_amount, 1.0, 0.0, duration)


func play_defeat_dissolve(duration: float = 0.65) -> void:
    if _is_dissolving or not is_inside_tree():
        return
    _is_dissolving = true

    # Duplicate the ShaderMaterial so sampler2D noise and dissolve_amount stay isolated.
    var dissolve_mat := DISSOLVE_MATERIAL.duplicate() as ShaderMaterial
    dissolve_mat.set_shader_parameter("dissolve_amount", 0.0)
    _sprite.material = dissolve_mat

    var tween := create_tween()
    tween.tween_method(
        func(value: float) -> void: dissolve_mat.set_shader_parameter("dissolve_amount", value),
        0.0,
        1.0,
        duration,
    )
    await tween.finished
    if not is_inside_tree():
        return
    _sprite.visible = false


func _set_flash_amount(value: float) -> void:
    _sprite.set_instance_shader_parameter("flash_amount", value)
```

Notice three important details in `BattlerSprite`:

- **`create_tween().tween_method(...)`:** `Tween.tween_method()` invokes `_set_flash_amount` every frame with interpolated floats from `1.0` down to `0.0`, writing directly to `_sprite`'s per-instance uniform buffer without touching any sibling enemy's flash state.
- **`_is_dissolving` guard:** Prevents a late hit-flash call (or status tick) from overwriting state once a defeat dissolve has swapped `_sprite.material` to the dissolve material.
- **`is_inside_tree()` after `await tween.finished`:** Matches our Module 14 battle state coroutine guard so fleeing or exiting the battle scene mid-dissolve never touches freed nodes.

> **See:** [Tween.tween_method()](https://docs.godotengine.org/en/stable/classes/class_tween.html#class-tween-method-tween-method) for driving custom setter methods and shader parameters smoothly over time.

### Hooking VFX into `ActionExecute`

Finally, update `res://systems/battle/states/action_execute_state.gd` so physical attacks, elemental spells (added in Module 28), and knockouts trigger hit-flashes, elemental particle bursts, and defeat dissolves. Add the `SpellBurstScene` preload and the two VFX helpers, then call them from `_execute_attack()` and `_execute_magic()`:

```gdscript
# Add near the top of res://systems/battle/states/action_execute_state.gd:
const SpellBurstScene := preload("res://vfx/spell_burst.tscn")
```

```gdscript
# Update _execute_attack() and _execute_magic() in action_execute_state.gd:
func _execute_attack(attacker: BattlerData, target: BattlerData) -> void:
    if not target or not target.is_alive():
        var fallback_pool := (
            battle_manager.get_alive_enemies()
            if attacker.is_player_controlled
            else battle_manager.get_alive_party()
        )
        if fallback_pool.is_empty():
            return
        target = fallback_pool[0]

    var damage: int = BattlerData.calculate_damage(attacker, target)

    await _play_attack_animation(attacker)
    var actual := target.take_damage(damage)
    MusicManager.play_sfx(SFX_ATTACK)
    _spawn_damage_number(target, actual)
    await _play_hit_and_defeat_vfx(target, AbilityData.Element.NONE)
    battle_manager.action_executed.emit(attacker, target, actual)


func _spawn_spell_burst(target: BattlerData, element: AbilityData.Element) -> void:
    var sprite_node := _find_battler_sprite(target)
    if not sprite_node:
        return
    var burst := SpellBurstScene.instantiate() as SpellBurst
    burst.position = sprite_node.global_position
    battle_manager.add_child(burst)
    burst.play(SpellBurst.color_for_element(element))


func _play_hit_and_defeat_vfx(target: BattlerData, element: AbilityData.Element) -> void:
    var sprite_node := _find_battler_sprite(target)
    if not sprite_node:
        return
    if element != AbilityData.Element.HEAL:
        sprite_node.play_hit_flash()
    _spawn_spell_burst(target, element)
    if not target.is_alive():
        await sprite_node.play_defeat_dissolve()
```

In Module 28's `_execute_magic()` (right inside `res://systems/battle/states/action_execute_state.gd`), wire both the healing/buff branch and the offensive damage branch:

```gdscript
    if ability.element == AbilityData.Element.HEAL:
        if ability.power > 0:
            var heal_amount: int = BattlerData.calculate_heal(caster, ability)
            var healed: int = target.heal(heal_amount)
            _spawn_damage_number(target, healed, true)
            print("%s casts %s! %s recovered %d HP!" % [
                caster.character_data.display_name,
                ability.display_name,
                target.character_data.display_name,
                healed,
            ])
        _spawn_spell_burst(target, AbilityData.Element.HEAL)
    elif ability.power > 0:
        var mult: float = BattlerData.get_element_multiplier(target, ability.element)
        var damage: int = BattlerData.calculate_magic_damage(caster, target, ability)
        var actual: int = target.take_damage(damage)
        _spawn_damage_number(target, actual)
        var tag: String = ""
        if mult > 1.0:
            tag = " (Weakness 2.0x!)"
        elif mult < 1.0:
            tag = " (Resisted 0.5x)"
        print("%s casts %s on %s for %d damage!%s" % [
            caster.character_data.display_name,
            ability.display_name,
            target.character_data.display_name,
            actual,
            tag,
        ])
        await _play_hit_and_defeat_vfx(target, ability.element)
        battle_manager.action_executed.emit(caster, target, actual)
```

Notice why `_spawn_spell_burst()` attaches `burst` to `battle_manager` at `sprite_node.global_position` instead of parenting it under `sprite_node`: if the target dissolves and hides `_sprite` (or if you later `queue_free()` defeated enemy sprites), a burst parented to `battle_manager` continues shimmering cleanly in world space until `finished` triggers `queue_free()`.

## Engineering Contract

`BattlerSprite` owns all per-combatant visual state (`_sprite` material swaps, `flash_amount` instance uniform tweens, and `play_defeat_dissolve()` completion). `hit_flash.gdshader` keeps `flash_amount` as an `instance uniform` so sibling battlers can share one `hit_flash_material.tres`, whereas `dissolve.gdshader` receives a duplicated `ShaderMaterial` per dissolving sprite because `sampler2D` uniforms are not supported as `instance uniform`s. `SpellBurst` (`GPUParticles2D`) is scene-local to `BattleManager`, sets `one_shot = true`, tints via `modulate` using `AbilityData.Element`, and frees itself exclusively through `finished.connect(queue_free)`. `ActionExecute` triggers VFX after damage resolution and awaits `play_defeat_dissolve()` only when `not target.is_alive()`, keeping turn timing deterministic.

## Engine Gotcha

**Calling `ShaderMaterial.set_shader_parameter("flash_amount", 1.0)` on a shared `.tres` flashes every enemy at once:** Because `ShaderMaterial` is a `Resource`, mutating a standard `uniform` on it updates every `Sprite2D` sharing that material in memory. Declare per-node numeric uniforms with `instance uniform` and update them via `CanvasItem.set_instance_shader_parameter()`, and reserve `material.duplicate()` (or `resource_local_to_scene`) for `sampler2D` texture uniforms like dissolve noise.

## What We've Learned

- **`shader_type canvas_item;`** runs `fragment()` in parallel across every pixel on the GPU, reading `TEXTURE` at `UV` and writing `COLOR`.
- **Hit-flash isolation:** `instance uniform float flash_amount` + `set_instance_shader_parameter()` lets multiple enemies share one `ShaderMaterial` while flashing independently via `create_tween().tween_method()`.
- **Texture uniform boundary:** `instance uniform` does not support `sampler2D` (and is capped at 16 uniforms per shader); shaders using noise textures like `dissolve.gdshader` require `material.duplicate()` or `resource_local_to_scene = true`.
- **Defeat dissolve math:** Combining `FastNoiseLite` (`NoiseTexture2D`), threshold `discard`, and `1.0 - smoothstep(...)` produces an organic, glowing crystal disintegration.
- **Self-cleaning `GPUParticles2D`:** `one_shot = true`, `explosiveness = 0.9`, `modulate` elemental tinting, `restart()` for clean re-triggering, and `finished.connect(queue_free)` deliver zero-orphan spell bursts.

## What You Should See

When running a Crystal Cavern battle (or testing against the Crystal Guardian):

- Striking one Crystal Slime flashes **only that slime** crisp white for `0.18s` while neighboring enemies keep their normal colors.
- Casting Fireball, Ice Shard, Lightning, or Heal spawns a `24`-particle `SpellBurst` tinted orange, cyan, gold, or emerald at the target's position.
- Reducing an enemy or the Crystal Guardian to `0` HP plays a `0.65s` noise dissolve with a glowing cyan crystal edge before the sprite disappears.
- Watching **Debugger → Monitors → Object → Orphan Nodes** across multiple casts confirms every `SpellBurst` frees itself cleanly after its burst finishes.

## Next Module

Combat hits, spells, and boss defeats now look crisp, yet our Crystal Guardian still stands motionless before battle while a single `DialogueBox` line plays. In **Module 30: AnimationPlayer Cutscene Choreography**, we'll build a multi-track `AnimationPlayer` opening cutscene with letterbox bars, `Camera2D` pans, a `RESET` safety track, Call Method Track dialogue pausing, and safe `ui_cancel` cutscene skipping.
