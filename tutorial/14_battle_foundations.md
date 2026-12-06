# Module 14: Battle Foundations: State Machines and Turn Order

## What We Have So Far

A connected world with NPCs, dialogue, inventory, and Resources. Everything before this was building the world and its data. Now we tackle the battle system.

## What We're Building This Module

The battle scene skeleton: party and enemies displayed on screen, a state machine controlling the flow of combat, a turn order system, and transitions between the overworld and battle. By the end, battles will start and cycle through turns, even if we can't take actions yet (that's Module 15).

<figure>
  <img src="images/concepts/crystal-cavern-battle.jpg" alt="16-bit pixel-art battle scene inside Crystal Cavern showing a Crystal Guardian golem and Crystal Slime facing off on the left against Aiden with sword and shield and Lira with her crystal staff on the right" width="960" height="536" loading="lazy">
  <figcaption>Visual target for Part IV: Aiden and Lira facing Crystal Cavern enemies in turn-based combat (command UI added in Module 15).</figcaption>
</figure>

## Scaling Up: From Enum to Node-Based State Machine

A JRPG battle is one of the most complex state flows in all of game development. Think about a single turn in Final Fantasy VI: the game waits for your ATB gauge to fill, shows the command menu, you pick Magic, it shows the spell list, you pick Fire, it shows the target list, you pick an enemy, the character runs forward, the spell animation plays, damage numbers pop up, the game checks if anyone died, and then it moves to the next character. Each of those phases has different rules about what input is allowed, what's displayed, and what happens next.

In Module 6, we built an enum-based state machine for the player with four states. That approach works great for simple cases, but the battle system has significantly more states with complex transitions:

```
INTRO → TURN_START → PLAYER_CHOICE → ACTION_EXECUTE → CHECK_RESULT → VICTORY → DEFEAT
```

An enum-based `match` block for 7+ states becomes a single massive function that's hard to read and harder to modify. Each state might need its own `_process()`, `enter()`, and `exit()` logic. The node-based pattern handles this cleanly.

### The Node-Based Pattern

A senior engineer coming from Python or Go might ask: why use SceneTree child **Nodes** for states instead of plain `RefCounted` strategy objects? In Godot, making each state a `Node` buys you four engine superpowers for free:

- **Automatic lifecycle cleanup:** When the `Battle` scene is freed after combat, every child state node is freed with it.
- **Engine access:** Each state can call `get_tree()`, `create_tween()`, and `get_viewport()` directly without plumbing scene references everywhere.
- **Inspector tuning:** Later, you can add `@export` delays or animation curves to individual state nodes and tweak them in the editor.
- **Visual debugging:** During combat, you can inspect the **Remote** Scene Tree to see the state machine and its states live.

Each state is a **Node** with three methods (`enter`, `process`, `exit`), plus a reference to the battle manager. Save this as `res://systems/battle/battle_state.gd`:

```gdscript
extends Node
class_name BattleState
## Base class for all battle states.

var battle_manager: BattleManager  # Set by BattleManager during _ready()

## Called when this state becomes active.
func enter(_context: Dictionary = {}) -> void:
    pass

## Called every frame while this state is active.
func process(_delta: float) -> void:
    pass

## Called when transitioning away from this state.
func exit() -> void:
    pass
```

The state machine node manages which state is active:

```gdscript
extends Node
class_name BattleStateMachine
## Manages battle state transitions.

signal state_changed(old_state: String, new_state: String)

var current_state: BattleState
var states: Dictionary = {}


func _ready() -> void:
    # Register all child nodes as states
    for child in get_children():
        if child is BattleState:
            states[child.name] = child
    if states.is_empty():
        push_error("BattleStateMachine: no states registered. Attach BattleState scripts to child nodes.")


func start(initial_state: String, context: Dictionary = {}) -> void:
    current_state = states.get(initial_state)
    if current_state:
        current_state.enter(context)


func transition_to(new_state_name: String, context: Dictionary = {}) -> void:
    var new_state: BattleState = states.get(new_state_name)
    if not new_state:
        push_error("BattleStateMachine: no state named " + new_state_name)
        return

    var old_name: String = str(current_state.name) if current_state else ""

    if current_state:
        current_state.exit()

    current_state = new_state
    # Emit before enter() because states like TurnStart may synchronously
    # trigger another transition inside enter(); emitting afterward would
    # fire state_changed signals in reverse nested order.
    state_changed.emit(old_name, new_state_name)
    current_state.enter(context)


func _process(delta: float) -> void:
    if current_state:
        current_state.process(delta)
```

