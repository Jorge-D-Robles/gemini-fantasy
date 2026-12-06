# Module 21: Party Management, Equipment, and Shops

## What We Have So Far

Quests, game flags, reactive dialogue, a dungeon with a boss, a battle system with leveling. The hero has been fighting alone.

## What We're Building This Module

Three major systems: **party management** (recruiting Lira the mage), **equipment** (weapons and armor that modify stats), and **shops** (buying and selling). These are the final progression systems.

## PartyManager Autoload

In Pokemon, your party of six travels with you everywhere. They appear in battle, they need healing at the Pokemon Center, and the PC storage system swaps them in and out. All of that requires one central place that knows who is in your party right now. Without a PartyManager, every system that cares about the roster (battle, save/load, equipment, healing) would need its own copy of the party list, and they would inevitably get out of sync.

Create `res://autoloads/party_manager.gd`:

```gdscript
extends Node
## Manages the party roster. Autoload as PartyManager.

signal party_member_joined(character: CharacterData)
signal party_member_removed(character: CharacterData)

var members: Array[CharacterData] = []


func _ready() -> void:
    # Start with a pristine runtime copy of the hero
    var aiden: CharacterData = ResourceLoader.load(
        "res://data/characters/aiden.tres", "", ResourceLoader.CACHE_MODE_IGNORE,
    ) as CharacterData
    if aiden:
        add_member(aiden)


func add_member(character: CharacterData) -> void:
    if not members.has(character):
        members.append(character)
        party_member_joined.emit(character)


func remove_member(character: CharacterData) -> void:
    if members.has(character):
        members.erase(character)
        party_member_removed.emit(character)


func get_members() -> Array[CharacterData]:
    return members.duplicate()


func get_member_by_id(id: String) -> CharacterData:
    for member in members:
        if member.id == id:
            return member
    return null


func award_xp_to_party(xp_per_member: int) -> void:
    if xp_per_member <= 0:
        return

    for member in members:
        print(member.display_name + " gained " + str(xp_per_member) + " XP!")
        for result in member.grant_xp(xp_per_member):
            var gains: Dictionary = result.gains
            print(member.display_name + " reached level " + str(result.level) + "!")
            print("  HP +" + str(gains.hp) + ", ATK +" + str(gains.attack) +
                  ", DEF +" + str(gains.defense))
```

Register as autoload `PartyManager` (**Project → Project Settings → Globals → Autoload**).

Notice how `PartyManager` stays lean by delegating:

- **Starter roster in `_ready()`:** Loads a pristine copy of `aiden.tres` with `ResourceLoader.CACHE_MODE_IGNORE` at startup so single-area testing works immediately without mutating Godot's shared resource cache (Module 25's New Game flow uses the same cache-bypassed pattern when resetting a run).
- **Defensive array copy:** `get_members()` returns `members.duplicate()`, so callers can iterate or inspect the roster without accidentally mutating `PartyManager`'s array, while each element still points to the live `CharacterData` object.
- **Shared XP pipeline:** `award_xp_to_party()` loops over `members` and hands the math to `CharacterData.grant_xp()`.

> **Spiral:** Remember `CharacterData.grant_xp()` from Module 18? Both `victory_state.gd` (combat XP) and `PartyManager.award_xp_to_party()` (quest XP) now flow through that single helper so leveling rules never drift.

### Finishing Quest XP Integration

In Module 20, `QuestData` already had an `xp_reward` field, but `QuestManager.turn_in_quest_by_id()` intentionally left it unused because PartyManager did not exist yet. Now that the roster is in place, reopen `res://autoloads/quest_manager.gd` and update the reward section inside `turn_in_quest_by_id()`:

```gdscript
func turn_in_quest_by_id(quest_id: String) -> bool:
    var quest: QuestData = null
    for candidate in _completed_quests:
        if candidate.id == quest_id:
            quest = candidate
            break

    if not quest:
        return false

    _completed_quests.erase(quest)
    _turned_in_quests.append(quest)

    if quest.xp_reward > 0:
        PartyManager.award_xp_to_party(quest.xp_reward)
    if quest.gold_reward > 0:
        InventoryManager.add_gold(quest.gold_reward)
    for item in quest.reward_items:
        InventoryManager.add_item(item)
    if not quest.completion_flag.is_empty():
        GameManager.set_flag(quest.completion_flag)

    quest_turned_in.emit(quest)
    return true
```

This keeps quest turn-ins on the same leveling path as battle rewards. `PartyManager` owns "who gets XP," while `CharacterData.grant_xp()` still owns the actual leveling math from Module 18.

## Recruiting Lira

Create Lira's character data: right-click `res://data/characters/` → **New Resource** → search `CharacterData` → **Create** → name it `lira.tres`. Set ALL of these fields in the Inspector:
- `id`: "lira"
- `display_name`: "Lira"
- `max_hp`: 80, `max_mp`: 40
- `attack`: 6, `defense`: 5, `speed`: 9
- `hp_growth`: 8, `mp_growth`: 8, `attack_growth`: 1, `defense_growth`: 1, `speed_growth`: 2

> **Warning:** The `id` field must be `"lira"` exactly. `PartyManager.get_member_by_id("lira")` uses this to find her. All growth rate fields must be non-zero or she won't gain stats on level-up (see Module 18).

Lira is a mage: lower HP and attack, higher MP and speed.

### The Recruitment Scene

In Willowbrook, add a new NPC: Lira. Heads up, you'll end up with two files both named `lira.tres`, so let's keep them straight. The `res://data/characters/lira.tres` you just made is `CharacterData`: her battle stats and growth rates. The overworld Lira the player walks up to needs a separate `NPCData` resource, just like Aiden and Elder Maren each got a `CharacterData` plus an `NPCData` back in Module 10.

