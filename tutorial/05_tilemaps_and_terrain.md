# Module 5: The Overworld: TileMaps and Terrain

## What We Have So Far

A Player scene (CharacterBody2D with sprite and collision) that moves with keyboard input and handles physics. But the world is empty, just a blank screen.

## What We're Building This Module

The town of **Willowbrook**, Crystal Saga's starting village. We'll build it using Godot's TileMapLayer system: painting ground, paths, buildings, and water onto a grid, with collision so the player can't walk through walls.

By the end, you'll have a real place to explore.

## How TileMaps Work: A Conceptual Model

Imagine drawing the entire overworld of Chrono Trigger as a single image. It would be enormous in memory, painful to edit without redrawing entire houses, and impossible to collide with unless you painted invisible walls on top by hand. Tilemaps solve all three problems with the **flyweight pattern**: the game stores each 16×16 tile texture once inside a shared palette and stamps references to those tiles across a grid. Widening a road takes seconds because you only repaint a few cells, and marking a wall tile solid once makes every wall in the game block the player automatically.

In Godot, you build maps by stacking separate **TileMapLayer** nodes like transparent acetate sheets:

<figure>
  <img src="diagrams/m05-tilemap-layers.svg" alt="Isometric exploded stack of four TileMapLayer nodes compositing bottom to top: Ground, Detail, Objects inside YSortGroup with the Player and NPCs, and AbovePlayer canopy overhangs, all sharing town_tileset.tres" width="800" height="866" loading="lazy">
  <figcaption>Four stacked <code>TileMapLayer</code> nodes share a single <code>TileSet</code> resource while separating terrain, surface detail, Y-sorted props, and overhead canopy.</figcaption>
</figure>

The ground layer fills every cell, the detail layer adds sparse accents, the object layer holds props the player can walk behind or in front of, and the above-player layer draws over everything. This is how classic and modern 2D JRPGs alike build entire worlds out of compact sprite sheets.