Save these as `res://systems/battle/battle_state.gd` and `res://systems/battle/battle_state_machine.gd`.

> **Spiral:** Compare this to Module 6's enum state machine. The enum approach uses `match` in `_physics_process` to route to different functions. The node approach uses polymorphism: each state is a separate Node, and the machine just calls `enter()`/`process()`/`exit()` on whichever one is current. Notice also that `transition_to()` emits `state_changed` *before* calling `enter()`: if a state transitions synchronously inside `enter()` (as `TurnStart` does), emitting beforehand guarantees listeners observe transitions in chronological order rather than reverse stack order.

```mermaid
graph TD
    Intro["Intro\nbrief pause"]
    TurnStart["TurnStart\nrebuild queue if empty;\npop next alive battler"]
    Player{"Player controlled?"}
    Choice["PlayerChoice\nwait for command"]
    Enemy["ActionExecute\nenemy_turn"]
    Execute["ActionExecute\nresolve command"]
    Result{"Battle over?"}
    Victory["Victory"]
    Defeat["Defeat"]

    Intro --> TurnStart
    TurnStart --> Player
    Player -->|yes| Choice
    Player -->|no| Enemy
    Choice --> Execute
    Enemy --> Execute
    Execute --> Result
    Result -->|all enemies dead| Victory
    Result -->|all party dead| Defeat
    Result -->|combat continues| TurnStart

    style TurnStart fill:#3498db,color:#fff
    style Choice fill:#2ecc71,color:#fff
    style Enemy fill:#e67e22,color:#fff
    style Victory fill:#2ecc71,color:#fff
    style Defeat fill:#e74c3c,color:#fff
```

## BattlerData: Who's Fighting

Characters in an RPG exist in two contexts: their permanent identity (name, base stats, level) and their temporary battle state (current HP this fight, a defense buff that wears off next turn). In Final Fantasy, Cloud's base stats live on his character sheet, but when he uses Defend, the temporary defense boost only lasts until his next turn. We need a `BattlerData` Resource that wraps both: the persistent `CharacterData` and the mutable runtime stats that exist only during a single fight.

> **Spiral:** Remember from Module 9 that `CharacterData` is a saved `.tres` Resource holding `current_hp`, `current_mp`, and `current_xp`. Wrapping it inside `BattlerData` keeps per-battle modifiers (like `defense_boost`) from polluting the character sheet.

```mermaid
graph TD
    subgraph "BattlerData (runtime, per-battle)"
        BD["current_hp, current_mp\ncurrent_attack, current_defense\ndefense_boost\nis_player_controlled"]
    end

    subgraph "CharacterData (persistent, saved)"
        CD["display_name, level, XP\nmax_hp, max_mp\nattack, defense, speed\nequipped_weapon"]
    end

    subgraph "EnemyData (data definition)"
        ED["display_name, ai_type\nmax_hp, attack, defense\nxp_reward, gold_reward"]
    end

    CD --> |"initialize_from_character()"| BD
    ED --> |"BattlerData.from_enemy()"| BD
    BD --> |"sync back on victory"| CD

    style BD fill:#e74c3c,color:#fff
    style CD fill:#3498db,color:#fff
    style ED fill:#e67e22,color:#fff
```

Create `res://resources/battler_data.gd`:

```gdscript
extends Resource
class_name BattlerData
## Runtime data for a combatant in battle.

@export var character_data: CharacterData
@export var is_player_controlled: bool = true

# Runtime state (not saved to .tres, set during battle)
var current_hp: int = 0
var current_mp: int = 0
var current_attack: int = 0
var current_defense: int = 0
var current_speed: int = 0
var defense_boost: int = 0  # Temporary boost from Defend action


func initialize_from_character() -> void:
    if not character_data:
        return
    current_hp = character_data.current_hp if character_data.current_hp > 0 else character_data.max_hp
    current_mp = character_data.current_mp if character_data.current_mp > 0 else character_data.max_mp
    current_attack = character_data.attack
    current_defense = character_data.defense
    current_speed = character_data.speed


func get_effective_defense() -> int:
    return current_defense + defense_boost


func is_alive() -> bool:
    return current_hp > 0


func take_damage(amount: int) -> int:
    var actual_damage: int = maxi(1, amount)
    current_hp = maxi(0, current_hp - actual_damage)
    return actual_damage


func heal(amount: int) -> int:
    var old_hp: int = current_hp
    current_hp = mini(current_hp + amount, character_data.max_hp)
    return current_hp - old_hp  # Actual amount healed
```

