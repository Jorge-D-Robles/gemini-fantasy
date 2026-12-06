# Module 1: The Journey Begins

## What We're Building

By the end of this module, you'll have Godot installed, a brand new project created, and a crisp sprite displayed on screen. It's not much to look at yet, but it gives you the exact feedback loop (edit, run, inspect) that every system in **Crystal Saga** relies on.

More importantly, you'll build the core mental model for **how Godot thinks about games**: as trees of small, single-purpose building blocks called nodes, composed into reusable scenes. Every mechanic we write in this series, from overworld movement and NPC dialogue to turn-based combat and inventory menus, is just a different arrangement of nodes in a scene tree.

<figure>
  <img src="images/concepts/willowbrook-town.jpg" alt="16-bit pixel-art concept mockup of Willowbrook village featuring timber-framed cottages, cobblestone paths meeting at a central stone fountain, flower beds, wooden fences, surrounding willow and oak trees, and the hero speaking with an elder" width="960" height="536" loading="lazy">
  <figcaption>Crystal Saga's starting village, Willowbrook — the kind of tile-based world you'll assemble out of nodes and scenes in Part II.</figcaption>
</figure>

## What is Godot?

Godot is a free, open-source game engine for 2D and 3D games. It runs on Windows, macOS, and Linux, and exports to desktop, mobile, and the web. Development began in 2007, the engine was open-sourced in 2014, and its 2D toolset has matured rapidly since.

For building a 2D JRPG, Godot fits naturally for three reasons:

1. **First-class 2D support.** Unlike engines that bolt 2D onto a 3D world and ask you to ignore the Z axis, Godot has a dedicated 2D rendering and physics pipeline. Pixel-snapped rendering, tile maps, sprite animation, and 2D collisions work out of the box.

2. **GDScript.** Godot's built-in scripting language looks like Python with static typing and engine-aware syntax baked in (`@export`, `@onready`, `signal`). Autocompletion, inline API docs (`F1`), and breakpoint debugging work immediately with zero external IDE setup.

3. **Scene composition.** Think of Godot's scenes like UI components in React or a typed DOM subtree. A town is a scene. A battle screen is a scene. An NPC is a scene. A dialogue box is a scene. Each component owns its internal nodes and exposes properties and events to its parent.