> **See:** [Using TileSets](https://docs.godotengine.org/en/stable/tutorials/2d/using_tilesets.html), creating TileSet resources from tile sheets.

> **See:** [Using TileMaps](https://docs.godotengine.org/en/stable/tutorials/2d/using_tilemaps.html), painting tiles, configuring layers, and adding physics to tiles.

```mermaid
graph TD
    Sheet["Tile sheet image\n(town_tiles.png)"]
    TileSet["TileSet resource\n(town_tileset.tres)"]
    Layers["Four TileMapLayer nodes\nGround\nDetail\nObjects\nAbovePlayer"]
    Map["Willowbrook scene\npainted grid cells"]

    Sheet --> |"sliced into tiles"| TileSet
    TileSet --> |"shared by every layer"| Layers
    Layers --> |"placed into"| Map

    style Sheet fill:#95a5a6,color:#fff
    style TileSet fill:#DAA520,color:#000
    style Layers fill:#6B8E23,color:#fff
    style Map fill:#3498db,color:#fff
```

## TileMapLayer, not TileMap

You may see older tutorials reference a node called `TileMap`. That node is **deprecated** as of Godot 4.3. The replacement is `TileMapLayer`, one node per layer, instead of one node with multiple internal layers.

`TileMapLayer` is simpler to use and gives you direct control over each layer as an independent node in the scene tree. Each layer can have its own z-order, visibility toggle, and physics settings.

Throughout this tutorial, we always use `TileMapLayer`.

> **See:** [TileMapLayer](https://docs.godotengine.org/en/stable/classes/class_tilemaplayer.html), the API reference for the current tilemap node.

## Getting a Tile Sheet

To build a tilemap, you need a **tile sheet**, an image file containing all your tiles arranged in a grid.

For this tutorial, we recommend **Kenney's Tiny Town pack**, a free, public-domain tileset that includes everything we need:

1. Go to [kenney.nl/assets/tiny-town](https://kenney.nl/assets/tiny-town) and click **Download**.
2. Extract the ZIP file.
3. In the extracted folder, find `tilemap_packed.png` (at the root of the ZIP, not in a subfolder).
4. Create a `tilesets` folder in your project: right-click in the **FileSystem** dock → **New Folder** → name it `tilesets`.
5. Copy `tilemap_packed.png` into `res://tilesets/` (drag it into the FileSystem dock, or copy it into the folder on disk).
6. Rename it to `town_tiles.png` if you like, or keep the original name.

This sheet contains grass, paths, water, walls, trees, buildings, and more, all in a 16x16 grid. It's everything we need for Willowbrook.

> **Note:** If you can't download assets right now, create a minimal placeholder instead. Open any image editor, create an 80×16 PNG with five 16×16 colored squares side by side: green (`#4a7c3f`) for grass, brown (`#8b6914`) for path, blue (`#3b6bb5`) for water, gray (`#808080`) for walls, and tan (`#c4a882`) for floor. Save it as `res://tilesets/town_tiles.png`. You can swap in real art later without changing your map logic.

For Crystal Saga, we need at least these tile types:
- Grass (walkable ground)
- Path/dirt (walkable)
- Water (not walkable)
- Wall/building exterior (not walkable)
- Building interior floor (walkable)

> **Note:** Most classic JRPGs use 16×16 pixel tiles, while some use 32×32 for extra detail. We'll use **16×16** tiles for an authentic retro feel and clean scaling inside our 640×360 viewport.

## Creating the TileSet

A **TileSet** is a resource that tells Godot how to interpret your tile sheet: where each tile is, how big they are, and what properties they have (collision, animation, etc.).

### Step 1: Create the Town Scene

1. Create a new scene (Scene → New Scene).
2. Add a **Node2D** as the root. Rename it to `Willowbrook`.
3. Create the folder structure first: right-click in the **FileSystem** dock → **New Folder** → name it `scenes`. Then right-click `scenes` → **New Folder** → name it `willowbrook`. Save as `res://scenes/willowbrook/willowbrook.tscn`.

### Step 2: Add the First TileMapLayer

1. With `Willowbrook` selected, add a child **TileMapLayer** node.
2. Rename it to `Ground`.

### Step 3: Create a TileSet

1. Select the `Ground` node.
2. In the Inspector, find the **Tile Set** property.
3. Click it and choose **New TileSet**.
4. Click the TileSet resource to expand it in the **Inspector** (right panel). Find the **Tile Size** property and set it to `16x16` (or your tile size).

> **Warning:** You must set the tile size before creating an atlas source. If the tile size doesn't match your tile sheet's grid, Godot will slice the image incorrectly, and every tile coordinate will be wrong. Set it first, then add the atlas.

### Step 4: Create an Atlas Source

The TileSet panel appears at the bottom of the editor.

1. In the TileSet panel, click the **+** button to add a source.
2. Choose **Atlas**.
3. Drag your tile sheet image (`town_tiles.png`) into the **Texture** property.
4. Godot will ask if you want to **create tiles automatically**. Click **Yes**.

You should see your tile sheet with a grid overlay. Each grid cell is one tile, and Godot has created a tile entry for each one.

> **Note:** If Godot doesn't prompt you automatically, click the three-dot menu (⋮) in the TileSet panel and choose **Create Tiles in Non-Transparent Texture Regions**. If that option is unavailable or the grid lines cut across your art, double-check that the **Tile Size** in the TileSet matches your tile sheet's grid (`16×16`). Misaligned grids are the #1 tileset setup mistake.

### Step 5: Save the TileSet as an External Resource

If you leave the TileSet embedded in one layer, each additional layer gets its own separate copy. When you later add collision to a wall tile, you would have to add it in four separate TileSets (one per layer) and keeping them synchronized becomes a nightmare. Saving the TileSet as an external `.tres` file means all layers reference the same data. Change a tile's collision once, and it applies everywhere.

Right now, the TileSet is embedded inside the `Ground` node. We want to share it across multiple layers.

1. Click the dropdown arrow next to the TileSet property.
2. Choose **Save** (or **Save As**).
3. Save it to `res://tilesets/town_tileset.tres`.

Now we can assign this same TileSet to other TileMapLayer nodes.

> **Spiral:** You've just seen Godot's **Resource** sharing model in action. `TileSet` is a `Resource` (not a `Node`), so saving it as `town_tileset.tres` lets four separate `TileMapLayer` nodes point to one shared object in memory and on disk. We'll build our own custom Resource classes for items, characters, and NPCs in Module 9.

## Setting Up Multiple Layers

Add three more TileMapLayer nodes as children of `Willowbrook`:

```
Willowbrook (Node2D)
├── Ground (TileMapLayer)
├── Detail (TileMapLayer)
├── Objects (TileMapLayer)
└── AbovePlayer (TileMapLayer)
```

For each new layer:
1. Set the **Tile Set** property to your saved `town_tileset.tres` (drag it from the FileSystem dock or click Load).

The layers are drawn in tree order: `Ground` first (bottom), `AbovePlayer` last (top). The player sprite should render between `Objects` and `AbovePlayer`. We'll handle this with Y-sorting in Module 6.

### Why Four Layers?

| Layer | Purpose | Example Tiles |
|-------|---------|---------------|
| Ground | Covers every cell. The base terrain. | Grass, dirt, water, stone |
| Detail | Sparse decorations on top of ground. | Flowers, path edges, cracks |
| Objects | Things the player walks behind (lower half) or in front of (upper half). | Trees, rocks, fences, signs |
| AbovePlayer | Drawn on top of everything, including the player. | Treetop canopy, roof overhangs, bridge railings |

This layering creates depth. The player walks on the ground, behind trees, and under overhanging roofs, all without any complex rendering tricks.

```mermaid
graph TD
    G["Ground\nDrawn first: grass, paths, water"]
    D["Detail\nDrawn after ground: flowers, cracks"]
    O["Objects\nTrees, rocks, signs"]
    P["Player target layer\nY-sort arrives in Module 6"]
    AP["AbovePlayer\nDrawn last: canopy, roof overhangs"]

    G --> D
    D --> O
    O --> P
    P --> AP

    style G fill:#8B4513,color:#fff
    style D fill:#A0522D,color:#fff
    style O fill:#6B8E23,color:#fff
    style P fill:#3498db,color:#fff
    style AP fill:#4682B4,color:#fff
```

## Painting Tiles

Now for the fun part. Select a TileMapLayer node and start painting:

1. Select the `Ground` layer in the scene tree.
2. The TileMap editor panel appears at the bottom of the screen.
3. Select a tile from the tile palette (your tile sheet is shown as a grid of clickable tiles).
4. Click or click-and-drag in the viewport to paint tiles.

### Painting Tools

The TileMap editor toolbar offers several painting tools. All of them work in the **2D viewport**, not in the TileSet panel itself. Select a tile from the palette, then paint in the viewport.

| Tool | What It Does | Shortcut |
|------|-------------|----------|
| Paint | Place one tile at a time (click or drag) | Default mode |
| Line | Draw a straight line of tiles between two points | Hold **Shift** while in Paint mode |
| Rectangle | Fill a rectangular area with one drag | Hold **Ctrl+Shift** (**Cmd+Shift** on macOS) while in Paint mode |
| Bucket Fill | Fill a contiguous region with the selected tile | Separate tool button |
| Eraser | Remove tiles | **Right-click** in any mode |
| Picker | Grab a tile from the viewport to use as your brush | Hold **Ctrl** (**Cmd** on macOS) and click in Paint mode |

The Line and Rectangle modes are temporary holds, not separate tool buttons. You stay in Paint mode and hold the modifier keys when you need them. This is faster than switching tools constantly.

**Selecting multiple tiles:** In the TileSet palette at the bottom, click and drag to select a rectangular group of tiles. When you paint with a multi-tile selection, the entire group stamps down as one unit. This is how you place multi-tile objects like buildings, large trees, or decorative structures that span several cells.

**Randomization:** If you want organic variation across grass or dirt, toggle the **Random** button (the dice icon) ON in the TileMap toolbar, then select multiple tiles in the palette (**Shift+click** to add individual tiles to your selection, or **Ctrl+click** / **Cmd+click** to remove one). With Random enabled, Godot picks one of your selected tiles at random for each cell you paint. (Without the dice button toggled on, a multi-tile selection paints as a fixed stamp instead.)

**Scattering:** Set the Scattering value above 0 in the TileMap toolbar to randomly skip cells while painting. Treat this as a rough-in tool only. For Crystal Saga, final decoration should be hand-edited: a few flowers by a path, cracks near old stone, grass tufts where they make visual sense. Do not leave broad percentage-painted decoration in the finished map.

> **See:** [Using TileMaps](https://docs.godotengine.org/en/stable/tutorials/2d/using_tilemaps.html), the official guide covering all painting tools, randomization, scattering, and patterns.

### Building Willowbrook

This is the creative part. You're designing a town by painting tiles directly in the Godot editor; there's no single "right answer" and no rigid layout you must copy cell-for-cell. Think about what a small starting village looks like in the JRPGs you've played: a few buildings connected by paths, some trees and natural features, and a clear exit leading to the next area.

**Design goals for Willowbrook:**

- **Paths** that connect buildings and lead to an exit on the south edge (the player will walk to the forest in Module 7)
- **Two or three buildings** (a shop, an inn, and an elder's house are enough for now)
- **Some water** on one side, such as a pond or a stream running along an edge
- **Trees** around the perimeter to create natural boundaries and make the town feel nestled in the surrounding wilderness
- **Open space**: don't fill every cell. Leave room for the player to walk around, and leave some grass visible. Real towns have empty space.

<figure>
  <img src="images/concepts/willowbrook-town.jpg" alt="Top-down 16-bit pixel-art concept mockup of Willowbrook village showing timber-framed cottages, cobblestone paths converging on a central stone fountain, fenced flower beds, barrels, willow and oak trees, and the hero beside a village elder" width="960" height="536" loading="lazy">
  <figcaption>Visual target for Willowbrook: aim for clear walking lanes, distinct building silhouettes, a memorable town centerpiece, and open grassy breathing room rather than filling every tile.</figcaption>
</figure>

**If you've never designed a tilemap before,** here's a starter layout to work from. You can modify it freely; the goal is to give you a concrete starting point rather than a blank canvas:

```
Key: . = grass, # = path, W = water, T = tree, B = building, _ = exit

          North
    T T T T T T T T T T
    T . . . B B . . . T
    T . . . # # . . . T
    T . B B # # . . . T
    T . . . # # B B . T
    T . . . # # . . . T
    T W W . # # . . . T
    T W W . # # . . . T
    T . . . # # . . . T
    T T T T _ _ T T T T
          South (exit)
```

Place buildings as 2x2 or 3x2 clusters of wall/roof tiles. The path runs north-south through town, with branches to each building. Water sits in the west. Trees ring the perimeter. The south edge has a gap for the exit to the forest (Module 7).

**Paint it layer by layer:**

1. **Ground layer first.** Select the `Ground` layer in the scene tree. Pick a grass tile from the palette. Use **Bucket Fill** to cover a generous area (around 30×20 tiles or larger; you can always shrink it later). Now switch to the **Paint** tool, select a path or dirt tile, and paint the paths by hand. Drag them in natural shapes: a main road through town, a few branches to the buildings. Add water tiles along one edge. Press **F6** to run the scene and walk around. Adjust until it feels like a good size: not so small that it's cramped, not so large that it's empty.

2. **Objects layer.** Select the `Objects` layer. Paint buildings as rectangular clusters of wall and roof tiles. Place trees around the edges and between buildings. Add fences, signs, or rocks where they make sense. Use **Ctrl+click** (**Cmd+click** on macOS) as the Picker to grab tiles from the viewport when you want to reuse something you already placed. If your tile sheet has multi-tile objects (like a 2×2 tree), select all the tiles as a group in the palette and place them together.

3. **Detail layer.** Select the `Detail` layer. This is for the finishing touches: flowers along paths, cracks in stone, grass variations over the base ground, path border tiles that soften the edge between dirt and grass. **Keep it sparse and intentional.** Place a few details where the player's eye should go. If you use Scattering to sketch ideas, immediately hand-edit the result so the final map does not look sprayed on.

4. **AbovePlayer layer.** If you have treetop canopy tiles or roof overhangs, place them on this layer. Anything here draws on top of the player sprite, which creates the illusion of walking under trees or into doorways.

After each layer, press **F6** to run and walk around. Does it look right? Is there enough room to move? Are the buildings visible? Adjust as you go.

> **Note:** Middle-click and drag to pan the viewport, and use the scroll wheel to zoom. Right-click erases in any mode, and **Ctrl+click** (**Cmd+click** on macOS) picks a tile from the viewport. Get comfortable with those controls and painting goes fast.

## Adding Collision to Tiles

Right now, the player walks through everything. We need to mark certain tiles as solid.

### Step 1: Add a Physics Layer to the TileSet

1. Select any TileMapLayer node to access the TileSet.
2. In the Inspector, expand the TileSet resource.
3. Under **Physics Layers**, click **Add Element**.
4. This creates a physics layer that tiles can use for collision.

### Step 2: Mark Tiles as Solid

1. In the TileSet panel (bottom of editor), click the **Paint** tab (not "Setup" or "Select").
2. In the paint property dropdown (left side of the panel), select **Physics Layer 0**.
3. Now click on each tile that should be solid: wall tiles, water tiles, tree trunks, and building exteriors. Each click fills the tile with a blue collision rectangle.
4. If you need to remove collision from a tile, right-click it to clear it.

> **Note:** *Alternative method:* If you prefer more control, switch to the **Select** tab instead. Click on a tile, then in the properties panel on the right, expand **Physics → Physics Layer 0**. Click **Add Collision Polygon**, or right-click the collision area and choose **Reset to default tile shape** to fill the entire tile. The Paint method above is faster for marking many tiles at once.

Repeat until every tile type that should block the player has collision: walls, water, tree trunks, building exteriors.

> **Note:** You only need to set collision on the tile *definition* in the TileSet, not on each placed tile individually. Once a tile type has collision, every instance of that tile on the map is solid.

> **Warning:** All four TileMapLayers share the same TileSet, so a tile marked as solid will block the player on *any* layer it appears. If the player seems stuck in open areas, check whether a ground tile (like grass or dirt) was accidentally given collision. Only mark tiles that should actually block movement: walls, water, tree trunks, and building exteriors.

> **Spiral:** Remember collision layers and masks from Module 3? Each Physics Layer you add to a TileSet has its own **Collision Layer** and **Collision Mask** bitmasks in the Inspector (both defaulting to Layer 1 / Mask 1). Later, if you want a flying mount or boat that crosses water while still hitting walls, you can put water tiles on Physics Layer 1 (Collision Layer 2) and toggle the player's mask bits instead of rewriting your map. Each `TileMapLayer` also exposes a `collision_enabled` toggle if you ever need a decorative layer to ignore physics completely.

### Step 3: Test It (and Inspect Your Colliders Live)

First, resize the player's collision shape to fit the tile-based world. Open `res://player/player.tscn`, select the `CollisionShape2D` node, and in the Inspector set the shape's **Size** to `Vector2(14, 10)` and the `CollisionShape2D` node's **Position** to `Vector2(0, 4)`. The 64×64 collision from Module 3 was sized for the Godot icon, and it's far too large for 16×16 tile corridors. The smaller shape represents the player's feet, so they can walk through tile-width paths.

Instance the Player scene into `Willowbrook` (drag `res://player/player.tscn` from the FileSystem dock into the viewport). Before pressing **F6**, turn on **Debug → Visible Collision Shapes** in the top menu bar. Now press **F6** (which runs the current scene directly, not F5, which runs the main scene). You'll see translucent blue overlays on every solid tile and on the player's `(14, 10)` hitbox. Try walking into walls and water: the player collides and slides cleanly along surfaces. Toggle **Visible Collision Shapes** back off whenever you want a clean view.

> **Note:** Your main scene is still `main.tscn` from Module 1. That's fine; we use F6 to test Willowbrook directly. In Module 7, we'll build a proper SceneManager and set up scene transitions.

## Camera2D: Following the Player

Play any early Legend of Zelda game and you will feel the camera snap rigidly to Link's position, where every pixel of movement translates directly to camera movement, which feels jittery at high speeds. Modern JRPGs like OMORI use camera smoothing so the viewport glides gently to follow the player, creating a more cinematic feel. Camera limits are equally important: without them, the camera reveals the void beyond the map edge when the player walks near a boundary, breaking the illusion that this is a real place. Pokemon never lets you see past the edge of a route for exactly this reason.

If your map is larger than the screen, you need a camera. Open the Player scene (`player.tscn`) and add a **Camera2D** node as a child:

```
Player (CharacterBody2D)
├── Sprite2D
├── CollisionShape2D
└── Camera2D
```

Select the Camera2D and set these properties in the Inspector:

- **Enabled:** `true` (should be by default)
- **Position Smoothing → Enabled:** `true`
- **Position Smoothing → Speed:** `5.0`

The camera now follows the player with a slight smoothing effect, which feels much better than rigid 1:1 tracking.

### Camera Limits

To prevent the camera from showing empty space beyond the map edges, set camera limits:

In the Camera2D Inspector:
- **Limit → Left:** `0`
- **Limit → Top:** `0`
- **Limit → Right:** your map's width in pixels (e.g., `640`)
- **Limit → Bottom:** your map's height in pixels (e.g., `480`)

To calculate your map's pixel dimensions: count the tiles you painted horizontally and vertically, then multiply by the tile size. For example, a 40×30 map with 16px tiles is 640×480 pixels. (Notice how our `640×360` viewport from Module 1 shows `40×22.5` tiles at once and scales cleanly by 2× to `1280×720` and 3× to `1920×1080`.)

One important catch: those pixel limits belong to **Willowbrook**, not to every map in the game. `Camera2D`'s Inspector defaults are actually `-10000000` (Left/Top) and `10000000` (Right/Bottom) — essentially unlimited. (Do **not** set all four limits to `0`, or you will pin the camera to the `(0, 0)` origin!) You can set `640×480` right now to verify Willowbrook's edges stop scrolling, and in **Module 7** we'll revisit how to assign limits per area once Whisperwood Forest exists.

> **See:** [Camera2D](https://docs.godotengine.org/en/stable/classes/class_camera2d.html), covering all Camera2D properties including limits, zoom, smoothing, and drag margins.

<div class="interactive-widget" data-widget="camera-limits-lab">
  <p>Interactive Camera2D limits and smoothing lab requires JavaScript.</p>
</div>

## Pixel-Perfect Rendering Checklist

If your tiles look blurry, have gaps between them, or shimmer when the camera moves, check these settings:

1. **Project Settings → Rendering → Textures → Canvas Textures → Default Texture Filter:** `Nearest` (set in Module 1)
2. **Project Settings → Display → Window → Stretch → Mode:** `canvas_items`
3. **Camera2D → Position Smoothing:** Keep the speed moderate (3–8). Very high values can cause sub-pixel jitter. Because `CharacterBody2D` moves on the fixed physics tick (`60 Hz`) while `Camera2D` smoothing interpolates on every render frame, moderate smoothing keeps motion fluid; if you ever see single-pixel shimmer on tiles during slow pans, also check **Project Settings → Rendering → 2D → Snap → Snap 2D Transforms to Pixel** (trading fractional sub-pixel smoothness for strict pixel-grid alignment).
4. **Texture import & per-node filter:** Select your tile sheet PNG in the FileSystem dock and check the **Import** tab: ensure **Compress → Mode** is **Lossless** (not VRAM Compressed, which introduces block artifacts on pixel art). In Godot 4, texture filtering is **not** in the Import tab; it lives on **CanvasItem → Texture → Filter** in each node's Inspector (keep it at `Inherit` so it uses your `Nearest` project default).

> **See:** [Viewport and canvas transforms](https://docs.godotengine.org/en/stable/tutorials/2d/2d_transforms.html), explaining how coordinates, viewports, and rendering relate in 2D.

> **Warning:** Blurry tiles and "pixel swimming" (tiles that seem to jitter by one pixel as the camera scrolls) are the most common visual issues in pixel art games. The fix is almost always in the `Nearest` texture filter, `Lossless` PNG compression, and viewport stretch settings.

## Organizing the Scene

Your Willowbrook scene should now look like this:

```
Willowbrook (Node2D)
├── Ground (TileMapLayer)
├── Detail (TileMapLayer)
├── Objects (TileMapLayer)
├── AbovePlayer (TileMapLayer)
└── Player (player.tscn instance)
```

Later (in Module 7), the Player will be spawned by the SceneManager rather than placed directly in the scene. But for now, having it here lets us test immediately.

## A Note on Tile Art

You're probably looking at your map and thinking it looks... rough. That's okay. Programmer art is a rite of passage. The important thing is that the *systems* work: the layers, the collision, the camera.

When you're ready, you can:
- Find free tile packs (Kenney, OpenGameArt, itch.io)
- Commission custom art
- Learn pixel art yourself (Aseprite is the standard tool)

Swapping the art is just changing the tile sheet image and reassigning it in the TileSet. The map layout, collision, and layer structure stay the same.

Before moving on, let's pin down the architectural boundary we just established for Willowbrook so later modules can depend on it cleanly.

## Engineering Contract

- **Ownership & state:** Willowbrook holds no global state; its tile data and collision live locally inside `willowbrook.tscn` and its shared `town_tileset.tres` resource.
- **Public scene surface:** Later modules expect the four named `TileMapLayer` nodes (`Ground`, `Detail`, `Objects`, `AbovePlayer`).
- **Invariants & failure handling:** Solid collision stays restricted to blocking tiles (walls, water, trunks) in `town_tileset.tres`, and misaligned grid coordinates or stray ground collision are caught with **Debug → Visible Collision Shapes** before scripting starts.
- **Copy semantics:** `town_tileset.tres` is a single shared project asset; every `TileMapLayer` points to that resource rather than cloning it.

## Engine Gotcha

When tiles appear blurred or show faint seams as the camera scrolls, don't hunt for a filter dropdown inside the PNG **Import** tab (that setting was removed in Godot 4). Check **Project Settings → Rendering → Textures → Canvas Textures → Default Texture Filter** (`Nearest`), ensure the PNG's **Import → Compress → Mode** is **Lossless**, and verify `TileMapLayer` nodes keep **CanvasItem → Texture → Filter** on `Inherit` (or `Nearest`). Also note that `TileMapLayer` serializes cell coordinates as 16-bit signed integers (`-32768` to `32767` per axis): Crystal Saga's maps are tiny by comparison, though open-world chunking matters if you ever stream giant maps.

## What We've Learned

- **TileMapLayer** nodes render grids of tiles from a shared **TileSet** resource (replacing the deprecated `TileMap` node, one node per layer).
- **TileSets** slice a tile sheet atlas; always set **Tile Size** before creating the atlas source.
- **Four layers** (`Ground`, `Detail`, `Objects`, `AbovePlayer`) separate base terrain, sparse accents, Y-sortable props, and overhead canopies.
- **Physics layers** on the TileSet define tile collision once per tile definition (with their own `collision_layer` / `collision_mask` bitmasks), and **Debug → Visible Collision Shapes** lets you inspect them live.
- **Camera2D** follows the player with render-frame smoothing and map-specific pixel limits (`±10000000` when unlimited, never `0`).
- **Pixel-perfect settings:** `Nearest` default texture filter, `Lossless` PNG import compression, `canvas_items` stretch mode, and moderate smoothing prevent blurriness and jitter.

## What You Should See

When you press F6 (to run the Willowbrook scene directly):
- A tiled town with ground, paths, and objects
- The player character walks around with arrow keys
- The player collides with walls, water, and solid objects
- The camera follows the player smoothly
- Tiles are crisp and pixel-perfect (no blurriness)

## Next Module

We have a town, but our player is still the Godot icon sliding around lifelessly. In **Module 6: Bringing the Player to Life**, we'll add sprite animations (walk cycles in four directions), implement a proper enum-based state machine, and add Y-sorting so the player walks behind trees and in front of paths.
