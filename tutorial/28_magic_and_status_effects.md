# Module 28: Magic and Status Effects

## What We Have So Far

You shipped the 27-module Crystal Saga vertical slice: an overworld, dungeon, inventory, quests, party recruitment, equipment, JSON saves, crossfading audio, and a title-to-credits loop. Inside `battle.tscn`, combat already runs on `BattlerData`, `EnemyData`, `BattleMenu`, `TargetSelect`, and the seven-node `BattleStateMachine`, while `_magic_btn` in `BattleMenu` still sits disabled with a placeholder tooltip from Module 15.

## What We're Building This Module

We kick off **Part VII: Extended Systems** by replacing that disabled Magic placeholder with a complete spell and status system:

- **Unlocking Magic in `BattleMenu`** (`res://ui/battle/battle_menu.gd`) so players can open a dedicated spell sub-menu.
- **`StatusEffect` Resources** (`res://resources/status_effect.gd`) supporting Poison, Regen, Stun, Attack Buffs, and Defense Buffs with unique-ID duration refresh (no infinite stacking).
- **`AbilityData` Resources** (`res://resources/ability_data.gd`) and five `.tres` spells (`fireball.tres`, `ice_shard.tres`, `venom_strike.tres`, `crystal_guard.tres`, `heal.tres`), plus character spell lists on `CharacterData`.
- **Elemental affinities on `EnemyData`** (`weaknesses`, `resistances`, and a `2.0x` / `0.5x` / `1.0x` multiplier helper) and runtime status helpers on `BattlerData`.
- **`MagicMenu` UI** (`res://ui/battle/magic_menu.gd`) with MP affordability checks, integrated across `PlayerChoice`, `ActionExecute`, `TurnStart` (Stun turn skip), and `CheckResult` (Poison/Regen end-of-turn ticks).

## Unlocking the Magic Button

In Final Fantasy and Dragon Quest, the battle menu reserves four core commands right from the opening fight: Attack, Magic, Defend, and Item. Even when a fighter has zero spells early on, seeing the slot communicates that MP will matter soon. Back in Module 15, we intentionally locked `_magic_btn` with `disabled = true` and `FOCUS_NONE` so Up/Down keyboard navigation skipped past an unimplemented sub-menu.

From a software engineering perspective, `BattleMenu` only emits an action intent string (`"attack"`, `"magic"`, `"defend"`, `"item"`) and lets `PlayerChoice` decide which sub-menu or state comes next. Removing the lock takes three lines.

Open `res://ui/battle/battle_menu.gd` and replace the disabled setup in `_ready()` with a normal `pressed` connection:

```gdscript
extends PanelContainer
## The main battle action menu.

signal action_chosen(action: String)

const SFX_MENU_CURSOR := preload("res://audio/sfx/menu_cursor.wav")

@onready var _attack_btn: Button = $MarginContainer/ActionList/AttackButton
@onready var _magic_btn: Button = $MarginContainer/ActionList/MagicButton
@onready var _defend_btn: Button = $MarginContainer/ActionList/DefendButton
@onready var _item_btn: Button = $MarginContainer/ActionList/ItemButton
@onready var _flee_btn: Button = $MarginContainer/ActionList/FleeButton


func _ready() -> void:
    _attack_btn.pressed.connect(func() -> void: action_chosen.emit("attack"))
    _magic_btn.pressed.connect(func() -> void: action_chosen.emit("magic"))
    _defend_btn.pressed.connect(func() -> void: action_chosen.emit("defend"))
    _item_btn.pressed.connect(func() -> void: action_chosen.emit("item"))
    _flee_btn.pressed.connect(func() -> void: action_chosen.emit("flee"))
    for btn in [_attack_btn, _magic_btn, _defend_btn, _item_btn, _flee_btn]:
        btn.focus_entered.connect(func() -> void: MusicManager.play_sfx(SFX_MENU_CURSOR))


func set_flee_enabled(enabled: bool) -> void:
    _flee_btn.disabled = not enabled
    _flee_btn.focus_mode = Control.FOCUS_ALL if enabled else Control.FOCUS_NONE


func show_menu() -> void:
    visible = true
    _attack_btn.grab_focus()


func hide_menu() -> void:
    visible = false
```

Because `Button.disabled` defaults to `false` and `focus_mode` defaults to `Control.FOCUS_ALL`, `_magic_btn` now participates in the `VBoxContainer`'s automatic Up/Down focus chain between Attack and Defend. Make sure the `MagicButton` node inside `res://ui/battle/battle_menu.tscn` also has **Disabled** unchecked and **Focus → Mode** set to **All** in the Inspector if you overrode them there earlier.

> **Spiral:** Remember from Module 15 how `Control.FOCUS_NONE` prevented keyboard navigation from stalling on a disabled button. Now that Magic has real behavior, restoring default focus brings it straight back into the loop without rewriting `show_menu()`.

## StatusEffect: Data-Driven Buffs, Debuffs, and Ailments