Create the overworld NPC the same way you created the other Willowbrook NPCs:

1. Right-click `res://data/npcs/` → **New Resource** → search `NPCData` → **Create** → name it `lira.tres`. Set `id` to `"lira"`, `display_name` to `"Lira"`, and assign a `SpriteFrames` so she has an idle animation.
2. Drag `res://npcs/npc.tscn` into Willowbrook's **YSortGroup** node so she sorts by Y position alongside the player. Rename the instance to `Lira`.
3. In the Inspector, assign `res://data/npcs/lira.tres` to the instance's `npc_data` export.
4. Confirm the instance is in the `"npcs"` group in the **Groups** dock (the `npc.tscn` root already joins it, the same group the interaction handler scans).

`_on_npc_interacted()` matches on the `id` of this `NPCData` to decide whether to run the recruitment branch, so it has to read `"lira"` exactly.

She joins the party after a dialogue exchange, gated by a game flag:

```gdscript
func _get_lira_dialogue() -> Array[DialogueLine]:
    if GameManager.has_flag("lira_joined"):
        return _make_lines("Lira", ["Ready to go when you are!"])

    if GameManager.has_flag("lira_ready_to_join"):
        return _make_lines("Lira", [
            "I've been studying the crystal formations nearby.",
            "They resonate with a strange energy...",
            "If you're heading to the Crystal Cavern, I'd like to come along.",
            "My magic could be useful!",
        ])

    if GameManager.has_flag("lira_intro_seen"):
        GameManager.set_flag("lira_ready_to_join")
        return _make_lines("Lira", [
            "I've been studying the crystal formations nearby.",
            "They resonate with a strange energy...",
            "If you're heading to the Crystal Cavern, I'd like to come along.",
            "My magic could be useful!",
        ])

    # First meeting
    GameManager.set_flag("lira_intro_seen")
    return _make_lines("Lira", [
        "Oh, hello! I'm Lira, a scholar from the capital.",
        "I came to Willowbrook to study the ancient crystals.",
        "Talk to me again if you're interested in what I've found.",
    ])
```

After the second conversation, trigger recruitment. This code goes in `willowbrook.gd`, which should have `@onready` references for the UI nodes (from Module 11 and this module):

```gdscript
@onready var _dialogue_box: CanvasLayer = $DialogueBox  # From Module 11 (DialogueBox extends CanvasLayer)
@onready var _shop_ui: CanvasLayer = $ShopUI         # Instance of shop_ui.tscn (add to scene)
```

Willowbrook has gotten busy. The shopkeeper, the innkeeper, Fynn, and now Lira all want something different when the player presses interact. Instead of a tangle of separate handlers, send everyone through one `_on_npc_interacted()` and branch on `npc.npc_data.id`. The parameter is typed `NPC`, the `class_name` you gave the NPC script in Module 10, so `npc.npc_data` resolves cleanly with no unsafe-property warning. This one handler is the real thing; the shop and inn snippets later in the module just fill in the helper functions it calls.

```gdscript
func _on_npc_interacted(npc: NPC) -> void:
    if not npc.npc_data:
        return

    var player := get_tree().get_first_node_in_group("player")

    # Shopkeeper and innkeeper open modal UI instead of plain dialogue.
    if npc.npc_data.id == "shopkeeper":
        var shop_data: ShopData = load("res://data/shops/willowbrook_shop.tres")
        if shop_data:
            if player and player.has_method("start_interaction"):
                player.start_interaction()
            _open_shop(shop_data)
        return
    if npc.npc_data.id == "innkeeper":
        if player and player.has_method("start_interaction"):
            player.start_interaction()
        _handle_inn(npc)
        return

    # Everyone else gets flag-aware dialogue (the Module 20 dispatcher).
    var lines := _get_dialogue_for_npc(npc)
    if lines.is_empty():
        return

    if player and player.has_method("start_interaction"):
        player.start_interaction()
    _dialogue_box.start_dialogue(lines)

    # Arm per-NPC one-shot follow-ups that fire when the dialogue closes.
    if npc.npc_data.id == "fynn" and GameManager.has_flag("pendant_found") and not GameManager.has_flag("pendant_returned"):
        _dialogue_box.dialogue_finished.connect(_on_fynn_turn_in_dialogue_finished, CONNECT_ONE_SHOT)
    elif npc.npc_data.id == "lira" and GameManager.has_flag("lira_ready_to_join") and not GameManager.has_flag("lira_joined"):
        _dialogue_box.dialogue_finished.connect(_recruit_lira, CONNECT_ONE_SHOT)


func _recruit_lira() -> void:
    GameManager.set_flag("lira_joined")
    var lira := ResourceLoader.load(
        "res://data/characters/lira.tres", "", ResourceLoader.CACHE_MODE_IGNORE,
    ) as CharacterData
    if lira:
        lira.current_hp = lira.max_hp
        lira.current_mp = lira.max_mp
        lira.current_xp = 0
        PartyManager.add_member(lira)
        print("Lira joined the party!")
```

Notice two subtle safeguards in `_recruit_lira()`. First, loading `lira.tres` with `ResourceLoader.CACHE_MODE_IGNORE` gives this run a fresh runtime copy of Lira instead of sharing the global cache (so if the player later starts a New Game in Module 25, Run 1's leveled-up Lira won't leak into Run 2). Module 22 unpacks `CACHE_MODE_IGNORE` in depth when we build save/load. Second, initializing `current_hp` and `current_mp` to her max stats avoids starting her at the `0` uninitialized sentinel.