Notice we use `maxi()` and `mini()` instead of `max()` and `min()`. In GDScript, `max()` and `min()` are variadic `@GlobalScope` functions that return `Variant`, whereas `maxi()` and `mini()` are strictly typed `int -> int`, avoiding implicit `Variant` conversions.

> **Note:** `initialize_from_character()` treats `0` as "not initialized yet" and starts the battler at `max_hp`. That works cleanly for a single-hero battle (where `0` HP means defeat), though in a multi-member party (Module 21 onward) you would use a `-1` sentinel on `CharacterData` if you wanted knocked-out party members at `0` HP to stay fainted across fights.

## The Battle Scene

Create `res://scenes/battle/battle.tscn`:

### Scene Layout

```
Battle (Node2D)
├── Background (TextureRect or ColorRect)
├── PartyPositions (Node2D)
│   ├── PartySlot0 (Marker2D)
│   ├── PartySlot1 (Marker2D)
│   └── PartySlot2 (Marker2D)
├── EnemyPositions (Node2D)
│   ├── EnemySlot0 (Marker2D)
│   ├── EnemySlot1 (Marker2D)
│   └── EnemySlot2 (Marker2D)
├── BattleUI (CanvasLayer)
│   └── ... (we'll build this in Module 15)
└── StateMachine (BattleStateMachine)
    ├── Intro (BattleState)
    ├── TurnStart (BattleState)
    ├── PlayerChoice (BattleState)
    ├── ActionExecute (BattleState)
    ├── CheckResult (BattleState)
    ├── Victory (BattleState)
    └── Defeat (BattleState)
```

Position the Marker2D nodes inside our `640x360` viewport to create the classic JRPG battle layout. In the Inspector, set the `position` property for each:

| Node | Position | Role |
|------|----------|------|
| PartySlot0 | (480, 90) | Top party member |
| PartySlot1 | (480, 160) | Middle party member |
| PartySlot2 | (480, 230) | Bottom party member |
| EnemySlot0 | (160, 90) | Top enemy |
| EnemySlot1 | (160, 160) | Middle enemy |
| EnemySlot2 | (160, 230) | Bottom enemy |

Party on the right, enemies on the left, with generous space in the center for attack slides and room along the bottom (`y = 250` to `360`) for the battle menu we'll add in Module 15.

<figure>
  <img src="diagrams/m14-battle-layout.svg" alt="640x360 battle screen coordinate blueprint showing EnemySlot0 through EnemySlot2 at x=160 and PartySlot0 through PartySlot2 at x=480 along y=90, 160, and 230, with a 320px center attack lane and BattleUI band from y=250 to 360" width="800" height="820" loading="lazy">
  <figcaption>1:1 viewport blueprint of <code>battle.tscn</code>: Marker2D combatant slots at y=90, 160, and 230 leave the bottom y=250 to 360 band clear for Module 15's BattleUI.</figcaption>
</figure>

For the background, add the `ColorRect` node first. Set its color to a dark blue-grey (e.g., `Color(0.15, 0.15, 0.25)`) and set its Layout to **Full Rect** (select the node, then in the toolbar use Layout → Full Rect).

### Battler Sprites

We need sprites for both party members and enemies in battle. Create a simple battler scene `res://entities/battle/battler_sprite.tscn`:

```
BattlerSprite (Node2D)
└── Sprite (Sprite2D)
```

With script `res://entities/battle/battler_sprite.gd`:

```gdscript
extends Node2D
## Visual representation of a combatant in battle.

var battler_data: BattlerData

@onready var _sprite: Sprite2D = $Sprite


func setup(data: BattlerData) -> void:
    battler_data = data
    add_to_group("battler_sprites")
    if data.character_data and data.character_data.portrait:
        _sprite.texture = data.character_data.portrait
    else:
        # Fallback so sprites are always visible during testing
        _sprite.texture = preload("res://icon.svg")
```

> **Note:** Battler sprites will be invisible until you set the `portrait` property on your CharacterData resources. For testing, open `res://data/characters/aiden.tres` in the Inspector and drag `res://icon.svg` into the `portrait` field. For enemies created in code, `BattlerSprite.setup()` falls back to `res://icon.svg` automatically when `portrait` is empty.

