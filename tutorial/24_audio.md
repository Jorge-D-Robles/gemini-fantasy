# Module 24: Audio (Music and Sound Effects)

## What We Have So Far

A saveable vertical slice of Crystal Saga with exploration, combat, quests, party management, and equipment. Right now, though, every sword swing, menu click, and cave corridor is dead silent. JRPGs are defined by their music as much as their mechanics. Time to give the game a voice.

## What We're Building This Module

Background music for each area, battle music with smooth crossfade transitions, sound effects for combat hits and menus, audio buses for independent volume mixing, and a persistent volume settings panel that applies your saved preferences as soon as the game launches.

## Audio in Godot

Think back to the first time you walked out of a quiet town in *Chrono Trigger* or *Final Fantasy VI* and the world map theme swelled in, or when a sudden encounter shifted straight into high-energy battle music. Great JRPG audio has two jobs: background tracks establish mood across long stretches of exploration, while crisp sound effects give instant feedback every time a cursor moves or a blade lands.

If you are coming from general software engineering, Godot separates audio into two familiar layers: **playback sources** (the nodes that decode and emit audio) and **mixer buses** (the channels that route, attenuate, and process those signals before they reach your speakers).

Godot provides two 2D/UI-relevant audio player nodes:

| Node | Use Case |
|------|----------|
| **AudioStreamPlayer** | Non-positional audio: background music (BGM), UI clicks, fanfares |
| **AudioStreamPlayer2D** | Positional 2D audio: waterfalls, footsteps, campfires that fade with distance |

For a JRPG, almost all audio is non-positional. Music plays at full volume regardless of where the camera is pointing, and menu sounds do not exist at a coordinate on the tilemap.