In Chrono Trigger and Final Fantasy VI, status effects turn battles from pure damage races into tactical puzzles. Poison drains an armored boss every round even when physical hits bounce off, Stun buys your healer a breathing window, and casting Protect twice refreshes the shield timer instead of doubling your defense forever.

Think of a `StatusEffect` Resource the same way you treat `ItemData`: the `.tres` asset is an **immutable schema** (an effect template with an `id`, `kind`, `magnitude`, and base `duration`), while active effects on a `BattlerData` act like **keyed cache entries with a TTL (`turns_remaining`)**. Keying active statuses by `id` solves the stacking bug automatically: re-casting the same buff or re-applying Poison updates `turns_remaining` in place instead of appending a second copy.

Create `res://resources/status_effect.gd`:

```gdscript
extends Resource
class_name StatusEffect
## Data definition and runtime template for a temporary combat status effect.

enum Kind { POISON, REGEN, STUN, ATK_BUFF, DEF_BUFF }

@export var id: String = ""
@export var display_name: String = ""
@export var kind: Kind = Kind.POISON
@export var magnitude: int = 5
@export var duration: int = 3

# Runtime counter tracked on duplicated instances inside BattlerData.active_statuses.
var turns_remaining: int = 0
```

Notice two deliberate boundaries in `StatusEffect`:

- **Five focused `Kind` modes:** `POISON` and `REGEN` modify HP at end-of-turn (`magnitude` HP lost or restored), `STUN` skips the battler's turn in `TurnStart`, and `ATK_BUFF` / `DEF_BUFF` add `magnitude` to effective Attack or Defense while active.
- **Separated authoring vs. runtime lifetime:** `@export var duration` holds the configured turn count in the `.tres` asset, whereas `var turns_remaining` is a plain runtime variable populated on a `duplicate()` copy inside `BattlerData`. Never decrement `duration` directly on the shared Resource.

> **Warning:** Just like `CharacterData` in Module 9, `StatusEffect` `.tres` files are cached globally by `ResourceLoader`. If you mutated `turns_remaining` on a shared `StatusEffect` without calling `.duplicate()`, poisoning one Crystal Slime would tick down the timer for every other slime in the dungeon.

### Creating Status Effect Assets

Create a new folder `res://data/statuses/`. Since we last authored `.tres` files back in Module 21, here is a quick reminder of the Inspector workflow: right-click the folder in the FileSystem dock, choose **New Resource**, search for `StatusEffect`, click **Create**, name the file, and fill in its exported fields.

Create five status resources in `res://data/statuses/`:

| File | `id` | `display_name` | `kind` | `magnitude` | `duration` |
|------|------|----------------|--------|-------------|------------|
| `poison.tres` | `"poison"` | `"Poison"` | `POISON` | `6` | `3` |
| `regen.tres` | `"regen"` | `"Regen"` | `REGEN` | `5` | `3` |
| `stun.tres` | `"stun"` | `"Stun"` | `STUN` | `0` | `1` |
| `crystal_guard.tres` | `"crystal_guard"` | `"Crystal Guard"` | `DEF_BUFF` | `6` | `3` |
| `atk_up.tres` | `"atk_up"` | `"Battle Fury"` | `ATK_BUFF` | `5` | `3` |

