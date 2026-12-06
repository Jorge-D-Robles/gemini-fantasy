# Module 15: Player Actions: Attack, Defend, Magic, Items

## What We Have So Far

A battle system with a node-based state machine, turn order, and automatic combat. But the player can't make choices. Everything happens automatically.

## What We're Building This Module

The battle menu (Attack/Magic/Defend/Item), target selection, the damage formula, battle animations, and floating damage numbers. By the end, battles will be fully interactive.

## The Battle Menu UI

In Persona 5 and classic Final Fantasy games, the command menu pops into view the instant a character's turn begins, already focused on **Attack** so the player can either tap confirm immediately or tap down to Defend or Item without touching a mouse. Unlike web UIs where clicking focuses an element on demand, a Godot game UI with no focused `Control` simply ignores arrow keys and D-pad input until something calls `grab_focus()`. Designing for keyboard and gamepad focus from the first line makes combat feel crisp.

Create `res://ui/battle/battle_menu.tscn`:

```
BattleMenu (PanelContainer)
└── MarginContainer
    └── ActionList (VBoxContainer)
        ├── AttackButton (Button: "Attack")
        ├── MagicButton (Button: "Magic")
        ├── DefendButton (Button: "Defend")
        └── ItemButton (Button: "Item")
```

Position `BattleMenu` in the lower-left corner so it sits inside the open bottom band (`y = 250` to `360`) without covering your enemy sprites: select `BattleMenu`, click **Layout → Anchors Preset → Bottom Left**, and set a `16px` margin from the bottom-left edge (e.g., `Offset Left = 16`, `Offset Bottom = -16`). Set `MarginContainer` padding (`theme_override_constants` or Inspector **Theme Overrides → Constants**) to `8` on all sides so buttons don't touch the panel border.

Script `res://ui/battle/battle_menu.gd`:

```gdscript
extends PanelContainer
## The main battle action menu.

signal action_chosen(action: String)

@onready var _attack_btn: Button = $MarginContainer/ActionList/AttackButton
@onready var _magic_btn: Button = $MarginContainer/ActionList/MagicButton
@onready var _defend_btn: Button = $MarginContainer/ActionList/DefendButton
@onready var _item_btn: Button = $MarginContainer/ActionList/ItemButton


func _ready() -> void:
    _attack_btn.pressed.connect(func() -> void: action_chosen.emit("attack"))
    _magic_btn.disabled = true
    _magic_btn.focus_mode = Control.FOCUS_NONE
    _magic_btn.tooltip_text = "Magic is a future extension."
    _defend_btn.pressed.connect(func() -> void: action_chosen.emit("defend"))
    _item_btn.pressed.connect(func() -> void: action_chosen.emit("item"))


func show_menu() -> void:
    visible = true
    _attack_btn.grab_focus()


func hide_menu() -> void:
    visible = false
```

Attach this script to the `BattleMenu` root node of `battle_menu.tscn`.

Notice how Godot handles keyboard navigation here:

- **`grab_focus()` on show:** Calling `_attack_btn.grab_focus()` inside `show_menu()` activates the focus graph every time a player turn begins. Inside a `VBoxContainer`, Godot automatically infers top/bottom focus neighbors between sibling `Button` nodes.
- **Skipping disabled controls:** By default in Godot 4, a disabled `Button` can still receive keyboard focus. Setting `_magic_btn.focus_mode = Control.FOCUS_NONE` ensures pressing Up/Down jumps cleanly between Attack and Defend instead of stalling on a disabled option.

> **Spiral:** This builds directly on the focus navigation and `CanvasLayer` UI overlay patterns you used in Module 11's choice buttons and Module 12's inventory grid.

