#!/usr/bin/env python3
"""Automated Godot 4 compiler, tutorial-parity, and headless runtime verifier for Crystal Saga."""

from __future__ import annotations

import argparse
import os
import re
import shutil
import subprocess
import sys
from pathlib import Path


REPO_ROOT = Path(__file__).resolve().parents[2]
TUTORIAL_DIR = REPO_ROOT / "tutorial"
DEFAULT_PROJECT = REPO_ROOT / "reference" / "crystal-saga"

# Part I sandbox files and the Part II town tileset replaced by the harness overworld atlas.
SANDBOX_OR_REPLACED_PATHS = {
    "res://main.gd",
    "res://main.tscn",
    "res://sprite_2d.gd",
    "res://tilesets/town_tiles.png",
    "res://tilesets/town_tileset.tres",
}

# Intermediate exports intentionally superseded by a later module's schema.
SUPERSEDED_EXPORTS = {
    # Module 09 NPCData.dialogue_lines is replaced by Module 11 NPCData.dialogue: Array[DialogueLine].
    ("resources/npc_data.gd", "dialogue_lines"),
}

# Conceptual / anti-pattern / standalone tool blocks that are not part of the runtime game scripts.
CONCEPTUAL_BLOCK_MARKERS = (
    "# BAD",
    "# WRONG",
    "# Anti-pattern",
    "# BUG:",
    "# Logic-driven",
    "# Data-driven",
    "# Sketch for future",
    "class_name BattleCommand",
    "func compute_stat(",
    "@tool",
)

REQUIRED_AUTOLOADS = (
    "GameManager",
    "InventoryManager",
    "QuestManager",
    "PartyManager",
    "SaveManager",
    "MusicManager",
    "SceneManager",
    "PauseMenu",
)

HEADER_NAME_HINTS = {
    "GameManager": "autoloads/game_manager.gd",
    "InventoryManager": "autoloads/inventory_manager.gd",
    "QuestManager": "autoloads/quest_manager.gd",
    "PartyManager": "autoloads/party_manager.gd",
    "SaveManager": "autoloads/save_manager.gd",
    "MusicManager": "autoloads/music_manager.gd",
    "SceneManager": "autoloads/scene_manager.gd",
    "PauseMenu": "ui/pause_menu/pause_menu.gd",
    "DialogueBox": "ui/dialogue_box/dialogue_box.gd",
    "TargetSelect": "ui/battle/target_select.gd",
    "MagicMenu": "ui/battle/magic_menu.gd",
    "BattleMenu": "ui/battle/battle_menu.gd",
    "EquipmentPanel": "ui/equipment/equipment_panel.gd",
    "InventoryScreen": "ui/inventory/inventory_screen.gd",
    "QuestLog": "ui/quest_log/quest_log.gd",
    "ShopUI": "ui/shop/shop_ui.gd",
    "SaveSlotDialog": "ui/save_slot_dialog/save_slot_dialog.gd",
    "SettingsPanel": "ui/settings/settings_panel.gd",
    "BattleManager": "systems/battle/battle_manager.gd",
    "VictoryState": "systems/battle/states/victory_state.gd",
    "DefeatState": "systems/battle/states/defeat_state.gd",
    "CharacterData": "resources/character_data.gd",
    "BattlerData": "resources/battler_data.gd",
}

ERROR_PATTERNS_DUMMY_AUDIO = (
    re.compile(r"^ERROR:(?!.*resources still in use at exit)"),
    re.compile(r"SCRIPT ERROR:"),
    re.compile(r"Parse Error:"),
    re.compile(r"VERIFY FAIL:"),
    re.compile(r"FAILED:"),
    re.compile(r"Failed to load resource"),
)

ERROR_PATTERNS_STRICT = (
    re.compile(r"^ERROR:"),
    re.compile(r"SCRIPT ERROR:"),
    re.compile(r"Parse Error:"),
    re.compile(r"VERIFY FAIL:"),
    re.compile(r"FAILED:"),
    re.compile(r"Failed to load resource"),
)