None of Lira's flag-gated lines will ever show up unless the Module 20 dispatcher can reach `_get_lira_dialogue()`. Add a `"lira"` case to `_get_dialogue_for_npc()` next to the existing `"elder_maren"` and `"fynn"` cases:

```gdscript
        "lira":
            return _get_lira_dialogue()
```

Update the battle initialization to use PartyManager instead of a hardcoded hero. In each area scene script that triggers battles (e.g., `crystal_cavern.gd` from Module 17), find the code that creates `var hero := BattlerData.new()` and replace the hero creation + `start_battle` call with:

```gdscript
# Build party BattlerData from PartyManager
var party_battlers: Array[BattlerData] = []
for char_data in PartyManager.get_members():
    var battler := BattlerData.new()
    battler.character_data = char_data
    battler.is_player_controlled = true
    party_battlers.append(battler)

# Use the full party instead of just [hero]
SceneManager.start_battle({party = party_battlers, enemies = enemy_battlers})
```

Apply this same change to the boss trigger (`boss_trigger.gd`, keeping `can_flee = false` in its battle dictionary from Module 17) and any other script that calls `SceneManager.start_battle()`.

## Equipment System

In Final Fantasy IV, Cecil starts as a Dark Knight with heavy armor and a cursed sword. When he becomes a Paladin, his equipment changes completely and so does how he plays. Equipment is the most tangible form of character progression: the player can see their attack number go up and feel the difference in battle. It also drives the core economic loop: fight enemies, earn gold, buy better gear, fight harder enemies.

### Extending CharacterData

Add equipment slots to `character_data.gd`:

```gdscript
# Add to CharacterData
var equipped_weapon: ItemData = null
var equipped_armor: ItemData = null
var equipped_accessory: ItemData = null
# current_xp/current_hp/current_mp were introduced in Module 9 and used heavily in Module 18


func get_effective_attack() -> int:
    var bonus: int = equipped_weapon.attack_bonus if equipped_weapon else 0
    bonus += equipped_accessory.attack_bonus if equipped_accessory else 0
    return attack + bonus


func get_effective_defense() -> int:
    var bonus: int = equipped_armor.defense_bonus if equipped_armor else 0
    bonus += equipped_accessory.defense_bonus if equipped_accessory else 0
    return defense + bonus


func get_effective_speed() -> int:
    var bonus: int = 0
    if equipped_accessory:
        bonus += equipped_accessory.speed_bonus
    return speed + bonus


func equip(item: ItemData) -> ItemData:
    ## Equips an item, returning the previously equipped item (or null).
    var previous: ItemData = null
    match item.equip_slot:
        ItemData.EquipSlot.WEAPON:
            previous = equipped_weapon
            equipped_weapon = item
        ItemData.EquipSlot.ARMOR:
            previous = equipped_armor
            equipped_armor = item
        ItemData.EquipSlot.ACCESSORY:
            previous = equipped_accessory
            equipped_accessory = item
    return previous


func unequip(slot: ItemData.EquipSlot) -> ItemData:
    var item: ItemData = null
    match slot:
        ItemData.EquipSlot.WEAPON:
            item = equipped_weapon
            equipped_weapon = null
        ItemData.EquipSlot.ARMOR:
            item = equipped_armor
            equipped_armor = null
        ItemData.EquipSlot.ACCESSORY:
            item = equipped_accessory
            equipped_accessory = null
    return item
```

Each slot stores a reference to an `ItemData` Resource rather than an item ID string, which lets `get_effective_*()` read bonuses directly without an inventory lookup. Notice `equip()` returns whatever `ItemData` used to occupy that slot (`null` if empty) so the caller never drops or overwrites the player's old gear, and `unequip()` gives UI handlers a clean way to clear a slot and hand the item back.

### Creating Equipment Items

We need equipment the player can actually wear. If you created `iron_sword.tres` and `leather_armor.tres` back in Module 9, open them now and verify the equipment-specific fields match the values below. If you don't have them yet, create them now (right-click `res://data/items/` → New Resource → ItemData):

**Iron Sword** (`res://data/items/iron_sword.tres`):
- `id`: "iron_sword", `display_name`: "Iron Sword", `item_type`: EQUIPMENT, `equip_slot`: WEAPON, `attack_bonus`: 5, `buy_price`: 100, `sell_price`: 40

**Leather Armor** (`res://data/items/leather_armor.tres`):
- `id`: "leather_armor", `display_name`: "Leather Armor", `item_type`: EQUIPMENT, `equip_slot`: ARMOR, `defense_bonus`: 3, `buy_price`: 80, `sell_price`: 30

### The Complete Equip Flow

When equipping an item, the old item must return to inventory:

```gdscript
# Example: equipping from inventory (add to your equipment UI handler)
func _equip_item_on_character(character: CharacterData, item: ItemData) -> void:
    if not InventoryManager.remove_item(item):
        return

    var previous: ItemData = character.equip(item)
    if previous:
        InventoryManager.add_item(previous)
```

This three-step pattern (remove new item from inventory, equip it, add the old item back) prevents item duplication. The `equip()` method returns the old item so you always have a reference to it. If `remove_item()` returns `false`, stop before changing equipment.

### The Modifier Pattern (Looking Ahead)

Our equipment system uses simple addition: `effective_attack = base_attack + weapon.attack_bonus`. This works for Crystal Saga, but real RPGs need something more flexible. Consider: a spell that doubles your Attack for 3 turns, a poison that halves Speed, or a ring that adds +10% to all stats. Flat bonuses can't express percentages, and they don't stack cleanly with temporary buffs.

The standard solution is a **modifier system** where each modifier has two components:

- **add**: a flat bonus (e.g., +5 Attack from a sword)
- **mult**: a percentage multiplier (e.g., +0.25 for a 25% buff, -0.50 for a 50% debuff)

The formula: `final = (base + sum_of_adds) * (1.0 + sum_of_mults)`

All flat bonuses are summed first, then all percentage multipliers are applied together. This order matters: it makes percentage buffs more powerful (they multiply the total, not just the base), which is a deliberate design choice.

Each modifier gets a **unique ID**. This solves the stacking problem: two different +5 ATK swords stack (different IDs), but casting the same buff spell twice doesn't (same ID overwrites the previous instance).

We won't build this system for Crystal Saga; the simple `get_effective_*()` approach is sufficient. But if you later add status effects (Module 26 roadmap), buff/debuff spells, or set bonuses, here is what the core `Modifier` shape looks like in GDScript:

```gdscript
# Sketch for future buff/debuff/gear scaling (not needed for Crystal Saga)
var _modifiers: Dictionary = {}  # id -> {stat: "attack", add: 5, mult: 0.25}

func compute_stat(stat_name: String, base_value: int) -> int:
    var add_sum: float = 0.0
    var mult_sum: float = 0.0
    for mod in _modifiers.values():
        if mod.stat == stat_name:
            add_sum += mod.add
            mult_sum += mod.mult
    return int((base_value + add_sum) * (1.0 + mult_sum))
```

It lets equipment, spells, status effects, and passive abilities all feed into the same stat calculation through one unified mechanism.

```mermaid
graph TD
    Base["Base Stats\n(CharacterData .tres)"] --> Eff["Effective Stats"]
    Equip["Equipment Bonuses\n(weapon.attack_bonus)"] --> Eff
    Eff --> Battle["BattlerData\ninitialize_from_character()"]
    Buff["Temp Buffs\n(defense_boost)"] --> Combat["Combat Calculation"]
    Battle --> Combat

    style Base fill:#3498db,color:#fff
    style Equip fill:#f39c12,color:#fff
    style Buff fill:#e74c3c,color:#fff
    style Combat fill:#2ecc71,color:#fff
```

### Battle Integration

Update BattlerData to use effective stats:

```gdscript
func initialize_from_character() -> void:
    if not character_data:
        return
    # Use current_hp/current_mp if set (carries over between battles)
    # Fall back to max values for the first battle or after a full heal
    current_hp = character_data.current_hp if character_data.current_hp > 0 else character_data.max_hp
    current_mp = character_data.current_mp if character_data.current_mp > 0 else character_data.max_mp
    current_attack = character_data.get_effective_attack()
    current_defense = character_data.get_effective_defense()
    current_speed = character_data.get_effective_speed()
```

> **Note:** This ensures HP/MP carries over between battles. Module 18's Victory state syncs `battler.current_hp` back to `character_data.current_hp` after each fight. Without this check, the party would heal to full after every battle.

> **Spiral:** Back in Module 14, `BattlerData.initialize_from_character()` read `character_data.attack` directly. Swapping those three lines to `get_effective_*()` connects the new equipment layer straight into turn order and combat math.

Now equipping a better sword directly increases damage in battle.

### Equipment UI

Like `QuestLog` in Module 20, `EquipmentPanel` will be instanced inside `Node2D` area maps that scroll with `Camera2D`, so wrap its `PanelContainer` in a `CanvasLayer` (`layer = 20`) to keep it anchored to the screen.

Create `res://ui/equipment/equipment_panel.tscn`:

```
EquipmentPanel (CanvasLayer, layer = 20)
└── Panel (PanelContainer, centered)
    └── VBox (VBoxContainer)
        ├── Header (HBoxContainer)
        │   ├── PrevButton (Button: "<")
        │   ├── NameLabel (Label)
        │   └── NextButton (Button: ">")
        ├── StatsLabel (RichTextLabel)
        └── Slots (VBoxContainer)
            ├── WeaponButton (Button: "Weapon: None")
            ├── ArmorButton (Button: "Armor: None")
            ├── AccessoryButton (Button: "Accessory: None")
            └── UnequipAllButton (Button: "Unequip All")
```

Set `Panel`'s **Anchors Preset** to **Center** and give it a **Custom Minimum Size** such as `Vector2(360, 220)`.

Save the script as `res://ui/equipment/equipment_panel.gd` and attach it to the `EquipmentPanel` root node:

```gdscript
extends CanvasLayer
## Equipment management for a party member.

signal equipment_changed

var _members: Array[CharacterData] = []
var _member_index: int = 0
var _character: CharacterData

@onready var _prev_button: Button = $Panel/VBox/Header/PrevButton
@onready var _name_label: Label = $Panel/VBox/Header/NameLabel
@onready var _next_button: Button = $Panel/VBox/Header/NextButton
@onready var _stats_label: RichTextLabel = $Panel/VBox/StatsLabel
@onready var _weapon_button: Button = $Panel/VBox/Slots/WeaponButton
@onready var _armor_button: Button = $Panel/VBox/Slots/ArmorButton
@onready var _accessory_button: Button = $Panel/VBox/Slots/AccessoryButton
@onready var _unequip_all_button: Button = $Panel/VBox/Slots/UnequipAllButton


func show_character(character: CharacterData) -> void:
    _character = character
    _refresh()


func _refresh() -> void:
    if not _character:
        return
    _name_label.text = _character.display_name + " (Lv. " + str(_character.level) + ")"
    _stats_label.text = (
        "HP: " + str(_character.max_hp) +
        "  ATK: " + str(_character.get_effective_attack()) +
        "  DEF: " + str(_character.get_effective_defense()) +
        "  SPD: " + str(_character.get_effective_speed())
    )
    _weapon_button.text = "Weapon: " + (_character.equipped_weapon.display_name if _character.equipped_weapon else "(none)")
    _armor_button.text = "Armor: " + (_character.equipped_armor.display_name if _character.equipped_armor else "(none)")
    _accessory_button.text = "Accessory: " + (_character.equipped_accessory.display_name if _character.equipped_accessory else "(none)")
    var multiple := _members.size() > 1
    _prev_button.disabled = not multiple
    _next_button.disabled = not multiple
```