> **See:** [GUI navigation](https://docs.godotengine.org/en/stable/tutorials/ui/gui_navigation.html): focus navigation between buttons with keyboard/gamepad.

## The Command Pattern

In Final Fantasy X, the game shows you a preview of the turn order before you commit to an action. Choosing Haste on yourself moves your icon up in the queue; choosing a slow spell pushes it back. This preview is only possible because actions are data objects that can be inspected before execution. If "Attack" were just a function call, there would be nothing to preview. By representing actions as data, we separate the decision from the execution.

Each battle action follows the same interface: an attacker does something to a target. We structure this as a dictionary command:

```gdscript
var command: Dictionary = {
    action = "attack",     # What to do
    battler = battler,     # Who does it
    target = target,       # Who receives it
    item = null,           # Optional: which item (for item use)
}
```

This pattern keeps the action execution generic. The `ActionExecute` state doesn't need to know the details of every possible action; it just reads the command dictionary.

For this tutorial, dictionaries are a low-friction teaching step. They do come with a tradeoff: a typo in `"target"` or `"action"` becomes a runtime bug. In a larger game, graduate this into a typed command object:

```gdscript
class_name BattleCommand
extends RefCounted

var action: StringName
var battler: BattlerData
var target: BattlerData
var item: ItemData
```

That typed object keeps the same command pattern while making the public fields explicit.

```mermaid
graph TD
    Turn["PlayerChoice state starts"]
    Menu["BattleMenu.show_menu()"]
    Action["Player chooses action"]
    NeedsTarget{"Needs a target?"}
    Targets["TargetSelect.show_targets()"]
    Command["Build command dictionary\n{action, battler, target, item}"]
    Execute["Transition to ActionExecute"]
    Animate["Resolve action and animate"]

    Turn --> Menu
    Menu --> Action
    Action --> NeedsTarget
    NeedsTarget -->|yes| Targets
    NeedsTarget -->|no| Command
    Targets --> Command
    Command --> Execute
    Execute --> Animate

    style Menu fill:#3498db,color:#fff
    style Command fill:#f39c12,color:#fff
    style Execute fill:#e74c3c,color:#fff
```

## Target Selection

Target selection is where strategy enters combat. In Earthbound, choosing to focus fire on the Territorial Oak instead of spreading damage across all enemies is often the difference between a clean fight and a party wipe. Without target selection, combat would be "press Attack and watch numbers happen." With it, every attack is a decision.

When the player chooses Attack, they need to pick which enemy to target. Create a target selection sub-system:

```gdscript
extends PanelContainer
## Shows a list of targets for the player to select.

signal target_selected(target: BattlerData)
signal cancelled

@onready var _target_list: VBoxContainer = $MarginContainer/TargetList


func show_targets(targets: Array[BattlerData]) -> void:
    visible = true

    for child in _target_list.get_children():
        _target_list.remove_child(child)
        child.queue_free()

    for target in targets:
        var button := Button.new()
        button.text = target.character_data.display_name + " (HP: " + str(target.current_hp) + ")"
        button.pressed.connect(func() -> void: target_selected.emit(target))
        _target_list.add_child(button)

    await get_tree().process_frame
    if not visible:
        return
    if _target_list.get_child_count() > 0:
        _target_list.get_child(0).grab_focus()


func hide_targets() -> void:
    visible = false


func _unhandled_input(event: InputEvent) -> void:
    if visible and event.is_action_pressed("ui_cancel"):
        cancelled.emit()
        get_viewport().set_input_as_handled()
```

Save this as `res://ui/battle/target_select.gd`, and create `res://ui/battle/target_select.tscn` with this scene tree:

```
TargetSelect (PanelContainer)
└── MarginContainer
    └── TargetList (VBoxContainer)
```

Position `TargetSelect` beside `BattleMenu` using **Layout → Anchors Preset → Bottom Center** (or **Bottom Right** with a `16px` margin) so it stays in the bottom UI band, and attach `target_select.gd` to the `TargetSelect` root node.

Two subtle Godot details make `show_targets()` reliable:

- **`remove_child()` before `queue_free()`:** Calling only `queue_free()` leaves old buttons inside `_target_list` until the end of the frame, which would make `_target_list.get_child(0)` grab an old dying button. Detaching each child immediately with `remove_child()` keeps the list clean before adding new target buttons, and checking `if not visible: return` after `await get_tree().process_frame` avoids grabbing focus if the player cancelled or exited the state on that frame.
- **Consuming `ui_cancel`:** Calling `get_viewport().set_input_as_handled()` in `_unhandled_input()` prevents Escape/Cancel from bubbling up to any global pause overlay we add later.

> **Spiral:** This is the same `_unhandled_input()` + `set_input_as_handled()` contract from Module 11's `DialogueBox` and the dynamic container rebuild pattern from Module 12's `InventoryScreen`.

## Integrating the Battle Menu into the Battle Scene

Open `battle.tscn` and instance both UI scenes under the `BattleUI` CanvasLayer:

```
BattleUI (CanvasLayer, layer = 10)
├── BattleMenu (instance of battle_menu.tscn)
└── TargetSelect (instance of target_select.tscn)
```

Set both to **visible = false** initially in the Inspector.

## Updating the PlayerChoice State

This is the critical wiring that connects the menu to the state machine. **Replace** the contents of `res://systems/battle/states/player_choice_state.gd` (the Module 14 placeholder that auto-attacked):

```gdscript
extends BattleState
## Waits for the player to choose an action from the battle menu.

var _active_battler: BattlerData
var _battle_menu: PanelContainer
var _target_select: PanelContainer


func enter(context: Dictionary = {}) -> void:
    _active_battler = context.get("battler")

    # Find UI nodes in the battle scene
    _battle_menu = get_tree().current_scene.get_node("BattleUI/BattleMenu")
    _target_select = get_tree().current_scene.get_node("BattleUI/TargetSelect")

    # Connect signals
    _battle_menu.action_chosen.connect(_on_action_chosen)
    _target_select.target_selected.connect(_on_target_selected)
    _target_select.cancelled.connect(_on_target_cancelled)

    _battle_menu.show_menu()


func exit() -> void:
    _battle_menu.hide_menu()
    _target_select.hide_targets()

    # Disconnect to avoid duplicate connections on re-entry
    if _battle_menu.action_chosen.is_connected(_on_action_chosen):
        _battle_menu.action_chosen.disconnect(_on_action_chosen)
    if _target_select.target_selected.is_connected(_on_target_selected):
        _target_select.target_selected.disconnect(_on_target_selected)
    if _target_select.cancelled.is_connected(_on_target_cancelled):
        _target_select.cancelled.disconnect(_on_target_cancelled)


func _on_action_chosen(action: String) -> void:
    match action:
        "attack":
            _battle_menu.hide_menu()
            _target_select.show_targets(battle_manager.get_alive_enemies())
        "defend":
            battle_manager.transition_to_state("ActionExecute", {
                battler = _active_battler,
                action = "defend",
            })
        "item":
            # Item use in battle (simplified for now)
            var consumables := InventoryManager.get_consumables()
            if consumables.is_empty():
                print("No items!")
                _battle_menu.show_menu()
            else:
                # Use first consumable on self (simplified)
                var item: ItemData = consumables[0].item
                battle_manager.transition_to_state("ActionExecute", {
                    battler = _active_battler,
                    action = "item",
                    target = _active_battler,
                    item = item,
                })


func _on_target_selected(target: BattlerData) -> void:
    _target_select.hide_targets()
    battle_manager.transition_to_state("ActionExecute", {
        battler = _active_battler,
        action = "attack",
        target = target,
    })


func _on_target_cancelled() -> void:
    _target_select.hide_targets()
    _battle_menu.show_menu()
```

This wires the complete flow: menu appears → player picks action → target selection if needed → command passed to ActionExecute.

> **Note:** Magic is visible in the menu but disabled. We keep the button because most JRPG battle menus reserve space for spells, but `AbilityData` is a future extension, not part of this core tutorial. Item use is simplified for now: it picks the first consumable automatically. In a full game, you'd show an item selection sub-menu.

## The Damage Formula

### Why Stats Exist

Before writing a formula, think about *why* stats exist at all. There are three good reasons to add a stat to your RPG:

1. **The simulation needs it.** If you want to calculate "who hits harder," you need a Strength stat. If you want "who acts first," you need Speed. Stats are numbers that feed your combat math.
2. **It defines characters by difference.** A dragon should feel different from a goblin. If you only have HP and Attack, every enemy is just a bag of hit points. Speed, Defense, and Magic create variety.
3. **It creates player choices.** Stats that the player can influence (through equipment, levels, or buffs) give strategic depth. "Do I boost Attack or Defense?" is only meaningful if both stats feed into the formula.

If a stat doesn't serve at least one of these purposes, it's clutter.

### Our Damage Formula

A damage formula should be simple to understand, produce meaningful numbers, and allow for strategic depth. Add this static method at the bottom of `res://resources/battler_data.gd`:

```gdscript
static func calculate_damage(attacker: BattlerData, target: BattlerData) -> int:
    var raw: int = attacker.current_attack - target.get_effective_defense()
    var variance: int = randi_range(-2, 2)
    return maxi(1, raw + variance)
```

This means:
- **Raw damage** = attacker's attack minus target's effective defense
- **Variance** adds ±2 randomness
- **Minimum damage** is always 1 (you always do at least something), enforced with `maxi()` so the return type stays strictly `int`

The Defend action increases `defense_boost`, making `get_effective_defense()` return a higher value, reducing incoming damage.

```mermaid
graph TD
    Attack["attacker.current_attack"]
    Defense["target.get_effective_defense()\nbase defense + defense_boost"]
    Raw["raw = attack - defense"]
    Variance["add randi_range(-2, 2)"]
    Floor["maxi(1, raw + variance)"]
    Damage["Final damage"]

    Attack --> Raw
    Defense --> Raw
    Raw --> Variance
    Variance --> Floor
    Floor --> Damage

    style Attack fill:#e74c3c,color:#fff
    style Defense fill:#3498db,color:#fff
    style Damage fill:#f39c12,color:#fff
```

> **Note:** Most JRPGs keep their damage formula visible and understandable. Players should be able to reason about "if I equip this sword (+5 attack), I'll do roughly 5 more damage per hit." Complex formulas with hidden multipliers frustrate players.

### Alternative Formulas Used in Real RPGs

Our formula is subtractive: `attack - defense = damage`. This is the simplest family of damage formulas, and it works well for small number ranges. But it has a quirk: if defense is close to attack, damage drops to nearly zero and the `max(1)` floor kicks in constantly. With large stat growth, damage can also spike hard. Here are three other approaches real RPGs use:

**Multiplicative (Final Fantasy style):**
```
base_damage = random(attack, attack * 2)
damage = base_damage - defense
```
The random range between 1x and 2x attack adds drama. A lucky hit does double. Defense still subtracts, but the higher ceiling means defense rarely walls you completely.

**Ratio-based (Pokemon style):**
```
damage = (attack / defense) * base_power * modifier
```
The ratio means doubling your attack always doubles your damage, regardless of the target's defense. This produces stable, predictable scaling. The `modifier` term handles type effectiveness, critical hits, and random variance.

**Armor-as-percentage:**
```
reduction = defense / (defense + constant)
damage = attack * (1.0 - reduction)
```
Defense gives diminishing returns. The first 10 points of defense reduce a lot of damage; the next 10 reduce less. This prevents any character from becoming truly invincible through stacking defense. Many action RPGs use this.

Our subtractive formula is the right choice for Crystal Saga's scope. If you extend the game significantly, revisit the formula when you notice balance problems (damage too low at high levels, or defense becoming meaningless).

Try adjusting Aiden's, Lira's, and the Crystal Cavern enemies' stats below to see how `BattlerData.calculate_damage()`, defending (`DEF × 2`), and speed-sorted turn order behave in real time:

<div class="interactive-widget" data-widget="battle-calculator"></div>

### Accuracy, Evasion, and Critical Hits

Our formula always hits. That's fine for a tutorial game, but commercial JRPGs usually layer accuracy on top of damage. Here's the general pattern:

```
1. Roll hit chance:   base_accuracy + (attacker.speed / max_speed) / 2
2. Roll dodge chance: base_evasion + (target.speed - attacker.speed) * 0.01
3. If miss: show "MISS", deal 0 damage
4. Roll critical:     small flat chance (5-10%)
5. If critical:       damage * 1.5 or damage + bonus roll
6. Otherwise:         normal damage
```

The key design insight: **speed should do double duty**. It determines turn order (Module 14) *and* influences hit/dodge rates. This makes Speed a meaningful stat without adding separate Accuracy and Evasion stats to your character sheet.

We won't implement this in Crystal Saga, but if you find battles feel too deterministic, adding a miss chance (even just 5-10%) adds tension. Players remember the time they dodged a killing blow.

### Isolate Your Formulas

Put all combat math in one file (we put `calculate_damage()` on `BattlerData` as a static function). When you start tuning your game's balance, you'll change these numbers constantly. Having them scattered across battle states, AI scripts, and item effects makes tuning painful. One file, one place to tweak.

## Implementing All Actions

Update the `ActionExecute` state (`res://systems/battle/states/action_execute_state.gd`) to handle each action, calling `BattlerData.calculate_damage()` and guarding against stale targets:

```gdscript
extends BattleState
## Executes the chosen action with animation.

func enter(context: Dictionary = {}) -> void:
    var battler: BattlerData = context.get("battler")
    var action: String = context.get("action", "attack")
    var target: BattlerData = context.get("target")
    var item: ItemData = context.get("item") as ItemData

    match action:
        "attack":
            await _execute_attack(battler, target)
        "defend":
            _execute_defend(battler)
        "item":
            _execute_item(battler, target, item)
        "enemy_turn":
            await _execute_enemy_turn(battler)

    await get_tree().create_timer(0.3).timeout
    if not is_inside_tree():
        return
    battle_manager.transition_to_state("CheckResult")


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
    _spawn_damage_number(target, actual)
    battle_manager.action_executed.emit(attacker, target, actual)


func _execute_defend(battler: BattlerData) -> void:
    battler.defense_boost = battler.current_defense  # Double defense for one turn
    print(battler.character_data.display_name + " defends!")


func _execute_item(_user: BattlerData, target: BattlerData, item: ItemData) -> void:
    if not item:
        return
    var changed := false
    if item.hp_restore > 0:
        var healed := target.heal(item.hp_restore)
        if healed > 0:
            changed = true
            _spawn_damage_number(target, healed, true)
    if item.mp_restore > 0:
        var old_mp := target.current_mp
        target.current_mp = mini(target.current_mp + item.mp_restore, target.character_data.max_mp)
        var restored_mp := target.current_mp - old_mp
        if restored_mp > 0:
            changed = true
            print(target.character_data.display_name + " recovered " + str(restored_mp) + " MP!")
            _spawn_damage_number(target, restored_mp, true)
    if changed:
        InventoryManager.remove_item(item)


func _execute_enemy_turn(battler: BattlerData) -> void:
    var targets := battle_manager.get_alive_party()
    if targets.is_empty():
        return
    var target: BattlerData = targets[randi() % targets.size()]
    await _execute_attack(battler, target)
```

Notice how `ActionExecute` handles four practical details cleanly:

- **Mixed sync and async branches:** `_execute_attack()` and `_execute_enemy_turn()` use `await` because they wait for the slide animation before applying damage, whereas `_execute_defend()` and `_execute_item()` apply immediately and fall through to the short 0.3s pacing pause.
- **Target fallback guard:** If a multi-hit or delayed effect ever passes a `target` that already died, `_execute_attack()` redirects to the first alive opponent instead of swinging at `0` HP.
- **No wasted consumables:** `_execute_item()` only calls `InventoryManager.remove_item(item)` and spawns a healing number when HP or MP actually changed (`healed > 0` or `restored_mp > 0`), so using a Potion at full HP never pops a misleading `"0"` label.

## Battle Animations with Tweens

Without animation, combat is just numbers changing in a log. The original Final Fantasy proved that even simple sprite slides (a character stepping forward, pausing, then stepping back) transform a math equation into a fight. Floating damage numbers, first popularized by Diablo and now standard in everything from Final Fantasy XIV to Fortnite, give the player instant visual feedback on what just happened.

Add both `_play_attack_animation` and `_find_battler_sprite` to `res://systems/battle/states/action_execute_state.gd` (the same script as the action execution code above):

```gdscript
func _play_attack_animation(attacker: BattlerData) -> void:
    var sprite := _find_battler_sprite(attacker)
    if not sprite:
        return
    var direction := -1.0 if attacker.is_player_controlled else 1.0
    var original_pos: Vector2 = sprite.position

    var tween := create_tween()
    tween.tween_property(sprite, "position:x", original_pos.x + 30.0 * direction, 0.15)
    tween.tween_interval(0.1)
    tween.tween_property(sprite, "position:x", original_pos.x, 0.15)
    await tween.finished


func _find_battler_sprite(battler: BattlerData) -> Node2D:
    for sprite in get_tree().get_nodes_in_group("battler_sprites"):
        if sprite.battler_data == battler:
            return sprite
    return null
```

> **See:** [Tween](https://docs.godotengine.org/en/stable/classes/class_tween.html): `tween_property()`, `tween_interval()`, chaining, and `await finished`.

## Floating Damage Numbers

A small label that rises and fades when damage is dealt. Add this method to `action_execute_state.gd` alongside the animation methods:

```gdscript
func _spawn_damage_number(target: BattlerData, amount: int, is_heal: bool = false) -> void:
    var sprite_node := _find_battler_sprite(target)
    if not sprite_node:
        return

    var label := Label.new()
    label.text = str(amount)
    label.add_theme_color_override("font_color", Color.GREEN if is_heal else Color.WHITE)
    label.z_index = 100
    # Add the label as a child of the sprite (Node2D), not the scene root.
    # This ensures the label uses Node2D coordinates, matching the sprite's position.
    sprite_node.add_child(label)
    label.position = Vector2(0, -20)

    var tween := label.create_tween()
    tween.set_parallel(true)
    tween.tween_property(label, "position:y", -50.0, 0.8)
    tween.tween_property(label, "modulate:a", 0.0, 0.8)
    tween.chain().tween_callback(label.queue_free)
```

This creates a label that floats upward and fades out over 0.8 seconds, then removes itself.

> **Note:** Think of `node.create_tween()` as `get_tree().create_tween().bind_node(node)`: the Tween's lifetime is bound to `node` and automatically stops if that node leaves the tree. In `_play_attack_animation()` we `await tween.finished` to synchronize gameplay choreography, whereas in `_spawn_damage_number()` we call `label.create_tween()` without `await` so the floating label animates and frees itself in parallel while the turn moves on. `set_parallel(true)` runs position and alpha together, and `chain()` returns to sequential mode for `label.queue_free`.

## The Defend Action as a Temporary Buff

Defend doubles the battler's defense for one turn:

```gdscript
func _execute_defend(battler: BattlerData) -> void:
    battler.defense_boost = battler.current_defense
```

The boost is reset at the start of the battler's next turn (in the turn processing logic):

```gdscript
battler.defense_boost = 0  # Reset before the battler acts
```

This is the simplest form of a temporary status effect. In Module 26 (Next Steps), we'll discuss generalizing this into a full status effects system with poison, sleep, buffs, and debuffs.

## Complete action_execute_state.gd

For reference, here is the complete `res://systems/battle/states/action_execute_state.gd` with all methods from this module merged into one file:

```gdscript
extends BattleState
## Executes the chosen action with animation.

func enter(context: Dictionary = {}) -> void:
    var battler: BattlerData = context.get("battler")
    var action: String = context.get("action", "attack")
    var target: BattlerData = context.get("target")
    var item: ItemData = context.get("item") as ItemData

    match action:
        "attack":
            await _execute_attack(battler, target)
        "defend":
            _execute_defend(battler)
        "item":
            _execute_item(battler, target, item)
        "enemy_turn":
            await _execute_enemy_turn(battler)

    await get_tree().create_timer(0.3).timeout
    if not is_inside_tree():
        return
    battle_manager.transition_to_state("CheckResult")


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
    _spawn_damage_number(target, actual)
    battle_manager.action_executed.emit(attacker, target, actual)


func _execute_defend(battler: BattlerData) -> void:
    battler.defense_boost = battler.current_defense
    print(battler.character_data.display_name + " defends!")


func _execute_item(_user: BattlerData, target: BattlerData, item: ItemData) -> void:
    if not item:
        return
    var changed := false
    if item.hp_restore > 0:
        var healed := target.heal(item.hp_restore)
        if healed > 0:
            changed = true
            _spawn_damage_number(target, healed, true)
    if item.mp_restore > 0:
        var old_mp := target.current_mp
        target.current_mp = mini(target.current_mp + item.mp_restore, target.character_data.max_mp)
        var restored_mp := target.current_mp - old_mp
        if restored_mp > 0:
            changed = true
            print(target.character_data.display_name + " recovered " + str(restored_mp) + " MP!")
            _spawn_damage_number(target, restored_mp, true)
    if changed:
        InventoryManager.remove_item(item)


func _execute_enemy_turn(battler: BattlerData) -> void:
    var targets := battle_manager.get_alive_party()
    if targets.is_empty():
        return
    var target: BattlerData = targets[randi() % targets.size()]
    await _execute_attack(battler, target)


func _play_attack_animation(attacker: BattlerData) -> void:
    var sprite := _find_battler_sprite(attacker)
    if not sprite:
        return
    var direction := -1.0 if attacker.is_player_controlled else 1.0
    var original_pos: Vector2 = sprite.position

    var tween := create_tween()
    tween.tween_property(sprite, "position:x", original_pos.x + 30.0 * direction, 0.15)
    tween.tween_interval(0.1)
    tween.tween_property(sprite, "position:x", original_pos.x, 0.15)
    await tween.finished


func _find_battler_sprite(battler: BattlerData) -> Node2D:
    for sprite in get_tree().get_nodes_in_group("battler_sprites"):
        if sprite.battler_data == battler:
            return sprite
    return null


func _spawn_damage_number(target: BattlerData, amount: int, is_heal: bool = false) -> void:
    var sprite_node := _find_battler_sprite(target)
    if not sprite_node:
        return

    var label := Label.new()
    label.text = str(amount)
    label.add_theme_color_override("font_color", Color.GREEN if is_heal else Color.WHITE)
    label.z_index = 100
    sprite_node.add_child(label)
    label.position = Vector2(0, -20)

    var tween := label.create_tween()
    tween.set_parallel(true)
    tween.tween_property(label, "position:y", -50.0, 0.8)
    tween.tween_property(label, "modulate:a", 0.0, 0.8)
    tween.chain().tween_callback(label.queue_free)
```

## Engineering Contract

Player actions read from `InventoryManager` when using consumables, while all battle choices and execution stay scene-local. `BattleMenu` emits action strings, `TargetSelect` emits chosen `BattlerData` targets, and `ActionExecute` consumes command dictionaries containing `action`, `battler`, `target`, and optional `item` (with `Magic` staying disabled until a future ability system exists). Commands hold direct references to active runtime `BattlerData` objects, so they are executed immediately rather than saved across scenes.

## Engine Gotcha

**Duplicate signal connections on state re-entry:** Signals connected in `enter()` must be disconnected in `exit()`. Otherwise, returning to `PlayerChoice` on the next turn stacks another handler onto `action_chosen`, causing one button press to fire multiple attacks.

## What We've Learned

- The **battle menu** uses VBoxContainer with Buttons and `grab_focus()` for keyboard navigation.
- **Target selection** presents enemy names as buttons; cancelling returns to the menu.
- The **command pattern** represents actions as dictionaries: `{action, battler, target, item}`.
- **Stats exist for three reasons:** the simulation needs them, they differentiate characters, and they create player choices. If a stat doesn't serve at least one purpose, remove it.
- **Damage formula:** `max(1, attack - defense + random_variance)`. Our subtractive formula is simple and transparent. Alternatives include multiplicative (Final Fantasy), ratio-based (Pokemon), and armor-as-percentage formulas, each with different scaling behavior.
- **Isolate your formulas** in one place. Combat math gets tweaked constantly during balancing; scattering it across files makes tuning painful.
- **Battle animations** use Tweens: slide forward → pause → slide back.
- **Floating damage numbers** rise and fade using parallel tweens.
- **Defend** is a temporary defense buff, the simplest status effect pattern.
- `set_parallel(true)` and `chain()` control Tween sequencing.

## What You Should See

When a battle starts:
- A menu appears: Attack / Magic / Defend / Item
- Selecting Attack shows enemy targets
- Choosing a target plays a slide animation and shows a damage number
- Defend doubles defense for one turn
- Healing a wounded ally with an item spends it from your inventory; use one on someone already at full HP/MP and nothing happens, so you keep it
- The enemy takes its turn automatically
- Combat feels responsive and interactive

## Next Module

We have interactive battles, but we're fighting placeholder Slimes with a debug key. In **Module 16: The Crystal Cavern**, we'll build a dungeon with its own tilemap, encounter zones, treasure chests, and a boss room, giving the battle system a proper home.