# GDScript compiler warnings we refuse to tolerate in tutorial/reference code.
WARNING_PATTERNS = (
    re.compile(r"at: GDScript::"),
    re.compile(r"STATIC_CALLED_ON_INSTANCE"),
    re.compile(r"SHADOWED_VARIABLE"),
    re.compile(r"CONFUSABLE_LOCAL_DECLARATION"),
    re.compile(r"INTEGER_DIVISION"),
    re.compile(r"UNUSED_PARAMETER"),
    re.compile(r"UNUSED_PRIVATE_CLASS_VARIABLE"),
    re.compile(r"UNUSED_VARIABLE"),
    re.compile(r"UNUSED_SIGNAL"),
    re.compile(r"UNREACHABLE_CODE"),
    re.compile(r"NARROWING_CONVERSION"),
    re.compile(r"UNSAFE_"),
)

RES_PATH_RE = re.compile(r"res://[a-zA-Z0-9_./-]+\.(?:gdshader|gd|tscn|tres|ogg|wav|png)\b")
GDSCRIPT_BLOCK_RE = re.compile(r"```gdscript\n(.*?)```", re.S)
SHADER_BLOCK_RE = re.compile(r"```(?:glsl|gdshader|shader)\n(.*?)```", re.S)
GD_PATH_RE = re.compile(r"(?:res://)?([a-zA-Z0-9_/-]+\.gd)\b")
SHADER_UNIFORM_RE = re.compile(r"^(instance\s+)?uniform\s+(\w+)\s+(\w+)\b", re.M)
IMPERATIVE_TOP_LEVEL_RE = re.compile(r"^(?:if|for|while|match|return|await|pass)\b", re.M)


def _is_class_declaration_block(text: str) -> bool:
    """Return True when top-level lines contain only class-scope declarations (not function-body snippets)."""
    if re.search(r"^(?:extends|class_name)\b", text, re.M):
        return True
    if IMPERATIVE_TOP_LEVEL_RE.search(text):
        return False
    has_structural_decl = False
    for line in text.splitlines():
        s = line.strip()
        if not s or s.startswith("#") or s.startswith(")"):
            continue
        if line[0] in (" ", "\t"):
            continue
        if not re.match(r"^(?:extends|class_name|enum|const|signal|@|var|static\s+func|func)\b", s):
            return False
        if re.match(r"^(?:extends|class_name|enum|const|signal|@export|@onready|static\s+func|func)\b", s):
            has_structural_decl = True
    if has_structural_decl:
        return True
    # Allow property-only snippets explicitly annotated as class property additions (e.g. "# Add to ...").
    first_lines = "\n".join(text.splitlines()[:2])
    return bool(re.search(r"#\s*(?:Add|Equipment slots|[a-zA-Z0-9_/-]+\.gd\b)", first_lines, re.I))


