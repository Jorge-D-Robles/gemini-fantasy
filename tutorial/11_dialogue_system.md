# Module 11: The Dialogue System

## What We Have So Far

NPCs in Willowbrook that detect the player and emit interaction signals. But dialogue is just `print()` output. Time to fix that.

## What We're Building This Module

A full dialogue box UI: text appears with a typewriter effect, the speaker's name is displayed, conversations span multiple pages, and the player can make choices during branching dialogue. Players spend more time reading dialogue than doing almost anything else in a JRPG, so getting the textbox right matters.

The dialogue box is arguably the most important UI element in any JRPG. In Undertale, every character has a distinct voice expressed through text speed, font, and box style. Sans speaks in lowercase, Papyrus in all-caps, and Flowey's text box literally breaks apart during intense moments. Even without going that far, the difference between a raw `print()` dump and a proper typewriter textbox is the difference between reading a script and experiencing a conversation.

## UI Fundamentals: Control Nodes

Game UI needs to work at any screen size. When a player resizes the window or plays on a handheld, the dialogue box should still hug the bottom edge and menus should still center cleanly. `Node2D` nodes live in world-space pixel coordinates that drift with the camera. Godot's **Control** nodes solve this with responsive layout rules, closer to CSS Flexbox/Grid than absolute positioning.

Key Control nodes we'll use:

| Node | Purpose |
|------|---------|
| `PanelContainer` | A styled rectangle (background for our dialogue box) |
| `MarginContainer` | Adds padding around its child |
| `VBoxContainer` | Stacks children vertically |
| `HBoxContainer` | Stacks children horizontally |
| `Label` | Displays plain text |
| `RichTextLabel` | Displays formatted text using **BBCode** tags like `[b]bold[/b]` or `[color=yellow]gold[/color]` |
| `TextureRect` | Displays an image |

Before dragging nodes into the tree, learn the **three rules of Godot's Control layout engine**:

1. **Anchors vs Offsets:** **Anchors** are normalized `[0.0 .. 1.0]` fractions of the parent rect (`0` = top/left, `1` = bottom/right). **Offsets** (renamed from Godot 3 "margins") are fixed pixel distances *from* those anchor points. When an anchor spans `0.0` to `1.0` with `0` offsets, the control stretches responsively with the viewport.
2. **Containers own child geometry:** Any child inside a `Container` (`PanelContainer`, `MarginContainer`, `VBoxContainer`) has its `position` and `size` overwritten on every layout pass. Don't drag children around manually inside a container; negotiate size with **`custom_minimum_size`** and **Size Flags** (`Fill`, `Expand`).
3. **`CanvasLayer` + `mouse_filter`:** Wrapping our UI in a **`CanvasLayer`** pins it to screen-space viewport coordinates, immune to `Camera2D` scroll and zoom (`layer = 10` keeps dialogue above the world and below `SceneManager`'s `layer = 100` transition fade). And every Control has a **`mouse_filter`** (`Stop` blocks clicks from reaching anything behind it, `Pass` lets unhandled clicks bubble up, `Ignore` makes overlays transparent to mouse input).

<figure>
  <img src="diagrams/m11-control-anchors.svg" alt="Box-model diagram on a 640x360 viewport comparing normalized Control anchors [0.0..1.0] against pixel offsets, showing how anchor_top = 0.75 with zeroed offsets produces a responsive bottom-25% panel while a leftover negative offset_top breaks height" width="800" height="976" loading="lazy">
  <figcaption>Normalized anchors pin a <code>Control</code> node to viewport percentages while offsets add fixed pixel margins — zeroing leftover offsets after picking a preset keeps the dialogue box locked to the bottom 25%.</figcaption>
</figure>

> **Spiral:** Remember `SceneManager`'s `TransitionLayer` (`layer = 100`) from Module 7? We're starting a clean `CanvasLayer` budget here: `10` for dialogue, `20` for modal menus in Module 12, and `100` for transitions on top of everything.

> **See:** [Size and anchors](https://docs.godotengine.org/en/stable/tutorials/ui/size_and_anchors.html), how Control nodes position themselves.

> **See:** [GUI containers](https://docs.godotengine.org/en/stable/tutorials/ui/gui_containers.html), automatic layout with VBox, HBox, Grid, and Margin containers.

> **See:** [Control node gallery](https://docs.godotengine.org/en/stable/tutorials/ui/control_node_gallery.html), visual catalog of all Control nodes.

## The DialogueLine Resource

Before building the UI, we need to define the data format for dialogue. We created a basic `NPCData` with `dialogue_lines: Array[String]` in Module 9. Now we'll make a proper dialogue line resource.

Create `res://resources/dialogue_line.gd`:

```gdscript
extends Resource
class_name DialogueLine
## A single line of dialogue with speaker information.

@export var speaker_name: String = ""
@export_multiline var text: String = ""
@export var portrait: Texture2D
```

Now update `NPCData` in `res://resources/npc_data.gd` to use it:

```gdscript
extends Resource
class_name NPCData
## Data for a non-player character in the overworld.

@export var id: String = ""
@export var display_name: String = ""
@export var sprite_frames: SpriteFrames
@export var facing_direction: Vector2 = Vector2.DOWN

@export_group("Dialogue")
@export var dialogue: Array[DialogueLine] = []
```

The `dialogue` array replaces the old `dialogue_lines`. Update each NPC `.tres` file to use the new format:

1. Open the `.tres` file (e.g., `shopkeeper.tres`) in the Inspector.
2. The old `dialogue_lines` field will be gone (replaced by `dialogue`). Click the `dialogue` array.
3. Click **Add Element**. An empty slot appears.
4. Click the empty slot and choose **New DialogueLine**.
5. Expand the new DialogueLine and fill in `speaker_name` (e.g., "Merchant Hilda") and `text` (the dialogue line). Leave `portrait` empty for now.
6. Repeat for each line of dialogue.

> **Note:** Creating sub-resources inside arrays can feel clunky at first. Each array element needs to be clicked, then **New DialogueLine** selected, then expanded to fill in fields. It's a little repetitive, but keeps every conversation type-safe in the Inspector.

> **Spiral:** This is the Resource pattern from Module 9 in action. We define a data type (`DialogueLine`), use it in another Resource (`NPCData`), and the editor gives us a clean UI for editing dialogue without touching code.

## Building the Dialogue Box Scene

Create `res://ui/dialogue_box/dialogue_box.tscn`:

### Scene Tree

```
DialogueBox (CanvasLayer, layer = 10)
└── PanelContainer
    └── MarginContainer
        └── VBoxContainer
            ├── SpeakerLabel (Label)
            └── TextLabel (RichTextLabel)
```

```mermaid
graph TD
    DBox["DialogueBox\nCanvasLayer, layer 10"]
    Panel["PanelContainer\nbottom wide"]
    Margin["MarginContainer\npadding"]
    VBox["VBoxContainer"]
    Speaker["SpeakerLabel\nLabel"]
    Text["TextLabel\nRichTextLabel"]

    DBox --> Panel
    Panel --> Margin
    Margin --> VBox
    VBox --> Speaker
    VBox --> Text

    style DBox fill:#8e44ad,color:#fff
    style Panel fill:#2c3e50,color:#fff
    style Text fill:#27ae60,color:#fff
```

### Node Configuration

**DialogueBox (CanvasLayer)**
- Layer: `10` (draws above the game world but below the SceneManager's transition overlay at layer 100)

**PanelContainer**
- Click **Layout → Anchors Preset** in the 2D viewport toolbar (or Inspector under **Layout → Anchors Preset**) and choose **Bottom Wide**.
- "Bottom Wide" sets `left = 0.0`, `right = 1.0`, `top = 1.0`, and `bottom = 1.0`, pinning the panel along the bottom edge with a negative `offset_top` so it has height. We want the box to occupy the bottom 25% of the screen cleanly, so in the Inspector open **Layout → Transform → Anchor Points** and change **Top** from `1.0` to `0.75`.
- Next, open **Layout → Transform → Anchor Offsets** right below it and set all four offsets (**Left**, **Top**, **Right**, **Bottom**) to `0`. Without zeroing `Top` offset, that leftover negative offset from "Bottom Wide" makes the panel taller than 25%.
- Final anchors: `left = 0`, `right = 1`, `top = 0.75`, `bottom = 1` (all offsets `0`).

**MarginContainer**
- Under Theme Overrides → Constants, set margins: left=16, right=16, top=12, bottom=12

**SpeakerLabel (Label)**
- Text: "" (empty, filled at runtime)
- Horizontal Alignment: Left
- Add a bold font or increase font size to distinguish the speaker name

**TextLabel (RichTextLabel)**
- BBCode Enabled: `true`
- Fit Content: `true`
- Scroll Active: `false`
- Text: "" (empty, filled at runtime)

The result is a dark panel at the bottom of the screen with a speaker name on top and dialogue text below, the classic JRPG textbox.

Experiment with Godot's anchor presets, `anchor_top`, and `offset_top` in the sandbox below, and toggle between `640×360` and `1280×720` to see why normalized anchors scale cleanly while leftover pixel offsets distort the box.

<div class="interactive-widget" data-widget="control-anchors"></div>

## The Typewriter Effect

The typewriter effect reveals text character by character, as if being typed. This is a staple of JRPG dialogue and gives the player time to read along.

We achieve this by tweening `visible_ratio` on the RichTextLabel:

```gdscript
# visible_ratio goes from 0.0 (no text visible) to 1.0 (all text visible)
var tween := create_tween()
tween.tween_property(text_label, "visible_ratio", 1.0, duration)
```

Why `visible_ratio` and not `visible_characters`?

- **`visible_characters`** is an `int`, the number of characters shown. Tweening it produces discrete jumps (0 chars, 1 char, 2 chars). For short lines, this looks choppy.
- **`visible_ratio`** is a `float` from 0.0 to 1.0. Tweening it produces smooth character-by-character reveal at a consistent rate regardless of line length.

> **See:** [RichTextLabel](https://docs.godotengine.org/en/stable/classes/class_richtextlabel.html), the `visible_ratio` and `visible_characters` properties.

> **See:** [BBCode in RichTextLabel](https://docs.godotengine.org/en/stable/tutorials/ui/bbcode_in_richtextlabel.html), formatting text with colors, bold, italics, and more.

## The Dialogue Box Script

Create `res://ui/dialogue_box/dialogue_box.gd`:

```mermaid
stateDiagram-v2
    [*] --> Hidden

    Hidden --> Typing : start_dialogue(lines)
    Typing --> FullyShown : tween finishes
    Typing --> FullyShown : press interact to skip
    FullyShown --> Typing : press interact for next line
    FullyShown --> ShowChoices : current line has choices
    ShowChoices --> Typing : choice has more lines
    ShowChoices --> Hidden : choice ends dialogue
    FullyShown --> Hidden : last line acknowledged
```

```gdscript
extends CanvasLayer
## Displays dialogue with a typewriter effect.

signal dialogue_started
signal dialogue_finished
signal line_advanced

@export var characters_per_second: float = 30.0

var _lines: Array[DialogueLine] = []
var _current_line_index: int = 0
var _is_typing: bool = false
var _current_tween: Tween = null

@onready var _panel: PanelContainer = $PanelContainer
@onready var _speaker_label: Label = $PanelContainer/MarginContainer/VBoxContainer/SpeakerLabel
@onready var _text_label: RichTextLabel = $PanelContainer/MarginContainer/VBoxContainer/TextLabel


func _ready() -> void:
    _panel.visible = false


func _unhandled_input(event: InputEvent) -> void:
    if not _panel.visible:
        return

    if event.is_action_pressed("interact") or event.is_action_pressed("ui_accept"):
        get_viewport().set_input_as_handled()

        if _is_typing:
            # Skip the typewriter effect: show all text immediately
            _skip_typing()
        else:
            # Advance to the next line
            _advance()


func start_dialogue(lines: Array[DialogueLine]) -> void:
    if lines.is_empty():
        return

    _lines = lines
    _current_line_index = 0
    _panel.visible = true
    dialogue_started.emit()
    _show_current_line()


func _show_current_line() -> void:
    var line: DialogueLine = _lines[_current_line_index]

    _speaker_label.text = line.speaker_name
    _speaker_label.visible = line.speaker_name != ""
    _text_label.text = line.text
    _text_label.visible_ratio = 0.0

    _start_typing()


func _start_typing() -> void:
    _is_typing = true

    # Calculate duration based on text length and speed.
    # Clamp to a small floor so empty or one-character lines still take a
    # moment to appear instead of flashing in instantly.
    var char_count: int = _text_label.get_total_character_count()
    var duration: float = max(char_count / characters_per_second, 0.05)

    # Kill any existing tween before creating a new one
    if _current_tween and _current_tween.is_valid():
        _current_tween.kill()

    _current_tween = create_tween()
    _current_tween.tween_property(_text_label, "visible_ratio", 1.0, duration)
    _current_tween.finished.connect(_on_typing_finished)


func _skip_typing() -> void:
    if _current_tween and _current_tween.is_valid():
        _current_tween.kill()
    _text_label.visible_ratio = 1.0
    _is_typing = false


func _on_typing_finished() -> void:
    _is_typing = false


func _advance() -> void:
    _current_line_index += 1
    line_advanced.emit()

    if _current_line_index >= _lines.size():
        _close()
    else:
        _show_current_line()


func _close() -> void:
    _panel.visible = false
    _lines.clear()
    _current_line_index = 0
    dialogue_finished.emit()
```

### Key Design Points

**Two-press interaction:**
- First press while text is typing: **skip** to show all text immediately.
- Press when text is fully shown: **advance** to the next line or close.

This is the standard JRPG dialogue control. Players who read fast can skip ahead, while slow readers have time.

**Tween lifecycle management:**
```gdscript
if _current_tween and _current_tween.is_valid():
    _current_tween.kill()
```

Before creating a new tween, we kill any existing one so rapid button presses can't leave two tweens fighting over `visible_ratio`. Calling `create_tween()` on a Node automatically binds the `Tween` to that node (`bind_node(self)`), so Godot cleans it up if the dialogue box is freed.

> **Warning:** A `Tween` stored in a variable behaves like a `RefCounted` object that only stays tied to the creating node while bound. Don't pass a node's `Tween` across unrelated objects with different lifetimes, and always check `is_valid()` before calling `kill()`.

> **See:** [Tween](https://docs.godotengine.org/en/stable/classes/class_tween.html), the Tween API, including `kill()`, `is_valid()`, and chaining methods.

## Connecting Dialogue to NPCs

Now we'll wire `DialogueBox` into Willowbrook. Because Crystal Saga only has three playable area scenes (`Willowbrook`, `Whisperwood`, and `CrystalCavern`) and dialogue state shouldn't bleed across scene loads, instancing `dialogue_box.tscn` directly inside each area scene keeps dependencies explicit and local (later in Module 25, global menus like `PauseMenu` use an autoload when they truly need to cross scene boundaries).

Instance `dialogue_box.tscn` as a **direct child of the `Willowbrook` root node**, **below `YSortGroup`** in the Scene dock. Two details matter here:
1. `willowbrook.gd` looks it up as `$DialogueBox`, so the node name and direct-child placement must match exactly.
2. Placing `DialogueBox` *below* `YSortGroup` ensures `DialogueBox._unhandled_input()` runs *before* `NPC._unhandled_input()` in Godot's reverse-tree propagation order, so pressing `interact` to advance or close dialogue never re-triggers the NPC underneath.

> **Spiral:** That reverse depth-first `_unhandled_input()` order is the exact Module 10 pipeline rule in action: scene tree ordering is part of your input priority.

<figure>
  <img src="diagrams/m11-input-pipeline.svg" alt="Five-stage Godot 4.6 InputEvent waterfall (_input, _gui_input, _shortcut_input, _unhandled_key_input, _unhandled_input) showing set_input_as_handled() short-circuiting and reverse depth-first tree order where DialogueBox consumes interact before NPC" width="800" height="960" loading="lazy">
  <figcaption>Godot's five-stage input pipeline and reverse depth-first <code>_unhandled_input()</code> order: placing <code>DialogueBox</code> below <code>YSortGroup</code> lets the dialogue box consume <code>interact</code> before any NPC underneath sees it.</figcaption>
</figure>

Step through the input pipeline below with different keys, dialogue states, and `mouse_filter` settings to watch where events get consumed or pass through to the world.

<div class="interactive-widget" data-widget="input-pipeline"></div>

Replace the contents of `willowbrook.gd` (the Module 10 `print()` prototype is now replaced):

```gdscript
extends Node2D
## The town of Willowbrook, Crystal Saga's starting village.

@onready var _dialogue_box: CanvasLayer = $DialogueBox


func _ready() -> void:
    _dialogue_box.dialogue_finished.connect(_on_dialogue_finished)

    for npc in get_tree().get_nodes_in_group("npcs"):
        npc.interacted.connect(_on_npc_interacted)


func _on_npc_interacted(npc: NPC) -> void:
    if not npc.npc_data or npc.npc_data.dialogue.is_empty():
        return

    var player := get_tree().get_first_node_in_group("player")
    if player and player.has_method("start_interaction"):
        player.start_interaction()

    _dialogue_box.start_dialogue(npc.npc_data.dialogue)


func _on_dialogue_finished() -> void:
    var player := get_tree().get_first_node_in_group("player")
    if player and player.has_method("end_interaction"):
        player.end_interaction()
```

Notice the early return at the top of `_on_npc_interacted()`: if an NPC somehow has missing `npc_data` or an empty `dialogue` array, we bail out **before** calling `player.start_interaction()`. Otherwise `start_dialogue()` wouldn't run, `dialogue_finished` would never emit, and the player would stay frozen in `INTERACT`.

The flow:
1. Player presses interact near an NPC
2. NPC emits `interacted`
3. `willowbrook.gd` receives the signal
4. Player enters INTERACT state (frozen)
5. Dialogue box starts displaying lines
6. Player presses interact to advance through lines
7. When all lines are shown, `dialogue_finished` emits
8. Player returns to IDLE state

## Choice Dialogue (Branching)

Player choice is what separates a cutscene from a conversation. In Dragon Quest V, the game asks whether you want to marry Bianca or Nera, a choice that changes your party composition, your children's hair color, and NPC dialogue for the rest of the game. Even simple yes/no prompts like "Stay at the inn for 10 gold?" give the player agency.

Some dialogue needs player choices: "Yes/No" questions, multiple response options. We'll extend the system to support this.

First, **replace the entire contents of `res://resources/dialogue_line.gd`** with this updated version that adds a `choices` field:

```gdscript
extends Resource
class_name DialogueLine
## A single line of dialogue with speaker information and optional choices.

@export var speaker_name: String = ""
@export_multiline var text: String = ""
@export var portrait: Texture2D
@export var choices: Array[String] = []  # Empty = no choice, just advance
```

When `choices` is non-empty, instead of advancing on press, we show choice buttons.

Add a ChoiceContainer node to the dialogue box scene:

1. Open `dialogue_box.tscn`.
2. Select the **VBoxContainer** (the one containing SpeakerLabel and TextLabel).
3. Add a **VBoxContainer** child to it. Rename it to `ChoiceContainer`.
4. This is where choice buttons will appear dynamically.

Your updated scene tree:

```
DialogueBox (CanvasLayer)
└── PanelContainer
    └── MarginContainer
        └── VBoxContainer
            ├── SpeakerLabel (Label)
            ├── TextLabel (RichTextLabel)
            └── ChoiceContainer (VBoxContainer)
                # Buttons are added dynamically
```

Now let's wire choices into `dialogue_box.gd`. Three pieces change from our base script: `_unhandled_input()` guards choice focus (forwarding custom `interact` keys like `Z` to the focused button without double-advancing), `_show_current_line()` and `_advance()` manage `ChoiceContainer`, and `_on_choice_pressed()` clears and closes the line *before* emitting `choice_made(choice_index)`. Here are the new and updated pieces first, followed by the full merged script:

```gdscript
signal choice_made(choice_index: int)

@onready var _choice_container: VBoxContainer = $PanelContainer/MarginContainer/VBoxContainer/ChoiceContainer


func _unhandled_input(event: InputEvent) -> void:
    if not _panel.visible:
        return

    # When choices are on screen, let the focused Button own ui_accept, and forward
    # custom interact keys (like Z) to that Button without advancing the line.
    if _choice_container.visible:
        if event.is_action_pressed("interact") and not event.is_action_pressed("ui_accept"):
            var focused := get_viewport().gui_get_focus_owner()
            if focused is Button and _choice_container.is_ancestor_of(focused):
                focused.pressed.emit()
            get_viewport().set_input_as_handled()
        elif event.is_action_pressed("ui_accept"):
            get_viewport().set_input_as_handled()
        return

    if event.is_action_pressed("interact") or event.is_action_pressed("ui_accept"):
        get_viewport().set_input_as_handled()

        if _is_typing:
            _skip_typing()
        else:
            _advance()


func _show_current_line() -> void:
    var line: DialogueLine = _lines[_current_line_index]

    _speaker_label.text = line.speaker_name
    _speaker_label.visible = line.speaker_name != ""
    _text_label.text = line.text
    _text_label.visible_ratio = 0.0

    # Clear old choices
    for child in _choice_container.get_children():
        child.queue_free()
    _choice_container.visible = false

    _start_typing()


func _advance() -> void:
    var current_line: DialogueLine = _lines[_current_line_index]

    # If this line has choices, show them instead of advancing
    if not current_line.choices.is_empty() and _choice_container.get_child_count() == 0:
        _show_choices(current_line.choices)
        return

    _current_line_index += 1
    line_advanced.emit()

    if _current_line_index >= _lines.size():
        _close()
    else:
        _show_current_line()


func _show_choices(choices: Array[String]) -> void:
    _choice_container.visible = true

    for i in choices.size():
        var button := Button.new()
        button.text = choices[i]
        # .bind(i) attaches the value of i to the callback. When this button
        # is pressed, _on_choice_pressed receives i as its argument. Without
        # .bind(), we'd have no way to know which button was pressed.
        button.pressed.connect(_on_choice_pressed.bind(i))
        _choice_container.add_child(button)

    # Focus the first button for keyboard/gamepad navigation
    await get_tree().process_frame
    if _panel.visible and _choice_container.get_child_count() > 0:
        _choice_container.get_child(0).grab_focus()


func _on_choice_pressed(index: int) -> void:
    var chosen_index := index
    _choice_container.visible = false

    # Clear choices and advance
    for child in _choice_container.get_children():
        child.queue_free()

    _current_line_index += 1
    if _current_line_index >= _lines.size():
        _close()
    else:
        _show_current_line()

    choice_made.emit(chosen_index)
```

> **Note:** Two subtle input bugs hide in choice menus if you aren't careful. First, Godot's built-in `Button` responds to `ui_accept` (`Enter`/`Space`), not a custom `interact` action bound to `Z`. Forwarding `interact` (when it isn't also `ui_accept`) to `gui_get_focus_owner()` keeps `Z` working as your confirm key, while `set_input_as_handled()` + early `return` stops the press from falling through to `_advance()` or the `NPC` underneath.

### The Complete `dialogue_box.gd`

Put everything together so `res://ui/dialogue_box/dialogue_box.gd` matches this complete script:

```gdscript
extends CanvasLayer
## Displays dialogue with a typewriter effect and optional choices.

signal dialogue_started
signal dialogue_finished
signal line_advanced
signal choice_made(choice_index: int)

@export var characters_per_second: float = 30.0

var _lines: Array[DialogueLine] = []
var _current_line_index: int = 0
var _is_typing: bool = false
var _current_tween: Tween = null

@onready var _panel: PanelContainer = $PanelContainer
@onready var _speaker_label: Label = $PanelContainer/MarginContainer/VBoxContainer/SpeakerLabel
@onready var _text_label: RichTextLabel = $PanelContainer/MarginContainer/VBoxContainer/TextLabel
@onready var _choice_container: VBoxContainer = $PanelContainer/MarginContainer/VBoxContainer/ChoiceContainer


func _ready() -> void:
    _panel.visible = false


func _unhandled_input(event: InputEvent) -> void:
    if not _panel.visible:
        return
    if _choice_container.visible:
        if event.is_action_pressed("interact") and not event.is_action_pressed("ui_accept"):
            var focused := get_viewport().gui_get_focus_owner()
            if focused is Button and _choice_container.is_ancestor_of(focused):
                focused.pressed.emit()
            get_viewport().set_input_as_handled()
        elif event.is_action_pressed("ui_accept"):
            get_viewport().set_input_as_handled()
        return  # Let the Button nodes handle ui_accept during choices

    if event.is_action_pressed("interact") or event.is_action_pressed("ui_accept"):
        get_viewport().set_input_as_handled()

        if _is_typing:
            _skip_typing()
        else:
            _advance()


func start_dialogue(lines: Array[DialogueLine]) -> void:
    if lines.is_empty():
        return

    _lines = lines
    _current_line_index = 0
    _panel.visible = true
    dialogue_started.emit()
    _show_current_line()


func _show_current_line() -> void:
    var line: DialogueLine = _lines[_current_line_index]

    _speaker_label.text = line.speaker_name
    _speaker_label.visible = line.speaker_name != ""
    _text_label.text = line.text
    _text_label.visible_ratio = 0.0

    # Clear old choices
    for child in _choice_container.get_children():
        child.queue_free()
    _choice_container.visible = false

    _start_typing()


func _start_typing() -> void:
    _is_typing = true

    var char_count: int = _text_label.get_total_character_count()
    var duration: float = max(char_count / characters_per_second, 0.05)

    if _current_tween and _current_tween.is_valid():
        _current_tween.kill()

    _current_tween = create_tween()
    _current_tween.tween_property(_text_label, "visible_ratio", 1.0, duration)
    _current_tween.finished.connect(_on_typing_finished)


func _skip_typing() -> void:
    if _current_tween and _current_tween.is_valid():
        _current_tween.kill()
    _text_label.visible_ratio = 1.0
    _is_typing = false


func _on_typing_finished() -> void:
    _is_typing = false


func _advance() -> void:
    var current_line: DialogueLine = _lines[_current_line_index]

    if not current_line.choices.is_empty() and _choice_container.get_child_count() == 0:
        _show_choices(current_line.choices)
        return

    _current_line_index += 1
    line_advanced.emit()

    if _current_line_index >= _lines.size():
        _close()
    else:
        _show_current_line()


func _show_choices(choices: Array[String]) -> void:
    _choice_container.visible = true

    for i in choices.size():
        var button := Button.new()
        button.text = choices[i]
        button.pressed.connect(_on_choice_pressed.bind(i))
        _choice_container.add_child(button)

    await get_tree().process_frame
    if _panel.visible and _choice_container.get_child_count() > 0:
        _choice_container.get_child(0).grab_focus()


func _on_choice_pressed(index: int) -> void:
    var chosen_index := index
    _choice_container.visible = false

    for child in _choice_container.get_children():
        child.queue_free()

    _current_line_index += 1
    if _current_line_index >= _lines.size():
        _close()
    else:
        _show_current_line()

    choice_made.emit(chosen_index)


func _close() -> void:
    _panel.visible = false
    _lines.clear()
    _current_line_index = 0
    dialogue_finished.emit()
```

> **Note:** `_on_choice_pressed()` finishes the current dialogue state before emitting `choice_made`. That order lets callers such as inns and shops await the choice and immediately start follow-up dialogue without racing the old choice UI as it clears itself.

> **Note:** `grab_focus()` on the first button enables keyboard/gamepad navigation. Players can use up/down arrows to select and Enter/interact to confirm, no mouse needed. This is critical for JRPGs.

> **See:** [GUI navigation](https://docs.godotengine.org/en/stable/tutorials/ui/gui_navigation.html), how focus works for keyboard/gamepad UI navigation.

## Styling the Dialogue Box

The default PanelContainer looks plain. You can style it with a theme:

1. Select the PanelContainer.
2. In the Inspector, find **Theme Overrides → Styles → Panel**.
3. Create a **New StyleBoxFlat**.
4. Set:
   - **BG Color:** A dark blue or dark gray (e.g., `Color(0.1, 0.1, 0.2, 0.9)`)
   - **Border Width:** 2px on all sides
   - **Border Color:** White or light blue
   - **Corner Radius:** 4px for slightly rounded corners

This gives you the classic JRPG text box look. You can refine it later with custom fonts and themes.

## Freezing the Player During Dialogue

This is already handled by our state machine (Module 6). When `start_interaction()` is called, the player enters `INTERACT` state and stops processing movement. When `end_interaction()` is called, the player returns to `IDLE`.

Notice why tree placement matters here too: because `DialogueBox` sits below `YSortGroup` in `Willowbrook`, its `_unhandled_input()` runs before any `NPC`'s `_unhandled_input()` in Godot's reverse-tree order. Calling `set_input_as_handled()` on the final line ensures that closing the textbox never leaks that same button press into the `NPC` underneath to immediately restart the conversation.

## Engineering Contract

`DialogueBox` owns no global state; its caller passes an `Array[DialogueLine]` into `start_dialogue(lines)` and listens for `dialogue_finished` (and optionally `choice_made(choice_index)`). Input only advances text while the panel is visible and choices are hidden, empty `lines` arrays exit cleanly without indexing errors, and `_on_choice_pressed()` always advances or closes the box before emitting `choice_made`.

## Engine Gotcha

If you place `DialogueBox` *above* `YSortGroup` in the Scene dock, or omit the choice guard in `_unhandled_input()`, Godot's reverse-tree input order lets the `NPC` or `_advance()` swallow your confirm press—causing conversations to restart the instant they close or skip straight past branching choices.

## What We've Learned

- **Control nodes** (`PanelContainer`, `MarginContainer`, `VBoxContainer`, `Label`, `RichTextLabel`) lay out UI responsively via normalized **anchors**, pixel **offsets**, container **Size Flags**, and `mouse_filter`.
- **CanvasLayer** (`layer = 10`) pins UI to screen-space viewport coordinates, isolated from `Camera2D` transforms.
- The **typewriter effect** tweens `RichTextLabel.visible_ratio` (`0.0` → `1.0`) while ignoring BBCode markup tags via `get_total_character_count()`.
- **Two-press interaction:** first press skips typing, second press advances to the next line.
- **Choice dialogue** dynamically spawns `Button` nodes, forwards custom `interact` keys (`Z`) cleanly, and uses `grab_focus()` for keyboard/gamepad navigation.
- **Tween lifecycle:** `create_tween()` binds to the creating node; always `kill()` any valid `_current_tween` before starting the next line.

## What You Should See

When you press F6 (running Willowbrook):
- Walk up to an NPC and press interact
- A dialogue box appears at the bottom of the screen
- The speaker's name is shown above the text
- Text appears character by character (typewriter effect)
- Press interact to skip the typing (text appears instantly)
- Press interact again to advance to the next line
- After the last line, the dialogue box disappears
- The player can move again

To test the choice system, edit one of your NPC `.tres` files (e.g., the innkeeper) and add `["Yes", "No"]` to the `choices` array on the last `DialogueLine`. When that line appears, two buttons should show up instead of auto-advancing. Selecting a choice dismisses the buttons and continues.

## Next Module

We have NPCs who talk. In **Module 12: The Inventory System**, we'll build an inventory the player can open with a menu key, display items in a grid, and use consumable items like potions. This is the first game system that requires both data (Resources from Module 9) and UI (patterns from this module) working together.