### Slot Selection and Item Swapping

When the player clicks a slot button, show equipable items from inventory and allow swapping. We also wire the `<` / `>` buttons so the player can switch between Aiden and Lira, plus an **Unequip All** button that exercises `CharacterData.unequip()` and returns gear to `InventoryManager`:

```gdscript
func _ready() -> void:
    visible = false
    process_mode = Node.PROCESS_MODE_ALWAYS
    _prev_button.pressed.connect(_cycle_member.bind(-1))
    _next_button.pressed.connect(_cycle_member.bind(1))
    _weapon_button.pressed.connect(_on_slot_pressed.bind(ItemData.EquipSlot.WEAPON))
    _armor_button.pressed.connect(_on_slot_pressed.bind(ItemData.EquipSlot.ARMOR))
    _accessory_button.pressed.connect(_on_slot_pressed.bind(ItemData.EquipSlot.ACCESSORY))
    _unequip_all_button.pressed.connect(_on_unequip_all_pressed)


func open_from_pause() -> void:
    _members = PartyManager.get_members()
    if _members.is_empty():
        return
    _member_index = clampi(_member_index, 0, _members.size() - 1)
    show_character(_members[_member_index])
    visible = true
    get_tree().paused = true
    _weapon_button.grab_focus()


func close() -> void:
    visible = false
    get_tree().paused = false


func _unhandled_input(event: InputEvent) -> void:
    if visible and event.is_action_pressed("ui_cancel"):
        close()
        get_viewport().set_input_as_handled()


func _cycle_member(delta: int) -> void:
    if _members.is_empty():
        return
    _member_index = posmod(_member_index + delta, _members.size())
    show_character(_members[_member_index])


func _on_unequip_all_pressed() -> void:
    if not _character:
        return
    for slot in [ItemData.EquipSlot.WEAPON, ItemData.EquipSlot.ARMOR, ItemData.EquipSlot.ACCESSORY]:
        var removed := _character.unequip(slot)
        if removed:
            InventoryManager.add_item(removed)
    _refresh()
    equipment_changed.emit()


func _on_slot_pressed(slot: ItemData.EquipSlot) -> void:
    # Get equipable items for this slot from inventory
    var equipable: Array = []
    for entry in InventoryManager.get_all_items():
        var entry_item: ItemData = entry.item
        if entry_item.item_type == ItemData.ItemType.EQUIPMENT and entry_item.equip_slot == slot:
            equipable.append(entry_item)

    if equipable.is_empty():
        print("No equipment for this slot in inventory.")
        return

    # Simple approach: equip the first matching item.
    # A full UI would show a selection list with stat comparisons.
    var item: ItemData = equipable[0]
    if not InventoryManager.remove_item(item):
        print("Could not equip " + item.display_name + ": item is no longer in inventory.")
        return

    var previous: ItemData = _character.equip(item)
    if previous:
        InventoryManager.add_item(previous)

    _refresh()
    equipment_changed.emit()
```

> **Note:** For a more polished experience, replace the "equip first item" logic with a popup list showing all matching items, their stats, and the stat difference compared to the current equipment. The inventory grid pattern from Module 12 works well for this.

We are not creating an accessory item in this module, so the new Accessory button will usually show `(none)` for now. That is expected. The point is to keep the teaching UI aligned with the `CharacterData` slot model you just added.

After creating the scene, instance `equipment_panel.tscn` into each gameplay scene (`Willowbrook`, `Whisperwood`, and `CrystalCavern`) as a direct child of the root, set it hidden by default, and add each instance to the `equipment_panels` group in the **Groups** dock (formerly the **Node** tab in older 4.x releases). Module 25's `PauseMenu` will open it through `open_from_pause()`, the same pattern used for `InventoryScreen` and `QuestLog`.

### Out-of-Battle Consumables

Module 12 had a temporary consumable path because the party roster did not exist yet. Now replace that temporary handler with a targeted API that heals a selected party member:

```gdscript
# Add to InventoryManager after PartyManager exists.
func use_item_on_member(item: ItemData, member: CharacterData) -> bool:
    if not item or not member:
        return false
    if item.item_type != ItemData.ItemType.CONSUMABLE:
        return false
    if item.hp_restore <= 0 and item.mp_restore <= 0:
        return false

    # Module 9 treats current_hp/current_mp == 0 as "uninitialized (start at max)".
    var start_hp: int = member.current_hp if member.current_hp > 0 else member.max_hp
    var start_mp: int = member.current_mp if member.current_mp > 0 else member.max_mp
    var needs_hp: bool = item.hp_restore > 0 and start_hp < member.max_hp
    var needs_mp: bool = item.mp_restore > 0 and start_mp < member.max_mp
    if not needs_hp and not needs_mp:
        return false

    if not remove_item(item):
        return false

    member.current_hp = mini(start_hp + item.hp_restore, member.max_hp)
    member.current_mp = mini(start_mp + item.mp_restore, member.max_mp)
    return true
```

Notice that `start_hp` check! Because Module 9 uses `0` as the uninitialized sentinel for `current_hp` and `current_mp`, calling `min(member.current_hp + item.hp_restore, ...)` directly on a fresh hero before battle would overwrite full HP (`120`) down to `50`. Resolving the sentinel first—and bailing out if the target is already at max—keeps both fresh heroes and wounded veterans safe.