def parse_gd_api(text: str) -> dict:
    ext_match = re.search(r"^extends\s+([A-Za-z0-9_\"./:]+)", text, re.M)
    cn_match = re.search(r"^class_name\s+(\w+)", text, re.M)
    enums: dict[str, list[str]] = {}
    for name, body in re.findall(r"^enum\s+(\w+)\s*\{([^}]*)\}", text, re.M | re.S):
        vals = [
            entry.strip().split("=")[0].strip()
            for entry in body.split(",")
            if entry.strip() and not entry.strip().startswith("#")
        ]
        enums[name] = vals

    consts: set[str] = set(re.findall(r"^const\s+(\w+)\b", text, re.M))

    signals: dict[str, tuple[int, list[str]]] = {}
    for name, sig in re.findall(r"^signal\s+(\w+)(\([^)]*\))?", text, re.M):
        params = [p.strip() for p in (sig or "").strip("()").split(",") if p.strip()]
        types = [p.split(":", 1)[1].strip() if ":" in p else "" for p in params]
        signals[name] = (len(params), types)

    exports: dict[str, str] = {}
    for name, type_ann in re.findall(
        r"^@export(?:_[a-z_]+(?:\([^)]*\))?)?\s+var\s+(\w+)\s*(?::\s*([^=\n]*))?",
        text,
        re.M,
    ):
        exports[name] = (type_ann or "").split("#")[0].strip()

    public_vars: dict[str, str] = {}
    if _is_class_declaration_block(text):
        for name, type_ann in re.findall(
            r"^var\s+([a-zA-Z]\w*)\s*(?::\s*([^=\n]*))?",
            text,
            re.M,
        ):
            public_vars[name] = (type_ann or "").split("#")[0].strip()

    funcs: dict[str, tuple[int, int, str]] = {}
    for name, sig, ret_type in re.findall(
        r"^(?:static\s+)?func\s+([a-zA-Z]\w*)\s*(\([^)]*\))\s*(?:->\s*([^:\n]+))?:",
        text,
        re.M | re.S,
    ):
        raw_params = [p.strip() for p in sig.strip("()").split(",") if p.strip()]
        required = sum(1 for p in raw_params if "=" not in p)
        funcs[name] = (required, len(raw_params), (ret_type or "").split("#")[0].strip())

    return {
        "extends": ext_match.group(1) if ext_match else None,
        "class_name": cn_match.group(1) if cn_match else None,
        "enums": enums,
        "consts": consts,
        "signals": signals,
        "exports": exports,
        "vars": public_vars,
        "funcs": funcs,
    }


def _resolve_block_target(
    code: str,
    prefix: str,
    api: dict,
    ref_files: dict[str, dict],
    cn_map: dict[str, str],
    base_map: dict[str, list[str]],
    last_heading: str = "",
) -> str | None:
    if api["class_name"] and api["class_name"] in cn_map:
        return cn_map[api["class_name"]]

    head = "\n".join(code.splitlines()[:4])
    path_in_head = GD_PATH_RE.search(head)
    if path_in_head:
        cand = path_in_head.group(1)
        if cand in ref_files:
            return cand
        base = Path(cand).name
        if base in base_map and len(base_map[base]) == 1:
            return base_map[base][0]

    # Inspect only the immediately preceding paragraph (never crossing a heading or prior code fence).
    last_fence = prefix.rfind("```")
    local_prefix = prefix[last_fence + 3 :] if last_fence != -1 else prefix
    heading_splits = re.split(r"\n#{1,6}\s+", local_prefix)
    local_section = heading_splits[-1]
    paragraphs = [p.strip() for p in re.split(r"\n\s*\n", local_section) if p.strip()]
    prev_para = paragraphs[-1] if paragraphs else ""

    matches = list(GD_PATH_RE.finditer(prev_para))
    if matches:
        cand = matches[-1].group(1)
        if cand in ref_files:
            return cand
        base = Path(cand).name
        if base in base_map and len(base_map[base]) == 1:
            return base_map[base][0]

    # Check the nearest markdown heading for an explicit .gd path (e.g. "### GameManager (`res://autoloads/game_manager.gd`)").
    heading_path = GD_PATH_RE.search(last_heading)
    if heading_path:
        cand = heading_path.group(1)
        if cand in ref_files:
            return cand
        base = Path(cand).name
        if base in base_map and len(base_map[base]) == 1:
            return base_map[base][0]

    # Match explicit target attribution phrases in the code header (e.g. "Autoload as QuestManager",
    # "accessible as SaveManager", "# Add to InventoryManager", "# In BattleManager").
    for hint, rel in HEADER_NAME_HINTS.items():
        if re.search(
            rf"(?:Autoload as|accessible as|Add to|In|on)\s+{re.escape(hint)}\b",
            head,
            re.I,
        ):
            return rel

    # Match uniquely identified script snippets in tutorial sections before generic paragraph hints.
    if "target_selected" in api["signals"] and "show_targets" in api["funcs"]:
        return "ui/battle/target_select.gd"
    if "dialogue_started" in api["signals"] and "start_dialogue" in api["funcs"]:
        return "ui/dialogue_box/dialogue_box.gd"
    if "build_turn_queue" in api["funcs"] and "get_next_battler" in api["funcs"]:
        return "systems/battle/battle_manager.gd"
    if "open_shop" in api["funcs"] and "close_shop" in api["funcs"]:
        return "ui/shop/shop_ui.gd"
    if "open_from_pause" in api["funcs"] and "refresh" in api["funcs"] and "Quest Log" in last_heading:
        return "ui/quest_log/quest_log.gd"
    if "open_from_pause" in api["funcs"] and "open" in api["funcs"] and "close" in api["funcs"]:
        return "ui/inventory/inventory_screen.gd"
    if "open_from_pause" in api["funcs"] and ("EquipmentPanel" in local_section or "Slot Selection" in last_heading):
        return "ui/equipment/equipment_panel.gd"
    if "predict_equip" in api["funcs"] or "level_up" in api["funcs"] or "equip" in api["funcs"]:
        return "resources/character_data.gd"
    if "initialize_from_character" in api["funcs"]:
        return "resources/battler_data.gd"
    if (
        ("State" in api["enums"] and set(api["enums"]["State"]) >= {"IDLE", "WALK", "INTERACT", "DISABLED"})
        or {"set_disabled", "start_interaction", "end_interaction"}.issubset(api["funcs"])
    ):
        return "player/player.gd"
    if api["extends"] == "BattleState" and "Battle won" in head:
        return "systems/battle/states/victory_state.gd"

    # Match explicit class/manager references in the immediately preceding paragraph.
    para_hints = [
        rel
        for hint, rel in HEADER_NAME_HINTS.items()
        if re.search(rf"\b{re.escape(hint)}\b", prev_para)
    ]
    if len(set(para_hints)) == 1:
        return para_hints[0]

    return None