> **See:** [Introduction to Godot](https://docs.godotengine.org/en/stable/getting_started/introduction/introduction_to_godot.html), the official overview of the engine's capabilities and design philosophy.

## Installing Godot

Go to [godotengine.org/download](https://godotengine.org/download) and download the standard **Godot 4.6.2** release. This series is written and verified against Godot 4.6.2. Older Godot 4.x releases share most concepts, but dock names, default settings, and a few APIs shift between minor versions, so treat 4.6.2 as your baseline.

A few download notes:

- **Choose the standard version**, not the .NET version (the .NET build adds C# support; we are using GDScript).
- Godot ships as a single self-contained binary with no installer. On macOS, drag it to Applications; on Windows or Linux, extract it wherever you like.
- The download is small (around 60 to 80 MB) and launches in seconds.

Open Godot and you'll land in the **Project Manager**.

## Creating a New Project

The Project Manager creates, imports, and organizes your local Godot projects.

1. Click **+ Create** (or **New Project** in older layouts).
2. **Project Name:** Type `CrystalSaga`.
3. **Project Path:** Pick a parent folder on disk; Godot creates a `CrystalSaga` subdirectory inside it.
4. **Renderer:** Select **Mobile**. Both Forward+ and Mobile use modern GPU backends (Vulkan, Metal, or Direct3D 12), and Mobile trims heavyweight 3D lighting features we won't touch in a 2D JRPG. Pixel-art crispness comes from the texture filtering and viewport stretch settings we configure later in this module, not from the renderer choice alone. One tradeoff to keep in mind: neither Mobile nor Forward+ exports to web browsers, so switch to **Compatibility** (OpenGL) in Project Settings if you ever want an HTML5 build or need to target very old GPUs.
5. Click **Create & Edit**.

> **See:** [Creating and importing projects](https://docs.godotengine.org/en/stable/tutorials/editor/project_manager.html), covering project creation options and Project Manager settings.

The editor opens. Take a quick look around; if you've used a modern IDE, the layout will feel familiar once you map each panel to its job.

## The Editor Interface

Don't try to memorize every button today. Every panel earns its keep over the next few modules:

<figure>
  <img src="diagrams/m01-editor-docks.svg" alt="Spatial schematic of Godot 4.6.2's five main editor docks: Scene dock at top-left, FileSystem dock at bottom-left, 2D Viewport in the center, Inspector on the right, and Output and Debugger panels along the bottom" width="800" height="848" loading="lazy">
  <figcaption>Godot 4.6.2's default editor layout maps cleanly to familiar IDE panels: tree structure on the left, live canvas in the center, properties on the right, and runtime diagnostics below.</figcaption>
</figure>

### The Viewport (center)

Your live canvas for arranging visual nodes, like an interactive layout preview. At the top-center are workspace tabs: **2D**, **3D**, **Script**, and **AssetLib**. Since Crystal Saga is 2D, click **2D** if it isn't already selected.

### The Scene Dock (top-left)

Shows the **scene tree**, the runtime-style hierarchy of nodes in the open scene (think of a component inspector or DOM tree). Right now it prompts you to create a root node. When your game is running, this dock also gains **Local** and **Remote** tabs so you can inspect the live in-memory node tree.

### The Inspector (right)

Displays every editable property on the currently selected node or resource: transforms, textures, collision shapes, and any `@export` variables your own scripts expose.

### The FileSystem Dock (bottom-left)

Your project file explorer, rooted at `res://`. Scripts, scenes, images, and audio all live here. Always rename, move, or delete project files through this dock rather than your OS shell so Godot keeps its internal references intact.

### The Output & Debugger Panels (bottom)

**Output** is your `print()` console (stdout). Right next to it sits the **Debugger** tab, which gives you breakpoints, call stacks, variable inspection, and performance monitors once we attach scripts in Module 2.

<figure>
  <img src="images/editor/editor-workspace-overview.png" alt="Real Godot 4.7.2 editor window showing the Scene dock at top-left, FileSystem dock at bottom-left, center Script workspace with 2D and 3D tabs above, Inspector with Signals and Groups tabs on the right, and the Output and Debugger tabs at the bottom" width="1280" height="802" loading="lazy">
  <figcaption>A real Godot Editor window in action: Scene and FileSystem docks on the left, the center workspace switcher (<strong>2D</strong>, <strong>3D</strong>, <strong>Script</strong>), <strong>Inspector / Signals / Groups</strong> on the right, and <strong>Output / Debugger / Audio</strong> along the bottom. (Captured in Godot 4.7.2; Godot 4.6.2 labels the top-right tab <strong>AssetLib</strong> instead of <strong>Asset Store</strong>.)</figcaption>
</figure>

> **See:** [First look at Godot's interface](https://docs.godotengine.org/en/stable/getting_started/introduction/first_look_at_the_editor.html), the official walkthrough of every editor workspace and dock.

## Nodes: The Building Blocks

Here's the mental model that unlocks the entire engine:

**Everything in a Godot scene is a node.**

Each node class does one focused job well:

| Node Type | What It Does |
|-----------|-------------|
| `Sprite2D` | Displays a 2D texture |
| `Camera2D` | Controls what portion of the 2D world the player sees |
| `CharacterBody2D` | A 2D body moved by code with collision response |
| `CollisionShape2D` | Defines a geometric hitbox for a physics body or area |
| `Label` | Displays UI text |
| `AudioStreamPlayer` | Plays sound effects or music |
| `TileMapLayer` | Renders a grid of 2D tiles |
| `AnimatedSprite2D` | Plays frame-based sprite animations |

Rather than inheriting from a giant `GameObject` god-class, you **compose** behavior by nesting nodes as children. A playable character in Crystal Saga isn't one monolithic class; it's a tiny tree of four nodes working together:

```
CharacterBody2D (handles movement and collision)
├── Sprite2D (displays the character's image)
├── CollisionShape2D (defines the hitbox)
└── Camera2D (makes the viewport follow the character)
```

This is Godot's core design rule: **composition over inheritance**.

> **See:** [Nodes and Scenes](https://docs.godotengine.org/en/stable/getting_started/step_by_step/nodes_and_scenes.html), the official guide to nodes, trees, and composition.

```mermaid
graph TD
    subgraph "Everything is a Node"
        Node["Node (base)"]
        Node2D["Node2D\n(2D transform)"]
        Control["Control\n(UI layout)"]
        Sprite["Sprite2D"]
        CB2D["CharacterBody2D"]
        Area["Area2D"]
        Label["Label"]
        Panel["PanelContainer"]

        Node --> Node2D
        Node --> Control
        Node2D --> Sprite
        Node2D --> CB2D
        Node2D --> Area
        Control --> Label
        Control --> Panel
    end

    style Node fill:#4a90d9,color:#fff
    style Node2D fill:#7b68ee,color:#fff
    style Control fill:#e67e22,color:#fff
```

## Scenes: Reusable Node Trees

When you arrange nodes into a tree and save it to disk, that file is a **scene** (`.tscn`).

If you're used to web or application engineering, think of a `.tscn` file as a **reusable component definition**:

- A scene can be **instanced** inside another scene, just like mounting `<Player />` inside `<Willowbrook />`.
- In the parent scene's tree, an instanced scene collapses into a single node with its internal children encapsulated.
- Scenes compose recursively. Your town scene holds multiple NPC scene instances; each NPC scene holds its own sprite, body, and detection area.

That maps cleanly onto JRPG architecture:

```
Town Scene
├── TileMapLayer (the ground and buildings)
├── Player (a scene instance)
├── NPC_Shopkeeper (a scene instance)
├── NPC_Innkeeper (a scene instance)
└── ExitZone (triggers scene change to the forest)
```

Because each scene is self-contained, the NPC doesn't care whether it lives in a town or a dungeon, and you can test any scene in complete isolation before wiring it into the world.

> **See:** [Nodes and scene instances](https://docs.godotengine.org/en/stable/tutorials/scripting/nodes_and_scene_instances.html), the official guide to scene instancing and composition.

## Your First Scene: A Sprite on Screen

Time to put pixels on screen. We'll build a temporary Part I sandbox scene (`main.tscn`) with a single `Sprite2D` so we have a clean testbed for GDScript in Module 2 before creating our reusable `Player` scene in Module 3.

### Step 1: Create the Root Node

In the **Scene** dock (top-left), click **2D Scene**. Godot creates a `Node2D` root, a generic 2D transform node. Double-click `Node2D` and rename it `Main`.

### Step 2: Add a Sprite

With `Main` selected, click the **+** button at the top-left of the Scene dock (or press `Ctrl+A` / `Cmd+A` on macOS) to open **Create New Node**. Search for `Sprite2D` and click **Create**:

```
Main (Node2D)
└── Sprite2D
```

### Step 3: Give It a Texture

We don't have character art yet, so we'll use Godot's built-in `icon.svg`.

1. Select `Sprite2D` in the Scene dock.
2. In the **Inspector**, find **Texture** (`<empty>`).
3. Click the slot, choose **Load**, and select `icon.svg` (or drag `icon.svg` from the **FileSystem** dock onto **Texture**).

The Godot icon appears in the viewport. Scroll to zoom, and hold middle-click (or Space+drag) to pan.

### Step 4: Position It

With `Sprite2D` selected, expand **Transform** in the Inspector and set:

- **Position:** `x: 320`, `y: 180`

Because `Sprite2D.centered` defaults to `true`, `(320, 180)` places the center of the sprite in the exact center of the `640x360` viewport we're about to configure. (UI `Control` nodes work the opposite way, anchoring from top-left `(0, 0)`, which we'll cover in Part III.)

### Step 5: Save the Scene

Press `Ctrl+S` (`Cmd+S` on macOS) and save as `res://main.tscn`.

> **Note:** Godot saves scenes as `.tscn` (text scene) and data assets as `.tres` (text resource). You will also notice Godot generating `.import` files next to textures/audio and `.uid` sidecar files (introduced in Godot 4.4+) next to scripts. Commit `.import` and `.uid` files to Git: they store import metadata and stable unique IDs so asset references don't break when you reorganize folders in the FileSystem dock.

## Setting the Main Scene

When you press Run Project, Godot launches whichever scene is configured as the **Main Scene**.

If none is set yet, pressing `F5` prompts you to pick one; click **Select Current** to lock in `main.tscn`. You can also set or inspect it manually:

1. Open **Project → Project Settings**.
2. Go to **General → Application → Run → Main Scene**.
3. Set it to `res://main.tscn`.

> **Spiral:** `res://` is Godot's virtual root for your project repository. Every asset and script path you load from the project uses `res://`. In **Module 22 (Save and Load)**, you'll meet its writable counterpart `user://`, which maps to each player's OS-specific save data directory.

## Running the Project

Press **F5** (`Cmd+B` on macOS) or click the **Run Project** button (▶) in the top-right toolbar.

A window opens showing the Godot icon against a neutral gray background. Right now you are seeing Godot's default 1152×648 window and smooth (`Linear`) texture filter, so the icon looks slightly soft. We'll dial in crisp 1280×720 pixel-art scaling in the very next section.

Close the window or press **F8** (`Cmd+.` on macOS) to stop the process.

> **Note:** While the game runs, the **Scene** dock switches to show **Local** (your saved `.tscn` source) and **Remote** (the live nodes in the running process). Tweaking properties in **Remote** lets you experiment at runtime without modifying disk files, while toggling **Debug → Synchronize Scene Changes** (or **Synchronize Script Changes**) pushes **Local** editor changes live into the running window.

### A Note on the Play Buttons

| Button | Shortcut | What It Does |
|--------|----------|-------------|
| ▶ Run Project | `F5` (`Cmd+B` on macOS) | Runs the configured Main Scene |
| ▶ Run Current Scene | `F6` (`Cmd+R` on macOS) | Runs whichever scene tab is currently open in the editor |
| ▶ Run Specific Scene | `Ctrl+Shift+F5` (`Cmd+Shift+R` on macOS) | Lets you pick any scene to launch |
| ⏹ Stop | `F8` (`Cmd+.` on macOS) | Terminates the running game |

You can customize any binding under **Editor → Editor Settings → Shortcuts**.

**F6 (Run Current Scene)** is one of Godot's best productivity tools: when you're building a battle screen or dialogue box later, you won't need to play from the title screen to test it. Just hit `F6` to boot that scene directly.

## Project Settings for Pixel Art

Before writing code, let's lock in the resolution and filtering settings that give pixel-art JRPGs crisp edges.

Open **Project → Project Settings** and flip on the **Advanced Settings** toggle in the top-right corner. Godot hides window overrides and default texture filtering until Advanced Settings is enabled.

### Display Settings

Under **Display → Window → Size**:
- **Viewport Width:** `640`
- **Viewport Height:** `360`
- **Window Width Override:** `1280`
- **Window Height Override:** `720`

Under **Display → Window → Stretch**:
- **Mode:** `canvas_items`
- **Aspect:** `keep` (the default; keeps our 16:9 proportions with clean letterboxing if the player resizes the window)

> **Note:** `640x360` is our logical coordinate space (exactly half of 1280×720 and a clean integer factor of 1080p/1440p/4K). Why `canvas_items` instead of `viewport` stretch? `viewport` renders everything into a 640×360 buffer and scales the final bitmap, which keeps sprites pixel-locked but makes fonts chunky. `canvas_items` scales the 2D canvas transform to match the window (exactly 2x at 1280×720), giving us crisp sprites alongside sharp UI text in Part III.

> **Spiral:** Remember this `640x360` coordinate space when we design our DialogueBox, InventoryScreen, and `CanvasLayer` UI overlays in Part III: every UI layout will be authored for 640×360 and scaled up cleanly by `canvas_items`.

### Texture Filtering

Under **Rendering → Textures → Canvas Textures**:
- **Default Texture Filter:** `Nearest`

Godot defaults to `Linear` (bilinear filtering), which blurs pixels whenever textures scale. `Nearest` preserves sharp pixel edges across every sprite and tilemap in the project.

> **Warning:** If your sprites or tiles ever look blurry or smeared when running the game, check **Default Texture Filter** first. Leaving it on `Linear` is the #1 cause of muddy pixel art in Godot.

Press **F5** (`Cmd+B` on macOS) to run again. A 1280×720 window opens, and the Godot icon renders razor-sharp in the center.

## Engineering Contract

After this setup, Crystal Saga owns a clean project shell (`project.godot` and `res://main.tscn`) configured for `640x360` pixel-art rendering in **Godot 4.6.2**. There is no global runtime state or custom script surface yet, and assets remain purely editor-owned. Pressing `F5` must launch the starter scene cleanly with zero import or runtime errors before we start scripting in Module 2.

## Engine Gotcha

Minor Godot 4.x updates can shift default Project Settings, dock layouts, and `.import` metadata. Keep this series pinned to **Godot 4.6.2** so every UI path and behavior matches what you see on screen.

## What We've Learned

- **Godot 4.6.2** pairs a purpose-built 2D engine with GDScript and a compositional scene architecture.
- **Nodes** are single-purpose building blocks; you build complex entities by composing child nodes rather than deep inheritance.
- **Scenes** (`.tscn`) are saved, reusable node trees (analogous to UI component definitions) that can be instanced inside other scenes.
- The **Scene dock** shows your node tree (with **Local** and **Remote** views while running), the **Inspector** edits properties, **FileSystem** manages `res://` files alongside `.import`/`.uid` metadata, and **Output**/**Debugger** handle logs and breakpoints.
- **F5** runs the Main Scene; **F6** runs the currently open scene in isolation.
- Pixel-art scaling uses a `640x360` viewport, `1280x720` window override, `canvas_items` stretch mode (`keep` aspect), and `Nearest` default texture filtering.

## What You Should See

When you press **F5** (`Cmd+B` on macOS):
- A 1280×720 window opens
- The Godot icon appears centered on the neutral gray/blue background with crisp edges
- Zero errors or warnings appear in the **Output** panel

If the window stays at 1152×648 or the sprite looks soft, verify that **Advanced Settings** is toggled on in Project Settings so you can see **Display → Window → Size → Window Width/Height Override** and **Rendering → Textures → Canvas Textures → Default Texture Filter** (`Nearest`). If the window is blank, confirm **Application → Run → Main Scene** points to `res://main.tscn`.

## Next Module

We have a crisp sprite on screen, but right now it's a static image. In **Module 2: GDScript for Programmers**, we'll attach our first script, unpack how Godot's engine loop and node lifecycle work, wire up the Input Map, and move the sprite around with keyboard input.