For a polished UI, let the player pick the target from `PartyManager.get_members()`. For this tutorial slice, selecting the first party member is acceptable as long as the healing goes through `use_item_on_member()` instead of placeholder print logic.

Now wire it into the inventory screen. Open `_use_consumable()` (the Module 12 placeholder) and replace its `InventoryManager.use_item(item)` line so the heal actually lands on a party member:

```gdscript
func _use_consumable(item: ItemData) -> void:
    if PartyManager.get_members().is_empty():
        return
    InventoryManager.use_item_on_member(item, PartyManager.get_members()[0])
```

The empty-party guard bails out before anyone has joined, so the call is safe, and `use_item_on_member()` only consumes the item when the heal actually goes through.

### Equipment Comparison: The PredictStats Pattern

Every JRPG shop and equipment screen answers the same question: "would this item make me stronger or weaker?" Showing red/green arrows next to stats is standard UX. The pattern for computing this is called **PredictStats**: calculate what the character's stats *would be* if they equipped a candidate item, without actually equipping it.

```gdscript
func predict_equip(candidate: ItemData) -> Dictionary:
    ## Returns a stat diff: positive values = improvement, negative = worse.
    ## Does NOT modify the character.
    var current_atk := get_effective_attack()
    var current_def := get_effective_defense()
    var current_spd := get_effective_speed()

    # Temporarily swap
    var slot := candidate.equip_slot
    var old_item: ItemData = null
    match slot:
        ItemData.EquipSlot.WEAPON:
            old_item = equipped_weapon
            equipped_weapon = candidate
        ItemData.EquipSlot.ARMOR:
            old_item = equipped_armor
            equipped_armor = candidate
        ItemData.EquipSlot.ACCESSORY:
            old_item = equipped_accessory
            equipped_accessory = candidate

    var diff := {
        attack = get_effective_attack() - current_atk,
        defense = get_effective_defense() - current_def,
        speed = get_effective_speed() - current_spd,
    }

    # Restore original equipment
    match slot:
        ItemData.EquipSlot.WEAPON:
            equipped_weapon = old_item
        ItemData.EquipSlot.ARMOR:
            equipped_armor = old_item
        ItemData.EquipSlot.ACCESSORY:
            equipped_accessory = old_item

    return diff
```

Usage in a shop or equipment UI:

```gdscript
var diff := character.predict_equip(iron_sword)
# diff = { attack = 5, defense = 0, speed = -1 }
# Display: ATK +5 (green arrow), DEF no change, SPD -1 (red arrow)
```

The key insight is the **temporarily swap, measure, restore** pattern. It reuses your existing `get_effective_*()` methods rather than duplicating the calculation logic. This means if you later add modifier stacking or set bonuses, the prediction stays accurate automatically.

## The Shop System

Secret of Mana's weapon shops in each town are progression gates disguised as stores. The player earns gold from battles and spends it on the next tier of weapons, creating a satisfying loop where exploration and combat feed back into power growth. Shops give the player agency over their build (do you buy a better sword for your fighter or a magic robe for your mage first?) and they anchor towns as meaningful destinations.

<figure>
  <img src="images/concepts/willowbrook-inn-shop.jpg" alt="16-bit pixel-art concept mockup of a timber-framed Willowbrook shop and inn interior showing potions and swords on an oak counter, a shopkeeper, Aiden and Lira browsing supplies, and a warm hearth inn corner" width="960" height="536" loading="lazy">
  <figcaption>Visual target for Willowbrook's shop and inn: gear and consumables on the counter turn hard-won dungeon gold into party upgrades, while the inn hearth restores HP and MP between runs.</figcaption>
</figure>

### ShopData Resource

Save as `res://resources/shop_data.gd`:

```gdscript
extends Resource
class_name ShopData
## Defines what a shop sells.

@export var shop_name: String = ""
@export var items_for_sale: Array[ItemData] = []
```

Create `res://data/shops/willowbrook_shop.tres`:
- Items: Potion, Ether, Iron Sword, Leather Armor

### Shop UI

Create `res://ui/shop/shop_ui.tscn`:

```
ShopUI (CanvasLayer, layer = 15)
└── Panel (PanelContainer, centered)
    └── Margin (MarginContainer)
        └── VBox (VBoxContainer)
            ├── ModeTabs (HBoxContainer)
            │   ├── BuyButton (Button: "Buy")
            │   └── SellButton (Button: "Sell")
            ├── ItemList (VBoxContainer)
            └── GoldLabel (Label: "Gold: 0")
```

Save the script as `res://ui/shop/shop_ui.gd`:

```gdscript
extends CanvasLayer
## Shop interface for buying and selling items.

signal shop_closed

var _shop_data: ShopData
var _mode: String = "buy"
var _refresh_token: int = 0

@onready var _buy_button: Button = $Panel/Margin/VBox/ModeTabs/BuyButton
@onready var _sell_button: Button = $Panel/Margin/VBox/ModeTabs/SellButton
@onready var _item_list: VBoxContainer = $Panel/Margin/VBox/ItemList
@onready var _gold_label: Label = $Panel/Margin/VBox/GoldLabel


func _ready() -> void:
    # Must process while paused so the shop can receive input
    process_mode = Node.PROCESS_MODE_ALWAYS
    visible = false
    _buy_button.pressed.connect(_set_mode.bind("buy"))
    _sell_button.pressed.connect(_set_mode.bind("sell"))


func _unhandled_input(event: InputEvent) -> void:
    if visible and event.is_action_pressed("ui_cancel"):
        close_shop()
        get_viewport().set_input_as_handled()


func open_shop(shop_data: ShopData) -> void:
    _shop_data = shop_data
    _mode = "buy"
    visible = true
    get_tree().paused = true
    _refresh()


func close_shop() -> void:
    visible = false
    get_tree().paused = false
    shop_closed.emit()


func _refresh() -> void:
    if not _shop_data or not is_inside_tree():
        return
    _refresh_token += 1
    var token := _refresh_token

    for child in _item_list.get_children():
        child.queue_free()

    await get_tree().process_frame
    if token != _refresh_token or not is_inside_tree() or not visible:
        return

    _gold_label.text = "Gold: " + str(InventoryManager.gold)
    _buy_button.disabled = _mode == "buy"
    _sell_button.disabled = _mode == "sell"

    if _mode == "buy":
        _refresh_buy_list()
    else:
        _refresh_sell_list()

    if _item_list.get_child_count() > 0:
        await get_tree().process_frame
        if token != _refresh_token or not is_inside_tree() or not visible or _item_list.get_child_count() == 0:
            return
        _item_list.get_child(0).grab_focus()
    elif _mode == "sell":
        _buy_button.grab_focus()


func _set_mode(mode: String) -> void:
    _mode = mode
    _refresh()


func _refresh_buy_list() -> void:
    for item in _shop_data.items_for_sale:
        var button := Button.new()
        button.text = item.display_name + " - " + str(item.buy_price) + "g"
        if InventoryManager.gold < item.buy_price:
            button.disabled = true
        button.pressed.connect(_buy_item.bind(item))
        _item_list.add_child(button)


func _refresh_sell_list() -> void:
    for entry in InventoryManager.get_all_items():
        var item: ItemData = entry.item
        if item.sell_price <= 0:
            continue
        var button := Button.new()
        button.text = item.display_name + " x" + str(entry.count) + " - " + str(item.sell_price) + "g"
        button.pressed.connect(_sell_item.bind(item))
        _item_list.add_child(button)


func _buy_item(item: ItemData) -> void:
    if InventoryManager.spend_gold(item.buy_price):
        InventoryManager.add_item(item)
        print("Bought " + item.display_name + "!")
        _refresh()


func _sell_item(item: ItemData) -> void:
    if InventoryManager.remove_item(item):
        InventoryManager.add_gold(item.sell_price)
        print("Sold " + item.display_name + "!")
        _refresh()
```

Let's unpack why `ShopUI` is structured this way:

- **Pause-safe processing:** Setting `process_mode = Node.PROCESS_MODE_ALWAYS` lets buttons, `_unhandled_input()`, and `process_frame` continue working while `get_tree().paused = true` freezes enemies and the player.
- **Atomic buy/sell transactions:** `_buy_item()` checks `spend_gold()` *before* calling `add_item()`, and `_sell_item()` checks `remove_item()` *before* `add_gold()`. Just like `_equip_item_on_character()`, ordering the debit before the credit guarantees you never mint free items or gold.
- **Active tab state:** Disabling the currently active mode button (`_buy_button.disabled = _mode == "buy"`) gives a free visual indicator and prevents redundant refreshes. If Sell mode opens on an empty sellable inventory, focus jumps back to `_buy_button` so keyboard/gamepad players never get stranded on a disabled button.

> **Note:** Notice our `CanvasLayer` layer budget across Crystal Saga: `10` for `DialogueBox`, `15` for `ShopUI`, `20` for `InventoryScreen` / `QuestLog` / `EquipmentPanel`, `30` for Module 22's `SaveSlotDialog`, `50` for Module 25's `PauseMenu`, and `100` for `SceneManager`'s fade overlay. Assigning explicit tiers prevents modal overlays from accidentally hiding behind each other.

> **Spiral:** Remember `InventoryScreen` from Module 12? Both `ShopUI` and `EquipmentPanel` use the same `CanvasLayer` + `get_tree().paused = true` + `PROCESS_MODE_ALWAYS` contract so the world stays frozen behind every menu.

### Connecting the Shopkeeper

The shopkeeper branch in `_on_npc_interacted()` above already routes to `_open_shop()`. Here is that helper plus the close-signal cleanup:

```gdscript
func _open_shop(shop_data: ShopData) -> void:
    _shop_ui.open_shop(shop_data)
    if not _shop_ui.shop_closed.is_connected(_on_shop_closed):
        _shop_ui.shop_closed.connect(_on_shop_closed, CONNECT_ONE_SHOT)


func _on_shop_closed() -> void:
    var player := get_tree().get_first_node_in_group("player")
    if player and player.has_method("end_interaction"):
        player.end_interaction()
```

Every modal UI opened from an NPC needs this close-signal cleanup path. Dialogue completion, shop close, and later custom menus all have to end the player's `INTERACT` state or the player can remain frozen after the UI disappears.

### The Innkeeper

The innkeeper is simpler, just a dialogue choice that costs gold and heals the party:

```gdscript
func _handle_inn(npc: NPC) -> void:
    var speaker: String = npc.npc_data.display_name if npc.npc_data else "Innkeeper"
    var lines := _make_lines(speaker, [
        "Rest for the night? That'll be 10 gold.",
    ])
    # Add a choice to the last line
    lines[0].choices = ["Yes (10g)", "No thanks"]
    _dialogue_box.start_dialogue(lines)
    var choice: int = await _dialogue_box.choice_made

    if choice == 0:  # Yes
        # Module 11's _on_choice_pressed() already closed the prompt (emitting
        # dialogue_finished) before emitting choice_made, so re-hold INTERACT
        # while the follow-up line plays.
        var player := get_tree().get_first_node_in_group("player")
        if player and player.has_method("start_interaction"):
            player.start_interaction()

        if InventoryManager.spend_gold(10):
            for member in PartyManager.get_members():
                member.current_hp = member.max_hp
                member.current_mp = member.max_mp
            _dialogue_box.start_dialogue(_make_lines(speaker, ["Rest well, traveler."]))
        else:
            _dialogue_box.start_dialogue(_make_lines(speaker, ["Seems you're a bit short."]))
        await _dialogue_box.dialogue_finished
```