> **See:** [AudioStreamPlayer](https://docs.godotengine.org/en/stable/classes/class_audiostreamplayer.html), the non-positional audio player.

### Choosing Audio Formats

When you drop an audio file into your project folder, Godot imports it automatically into an `AudioStream` resource. Picking the right source format balances memory, CPU decode cost, and looping behavior:

| Format | Best For | Why |
|--------|----------|-----|
| **OGG Vorbis** (`.ogg`) | Music | Small compressed files, good quality, clean sample-accurate looping |
| **WAV** (`.wav`) | Sound effects | Uncompressed PCM with zero decode latency (plays instantly) |
| **MP3** (`.mp3`) | Music (alternative) | Widely supported, though slightly heavier loop padding than OGG |

## MusicManager Autoload

Why can't each area scene just own a single `AudioStreamPlayer`? Two reasons. First, when `SceneManager` swaps from Willowbrook to Whisperwood, scene-owned nodes are freed, cutting the music off mid-note. Second, fading one track out while fading another in requires **double-buffering**: two `AudioStreamPlayer` instances playing at once, with a `Tween` lowering one while raising the other, then swapping which player is "active."

We also want `MusicManager` to remember what was playing in the dungeon before a random encounter interrupts it, and to keep playing smoothly even while the game tree is paused for menus.

### Step 1: Write `music_manager.gd`

Create `res://autoloads/music_manager.gd`:

```gdscript
extends Node
## Manages background music with crossfading, one-shot SFX, and saved audio levels.
## Autoload as MusicManager.

const SETTINGS_PATH := "user://settings.cfg"
const SETTINGS_SECTION := "audio"
const DEFAULT_VOLUME := 0.8

@onready var _player_a: AudioStreamPlayer = $PlayerA
@onready var _player_b: AudioStreamPlayer = $PlayerB

var _active_player: AudioStreamPlayer
var _current_track_path: String = ""
var _previous_track_path: String = ""
var _crossfade_duration: float = 1.0
var _crossfade_tween: Tween


func _ready() -> void:
    # Keep music and crossfade tweens alive when pause/inventory menus freeze the tree.
    process_mode = Node.PROCESS_MODE_ALWAYS
    _active_player = _player_a
    _player_a.bus = "Music"
    _player_b.bus = "Music"
    apply_saved_volumes()


func play_music(track_path: String, crossfade: bool = true) -> void:
    if track_path == _current_track_path:
        return

    var stream: AudioStream = load(track_path) as AudioStream
    if not stream:
        push_error("MusicManager: failed to load " + track_path)
        return

    _current_track_path = track_path

    if crossfade and _active_player.playing:
        _crossfade_to(stream)
    else:
        _kill_crossfade_tween()
        _inactive_player().stop()
        _active_player.stream = stream
        _active_player.volume_linear = 1.0
        _active_player.play()


func _crossfade_to(new_stream: AudioStream) -> void:
    _kill_crossfade_tween()

    var old_player := _active_player
    var new_player := _inactive_player()

    new_player.stream = new_stream
    new_player.volume_linear = 0.0
    new_player.play()

    _crossfade_tween = create_tween()
    _crossfade_tween.set_parallel(true)
    _crossfade_tween.tween_property(old_player, "volume_linear", 0.0, _crossfade_duration)
    _crossfade_tween.tween_property(new_player, "volume_linear", 1.0, _crossfade_duration)
    _crossfade_tween.chain().tween_callback(old_player.stop)

    _active_player = new_player


func stop_music(fade_duration: float = 0.5) -> void:
    _kill_crossfade_tween()
    _inactive_player().stop()
    _current_track_path = ""

    if not _active_player.playing:
        return

    _crossfade_tween = create_tween()
    _crossfade_tween.tween_property(_active_player, "volume_linear", 0.0, fade_duration)
    _crossfade_tween.tween_callback(_active_player.stop)


func remember_track() -> void:
    _previous_track_path = _current_track_path


func resume_previous_track() -> void:
    if _previous_track_path:
        play_music(_previous_track_path)


func play_sfx(stream: AudioStream) -> void:
    if not stream:
        return
    var player := AudioStreamPlayer.new()
    player.stream = stream
    player.bus = "SFX"
    add_child(player)
    player.play()
    player.finished.connect(player.queue_free)


func apply_saved_volumes() -> void:
    var settings := load_audio_settings()
    _set_bus_linear("Music", settings.music_volume)
    _set_bus_linear("SFX", settings.sfx_volume)


static func load_audio_settings() -> Dictionary:
    var config := ConfigFile.new()
    if config.load(SETTINGS_PATH) != OK:
        return {music_volume = DEFAULT_VOLUME, sfx_volume = DEFAULT_VOLUME}
    return {
        music_volume = float(config.get_value(SETTINGS_SECTION, "music_volume", DEFAULT_VOLUME)),
        sfx_volume = float(config.get_value(SETTINGS_SECTION, "sfx_volume", DEFAULT_VOLUME)),
    }


func _inactive_player() -> AudioStreamPlayer:
    return _player_b if _active_player == _player_a else _player_a


func _kill_crossfade_tween() -> void:
    if _crossfade_tween and _crossfade_tween.is_valid():
        _crossfade_tween.kill()


func _set_bus_linear(bus_name: String, value: float) -> void:
    var bus_index: int = AudioServer.get_bus_index(bus_name)
    if bus_index != -1:
        AudioServer.set_bus_volume_db(bus_index, linear_to_db(value))
```

Let's unpack the four subtle Godot idioms in `music_manager.gd`:

- **`process_mode = Node.PROCESS_MODE_ALWAYS`:** When `InventoryScreen`, `QuestLog`, `EquipmentPanel`, or Module 25's `PauseMenu` sets `get_tree().paused = true`, Godot pauses every `AudioStreamPlayer` in the tree unless its `process_mode` allows running while paused. Likewise, `create_tween()` binds the `Tween` to `self` (`Tween.TWEEN_PAUSE_BOUND`), so the tween inherits `MusicManager`'s `process_mode`. Keeping `MusicManager` on `PROCESS_MODE_ALWAYS` ensures music keeps playing during menus and while testing volume sliders in a paused settings screen.
- **Tweening `volume_linear` instead of `volume_db`:** Decibels are logarithmic. If you tween `volume_db` linearly from `-40.0` to `0.0`, at the halfway mark (`t = 0.5`) both players sit at `-20 dB`, which is only `0.10` linear amplitude (`0.10 + 0.10 = 0.20`), causing a noticeable volume dip in the middle of the crossfade. `AudioStreamPlayer.volume_linear` (introduced in Godot 4.4) interpolates linear energy from `0.0` to `1.0` and automatically converts to `volume_db` under the hood.
- **Killing `_crossfade_tween` before starting a new transition:** Both `stop_music()` and the non-crossfade branch of `play_music()` cancel any in-flight `_crossfade_tween` and stop `_inactive_player()`. Without that guard, calling `stop_music()` during a 1-second crossfade creates a second tween fighting the first over the same player's volume.
- **Boot-time `apply_saved_volumes()`:** Reading `user://settings.cfg` inside `_ready()` applies the player's saved Music and SFX levels as soon as the game boots, before the title screen or town theme starts playing. Both players point at the `"Music"` bus, which we will create in "Setting Up Buses" below; until that bus exists, `AudioServer.get_bus_index("Music")` returns `-1` and Godot falls back to `"Master"` silently, so nothing breaks.

> **Spiral:** Setting `process_mode = Node.PROCESS_MODE_ALWAYS` on `MusicManager` follows the exact same rule we used for `SceneManager` in Module 7 and `InventoryScreen` in Module 12: any global system that must remain active while gameplay is frozen needs to opt out of `SceneTree.paused`.

```mermaid
graph TD
    Current["PlayerA\ncurrent town_theme at 1.0 linear"]
    Request["MusicManager.play_music(forest_theme)"]
    Prepare["PlayerB gets new stream\nstarts at 0.0 linear"]
    Crossfade["Tween volume_linear in parallel\nPlayerA to 0.0, PlayerB to 1.0"]
    Stop["Stop PlayerA"]
    Swap["PlayerB becomes active player"]

    Current --> Request
    Request --> Prepare
    Prepare --> Crossfade
    Crossfade --> Stop
    Stop --> Swap

    style Current fill:#3498db,color:#fff
    style Prepare fill:#8e44ad,color:#fff
    style Crossfade fill:#f39c12,color:#000
```

### Step 2: Create `music_manager.tscn` and Register the Autoload

1. Create a new scene with **Node** as root. Rename it to `MusicManager`.
2. Add two **AudioStreamPlayer** children. Name them `PlayerA` and `PlayerB`.
3. Attach `music_manager.gd` to the root node.
4. Save as `res://autoloads/music_manager.tscn`.
5. Register as an autoload: **Project → Project Settings → Globals → Autoload** → browse to `res://autoloads/music_manager.tscn`, name it `MusicManager`, and click **Add**.

> **Warning:** Most previous autoloads used `.gd` files. Like `SceneManager` in Module 7, `MusicManager` is different because it needs `AudioStreamPlayer` child nodes (`PlayerA` and `PlayerB`). Register `music_manager.tscn`, NOT `music_manager.gd`; registering the script alone leaves the child players missing and causes null reference errors on `$PlayerA`.

```
MusicManager (Node)
├── PlayerA (AudioStreamPlayer)
└── PlayerB (AudioStreamPlayer)
```

### Audio Assets

You'll need audio files to test with. Create folders `res://audio/music/` and `res://audio/sfx/` and choose one of these options:

- **Free music and SFX:** [Kenney](https://kenney.nl/assets?q=audio) has free public-domain audio packs (such as the [Kenney Music Jingles pack](https://kenney.nl/assets/music-jingles) and Interface Sounds), or search [opengameart.org](https://opengameart.org) for "JRPG music."
- **Placeholder music (Audacity):** In Audacity (free at `audacityteam.org`), choose **File → New**, then **Generate → Silence** (30 seconds), then **File → Export Audio** in **OGG** format. Save six copies in `res://audio/music/`: `town_theme.ogg`, `forest_theme.ogg`, `dungeon_theme.ogg`, `battle_theme.ogg`, `title_theme.ogg`, and `ending_theme.ogg` (the last two are for Module 25's title screen and ending).
- **Placeholder SFX (zero-install Python or Audacity):** For `res://audio/sfx/attack_hit.wav` and `res://audio/sfx/menu_cursor.wav`, you can either export 0.5s of silence as WAV from Audacity or run this one-liner from your project folder (Python's standard library writes valid PCM WAV headers directly):

```bash
mkdir -p audio/sfx
python3 -c 'import wave; [w.setnchannels(1) or w.setsampwidth(2) or w.setframerate(44100) or w.writeframes(b"\x00\x00"*4410) for p in ("audio/sfx/attack_hit.wav","audio/sfx/menu_cursor.wav") for w in [wave.open(p,"wb")]]'
```

- **Looping music:** Select each `.ogg` file in the FileSystem dock, open the **Import** tab, check **Loop**, and click **Reimport**. Without **Loop** checked, area themes stop after one playthrough.

### Using MusicManager in Scenes

Each area scene requests its theme in `_ready()`:

```gdscript
# In willowbrook.gd
func _ready() -> void:
    MusicManager.play_music("res://audio/music/town_theme.ogg")
    # ... rest of setup

# In whisperwood.gd
func _ready() -> void:
    MusicManager.play_music("res://audio/music/forest_theme.ogg")

# In crystal_cavern.gd
func _ready() -> void:
    MusicManager.play_music("res://audio/music/dungeon_theme.ogg")
```

Notice that because `play_music()` returns early when `track_path == _current_track_path`, reloading the same area never restarts its music from the beginning.

### Battle Music

Before transitioning to battle in `res://autoloads/scene_manager.gd`, remember the current track so combat ends right back where the exploration score left off:

```gdscript
# In SceneManager.start_battle():
MusicManager.remember_track()
MusicManager.play_music("res://audio/music/battle_theme.ogg")

# In SceneManager.return_from_battle():
MusicManager.resume_previous_track()
```

## Sound Effects

Play any battle in *Chrono Trigger* with the volume off, then play it again with sound. The difference is dramatic. The sword slash, the critical hit crunch, the heal chime: these audio cues give every action weight and feedback. Sound effects are the fastest way to make a game feel polished, because the player's brain processes audio feedback faster than visual feedback. A silent menu cursor feels broken; add a tiny click and it feels responsive.

Unlike music, SFX are fire-and-forget: play once, no crossfading. Earlier we added `MusicManager.play_sfx(stream: AudioStream)` to create a temporary `AudioStreamPlayer`, route it to `"SFX"`, play it, and free it via `finished.connect(player.queue_free)`.

Why put `play_sfx()` on `MusicManager` instead of calling `add_child()` on whatever UI button or battle node triggered the sound? Suppose a player clicks "New Game" or lands the final hit in battle and the script immediately triggers `SceneManager.change_scene(...)`. A scene-local `AudioStreamPlayer` gets destroyed when the old scene unloads, clipping the sound mid-playback. Hosting one-shot SFX on an `ALWAYS`-processing autoload lets short sounds finish naturally across scene transitions and while paused.

> **Warning:** Only use the `finished.connect(player.queue_free)` self-destruct pattern with non-looping SFX. Godot does not emit `finished` when a stream loops forever, so a looping ambient sound (like a waterfall) should be owned by a scene node or manager instead.

> **Note:** `preload()` loads and validates an asset path when Godot compiles the script. Always create your placeholder `.wav` files before saving a script that `preload()`s them, or the script editor will flag a missing-resource error.

### Wiring Your First Sound Effects

Wire up your two starter SFX so you can test them immediately in combat and menus:

1. **Attack hits** in `res://systems/battle/states/action_execute_state.gd`:

```gdscript
const SFX_ATTACK := preload("res://audio/sfx/attack_hit.wav")

# Inside _execute_attack(), right after target.take_damage(damage):
MusicManager.play_sfx(SFX_ATTACK)
```

2. **Menu navigation** in `res://ui/battle/battle_menu.gd` (or any menu button list):

```gdscript
const SFX_MENU_CURSOR := preload("res://audio/sfx/menu_cursor.wav")

# Inside _ready(), connect focus_entered on your menu buttons:
for btn in [$MarginContainer/ActionList/AttackButton, $MarginContainer/ActionList/DefendButton, $MarginContainer/ActionList/ItemButton]:
    btn.focus_entered.connect(func() -> void: MusicManager.play_sfx(SFX_MENU_CURSOR))
```

As you add real audio assets later, you can drop in dedicated clips using the exact same `MusicManager.play_sfx()` pattern:
- **Menu select:** when pressing a confirm button
- **Heal:** when HP is restored by a Potion or Inn
- **Level up:** short jingle inside `victory_state.gd` on level-up
- **Victory fanfare:** short theme when a battle is won
- **Door / chest open:** when interacting with dungeon objects

## Audio Buses

In *Undertale*, the music is so integral to the storytelling that many players want it louder than the sound effects, while others find battle SFX piercing and want to turn them down. Without separate audio buses, the only option is a single master volume slider that scales everything together. Separating music and SFX onto their own buses is a baseline accessibility feature players expect.

### Setting Up Buses

1. Open the **Audio** tab at the bottom of the Godot editor.
2. You'll see a `Master` bus on the left. Click **Add Bus** twice.
3. Rename the new buses to `Music` and `SFX`.
4. Confirm both route to `Master` (the dropdown at the bottom of each bus strip defaults to `Master`).

Godot automatically saves this layout to `res://default_bus_layout.tres` (commit this file to Git along with your scenes and scripts so the buses exist at runtime). Here is how the Audio dock looks once three buses are configured:

<figure>
  <img src="images/editor/audio-bus-dock.png" alt="Godot Editor bottom Audio dock displaying Master, BGM, and SFX bus strips with dB faders, Solo Mute Bypass buttons, Add Effect dropdowns, output routing to Master, and the Add Bus toolbar button" width="860" height="366" loading="lazy">
  <figcaption>The bottom <strong>Audio</strong> dock showing <code>default_bus_layout.tres</code> with three buses routed to <code>Master</code> (this reference project names its music bus <code>BGM</code>; in Crystal Saga, name yours <code>Music</code> to match <code>MusicManager</code>).</figcaption>
</figure>

```mermaid
graph TD
    MusicPlayer["MusicManager\nPlayerA / PlayerB"]
    SFXPlayer["One-shot\nAudioStreamPlayer"]
    MusicBus["Music bus\nBGM volume"]
    SFXBus["SFX bus\nsound effect volume"]
    Master["Master bus"]

    MusicPlayer --> MusicBus
    SFXPlayer --> SFXBus
    MusicBus --> Master
    SFXBus --> Master

    style MusicBus fill:#3498db,color:#fff
    style SFXBus fill:#2ecc71,color:#fff
    style Master fill:#e74c3c,color:#fff
```

### Decibels vs. Linear Volume

If you have never worked with audio DSP before, `AudioServer`'s API has one big surprise: **volumes are measured in decibels (dB), not 0.0 to 1.0 percentages.**

Human hearing perceives loudness logarithmically, not linearly. Every `-6 dB` roughly halves perceived amplitude (`0 dB` is maximum digital output before clipping; `-60 dB` to `-80 dB` is effectively silent). If you wire a `0.0..1.0` slider linearly to `-80..0 dB`, the bottom 70% of the slider sounds almost muted and all usable volume is crammed into the top sliver.

<figure>
  <img src="diagrams/m24-db-linear-curve.svg" alt="Logarithmic curve of Godot linear_to_db() from -80 to 0 dB versus linear amplitude 0.0 to 1.0, highlighting -20 dB at 10%, -6 dB at 50%, 0 dB at 100%, and 0.0 mapping to -INF dB" width="800" height="800" loading="lazy">
  <figcaption>Why sliders use linear amplitude: <code>linear_to_db(x) = 20 · log10(x)</code> preserves even perceptual loudness steps where a naive linear-to-dB mapping collapses below 30%.</figcaption>
</figure>

Godot gives you `@GlobalScope.linear_to_db()` and `@GlobalScope.db_to_linear()` to bridge UI math (`0.0..1.0`) and audio math (`-INF..0.0 dB`):

```gdscript
# Controlling buses in decibels directly:
var music_idx: int = AudioServer.get_bus_index("Music")
AudioServer.set_bus_volume_db(music_idx, -10.0)
AudioServer.set_bus_mute(music_idx, true)

# Converting a 0.0-1.0 UI value to dB (or using Godot's convenience helper):
AudioServer.set_bus_volume_db(music_idx, linear_to_db(0.5))  # ~ -6.02 dB
AudioServer.set_bus_volume_linear(music_idx, 0.5)            # Equivalent shortcut
```

Drag the two sliders side by side below to compare a raw `-40..0 dB` slider against Godot's `volume_linear` (`0.00..1.00`) scaling and see why `0.0` maps to `-inf dB`:

<div class="interactive-widget" data-widget="audio-db-slider"></div>

> **See:** [Audio buses](https://docs.godotengine.org/en/stable/tutorials/audio/audio_buses.html), for decibel scaling, routing, and `default_bus_layout.tres`.

> **See:** [AudioServer](https://docs.godotengine.org/en/stable/classes/class_audioserver.html) and [AudioBusLayout](https://docs.godotengine.org/en/stable/classes/class_audiobuslayout.html), for runtime bus control and saved layouts.

### Volume Settings UI

No two players listen to games the same way. Some play with headphones late at night; others play through laptop speakers in a busy room. A game without independent volume controls is one of the most frequent complaints in indie game reviews.

Create `res://ui/settings/settings_panel.tscn`:

```
SettingsPanel (PanelContainer)
└── VBox (VBoxContainer)
    ├── MusicLabel (Label: "Music Volume")
    ├── MusicSlider (HSlider)
    ├── SFXLabel (Label: "SFX Volume")
    ├── SFXSlider (HSlider)
    └── CloseButton (Button: "Close")
```

Save the script as `res://ui/settings/settings_panel.gd`:

```gdscript
extends PanelContainer
## Persistent volume settings panel. Press Escape or Close to dismiss.

signal closed

@onready var _music_slider: HSlider = $VBox/MusicSlider
@onready var _sfx_slider: HSlider = $VBox/SFXSlider
@onready var _close_btn: Button = $VBox/CloseButton


func _ready() -> void:
    _music_slider.min_value = 0.0
    _music_slider.max_value = 1.0
    _music_slider.step = 0.05

    _sfx_slider.min_value = 0.0
    _sfx_slider.max_value = 1.0
    _sfx_slider.step = 0.05

    var settings := MusicManager.load_audio_settings()
    _music_slider.value = settings.music_volume
    _sfx_slider.value = settings.sfx_volume
    _apply_bus_volume("Music", settings.music_volume)
    _apply_bus_volume("SFX", settings.sfx_volume)

    _music_slider.value_changed.connect(_on_music_volume_changed)
    _sfx_slider.value_changed.connect(_on_sfx_volume_changed)
    _close_btn.pressed.connect(_close)


func _on_music_volume_changed(value: float) -> void:
    _apply_bus_volume("Music", value)
    _save_settings()


func _on_sfx_volume_changed(value: float) -> void:
    _apply_bus_volume("SFX", value)
    _save_settings()


func _unhandled_input(event: InputEvent) -> void:
    if event.is_action_pressed("ui_cancel"):
        _close()
        get_viewport().set_input_as_handled()


func _close() -> void:
    closed.emit()
    queue_free()


func _apply_bus_volume(bus_name: String, value: float) -> void:
    var bus_index: int = AudioServer.get_bus_index(bus_name)
    if bus_index == -1:
        return
    AudioServer.set_bus_volume_db(bus_index, linear_to_db(value))


func _save_settings() -> void:
    var config := ConfigFile.new()
    config.set_value(MusicManager.SETTINGS_SECTION, "music_volume", _music_slider.value)
    config.set_value(MusicManager.SETTINGS_SECTION, "sfx_volume", _sfx_slider.value)
    var error := config.save(MusicManager.SETTINGS_PATH)
    if error != OK:
        push_warning("Failed to save audio settings: " + error_string(error))
```

A few important details here:

- **`linear_to_db()` at zero:** At `0.0`, `linear_to_db(0.0)` returns `-INF` (complete silence). At `1.0`, it returns `0.0` (full volume).
- **`ConfigFile` outside save slots:** Writing to `user://settings.cfg` decouples audio preferences from individual JSON save slots (`user://saves/`), so turning down music on the title screen carries into a loaded save and persists across restarts (applied at boot by `MusicManager._ready()`).
- **Explicit `closed` signal + `CloseButton`:** Emitting `closed` before `queue_free()` lets callers (such as Module 25's Title Screen and Pause Menu) free any centering container and restore keyboard/gamepad focus, while `CloseButton` ensures mouse-only players never have to guess Escape.

> **Spiral:** `user://settings.cfg` reuses the writable `user://` directory pattern from Module 22's `SaveManager`, using Godot's built-in INI-style `ConfigFile` instead of JSON when all you need is flat key/value settings.

> **See:** [ConfigFile](https://docs.godotengine.org/en/stable/classes/class_configfile.html), for simple INI-style user settings.

## Autoload Reference Card

| Autoload | Module | Purpose |
|----------|--------|---------|
| SceneManager | 7 | Scene transitions with fade effects |
| InventoryManager | 12 | Item storage, add/remove, signals |
| GameManager | 20 | Game flags, world state tracking |
| QuestManager | 20 | Quest tracking, objective checking |
| PartyManager | 21 | Party roster, recruitment, stats |
| SaveManager | 22 | Save/load game state to JSON |
| **MusicManager** | **24** | **BGM crossfading, battle music, SFX, audio settings boot** |

Just one autoload left to go: `PauseMenu` arrives in Module 25 and completes the list.

## Engineering Contract

`MusicManager` owns active/previous BGM playback, crossfade tweens, one-shot SFX cleanup, and applying saved bus volumes from `user://settings.cfg` on boot. `SettingsPanel` exposes the user-facing sliders and persists changes back to `user://settings.cfg`. Both assume the `Music` and `SFX` audio buses exist in `res://default_bus_layout.tres`, falling back silently to `Master` or skipping missing bus indices instead of crashing if tested early. Audio streams remain shared immutable `AudioStream` assets while one-shot SFX players are short-lived runtime children of `MusicManager`.

## Engine Gotcha

**Volume sliders sound dead in the lower half, or music freezes when paused:** Passing `0.0..1.0` directly to `AudioServer.set_bus_volume_db()` maps linear UI values onto a logarithmic decibel scale, cramming almost all audible sound near `1.0` (and leaving `-INF` unhandled). Always convert with `linear_to_db()`, and make sure `MusicManager` sets `process_mode = Node.PROCESS_MODE_ALWAYS` so BGM and crossfades do not freeze whenever a menu sets `get_tree().paused = true`.

## What We've Learned

- **AudioStreamPlayer** handles non-positional audio (BGM, SFX); **AudioStreamPlayer2D** handles positional 2D audio.
- **OGG Vorbis** (with **Loop** enabled) fits music; **WAV** fits zero-latency sound effects.
- **MusicManager** uses two `AudioStreamPlayer` children and `volume_linear` tweening for smooth crossfading, runs with `PROCESS_MODE_ALWAYS`, and cancels active tweens before stopping or hard-switching tracks.
- **Audio buses** (`Master`, `Music`, `SFX` in `res://default_bus_layout.tres`) separate music and SFX mixing channels.
- **`linear_to_db()` / `db_to_linear()`** bridge `0.0..1.0` UI sliders and logarithmic decibels.
- **Remember/resume** preserves the overworld track across battle transitions.
- **`MusicManager.play_sfx()`** plays non-looping one-shot sounds that self-destruct via `finished.connect(queue_free)` without getting clipped by scene changes.
- **ConfigFile** persists volume preferences to `user://settings.cfg`, applied at boot by `MusicManager._ready()`.

## What You Should See

- Each area (Willowbrook, Whisperwood, Crystal Cavern) plays its own looping background music
- Music crossfades smoothly when moving between areas
- Battle music plays during combat, then the previous overworld/dungeon track resumes on victory
- Background music continues playing smoothly when pausing or opening Inventory/Equipment/Quest Log
- Attack hits and battle menu focus changes trigger sound effects
- Opening `settings_panel.tscn` (e.g. with F6 to preview, and wired into Title/Pause menus in Module 25) lets you adjust Music and SFX volume independently, and restarting the game preserves those saved volume levels

## Next Module

The game sounds alive. In **Module 25: Title Screen and Game Flow**, we'll wire `SettingsPanel` into the title screen and pause menu and close the complete game loop: new game, continue, pause, game over, victory ending, and credits.