def verify_tutorial_parity(project: Path, tutorial_dir: Path = TUTORIAL_DIR) -> tuple[list[str], dict[str, int]]:
    errors: list[str] = []
    modules = sorted(tutorial_dir.glob("[0-9][0-9]_*.md"))
    if len(modules) != 30:
        errors.append(f"Expected 30 numbered tutorial modules in {tutorial_dir}, found {len(modules)}")

    # 1. Verify all res:// paths taught in tutorial/01..30 exist in reference/crystal-saga/.
    res_refs: dict[str, set[str]] = {}
    for mod in modules:
        text = mod.read_text(encoding="utf-8")
        for res_path in RES_PATH_RE.findall(text):
            if res_path in SANDBOX_OR_REPLACED_PATHS:
                continue
            res_refs.setdefault(res_path, set()).add(mod.name)

    for res_path, mods in sorted(res_refs.items()):
        rel = res_path[len("res://") :]
        if not (project / rel).exists():
            errors.append(f"Missing referenced asset/script {res_path} (from {', '.join(sorted(mods))})")

    # 2. Verify project.godot registers all 8 tutorial autoloads and each target file exists.
    proj_text = (project / "project.godot").read_text(encoding="utf-8")
    autoload_section = re.search(r"\[autoload\]\n(.*?)(?:\n\[|\Z)", proj_text, re.S)
    registered_autoloads: dict[str, str] = {}
    if autoload_section:
        for line in autoload_section.group(1).splitlines():
            m = re.match(r'^(\w+)="\*?(res://[^"]+)"$', line.strip())
            if m:
                registered_autoloads[m.group(1)] = m.group(2)
    for name in REQUIRED_AUTOLOADS:
        if name not in registered_autoloads:
            errors.append(f"project.godot missing required autoload {name}")
        else:
            rel = registered_autoloads[name][len("res://") :]
            if not (project / rel).exists():
                errors.append(f"project.godot autoload {name} target missing: {registered_autoloads[name]}")

    # 3. Parse all reference GDScript files and compare against tutorial/05..30 API contracts.
    ref_files: dict[str, dict] = {}
    for p in sorted(project.rglob("*.gd")):
        if ".godot" in p.parts or "tests" in p.parts:
            continue
        rel = p.relative_to(project).as_posix()
        ref_files[rel] = parse_gd_api(p.read_text(encoding="utf-8"))

    cn_map = {info["class_name"]: rel for rel, info in ref_files.items() if info["class_name"]}
    base_map: dict[str, list[str]] = {}
    for rel in ref_files:
        base_map.setdefault(Path(rel).name, []).append(rel)

    verified_scripts: set[str] = set()
    checked_blocks = 0

    for mod in modules:
        mod_num = int(mod.name[:2])
        if mod_num <= 4:
            continue
        text = mod.read_text(encoding="utf-8")
        for match in GDSCRIPT_BLOCK_RE.finditer(text):
            code = match.group(1)
            if any(marker in code for marker in CONCEPTUAL_BLOCK_MARKERS):
                continue
            api = parse_gd_api(code)
            if not (
                api["class_name"]
                or api["enums"]
                or api["consts"]
                or api["signals"]
                or api["exports"]
                or api["vars"]
                or api["funcs"]
            ):
                continue

            if api["class_name"] and api["class_name"] not in cn_map:
                errors.append(
                    f"{mod.name}: missing class_name {api['class_name']} in reference project"
                )

            prefix = text[max(0, match.start() - 1200) : match.start()]
            headings = re.findall(r"^#{1,6}\s+(.+)$", text[: match.start()], re.M)
            last_heading = headings[-1] if headings else ""
            target = _resolve_block_target(code, prefix, api, ref_files, cn_map, base_map, last_heading)
            if not target or target not in ref_files:
                continue

            checked_blocks += 1
            verified_scripts.add(target)
            ref = ref_files[target]

            if api["extends"] and ref["extends"] and api["extends"] != ref["extends"]:
                errors.append(
                    f"{mod.name} -> {target}: extends mismatch "
                    f"(tutorial={api['extends']}, ref={ref['extends']})"
                )

            if api["class_name"] and ref["class_name"] != api["class_name"]:
                errors.append(
                    f"{mod.name} -> {target}: class_name mismatch (tutorial={api['class_name']}, ref={ref['class_name']})"
                )

            for enum_name, enum_vals in api["enums"].items():
                if enum_name not in ref["enums"]:
                    errors.append(f"{mod.name} -> {target}: missing enum {enum_name}")
                else:
                    for val in enum_vals:
                        if val not in ref["enums"][enum_name]:
                            errors.append(f"{mod.name} -> {target}: enum {enum_name} missing member {val}")

            for const_name in sorted(api["consts"]):
                if const_name not in ref["consts"]:
                    errors.append(f"{mod.name} -> {target}: missing const {const_name}")

            for sig_name, (sig_arity, sig_types) in api["signals"].items():
                if sig_name not in ref["signals"]:
                    errors.append(f"{mod.name} -> {target}: missing signal {sig_name}")
                else:
                    ref_arity, ref_types = ref["signals"][sig_name]
                    if ref_arity != sig_arity:
                        errors.append(
                            f"{mod.name} -> {target}: signal {sig_name} arity mismatch "
                            f"(tutorial={sig_arity}, ref={ref_arity})"
                        )
                    elif sig_types != ref_types and all(sig_types) and all(ref_types):
                        errors.append(
                            f"{mod.name} -> {target}: signal {sig_name} parameter type mismatch "
                            f"(tutorial={sig_types}, ref={ref_types})"
                        )

            for exp_name, exp_type in api["exports"].items():
                if (target, exp_name) in SUPERSEDED_EXPORTS:
                    continue
                if exp_name not in ref["exports"]:
                    errors.append(f"{mod.name} -> {target}: missing @export var {exp_name}")
                elif exp_type and ref["exports"][exp_name] != exp_type:
                    errors.append(
                        f"{mod.name} -> {target}: @export var {exp_name} type mismatch "
                        f"(tutorial={exp_type}, ref={ref['exports'][exp_name] or '<inferred>'})"
                    )

            for var_name, var_type in api["vars"].items():
                if var_name not in ref["vars"] and var_name not in ref["exports"]:
                    errors.append(f"{mod.name} -> {target}: missing public var {var_name}")
                else:
                    ref_var_type = ref["vars"].get(var_name, ref["exports"].get(var_name, ""))
                    if var_type and ref_var_type and var_type != ref_var_type:
                        errors.append(
                            f"{mod.name} -> {target}: var {var_name} type mismatch "
                            f"(tutorial={var_type}, ref={ref_var_type})"
                        )

            for fn_name, (fn_req, fn_max, fn_ret) in api["funcs"].items():
                if fn_name not in ref["funcs"]:
                    errors.append(f"{mod.name} -> {target}: missing public func {fn_name}()")
                else:
                    ref_req, ref_max, ref_ret = ref["funcs"][fn_name]
                    if not (ref_req <= fn_req and ref_max >= fn_max):
                        errors.append(
                            f"{mod.name} -> {target}: func {fn_name}() arity mismatch "
                            f"(tutorial={fn_req}..{fn_max}, ref={ref_req}..{ref_max})"
                        )
                    elif fn_ret and ref_ret and fn_ret != ref_ret:
                        errors.append(
                            f"{mod.name} -> {target}: func {fn_name}() return type mismatch "
                            f"(tutorial={fn_ret}, ref={ref_ret})"
                        )

    # 4. Verify Module 29 shader uniform contracts against reference/crystal-saga/shaders/*.gdshader.
    mod29 = tutorial_dir / "29_shaders_and_particles.md"
    checked_shaders = 0
    if mod29.exists():
        m29_text = mod29.read_text(encoding="utf-8")
        for match in SHADER_BLOCK_RE.finditer(m29_text):
            shader_code = match.group(1)
            prefix = m29_text[max(0, match.start() - 300) : match.start()]
            shader_ref = re.search(r"res://(shaders/[a-zA-Z0-9_]+\.gdshader)", prefix)
            if not shader_ref:
                continue
            rel_shader = shader_ref.group(1)
            shader_file = project / rel_shader
            if not shader_file.exists():
                errors.append(f"29_shaders_and_particles.md: missing shader {rel_shader}")
                continue
            checked_shaders += 1
            ref_shader_text = shader_file.read_text(encoding="utf-8")
            tut_uniforms = {
                (bool(inst), utype, uname)
                for inst, utype, uname in SHADER_UNIFORM_RE.findall(shader_code)
            }
            ref_uniforms = {
                (bool(inst), utype, uname)
                for inst, utype, uname in SHADER_UNIFORM_RE.findall(ref_shader_text)
            }
            for u in sorted(tut_uniforms - ref_uniforms):
                qual = "instance uniform" if u[0] else "uniform"
                errors.append(f"29_shaders_and_particles.md -> {rel_shader}: missing {qual} {u[1]} {u[2]}")

    stats = {
        "res_paths": len(res_refs),
        "autoloads": len(REQUIRED_AUTOLOADS),
        "scripts_verified": len(verified_scripts),
        "blocks_checked": checked_blocks,
        "shaders_checked": checked_shaders,
    }
    return errors, stats