Look closely at why `await _dialogue_box.dialogue_finished` lives *inside* `if choice == 0:`. Remember from Module 11 that `DialogueBox._on_choice_pressed()` closes the choice box and emits `dialogue_finished` *before* emitting `choice_made`. That means when the player picks `"No thanks"` (`choice == 1`), `dialogue_finished` has already fired (and `willowbrook.gd`'s `_on_dialogue_finished()` has already called `player.end_interaction()`). If we awaited `dialogue_finished` outside the `if`, `"No thanks"` would hang the coroutine waiting for a signal that already happened. Putting the follow-up `await` strictly inside `if choice == 0:` keeps both branches deadlock-free.

> **See:** [Singletons (Autoload)](https://docs.godotengine.org/en/stable/tutorials/scripting/singletons_autoload.html). PartyManager is a new autoload. This guide covers the autoload pattern.

> **See:** [GUI containers](https://docs.godotengine.org/en/stable/tutorials/ui/gui_containers.html). VBoxContainer and PanelContainer are used for the equipment and shop UIs.

> **See:** [Resources](https://docs.godotengine.org/en/stable/tutorials/scripting/resources.html). ShopData and CharacterData equipment slots both use the Resource pattern.

## Autoload Reference Card

| Autoload | Module | Purpose |
|----------|--------|---------|
| SceneManager | 7 | Scene transitions with fade effects |
| InventoryManager | 12 | Item storage, add/remove, signals |
| GameManager | 20 | Game flags, world state tracking |
| QuestManager | 20 | Quest tracking, objective checking |
| **PartyManager** | **21** | **Party roster, recruitment, stats** |

```mermaid
graph TD
    subgraph Root["Persistent autoloads under /root"]
        direction TB
        SM["SceneManager\nModule 7"]
        IM["InventoryManager\nModule 12"]
        GM["GameManager\nModule 20"]
        QM["QuestManager\nModule 20"]
        PM["PartyManager\nModule 21"]
    end

    Scene["Current gameplay scene\nswapped at runtime"]

    GM -->|"flag_changed"| QM
    QM -->|"quest XP"| PM
    QM -->|"gold & items"| IM
    PM -->|"provides roster to"| Scene
    SM -->|"transitions"| Scene

    style SM fill:#e74c3c,color:#fff
    style IM fill:#e67e22,color:#fff
    style GM fill:#2ecc71,color:#fff
    style QM fill:#27ae60,color:#fff
    style PM fill:#3498db,color:#fff
```

## Engineering Contract

`PartyManager` owns the runtime party roster (`members`), exposing `add_member()`, `remove_member()`, `get_members()`, `get_member_by_id()`, and `award_xp_to_party()`. Equipping always removes the new item from `InventoryManager` before mutating `CharacterData`, then returns any displaced item to inventory; if `remove_item()` fails, equipment stays unchanged so gear is never duplicated or created for free. `get_members()` returns a shallow copy of the roster array, while the `CharacterData` objects inside it remain live runtime instances.

## Engine Gotcha

Pausing with `get_tree().paused = true` freezes all nodes whose `process_mode` is `Inherit` or `Pausable`. Shop and equipment UI roots (and any `CanvasLayer` modal that must respond while paused) need `process_mode = Node.PROCESS_MODE_ALWAYS`, and `await` coroutines driven by `DialogueBox.choice_made` must match the signal order of `DialogueBox._on_choice_pressed()` so a canceled branch never awaits a `dialogue_finished` that already fired.

## What We've Learned

- **PartyManager** autoload tracks the roster of party members.
- **PartyManager.award_xp_to_party()** lets quest rewards reuse the same level-up path battles already use.
- **Recruitment** is triggered by dialogue + game flags, and the NPC becomes a party member.
- **Equipment** modifies effective stats. `get_effective_attack()` = base + weapon bonus.
- **PredictStats pattern:** temporarily swap equipment, measure the difference, restore the original. This lets shop and equipment UIs show green/red stat comparison arrows without committing the change.
- **The modifier pattern** (looking ahead): equipment bonuses, spell buffs, and status effects can all feed into stats through a unified `add`/`mult` modifier system. Not needed for Crystal Saga's scope, but essential for larger RPGs.
- **Equip/unequip** removes the new item from inventory first, then equips it, then returns the old item. If removal fails, equipment does not change.
- **Shops** use a ShopData resource listing items with prices.
- **The inn** is a dialogue choice that costs gold and restores HP/MP.
- All these systems build on previous modules: Resources (Module 9), dialogue (Module 11), inventory (Module 12), flags (Module 20).

## What You Should See

- Talking to Lira once introduces her, and the second conversation recruits her into the party
- The equipment panel shows the selected character's stats plus weapon, armor, and accessory slots. The accessory slot will stay `(none)` until you add an accessory item later
- Equipping a sword increases ATK in the stats display and in battle
- The shopkeeper opens a buy/sell menu with prices and sell values
- The innkeeper offers rest for 10 gold and heals the party
- Lira appears in battle as a second party member once she joins

## Next Module

All game systems are in place. In **Module 22: Save and Load**, we'll persist everything (position, inventory, quests, party, equipment, flags) to JSON files, with save crystals in the world and multiple save slots.