> **See:** [Resource.duplicate()](https://docs.godotengine.org/en/stable/classes/class_resource.html#class-resource-method-duplicate), which clones a Resource instance at runtime so per-battler timers stay isolated from disk definitions.

## AbilityData and Elemental Affinities

In Pokemon and Persona, elemental weaknesses reward players for reading the battlefield: hitting an ice-aligned creature with Fire deals `2.0x` damage, while hitting it with Ice drops to `0.5x`. Without elemental affinities, every offensive spell collapses into "pick whichever has the highest power number." With affinities, even a cheaper spell becomes optimal against the right enemy.

In software architecture terms, `AbilityData` is a typed configuration record composed with `StatusEffect` via an exported Resource reference (the same nested-Resource composition pattern `DialogueLine` used for choices in Module 11). `EnemyData` stores two typed arrays (`weaknesses` and `resistances`) of `AbilityData.Element`, and exposes a single pure lookup helper so combat math never scatters element tables across scripts.

### Defining AbilityData

Create `res://resources/ability_data.gd`:

```gdscript
extends Resource
class_name AbilityData
## Data definition for a magic spell or combat ability.

enum Element { NONE, FIRE, ICE, LIGHTNING, HEAL }
enum TargetScope { SINGLE_ENEMY, SINGLE_ALLY, SELF }

@export var id: String = ""
@export var display_name: String = ""
@export_multiline var description: String = ""
@export var mp_cost: int = 5
@export var power: int = 15
@export var element: Element = Element.NONE
@export var target_scope: TargetScope = TargetScope.SINGLE_ENEMY

@export_group("Status Effect")
@export var status_to_apply: StatusEffect
@export_range(0.0, 1.0) var status_chance: float = 1.0
```

Look closely at how `TargetScope` and `Element` work together:

- **`Element.HEAL` separates recovery from damage:** `ActionExecute` checks `ability.element == AbilityData.Element.HEAL` to restore HP instead of subtracting it, while `NONE`, `FIRE`, `ICE`, and `LIGHTNING` feed into elemental multiplier lookups.
- **Optional `status_to_apply`:** Offensive spells can deal damage *and* roll `status_chance` (`Ice Shard` with a `35%` chance to Stun), pure status spells can set `power = 0` (`Crystal Guard`), and `Heal` can restore HP while applying `Regen`.

### Extending CharacterData and EnemyData

Characters need a spell list so `MagicMenu` knows what each party member can cast. Open `res://resources/character_data.gd` and add this group below your equipment or growth exports:

```gdscript
# Add to res://resources/character_data.gd
@export_group("Magic")
@export var abilities: Array[AbilityData] = []
```

Next, open `res://resources/enemy_data.gd` and add elemental affinity arrays plus a multiplier helper:

```gdscript
# Add to res://resources/enemy_data.gd
@export_group("Elemental Affinities")
@export var weaknesses: Array[AbilityData.Element] = []
@export var resistances: Array[AbilityData.Element] = []


func get_element_multiplier(element: AbilityData.Element) -> float:
    if element == AbilityData.Element.NONE or element == AbilityData.Element.HEAL:
        return 1.0
    if weaknesses.has(element):
        return 2.0
    if resistances.has(element):
        return 0.5
    return 1.0
```

Checking `NONE` and `HEAL` first ensures non-elemental spells like `Venom Strike` and healing spells never accidentally trigger a `2.0x` or `0.5x` branch even if someone edits an enemy array in the Inspector. Also notice the priority order: `weaknesses.has(element)` is checked before `resistances.has(element)` so accidental overlaps resolve predictably in the player's favor.

### Creating the Five Spell Assets

Create a new folder `res://data/abilities/` and create these five `AbilityData` `.tres` files (right-click folder → **New Resource** → `AbilityData` → **Create**):

| File | `id` | `display_name` | `mp_cost` | `power` | `element` | `target_scope` | `status_to_apply` | `status_chance` |
|------|------|----------------|-----------|---------|-----------|----------------|-------------------|-----------------|
| `fireball.tres` | `"fireball"` | `"Fireball"` | `8` | `22` | `FIRE` | `SINGLE_ENEMY` | `(none)` | `0.0` |
| `ice_shard.tres` | `"ice_shard"` | `"Ice Shard"` | `8` | `18` | `ICE` | `SINGLE_ENEMY` | `stun.tres` | `0.35` |
| `venom_strike.tres` | `"venom_strike"` | `"Venom Strike"` | `6` | `10` | `NONE` | `SINGLE_ENEMY` | `poison.tres` | `1.0` |
| `crystal_guard.tres` | `"crystal_guard"` | `"Crystal Guard"` | `6` | `0` | `NONE` | `SELF` | `crystal_guard.tres` | `1.0` |
| `heal.tres` | `"heal"` | `"Heal"` | `10` | `32` | `HEAL` | `SINGLE_ALLY` | `regen.tres` | `1.0` |

Now assign spells and affinities in the Inspector:

1. **Party spells:** Open `res://data/characters/lira.tres` and add all five abilities to her **Abilities** array (`fireball`, `ice_shard`, `venom_strike`, `crystal_guard`, `heal`). Open `res://data/characters/aiden.tres` and assign `fireball.tres` and `crystal_guard.tres` (or all five while testing solo battles in Willowbrook). Notice Aiden starts with `max_mp = 15`: casting one `Fireball` (`8 MP`) drops him to `7 MP`, immediately disabling `Fireball` (`8 MP`) and `Heal` (`10 MP`) while keeping `Venom Strike` (`6 MP`) and `Crystal Guard` (`6 MP`) affordable.
2. **Enemy affinities:** Open your existing enemy `.tres` files in `res://data/enemies/` and populate **Weaknesses** and **Resistances**:
   - `crystal_slime.tres`: Weaknesses `[FIRE]`, Resistances `[ICE]`
   - `cave_bat.tres`: Weaknesses `[LIGHTNING]`, Resistances `[]`
   - `stone_golem.tres`: Weaknesses `[ICE]`, Resistances `[FIRE]`
   - `crystal_guardian.tres`: Weaknesses `[LIGHTNING]`, Resistances `[ICE]`

> **See:** [GDScript exports](https://docs.godotengine.org/en/stable/tutorials/scripting/gdscript/gdscript_exports.html), covering typed resource arrays (`Array[AbilityData]`) and enum array exports (`Array[AbilityData.Element]`).

## Runtime Status Tracking and Combat Math on BattlerData

Back in Module 21, we sketched the **modifier pattern**: keying temporary stat changes by unique `id` so recasting a buff refreshes its timer instead of multiplying your stats toward infinity. Now we turn that sketch into real combat code on `BattlerData`.

Because `BattlerData` is transient per-battle state (created fresh from `CharacterData` or `EnemyData` in Module 14 and discarded when the fight ends), storing `active_statuses: Array[StatusEffect] = []` right on `BattlerData` keeps temporary buffs, Poison, and Stun from ever leaking into save files or overworld character sheets.

Open `res://resources/battler_data.gd`, **replace** your existing Module 14 `get_effective_defense()` (do not leave two definitions of `get_effective_defense()` in the file), and add `active_statuses`, `get_effective_attack()`, the status lifecycle helpers, and the spell math functions:

```gdscript
# Add below defense_boost in res://resources/battler_data.gd
var active_statuses: Array[StatusEffect] = []


func get_effective_attack() -> int:
    var bonus: int = 0
    for status in active_statuses:
        if status.kind == StatusEffect.Kind.ATK_BUFF:
            bonus += status.magnitude
    return maxi(0, current_attack + bonus)


# Replace the existing Module 14 get_effective_defense() method:
func get_effective_defense() -> int:
    var bonus: int = defense_boost
    for status in active_statuses:
        if status.kind == StatusEffect.Kind.DEF_BUFF:
            bonus += status.magnitude
    return maxi(0, current_defense + bonus)


func apply_status(status: StatusEffect) -> bool:
    ## Applies a status or refreshes turns_remaining if the same id is active.
    ## Returns true if newly applied, false if an existing entry was refreshed.
    if not status or status.id.is_empty():
        return false

    for existing in active_statuses:
        if existing.id == status.id:
            existing.turns_remaining = status.duration
            existing.magnitude = status.magnitude
            return false

    var instance := status.duplicate() as StatusEffect
    instance.turns_remaining = status.duration
    active_statuses.append(instance)
    return true


func is_stunned() -> bool:
    for status in active_statuses:
        if status.kind == StatusEffect.Kind.STUN and status.turns_remaining > 0:
            return true
    return false


func tick_end_of_turn_statuses() -> Array[Dictionary]:
    ## Processes end-of-turn Poison/Regen ticks, decrements durations, and drops expired statuses.
    var events: Array[Dictionary] = []
    var remaining: Array[StatusEffect] = []

    for status in active_statuses:
        var delta: int = 0
        if is_alive():
            match status.kind:
                StatusEffect.Kind.POISON:
                    var old_hp: int = current_hp
                    current_hp = maxi(0, current_hp - status.magnitude)
                    delta = old_hp - current_hp
                StatusEffect.Kind.REGEN:
                    delta = heal(status.magnitude)

        status.turns_remaining -= 1
        var expired: bool = status.turns_remaining <= 0
        events.append({
            effect = status,
            kind = status.kind,
            amount = delta,
            expired = expired,
        })
        if not expired:
            remaining.append(status)

    active_statuses = remaining
    return events
```

Now update `calculate_damage()` and add the magic math helpers right below it in `res://resources/battler_data.gd` so every formula stays centralized in one file:

```gdscript
static func calculate_damage(attacker: BattlerData, target: BattlerData) -> int:
    var raw: int = attacker.get_effective_attack() - target.get_effective_defense()
    var variance: int = randi_range(-2, 2)
    return maxi(1, raw + variance)


static func get_element_multiplier(target: BattlerData, element: AbilityData.Element) -> float:
    if target and target.enemy_data:
        return target.enemy_data.get_element_multiplier(element)
    return 1.0


static func calculate_magic_damage(
    caster: BattlerData,
    target: BattlerData,
    ability: AbilityData,
) -> int:
    var raw: int = caster.get_effective_attack() + ability.power - target.get_effective_defense()
    var base_hit: int = maxi(1, raw + randi_range(-2, 2))
    var multiplier: float = get_element_multiplier(target, ability.element)
    return maxi(1, roundi(float(base_hit) * multiplier))


static func calculate_heal(caster: BattlerData, ability: AbilityData) -> int:
    var bonus: int = floori(caster.get_effective_attack() * 0.5)
    return maxi(1, ability.power + bonus + randi_range(-1, 2))
```

Three important invariants make this implementation resilient:

- **Unique-ID refresh, never infinite stacking:** Calling `apply_status(poison)` twice on an already-poisoned enemy resets `turns_remaining` back to `3` and returns `false` instead of appending a second Poison tick. Meanwhile, casting `crystal_guard` (`id = "crystal_guard"`) alongside `atk_up` (`id = "atk_up"`) keeps both active because their IDs differ.
- **Clamped Poison and Regen ticks:** Poison uses `current_hp = maxi(0, current_hp - status.magnitude)` so HP never drops below `0`, and `Regen` delegates to `heal(status.magnitude)` (which clamps to `character_data.max_hp`) only while `is_alive()` is true, preventing dead combatants from self-reviving.
- **Non-mutating iteration:** `tick_end_of_turn_statuses()` collects surviving entries into a fresh `remaining` array and swaps `active_statuses = remaining` after the loop finishes, avoiding skipped elements from mutating an array mid-iteration.

> **Spiral:** Remember Module 21's modifier sketch (`_modifiers` keyed by `id`) and Module 15's rule to keep combat formulas in `battler_data.gd`? `apply_status()` and `calculate_magic_damage()` turn both architectural promises into production code.

> **See:** [@GlobalScope.maxi()](https://docs.godotengine.org/en/stable/classes/class_@globalscope.html#class-globalscope-method-maxi), strictly typed integer clamping used to enforce the `>= 0` HP floor and `>= 1` minimum damage.

## The MagicMenu UI

In Octopath Traveler and Final Fantasy, opening the Magic menu shows every known spell along with its MP cost, graying out spells you cannot afford rather than hiding them. Hiding unaffordable spells confuses players ("Where did my Heal go?"), whereas disabling them teaches MP budgeting at a glance.

Just like `TargetSelect` from Module 15, `MagicMenu` is a pure view component: it reads `battler.character_data.abilities` and `battler.current_mp`, builds buttons dynamically, emits `ability_selected(ability)` or `cancelled`, and lets `PlayerChoice` orchestrate what happens next.

Create `res://ui/battle/magic_menu.tscn` with this scene tree:

```
MagicMenu (PanelContainer)
└── MarginContainer
    └── SpellList (VBoxContainer)
```

Position `MagicMenu` inside the bottom UI band (e.g., **Layout → Anchors Preset → Bottom Center** with a `16px` bottom offset, and `MarginContainer` padding set to `8` on all sides). Then instance `magic_menu.tscn` under `BattleUI` (`CanvasLayer`, layer `10`) inside `res://scenes/battle/battle.tscn`, right alongside `BattleMenu` and `TargetSelect`, with **Visible = false** initially:

```
BattleUI (CanvasLayer, layer = 10)
├── BattleMenu (instance of battle_menu.tscn)
├── MagicMenu (instance of magic_menu.tscn)
└── TargetSelect (instance of target_select.tscn)
```

Attach `res://ui/battle/magic_menu.gd` to the `MagicMenu` root node:

```gdscript
extends PanelContainer
## Displays a battler's known abilities with MP cost and affordability checks.

signal ability_selected(ability: AbilityData)
signal cancelled

@onready var _spell_list: VBoxContainer = $MarginContainer/SpellList


func show_spells(battler: BattlerData) -> void:
    visible = true

    for child in _spell_list.get_children():
        _spell_list.remove_child(child)
        child.queue_free()

    var abilities: Array[AbilityData] = []
    if battler and battler.character_data:
        abilities = battler.character_data.abilities
    if abilities.is_empty():
        var empty_btn := Button.new()
        empty_btn.text = "(No Spells)"
        empty_btn.disabled = true
        _spell_list.add_child(empty_btn)
    else:
        for ability in abilities:
            var button := Button.new()
            button.text = "%s (%d MP)" % [ability.display_name, ability.mp_cost]
            var can_afford: bool = battler.current_mp >= ability.mp_cost
            button.disabled = not can_afford
            if not can_afford:
                button.tooltip_text = "Requires %d MP" % ability.mp_cost
            button.pressed.connect(func() -> void: ability_selected.emit(ability))
            _spell_list.add_child(button)

    await get_tree().process_frame
    if not visible:
        return

    for child in _spell_list.get_children():
        var btn := child as Button
        if btn and not btn.disabled:
            btn.grab_focus()
            return
    if _spell_list.get_child_count() > 0:
        _spell_list.get_child(0).grab_focus()


func hide_spells() -> void:
    visible = false


func _unhandled_input(event: InputEvent) -> void:
    if visible and event.is_action_pressed("ui_cancel"):
        cancelled.emit()
        get_viewport().set_input_as_handled()
```

Notice why `show_spells()` scans for the first enabled button before falling back to child `0`: if a caster only has `Heal (10 MP)` and sits at `7 MP`, focusing a disabled button avoids throwing focus out of the panel, and pressing `ui_cancel` immediately returns to `BattleMenu`.

> **See:** [BaseButton.disabled](https://docs.godotengine.org/en/stable/classes/class_basebutton.html#class-basebutton-property-disabled), covering how Godot grays out unpayable actions and blocks `pressed` signals while keeping the control visible.

## Wiring Magic and Status Ticks Through the Battle State Machine

Every turn now flows through four coordinated battle states: `PlayerChoice`, `ActionExecute`, `TurnStart`, and `CheckResult`. Before editing the individual scripts, inspect the end-to-end lifecycle below and test the MP checks, elemental multipliers, and status ticks in the interactive simulator right underneath it.

<figure>
  <img src="diagrams/m28-magic-status-lifecycle.svg" alt="Four-stage combat spell and status lifecycle showing PlayerChoice and MagicMenu MP gate, ActionExecute 2.0x/0.5x elemental multiplier and refresh-by-ID apply_status, TurnStart stun skip check, and CheckResult end-of-turn Poison and Regen ticks" width="800" height="1060" loading="lazy">
  <figcaption>End-to-end combat spell and status lifecycle across <code>PlayerChoice</code>, <code>ActionExecute</code>, <code>TurnStart</code>, and <code>CheckResult</code>.</figcaption>
</figure>

<div class="interactive-widget" data-widget="magic-status-lab">
  <p>Interactive magic, elemental multiplier, and status effect simulator requires JavaScript.</p>
</div>

### 1. PlayerChoice: Magic Menu and TargetScope Routing

Open `res://systems/battle/states/player_choice_state.gd` and update it to connect `MagicMenu`, remember `_pending_ability` while picking a target, and route `SINGLE_ENEMY`, `SINGLE_ALLY`, and `SELF` scopes cleanly:

```gdscript
extends BattleState
## Waits for the player to choose an action, spell, and target.

var _active_battler: BattlerData
var _pending_ability: AbilityData
var _battle_menu: PanelContainer
var _magic_menu: PanelContainer
var _target_select: PanelContainer


func enter(context: Dictionary = {}) -> void:
    _active_battler = context.get("battler")
    _pending_ability = null

    _battle_menu = get_tree().current_scene.get_node("BattleUI/BattleMenu")
    _magic_menu = get_tree().current_scene.get_node("BattleUI/MagicMenu")
    _target_select = get_tree().current_scene.get_node("BattleUI/TargetSelect")

    _battle_menu.action_chosen.connect(_on_action_chosen)
    _magic_menu.ability_selected.connect(_on_ability_selected)
    _magic_menu.cancelled.connect(_on_magic_cancelled)
    _target_select.target_selected.connect(_on_target_selected)
    _target_select.cancelled.connect(_on_target_cancelled)

    _battle_menu.set_flee_enabled(battle_manager.can_flee)
    _battle_menu.show_menu()


func exit() -> void:
    _battle_menu.hide_menu()
    _magic_menu.hide_spells()
    _target_select.hide_targets()

    if _battle_menu.action_chosen.is_connected(_on_action_chosen):
        _battle_menu.action_chosen.disconnect(_on_action_chosen)
    if _magic_menu.ability_selected.is_connected(_on_ability_selected):
        _magic_menu.ability_selected.disconnect(_on_ability_selected)
    if _magic_menu.cancelled.is_connected(_on_magic_cancelled):
        _magic_menu.cancelled.disconnect(_on_magic_cancelled)
    if _target_select.target_selected.is_connected(_on_target_selected):
        _target_select.target_selected.disconnect(_on_target_selected)
    if _target_select.cancelled.is_connected(_on_target_cancelled):
        _target_select.cancelled.disconnect(_on_target_cancelled)


func _on_action_chosen(action: String) -> void:
    match action:
        "attack":
            _pending_ability = null
            _battle_menu.hide_menu()
            _target_select.show_targets(battle_manager.get_alive_enemies())
        "magic":
            _battle_menu.hide_menu()
            _magic_menu.show_spells(_active_battler)
        "defend":
            battle_manager.transition_to_state("ActionExecute", {
                battler = _active_battler,
                action = "defend",
            })
        "item":
            var consumables := InventoryManager.get_consumables()
            if consumables.is_empty():
                print("No items!")
                _battle_menu.show_menu()
            else:
                var item: ItemData = consumables[0].item
                battle_manager.transition_to_state("ActionExecute", {
                    battler = _active_battler,
                    action = "item",
                    target = _active_battler,
                    item = item,
                })
        "flee":
            if not battle_manager.can_flee:
                return
            var success := AIController.attempt_flee(
                battle_manager.get_alive_party(),
                battle_manager.get_alive_enemies(),
            )
            if success:
                print("Escaped!")
                battle_manager.sync_party_to_character_data()
                SceneManager.return_from_battle()
            else:
                print("Couldn't escape!")
                battle_manager.transition_to_state("CheckResult")


func _on_ability_selected(ability: AbilityData) -> void:
    _pending_ability = ability
    _magic_menu.hide_spells()
    match ability.target_scope:
        AbilityData.TargetScope.SINGLE_ENEMY:
            _target_select.show_targets(battle_manager.get_alive_enemies())
        AbilityData.TargetScope.SINGLE_ALLY:
            _target_select.show_targets(battle_manager.get_alive_party())
        AbilityData.TargetScope.SELF:
            var self_ability := _pending_ability
            _pending_ability = null
            battle_manager.transition_to_state("ActionExecute", {
                battler = _active_battler,
                action = "magic",
                target = _active_battler,
                ability = self_ability,
            })


func _on_target_selected(target: BattlerData) -> void:
    _target_select.hide_targets()
    if _pending_ability:
        var chosen_ability := _pending_ability
        _pending_ability = null
        battle_manager.transition_to_state("ActionExecute", {
            battler = _active_battler,
            action = "magic",
            target = target,
            ability = chosen_ability,
        })
    else:
        battle_manager.transition_to_state("ActionExecute", {
            battler = _active_battler,
            action = "attack",
            target = target,
        })


func _on_target_cancelled() -> void:
    _target_select.hide_targets()
    if _pending_ability:
        _pending_ability = null
        _magic_menu.show_spells(_active_battler)
    else:
        _battle_menu.show_menu()


func _on_magic_cancelled() -> void:
    _magic_menu.hide_spells()
    _battle_menu.show_menu()
```

Notice how `_on_target_cancelled()` restores the breadcrumb cleanly: cancelling out of target selection for `Fireball` returns to `MagicMenu`, whereas cancelling out of `Attack` returns straight to `BattleMenu`.

### 2. ActionExecute: Executing `action == "magic"`

Open `res://systems/battle/states/action_execute_state.gd`, read `ability` from `context`, add the `"magic"` branch inside `enter()`, and add `_execute_magic()`:

```gdscript
# Update enter() in res://systems/battle/states/action_execute_state.gd
func enter(context: Dictionary = {}) -> void:
    var battler: BattlerData = context.get("battler")
    var action: String = context.get("action", "attack")
    var target: BattlerData = context.get("target")
    var item: ItemData = context.get("item") as ItemData
    var ability: AbilityData = context.get("ability") as AbilityData

    match action:
        "attack":
            await _execute_attack(battler, target)
        "magic":
            await _execute_magic(battler, target, ability)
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


func _execute_magic(caster: BattlerData, target: BattlerData, ability: AbilityData) -> void:
    if not ability or not caster:
        return
    if caster.current_mp < ability.mp_cost:
        return

    caster.current_mp = maxi(0, caster.current_mp - ability.mp_cost)

    if ability.target_scope == AbilityData.TargetScope.SELF:
        target = caster
    elif not target or not target.is_alive():
        var pool: Array[BattlerData] = (
            battle_manager.get_alive_enemies()
            if ability.target_scope == AbilityData.TargetScope.SINGLE_ENEMY
            else battle_manager.get_alive_party()
        )
        if pool.is_empty():
            return
        target = pool[0]

    await _play_attack_animation(caster)
    if not is_inside_tree():
        return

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
        battle_manager.action_executed.emit(caster, target, actual)

    if ability.status_to_apply and target.is_alive() and randf() <= ability.status_chance:
        var applied := target.apply_status(ability.status_to_apply)
        var verb := "is afflicted with" if applied else "has duration refreshed for"
        print("%s %s %s!" % [
            target.character_data.display_name,
            verb,
            ability.status_to_apply.display_name,
        ])
```

Checking `caster.current_mp >= ability.mp_cost` inside `_execute_magic()` acts as a server-side validation guard behind the UI check in `MagicMenu`, and `if not is_inside_tree(): return` after `await _play_attack_animation(caster)` keeps the coroutine safe if the battle exits mid-cast.

### 3. TurnStart: Intercepting Stunned Turns

Open `res://systems/battle/states/turn_start_state.gd` and insert the `is_stunned()` check right after emitting `turn_started`:

```gdscript
extends BattleState
## Builds the turn queue when empty, pops the next alive battler, and skips stunned turns.


func enter(_context: Dictionary = {}) -> void:
    if battle_manager.turn_queue.is_empty():
        battle_manager.build_turn_queue()
    await _process_next_turn()


func _process_next_turn() -> void:
    var battler := battle_manager.get_next_battler()

    if battler == null:
        battle_manager.build_turn_queue()
        battler = battle_manager.get_next_battler()
        if battler == null:
            return

    battle_manager.current_battler = battler

    # Reset one-turn Defend boost before checking statuses or acting
    battler.defense_boost = 0

    battle_manager.turn_started.emit(battler)

    if battler.is_stunned():
        print("%s is stunned and cannot move!" % battler.character_data.display_name)
        await get_tree().create_timer(0.5).timeout
        if not is_inside_tree():
            return
        battle_manager.transition_to_state("CheckResult")
        return

    if battler.is_player_controlled:
        battle_manager.transition_to_state("PlayerChoice", {battler = battler})
    else:
        battle_manager.transition_to_state("ActionExecute", {
            battler = battler,
            action = "enemy_turn",
        })
```

Why transition from a stunned `TurnStart` to `CheckResult` instead of looping straight back to `TurnStart`? Because `CheckResult` owns end-of-turn status ticking for `battle_manager.current_battler`. Routing a skipped turn through `CheckResult` guarantees that `STUN` (`duration = 1`) decrements to `0` and clears after skipping one turn, while any Poison or Regen on the stunned battler still ticks fairly!

### 4. CheckResult: End-of-Turn Poison and Regen Ticks

Open `res://systems/battle/states/check_result_state.gd` and run `tick_end_of_turn_statuses()` on `battle_manager.current_battler` *before* checking victory or defeat:

```gdscript
extends BattleState
## Ticks end-of-turn status effects, then checks whether the battle has ended.


func enter(_context: Dictionary = {}) -> void:
    var actor: BattlerData = battle_manager.current_battler
    if actor and actor.is_alive():
        var events: Array[Dictionary] = actor.tick_end_of_turn_statuses()
        for ev in events:
            var effect: StatusEffect = ev.effect
            var amount: int = ev.amount
            if ev.kind == StatusEffect.Kind.POISON and amount > 0:
                print("%s takes %d Poison damage!" % [actor.character_data.display_name, amount])
            elif ev.kind == StatusEffect.Kind.REGEN and amount > 0:
                print("%s recovers %d HP from Regen!" % [actor.character_data.display_name, amount])
            if ev.expired:
                print("%s's %s wore off." % [actor.character_data.display_name, effect.display_name])

    if not battle_manager.is_enemy_alive():
        battle_manager.transition_to_state("Victory")
    elif not battle_manager.is_party_alive():
        battle_manager.transition_to_state("Defeat")
    else:
        battle_manager.transition_to_state("TurnStart")
```

Notice the ordering: Poison runs first (`current_hp` clamped to `>= 0`), and immediately afterward `is_enemy_alive()` and `is_party_alive()` inspect the updated HP totals. If Poison finishes off the last enemy on its own turn, `Victory` triggers on that exact tick without granting an extra phantom round.

> **Note:** Want floating numbers on Poison/Regen ticks too? Move `_spawn_damage_number()` onto a shared helper (or onto `BattlerSprite` itself) and call it from both `ActionExecute` and `CheckResult` with `is_heal = (ev.kind == StatusEffect.Kind.REGEN)`.

## Engineering Contract

`AbilityData` and `StatusEffect` `.tres` files are immutable authoring assets; runtime battle timers live exclusively on duplicated `StatusEffect` entries inside `BattlerData.active_statuses`, keyed by `StatusEffect.id` so re-application refreshes `turns_remaining` instead of stacking duplicates. `MagicMenu` disables any spell where `current_mp < ability.mp_cost` and `ActionExecute._execute_magic()` re-verifies MP before deducting it. `TurnStart` intercepts `is_stunned()` combatants before action selection and routes them to `CheckResult`, which ticks `current_battler.tick_end_of_turn_statuses()` (clamping HP to `[0, max_hp]`) before evaluating `Victory` or `Defeat`.

## Engine Gotcha

**Mutating a shared `StatusEffect` `.tres` across targets or fights:** Because Godot caches `.tres` files by path, appending `ability.status_to_apply` directly into `active_statuses` and decrementing its counter causes every enemy hit by `Venom Strike` to share one countdown timer and leaks modified values into the next battle. Always clone new entries with `status.duplicate()` inside `BattlerData.apply_status()` and keep `turns_remaining` separate from the exported `duration` field.

## What We've Learned

- **Enabling `BattleMenu` Magic:** Removing `disabled = true` and `FOCUS_NONE` lets `_magic_btn` rejoin `VBoxContainer` keyboard navigation cleanly.
- **`StatusEffect` with unique-ID refresh:** Storing cloned `StatusEffect` instances keyed by `id` prevents infinite stacking while supporting `POISON`, `REGEN`, `STUN`, `ATK_BUFF`, and `DEF_BUFF`.
- **`AbilityData` and elemental affinities:** Pairing `AbilityData.Element` and `TargetScope` with `EnemyData.weaknesses` / `resistances` produces `2.0x` Weakness and `0.5x` Resistance tactical tradeoffs.
- **MP gating at two layers:** `MagicMenu` disables unaffordable spells (`current_mp < mp_cost`) for clear UX, and `ActionExecute` re-validates MP before spending it.
- **Turn-state separation:** `TurnStart` handles `is_stunned()` turn skips, while `CheckResult` runs `tick_end_of_turn_statuses()` (clamped `>= 0`) before checking `Victory` or `Defeat`.

## What You Should See

Start a battle in Crystal Cavern against a `Crystal Slime` (weak to `FIRE`, resists `ICE`) and a `Cave Bat` (weak to `LIGHTNING`):

- Choosing **Magic** in `BattleMenu` opens `MagicMenu` listing each known spell with its MP cost; unaffordable spells appear disabled, and pressing Escape/Cancel returns to `BattleMenu`.
- Casting **Fireball** (`8 MP`) on `Crystal Slime` prints `(Weakness 2.0x!)` and deals double spell damage, while casting **Ice Shard** (`8 MP`) prints `(Resisted 0.5x)` and occasionally applies `Stun`, causing the slime's next `TurnStart` to print `Crystal Slime is stunned and cannot move!` and skip its attack.
- Casting **Venom Strike** (`6 MP`) applies `Poison` (`3` turns); re-casting it on the already-poisoned target prints `has duration refreshed for Poison!` instead of stacking two Poison ticks.
- Each end-of-turn tick in `CheckResult` applies Poison (`>= 0` clamp) or Regen (`<= max_hp` clamp) and logs when an effect wears off.

## Next Module

Spells work mathematically now, yet casting `Fireball` still plays the same basic forward-slide tween as a sword swing. In **Module 29: 2D Shaders and GPU Particle VFX**, we'll write custom `canvas_item` shaders for hit flashes and boss defeat dissolves alongside `GPUParticles2D` spell bursts so every elemental hit looks as dramatic as its numbers.