def find_godot(explicit: str | None) -> str:
    if explicit:
        return explicit
    env_bin = os.environ.get("GODOT_BIN")
    if env_bin and Path(env_bin).exists():
        return env_bin
    on_path = shutil.which("godot") or shutil.which("godot4")
    if on_path:
        return on_path
    mac_app = Path("/Applications/Godot.app/Contents/MacOS/Godot")
    if mac_app.exists():
        return str(mac_app)
    raise SystemExit("Could not locate Godot 4 binary. Pass --godot or set GODOT_BIN.")


def run_step(cmd: list[str], timeout: int = 120) -> subprocess.CompletedProcess[str]:
    return subprocess.run(
        cmd,
        stdout=subprocess.PIPE,
        stderr=subprocess.STDOUT,
        text=True,
        timeout=timeout,
    )


def scan_output(output: str, strict_leaks: bool = False) -> tuple[list[str], list[str]]:
    patterns = ERROR_PATTERNS_STRICT if strict_leaks else ERROR_PATTERNS_DUMMY_AUDIO
    errors: list[str] = []
    warnings: list[str] = []
    for line in output.splitlines():
        if any(p.search(line) for p in patterns):
            errors.append(line)
        if any(p.search(line) for p in WARNING_PATTERNS):
            warnings.append(line)
    return errors, warnings


