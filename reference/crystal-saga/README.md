# Crystal Saga — Playable Reference Project (Modules 01–30)

This directory contains the complete, playable Godot 4 reference project for the 30-module **Crystal Saga** JRPG tutorial series in [`../../tutorial/`](../../tutorial/).

## Opening & Playing in Godot 4

1. Open Godot 4 (4.6+ / 4.7.2) and import `reference/crystal-saga/project.godot`.
2. Press **F5** (Play Project) to boot into the Title Screen (`res://ui/title_screen/title_screen.tscn`).

### Controls

- **Move:** Arrow keys or `W`/`A`/`S`/`D`
- **Interact / Confirm:** `E`, `Space`, or `Enter`
- **Inventory:** `I` or `Tab`
- **Pause / Cancel / Skip Cutscene:** `Escape`

## Included Curriculum Systems

- **3 harness-scaffolded TileMapLayer areas:** Willowbrook (hub village with Elder Maren, Fynn, Lira recruitment, Outfitters shop, and Inn), Whisperwood (forest trail + Lost Pendant chest), and Crystal Cavern (4-room dungeon with random encounter zones, treasure room, Save Crystal, locked Boss Door, and Crystal Guardian awakening cutscene).
- **8 Autoloads:** `GameManager`, `InventoryManager`, `QuestManager`, `PartyManager`, `SaveManager`, `MusicManager`, `SceneManager`, `PauseMenu`.
- **Turn-based Battle System:** 7-state `BattleStateMachine`, speed turn order, elemental `AbilityData` spells, `MagicMenu`, `StatusEffect` ticks (Poison, Regen, Stun, ATK/DEF buffs), `AIController`, XP/leveling, `hit_flash.gdshader` (`instance uniform`), `dissolve.gdshader`, and self-cleaning `GPUParticles2D` `SpellBurst`.

## Automated Verification

Run the headless Godot 4 compiler + runtime integration test suite from the repository root:

```bash
python3 tutorial/tools/verify_godot.py
```