## The BattleManager

The battle manager orchestrates the entire fight. Create `res://systems/battle/battle_manager.gd` and **attach it to the `Battle` root node** in `battle.tscn`:

> **Note:** BattleManager is NOT an autoload. It is the root script of `battle.tscn`, which means it only exists while a battle is happening. The SceneManager loads the battle scene and calls its `initialize_battle()` method.

```gdscript
extends Node2D
class_name BattleManager
## Orchestrates battle flow. Attached to the Battle scene root (Node2D).

signal battle_started(party: Array[BattlerData], enemies: Array[BattlerData])
signal turn_started(battler: BattlerData)
signal action_executed(attacker: BattlerData, target: BattlerData, damage: int)
signal battle_won
signal battle_lost

var party: Array[BattlerData] = []
var enemies: Array[BattlerData] = []
var turn_queue: Array[BattlerData] = []
var current_battler: BattlerData

@onready var _state_machine: BattleStateMachine = $StateMachine
@onready var _party_positions: Node2D = $PartyPositions
@onready var _enemy_positions: Node2D = $EnemyPositions

const BattlerSpriteScene := preload("res://entities/battle/battler_sprite.tscn")


func _ready() -> void:
    # Pass a reference to this manager into every state
    for state in _state_machine.states.values():
        state.battle_manager = self
    # Wait for initialize_battle() to populate party and enemies first.


func initialize_battle(party_data: Array[BattlerData], enemy_data: Array[BattlerData]) -> void:
    party = party_data
    enemies = enemy_data

    # Initialize runtime stats
    for battler in party:
        battler.initialize_from_character()
    for battler in enemies:
        battler.initialize_from_character()

    # Spawn sprites
    _spawn_battler_sprites(party, _party_positions)
    _spawn_battler_sprites(enemies, _enemy_positions)

    battle_started.emit(party, enemies)

    # NOW start the state machine, data is ready
    _state_machine.start("Intro")


func transition_to_state(state_name: String, context: Dictionary = {}) -> void:
    _state_machine.transition_to(state_name, context)


func _spawn_battler_sprites(battlers: Array[BattlerData], positions: Node2D) -> void:
    var slots := positions.get_children()
    for i in battlers.size():
        if i >= slots.size():
            break
        var sprite_node: Node2D = BattlerSpriteScene.instantiate()
        slots[i].add_child(sprite_node)
        sprite_node.setup(battlers[i])
```

Two Godot lifecycle details are doing heavy lifting here:

1. **Bottom-up `_ready()` order:** In Godot, child nodes run `_ready()` *before* their parent (`_enter_tree()` runs top-down, `_ready()` runs bottom-up). Because `BattleManager._ready()` injects `state.battle_manager = self`, each state's own `_ready()` ran while `battle_manager` was still `null`. Never read `battle_manager` inside a state's `_ready()`; wait until `enter()`.
2. **Two-phase initialization:** `SceneManager` instantiates `battle.tscn` before passing the encounter roster, so `_ready()` wires dependencies and waits for `initialize_battle()` to start the state machine.

Turn order is what makes the Speed stat matter. In Dragon Quest, faster characters act first, which means a healer with high speed can save a dying ally before the enemy lands the killing blow. A slow but powerful warrior might deal massive damage but always acts last, creating the risk that the enemy attacks first. This single mechanic, who goes when, turns a stat number into a tactical consideration.

```gdscript
func build_turn_queue() -> void:
    turn_queue.clear()

    # Gather all alive combatants
    var all_battlers: Array[BattlerData] = []
    for b in party:
        if b.is_alive():
            all_battlers.append(b)
    for b in enemies:
        if b.is_alive():
            all_battlers.append(b)

    # Sort by speed (highest first). sort_custom() takes an inline function
    # (also called a lambda): func(a, b) -> bool returns true if a should
    # come before b. GDScript supports these for one-off comparisons.
    # sort_custom() is not stable; equal-speed ties may resolve in any order.
    all_battlers.sort_custom(func(a: BattlerData, b: BattlerData) -> bool:
        return a.current_speed > b.current_speed
    )

    turn_queue = all_battlers


func get_next_battler() -> BattlerData:
    while not turn_queue.is_empty():
        var battler: BattlerData = turn_queue.pop_front()
        if battler.is_alive():
            return battler
    return null


func is_party_alive() -> bool:
    return party.any(func(b: BattlerData) -> bool: return b.is_alive())


func is_enemy_alive() -> bool:
    return enemies.any(func(b: BattlerData) -> bool: return b.is_alive())


func get_alive_enemies() -> Array[BattlerData]:
    var alive: Array[BattlerData] = []
    for b in enemies:
        if b.is_alive():
            alive.append(b)
    return alive


func get_alive_party() -> Array[BattlerData]:
    var alive: Array[BattlerData] = []
    for b in party:
        if b.is_alive():
            alive.append(b)
    return alive
```