def main() -> int:
    parser = argparse.ArgumentParser(description="Verify Crystal Saga reference project with Godot 4.")
    parser.add_argument("--godot", default=None, help="Path to Godot 4 binary")
    parser.add_argument("--project", default=str(DEFAULT_PROJECT), help="Path to Godot project directory")
    parser.add_argument("--skip-import", action="store_true", help="Skip initial --import pass")
    parser.add_argument("--parity-only", action="store_true", help="Run only static tutorial-to-reference parity checks")
    parser.add_argument("--audio-driver", default=None, help="Godot audio driver (e.g. CoreAudio; enables strict exit leak checks)")
    parser.add_argument("--verbose", action="store_true", help="Print full Godot output")
    args = parser.parse_args()

    project = Path(args.project).resolve()
    if not (project / "project.godot").exists():
        print(f"Error: project.godot not found in {project}", file=sys.stderr)
        return 2

    print("Step 1/3: Checking tutorial-to-reference API, path, autoload, and shader parity...")
    parity_errors, parity_stats = verify_tutorial_parity(project)
    if parity_errors:
        print("Tutorial-to-reference parity check failed!", file=sys.stderr)
        for err in parity_errors:
            print(f"  - {err}", file=sys.stderr)
        return 1
    print(
        f"  Parity OK ({parity_stats['res_paths']} res:// paths, "
        f"{parity_stats['autoloads']} autoloads, "
        f"{parity_stats['scripts_verified']} scripts / {parity_stats['blocks_checked']} code blocks, "
        f"{parity_stats['shaders_checked']} shaders)."
    )
    if args.parity_only:
        return 0

    godot = find_godot(args.godot)
    ver = run_step([godot, "--version"])
    print(f"Using Godot: {godot} ({ver.stdout.strip()})")

    if not args.skip_import:
        print("Step 2/3: Importing resources and validating project...")
        imp = run_step([godot, "--headless", "--debug", "--path", str(project), "--import"])
        if args.verbose:
            print(imp.stdout)
        imp_errors, imp_warnings = scan_output(imp.stdout)
        if imp.returncode != 0 or imp_errors or imp_warnings:
            print("Import/compile step failed!", file=sys.stderr)
            for line in imp_errors + imp_warnings:
                print(f"  {line}", file=sys.stderr)
            if not (imp_errors or imp_warnings):
                print(imp.stdout, file=sys.stderr)
            return 1

    print("Step 3/3: Running headless compilation + runtime integration suite...")
    test_cmd = [godot, "--headless", "--debug"]
    strict_leaks = False
    if args.audio_driver:
        test_cmd.extend(["--audio-driver", args.audio_driver])
        strict_leaks = args.audio_driver.lower() != "dummy"
    test_cmd.extend(["--path", str(project), "res://tests/verification_runner.tscn"])
    test = run_step(test_cmd)
    if args.verbose:
        print(test.stdout)

    errors, warnings = scan_output(test.stdout, strict_leaks=strict_leaks)
    passed_marker = "ALL VERIFICATION CHECKS PASSED" in test.stdout

    if test.returncode != 0 or errors or warnings or not passed_marker:
        print("Godot verification failed!", file=sys.stderr)
        if errors:
            print("Errors:", file=sys.stderr)
            for line in errors:
                print(f"  {line}", file=sys.stderr)
        if warnings:
            print("Compiler Warnings:", file=sys.stderr)
            for line in warnings:
                print(f"  {line}", file=sys.stderr)
        if not errors and not warnings:
            print(test.stdout, file=sys.stderr)
        return 1

    for line in test.stdout.splitlines():
        if line.startswith("===") or "ALL VERIFICATION CHECKS PASSED" in line:
            print(line)
    return 0


if __name__ == "__main__":
    sys.exit(main())