The queue is built once at the start of a round, and `get_next_battler()` checks `is_alive()` again when popping. That second check matters: if an enemy is defeated earlier in the same round, its old queued turn is skipped instead of letting it attack after death.

> **Warning:** You might be tempted to write `return enemies.filter(func(b): return b.is_alive())`. In GDScript, `Array.filter()` returns an **untyped** `Array` (`Array[Variant]`), and Godot refuses to return or assign an untyped `Array` into an `Array[BattlerData]` signature without `assign()`. Building a typed array with a loop (or `alive.assign(enemies.filter(...))`) avoids a runtime type crash.

## Implementing the Battle States

Each state is a small script. Here they are, one by one.

Save each state script in `res://systems/battle/states/`. After creating all the scripts, you need to **attach each script to its corresponding node** in the scene tree:

1. In the editor, select the **Intro** node under StateMachine.
2. In the Inspector, click the Script dropdown and choose **Load**, then select `intro_state.gd`.
3. Repeat for each state node: TurnStart → `turn_start_state.gd`, PlayerChoice → `player_choice_state.gd`, etc.

Alternatively, you can right-click each state node → **Attach Script** → change the path to the existing file.

### Intro State

Save as `res://systems/battle/states/intro_state.gd`:

```gdscript
extends BattleState
## Brief intro animation before combat begins.


func enter(_context: Dictionary = {}) -> void:
    # In a full game, play a swipe animation or battle start effect
    # For now, just wait briefly and proceed
    await get_tree().create_timer(0.5).timeout
    if not is_inside_tree():
        return
    battle_manager.transition_to_state("TurnStart")
```

### TurnStart State

Save as `res://systems/battle/states/turn_start_state.gd`:

```gdscript
extends BattleState
## Builds the turn queue when empty and pops the next alive battler.


func enter(_context: Dictionary = {}) -> void:
    if battle_manager.turn_queue.is_empty():
        battle_manager.build_turn_queue()
    _process_next_turn()


func _process_next_turn() -> void:
    var battler := battle_manager.get_next_battler()

    if battler == null:
        # Remaining queued battlers were defeated mid-round; start a fresh round
        battle_manager.build_turn_queue()
        battler = battle_manager.get_next_battler()
        if battler == null:
            return

    battle_manager.current_battler = battler

    # Reset temporary buffs at the start of each turn
    battler.defense_boost = 0

    battle_manager.turn_started.emit(battler)

    if battler.is_player_controlled:
        battle_manager.transition_to_state("PlayerChoice", {battler = battler})
    else:
        battle_manager.transition_to_state("ActionExecute", {
            battler = battler,
            action = "enemy_turn",
        })
```

### PlayerChoice State

Save as `res://systems/battle/states/player_choice_state.gd`:

```gdscript
extends BattleState
## Waits for the player to choose an action.

var _active_battler: BattlerData


func enter(context: Dictionary = {}) -> void:
    _active_battler = context.get("battler")
    # Module 15 will add the battle menu UI here.
    # For now, auto-attack the first enemy as a placeholder.
    print(_active_battler.character_data.display_name + "'s turn! (auto-attacking)")
    await get_tree().create_timer(0.3).timeout
    if not is_inside_tree():
        return

    var targets := battle_manager.get_alive_enemies()
    if targets.is_empty():
        return

    battle_manager.transition_to_state("ActionExecute", {
        battler = _active_battler,
        action = "attack",
        target = targets[0],
    })
```

### ActionExecute State

Save as `res://systems/battle/states/action_execute_state.gd`:

```gdscript
extends BattleState
## Executes the chosen action (attack, defend, magic, item, enemy AI).


func enter(context: Dictionary = {}) -> void:
    var battler: BattlerData = context.get("battler")
    var action: String = context.get("action", "attack")
    var target: BattlerData = context.get("target")

    match action:
        "attack":
            _execute_attack(battler, target)
        "enemy_turn":
            _execute_enemy_turn(battler)
        _:
            print("Unknown action: ", action)

    # Brief pause for the action to feel impactful
    await get_tree().create_timer(0.5).timeout
    if not is_inside_tree():
        return

    battle_manager.transition_to_state("CheckResult")


func _execute_attack(attacker: BattlerData, target: BattlerData) -> void:
    var raw: int = attacker.current_attack - target.get_effective_defense()
    var damage: int = maxi(1, raw + randi_range(-2, 2))

    var actual := target.take_damage(damage)
    battle_manager.action_executed.emit(attacker, target, actual)
    print(attacker.character_data.display_name + " attacks " +
          target.character_data.display_name + " for " + str(actual) + " damage!")


func _execute_enemy_turn(battler: BattlerData) -> void:
    # Simple AI: attack a random party member
    var targets := battle_manager.get_alive_party()
    if targets.is_empty():
        return

    var target: BattlerData = targets[randi() % targets.size()]
    _execute_attack(battler, target)
```

### CheckResult State

Save as `res://systems/battle/states/check_result_state.gd`:

```gdscript
extends BattleState
## Checks if the battle is over after an action.


func enter(_context: Dictionary = {}) -> void:
    if not battle_manager.is_enemy_alive():
        battle_manager.transition_to_state("Victory")
    elif not battle_manager.is_party_alive():
        battle_manager.transition_to_state("Defeat")
    else:
        # More turns (or a fresh round) remain; TurnStart handles both
        battle_manager.transition_to_state("TurnStart")
```

### Victory and Defeat States

Save as `res://systems/battle/states/victory_state.gd`:

```gdscript
# victory_state.gd
extends BattleState
## Battle won! Show results and return to overworld.


func enter(_context: Dictionary = {}) -> void:
    print("Victory! All enemies defeated!")
    battle_manager.battle_won.emit()
    # Module 18 will add XP, gold, and item drops here
    await get_tree().create_timer(2.0).timeout
    if not is_inside_tree():
        return
    # Return to overworld (Module 18 will handle this properly)
```

Save as `res://systems/battle/states/defeat_state.gd`:

```gdscript
# defeat_state.gd
extends BattleState
## Party wiped. Game over flow.


func enter(_context: Dictionary = {}) -> void:
    print("Defeat... the party has fallen.")
    battle_manager.battle_lost.emit()
    # Module 18 will add the game over screen
    await get_tree().create_timer(2.0).timeout
    if not is_inside_tree():
        return
```

Notice three things working together across these seven states:

- **Single queue owner:** `TurnStart` checks `if battle_manager.turn_queue.is_empty()`, so `CheckResult` always transitions cleanly back to `"TurnStart"` for both the next battler in the current round and the start of the next round.
- **Victory checked before defeat:** `CheckResult` checks `not battle_manager.is_enemy_alive()` first so a mutual knockout counts as a player victory rather than a wipe.
- **Coroutine tree guards:** `await get_tree().create_timer(...).timeout` suspends the function cooperatively while the rest of the game loop runs. If the battle scene exits before the timer fires (for example when fleeing in Module 17), checking `if not is_inside_tree(): return` stops the resumed coroutine from calling methods on a freed battle tree.

## Transitioning to Battle

The overworld needs to trigger battle transitions. Update the SceneManager to support battle-specific transitions:

```gdscript
# Add to scene_manager.gd
# Place these two variables after the existing _is_transitioning variable.
# Place both methods after the existing _place_player_at_spawn() method.

var _previous_scene_path: String = ""
var _previous_player_position: Vector2 = Vector2.ZERO


func start_battle(encounter_data: Dictionary) -> void:
    if _is_transitioning:
        return

    _is_transitioning = true

    # Remember where we were
    var player := get_tree().get_first_node_in_group("player")
    if player:
        _previous_player_position = player.global_position
    _previous_scene_path = get_tree().current_scene.scene_file_path

    transition_started.emit()
    _anim_player.play("fade_out")
    await _anim_player.animation_finished

    get_tree().change_scene_to_file("res://scenes/battle/battle.tscn")
    await get_tree().scene_changed

    # Initialize the battle with encounter data (convert untyped literals via assign)
    var battle_scene := get_tree().current_scene
    if battle_scene.has_method("initialize_battle"):
        var party_battlers: Array[BattlerData] = []
        party_battlers.assign(encounter_data.get("party", []))
        var enemy_battlers: Array[BattlerData] = []
        enemy_battlers.assign(encounter_data.get("enemies", []))
        battle_scene.initialize_battle(party_battlers, enemy_battlers)

    _anim_player.play("fade_in")
    await _anim_player.animation_finished
    _is_transitioning = false
    transition_finished.emit()


func return_from_battle() -> void:
    if _is_transitioning or _previous_scene_path.is_empty():
        return

    _is_transitioning = true
    transition_started.emit()
    _anim_player.play("fade_out")
    await _anim_player.animation_finished

    get_tree().change_scene_to_file(_previous_scene_path)
    await get_tree().scene_changed

    # Restore position BEFORE fade_in so the player does not visibly appear
    # at the default spawn point and teleport once the fade finishes.
    var player := get_tree().get_first_node_in_group("player")
    if player:
        player.global_position = _previous_player_position
        var camera := player.get_node_or_null("Camera2D") as Camera2D
        if camera:
            camera.reset_smoothing()

    _anim_player.play("fade_in")
    await _anim_player.animation_finished
    _is_transitioning = false
    transition_finished.emit()
```

Notice why `return_from_battle()` performs its own `fade_out` / `scene_changed` / `fade_in` sequence instead of calling `change_scene(_previous_scene_path, "default")`: `change_scene()` emits `transition_finished` *after* `fade_in` completes, so restoring `player.global_position` after `transition_finished` would make the player pop in at `"default"` and visibly teleport across the map. Calling `camera.reset_smoothing()` also snaps the smoothed `Camera2D` immediately instead of gliding from the spawn point.

## Testing the Battle

For now, you can test by adding a temporary button or trigger in Willowbrook that starts a battle. Add this to `willowbrook.gd`:

```gdscript
func _input(event: InputEvent) -> void:
    # Temporary: press B to start a test battle
    if event is InputEventKey and event.pressed and event.keycode == KEY_B:
        _start_test_battle()


func _start_test_battle() -> void:
    var hero_data := BattlerData.new()
    hero_data.character_data = load("res://data/characters/aiden.tres")
    hero_data.is_player_controlled = true

    # Create a temporary enemy
    var enemy_char := CharacterData.new()
    enemy_char.display_name = "Slime"
    enemy_char.max_hp = 30
    enemy_char.attack = 5
    enemy_char.defense = 2
    enemy_char.speed = 4

    var enemy_data := BattlerData.new()
    enemy_data.character_data = enemy_char
    enemy_data.is_player_controlled = false

    var party_list: Array[BattlerData] = [hero_data]
    var enemy_list: Array[BattlerData] = [enemy_data]
    SceneManager.start_battle({
        party = party_list,
        enemies = enemy_list,
    })
```

## The Battle Flow

Here's the complete state flow visualized:

```
[INTRO] → Brief pause/animation
    ↓
[TURN_START] → Build turn queue (sorted by speed)
    ↓
[PLAYER_CHOICE] or [ACTION_EXECUTE (enemy)]
    ↓                        ↓
(Player picks action)   (Enemy AI picks action)
    ↓                        ↓
[ACTION_EXECUTE] ←──────────┘
    ↓
[CHECK_RESULT]
    ↓
    ├── All enemies dead → [VICTORY]
    ├── All party dead → [DEFEAT]
    └── More turns or queue empty → back to [TURN_START] (pops next, or rebuilds queue if empty)
```

Each state is isolated. Adding new actions (magic, items, defend) means adding branches in `PlayerChoice` and `ActionExecute`, not restructuring the entire flow.

<div class="interactive-widget" data-widget="battle-fsm-lab">
  <p>Interactive BattleStateMachine stepper lab requires JavaScript.</p>
</div>

> **See:** [Node](https://docs.godotengine.org/en/stable/classes/class_node.html): the base class for all scene tree nodes. The node-based state machine pattern uses `get_children()` and polymorphism.

> **See:** [SceneTree.create_timer()](https://docs.godotengine.org/en/stable/classes/class_scenetree.html#class-scenetree-method-create-timer): creates a one-shot timer. Used with `await` in states for pacing.

> **See:** [Array.sort_custom()](https://docs.godotengine.org/en/stable/classes/class_array.html#class-array-method-sort-custom): custom sorting with a callable. Used for speed-based turn ordering.

## Autoload Reference Card

No new autoloads this module (`SceneManager` was extended with `start_battle()` and `return_from_battle()`):

| Autoload | Module | Purpose |
|----------|--------|---------|
| SceneManager | 7 (extended 14) | Scene transitions, battle entry and return |
| InventoryManager | 12 | Item storage, add/remove, signals |

> **Note:** BattleManager is NOT an autoload. It is the root script of `battle.tscn` and only exists during battles. The SceneManager loads the battle scene and calls `initialize_battle()` on it.

## State Machines vs State Stacks

We've now seen two kinds of state management in Crystal Saga. They solve different problems, and knowing which one to reach for will save you from architectural headaches as your game grows.

**State Machine** (mutually exclusive states): Only one state is active at a time. Transitioning from `PlayerChoice` to `ActionExecute` *replaces* the active state. The battle system uses this because combat is always in exactly one phase.

**State Stack** (layered states): Multiple states stay active simultaneously, stacked on top of each other. Menus (like opening the inventory or pause overlay) are the classic JRPG example: the overworld stays loaded underneath, the tree pauses, and a UI layer sits on top until the player closes it and resumes.

That overlay model is **not** what Crystal Saga's battle flow is doing right now. `SceneManager.start_battle()` stores the previous scene path and player position, changes to the battle scene, and `return_from_battle()` reconstructs the overworld scene afterward. The overworld is freed and later rebuilt; it is not preserved underneath battle.

| Pattern | Active States | Example | When to Use |
|---------|--------------|---------|-------------|
| State Machine | Exactly one | Battle phases, player movement states | Mutually exclusive modes |
| State Stack | Many (layered) | Game + pause menu, game + dialogue, menu + sub-menu | Modes that overlay other modes |

The rule of thumb: if the previous state should be *destroyed* when you leave it, use a state machine or a scene swap. If it should be *preserved* underneath, use a state stack or overlay UI.

## Engineering Contract

`BattleManager` is scene-local (not an autoload) and acts as the public facade for combat (`initialize_battle()`, `transition_to_state()`, battle lifecycle signals, and read-only queries used by states). States transition exclusively through `battle_manager.transition_to_state()` rather than reaching into `_state_machine` directly, and unknown state names log an error while leaving `current_state` unchanged. `BattlerData` holds transient per-battle state only; persistent `CharacterData` is synced strictly at battle boundaries.

## Engine Gotcha

**Child `_ready()` runs before parent `_ready()`:** Because Godot initializes trees bottom-up, each `BattleState` node's `_ready()` fires before `BattleManager._ready()` assigns `state.battle_manager = self`. Any state reading `battle_manager` in `_ready()` crashes with a null reference; read it in `enter()` instead, and remember that renaming a state node in the scene tree changes its string key in `states`.

## What We've Learned

- **Node-based state machines** use child Nodes with `enter()`/`process()`/`exit()` methods, managed by a machine node. Better than enums for complex state flows.
- **State machines vs state stacks**: machines for exclusive states (battle phases), stacks for layered UI (pause and menus). Crystal Saga's current battle transition is a scene swap plus reconstruction, not an overworld-under-battle stack.
- **BattlerData** is a Resource combining character stats with runtime battle state (current HP, temporary buffs).
- **Turn order** is speed-based: sort all alive battlers by speed, process them in order.
- The **battle scene** has party on one side, enemies on the other, with Marker2D nodes for positioning.
- **State transitions** pass **context dictionaries** so states can share data (the active battler, the chosen target, the action type).
- The **SceneManager** remembers the previous scene and player position for returning from battle.
- Each battle state is a separate script file, easy to modify one state without touching others.

## What You Should See

When you press B (our temporary test trigger) in Willowbrook:
- Screen fades to black
- Battle scene appears with the hero and a Slime
- Output panel shows turn-by-turn combat:
  - "Aiden's turn! (auto-attacking)"
  - "Aiden attacks Slime for 10 damage!"
  - "Slime attacks Aiden for 1 damage!"
- Combat continues until one side is defeated
- "Victory!" or "Defeat..." appears in output

## Next Module

The battle runs automatically, and the player can't choose actions yet. In **Module 15: Player Actions**, we'll build the battle menu UI (Attack/Magic/Defend/Item), implement the command pattern for actions, add target selection, and create battle animations with Tweens. The battle system will go from print output to visual, interactive combat.
