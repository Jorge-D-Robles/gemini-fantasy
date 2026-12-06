(function () {
  "use strict";

  var SVG_NS = "http://www.w3.org/2000/svg";
  var widgetCounter = 0;
  var supportsAccent =
    typeof CSS !== "undefined" &&
    typeof CSS.supports === "function" &&
    CSS.supports("accent-color", "#38bdf8");

  function nextId(prefix) {
    widgetCounter += 1;
    return "iw-p1-" + prefix + "-" + widgetCounter;
  }

  function prefersReducedMotion() {
    return (
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    );
  }

  function el(tag, attrs, children) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (key) {
        var val = attrs[key];
        if (val === undefined || val === null) return;
        if (key === "className") {
          node.className = val;
        } else if (key === "text") {
          node.textContent = val;
        } else if (key === "checked" || key === "disabled" || key === "selected") {
          node[key] = Boolean(val);
        } else if (key === "value") {
          node.value = val;
        } else {
          node.setAttribute(key, String(val));
        }
      });
    }
    if (children) {
      var list = Array.isArray(children) ? children : [children];
      list.forEach(function (child) {
        if (child === null || child === undefined) return;
        if (typeof child === "string") {
          node.appendChild(document.createTextNode(child));
        } else {
          node.appendChild(child);
        }
      });
    }
    return node;
  }

  function svgEl(tag, attrs, children) {
    var node = document.createElementNS(SVG_NS, tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (key) {
        var val = attrs[key];
        if (val === undefined || val === null) return;
        if (key === "text") {
          node.textContent = val;
        } else {
          node.setAttribute(key, String(val));
        }
      });
    }
    if (children) {
      var list = Array.isArray(children) ? children : [children];
      list.forEach(function (child) {
        if (child === null || child === undefined) return;
        node.appendChild(child);
      });
    }
    return node;
  }

  function syncRangeProgress(input) {
    if (supportsAccent) return;
    var min = parseFloat(input.min || "0");
    var max = parseFloat(input.max || "100");
    var val = parseFloat(input.value || "0");
    var pct = max > min ? ((val - min) / (max - min)) * 100 : 0;
    input.style.setProperty("--iw-progress", pct.toFixed(2) + "%");
  }

  function makeHeader(titleText, badgeText, subtitleText) {
    var header = el("div", { className: "iw-header" }, [
      el("h3", { className: "iw-title", text: titleText }),
      el("span", { className: "iw-badge", text: badgeText }),
    ]);
    var frag = document.createDocumentFragment();
    frag.appendChild(header);
    if (subtitleText) {
      frag.appendChild(el("p", { className: "iw-subtitle", text: subtitleText }));
    }
    return frag;
  }

  function makeRangeField(opts) {
    var id = nextId(opts.idPrefix || "range");
    var outId = id + "-out";
    var label = el("label", { className: "iw-label", for: id, text: opts.label });
    var output = el("output", {
      className: "iw-output",
      id: outId,
      for: id,
      text: opts.format ? opts.format(opts.value) : String(opts.value),
    });
    var input = el("input", {
      className: "iw-range",
      type: "range",
      id: id,
      min: opts.min,
      max: opts.max,
      step: opts.step || "1",
      value: opts.value,
    });
    syncRangeProgress(input);

    input.addEventListener("input", function () {
      syncRangeProgress(input);
      var num = parseFloat(input.value);
      output.textContent = opts.format ? opts.format(num) : String(num);
      if (opts.onInput) opts.onInput(num, input, output);
    });

    var field = el("div", { className: "iw-field" }, [
      el("div", { className: "iw-field-head" }, [label, output]),
      input,
    ]);

    return {
      field: field,
      input: input,
      output: output,
      setValue: function (val) {
        input.value = String(val);
        syncRangeProgress(input);
        output.textContent = opts.format ? opts.format(val) : String(val);
      },
    };
  }

  function makeSelectField(opts) {
    var id = nextId(opts.idPrefix || "select");
    var label = el("label", { className: "iw-label", for: id, text: opts.label });
    var select = el(
      "select",
      { className: "iw-select", id: id },
      opts.options.map(function (opt) {
        return el("option", {
          value: opt.value,
          text: opt.label,
          selected: String(opt.value) === String(opts.value),
        });
      })
    );
    var output = opts.formatOutput
      ? el("output", {
          className: "iw-output",
          for: id,
          text: opts.formatOutput(opts.value),
        })
      : null;

    select.addEventListener("change", function () {
      if (output && opts.formatOutput) {
        output.textContent = opts.formatOutput(select.value);
      }
      if (opts.onChange) opts.onChange(select.value, select);
    });

    var headChildren = output ? [label, output] : [label];
    var field = el("div", { className: "iw-field" }, [
      el("div", { className: "iw-field-head" }, headChildren),
      select,
    ]);

    return {
      field: field,
      select: select,
      output: output,
      setValue: function (val) {
        select.value = String(val);
        if (output && opts.formatOutput) {
          output.textContent = opts.formatOutput(val);
        }
      },
    };
  }

  function makeCheckboxField(opts) {
    var id = nextId(opts.idPrefix || "check");
    var input = el("input", {
      className: "iw-checkbox",
      type: "checkbox",
      id: id,
      checked: Boolean(opts.checked),
    });
    var textSpan = el("span", { className: "iw-check-text", text: opts.label });
    var label = el("label", { className: "iw-check-label", for: id }, [input, textSpan]);

    input.addEventListener("change", function () {
      if (opts.onChange) opts.onChange(input.checked, input);
    });

    return {
      label: label,
      input: input,
      setChecked: function (val) {
        input.checked = Boolean(val);
      },
    };
  }

  function makeStatCard(labelText, initialValue, livePolite) {
    var valEl = el("output", {
      className: "iw-stat-value",
      text: initialValue,
      "aria-live": livePolite ? "polite" : null,
    });
    var card = el("div", { className: "iw-stat-card" }, [
      el("span", { className: "iw-stat-label", text: labelText }),
      valEl,
    ]);
    return { card: card, valueEl: valEl };
  }

  function makeCodePanel(filename, rightTagText, lines) {
    var headerRight = el("span", { text: rightTagText || "GDScript" });
    var header = el("div", { className: "iw-code-header" }, [
      el("span", { text: filename }),
      headerRight,
    ]);
    var lineNodes = {};
    var bodyChildren = [header];
    lines.forEach(function (spec) {
      var codeLine = el("code", {
        className: "iw-code-line",
        text: spec.text,
      });
      lineNodes[spec.id] = codeLine;
      bodyChildren.push(codeLine);
    });
    var panel = el("div", { className: "iw-code-panel", role: "region", "aria-label": filename + " live trace" }, bodyChildren);
    return {
      panel: panel,
      headerRight: headerRight,
      lines: lineNodes,
      setLine: function (id, text, statusClass) {
        var node = lineNodes[id];
        if (!node) return;
        if (text !== null && text !== undefined) {
          node.textContent = text;
        }
        node.className = "iw-code-line" + (statusClass ? " " + statusClass : "");
      },
    };
  }

  function makeDPad(opts) {
    var cells = [
      { dx: -1, dy: -1, glyph: "↖", label: "Move up-left" },
      { dx: 0, dy: -1, glyph: "↑", label: "Move up" },
      { dx: 1, dy: -1, glyph: "↗", label: "Move up-right" },
      { dx: -1, dy: 0, glyph: "←", label: "Move left" },
      { dx: 0, dy: 0, glyph: "■", label: "Stop movement" },
      { dx: 1, dy: 0, glyph: "→", label: "Move right" },
      { dx: -1, dy: 1, glyph: "↙", label: "Move down-left" },
      { dx: 0, dy: 1, glyph: "↓", label: "Move down" },
      { dx: 1, dy: 1, glyph: "↘", label: "Move down-right" },
    ];
    var grid = el("div", {
      className: "iw-dpad",
      role: "group",
      "aria-label": opts.ariaLabel || "8-way movement pad",
    });
    var buttons = [];
    var activePointerId = null;

    cells.forEach(function (cell) {
      var btn = el("button", {
        type: "button",
        className: "iw-btn iw-dpad-btn",
        text: cell.glyph,
        "aria-label": cell.label,
        "aria-pressed": "false",
      });

      if (cell.dx === 0 && cell.dy === 0) {
        btn.addEventListener("click", function () {
          if (opts.onStop) opts.onStop();
        });
      } else {
        var usedPointer = false;

        btn.addEventListener("pointerdown", function (e) {
          if (e.button !== undefined && e.button !== 0) return;
          usedPointer = true;
          activePointerId = e.pointerId;
          if (btn.setPointerCapture) {
            try {
              btn.setPointerCapture(e.pointerId);
            } catch (_err) {
              // Ignore if synthetic event
            }
          }
          if (opts.onPressStart) opts.onPressStart(cell.dx, cell.dy);
        });

        var releasePointer = function (e) {
          if (activePointerId !== null && e.pointerId !== undefined && e.pointerId !== activePointerId) {
            return;
          }
          activePointerId = null;
          if (opts.onPressEnd) opts.onPressEnd(cell.dx, cell.dy);
        };

        btn.addEventListener("pointerup", releasePointer);
        btn.addEventListener("pointercancel", releasePointer);
        btn.addEventListener("lostpointercapture", releasePointer);

        // Keyboard Enter/Space activates click without prior pointerdown
        btn.addEventListener("click", function () {
          if (usedPointer) {
            usedPointer = false;
            return;
          }
          if (opts.onKeyboardActivate) opts.onKeyboardActivate(cell.dx, cell.dy);
        });
      }

      buttons.push({ dx: cell.dx, dy: cell.dy, btn: btn });
      grid.appendChild(btn);
    });

    return {
      grid: grid,
      syncActive: function (dx, dy) {
        buttons.forEach(function (item) {
          if (item.dx === 0 && item.dy === 0) return;
          var active = item.dx === dx && item.dy === dy;
          item.btn.setAttribute("aria-pressed", active ? "true" : "false");
        });
      },
    };
  }

  function bindArenaKeyboard(svg, onKeysChanged) {
    var keys = { up: false, down: false, left: false, right: false };

    function mapKey(key) {
      var k = (key || "").toLowerCase();
      if (k === "arrowup" || k === "w") return "up";
      if (k === "arrowdown" || k === "s") return "down";
      if (k === "arrowleft" || k === "a") return "left";
      if (k === "arrowright" || k === "d") return "right";
      return null;
    }

    function clearKeys() {
      var changed = keys.up || keys.down || keys.left || keys.right;
      keys.up = false;
      keys.down = false;
      keys.left = false;
      keys.right = false;
      if (changed) onKeysChanged(keys);
    }

    svg.addEventListener("keydown", function (e) {
      var dir = mapKey(e.key);
      if (!dir) return;
      e.preventDefault();
      if (!keys[dir]) {
        keys[dir] = true;
        onKeysChanged(keys);
      }
    });

    svg.addEventListener("keyup", function (e) {
      var dir = mapKey(e.key);
      if (!dir) return;
      if (keys[dir]) {
        keys[dir] = false;
        onKeysChanged(keys);
      }
    });

    svg.addEventListener("blur", clearKeys);

    return {
      getDir: function () {
        return {
          dx: (keys.right ? 1 : 0) - (keys.left ? 1 : 0),
          dy: (keys.down ? 1 : 0) - (keys.up ? 1 : 0),
        };
      },
      hasAny: function () {
        return keys.up || keys.down || keys.left || keys.right;
      },
      clear: clearKeys,
    };
  }

  function fmt(n, decimals) {
    return Number(n).toFixed(decimals === undefined ? 2 : decimals);
  }

  // ─── 1. Movement Vector & Delta-Time Lab (M02) ────────────────────────────

  function mountMovementVectorLab(root) {
    var ARENA_W = 360;
    var ARENA_H = 260;
    var START_X = 180;
    var START_Y = 130;
    var PAD = 18;

    var state = {
      x: START_X,
      y: START_Y,
      speed: 200,
      fps: 60,
      normalize: true,
      holdLatch: false,
      latchedDx: 0,
      latchedDy: 0,
      heldDx: 0,
      heldDy: 0,
      arenaFocused: false,
      trail: [],
      frames: 0,
    };

    var rafId = null;
    var lastTime = 0;
    var accumulator = 0;

    root.appendChild(
      makeHeader(
        "Movement Vector & Delta-Time Lab",
        "Module 02",
        "Hold or latch a direction (or click the arena to use WASD / Arrows). Toggle .normalized() to inspect the 1.41x diagonal speed bug, and switch FPS to verify delta invariance."
      )
    );

    // Top control bar
    var controlsRow = el("div", { className: "iw-controls-row" });

    var speedField = makeRangeField({
      idPrefix: "mv-speed",
      label: "speed (px/s)",
      min: 60,
      max: 300,
      step: 10,
      value: state.speed,
      format: function (v) {
        return v + " px/s";
      },
      onInput: function (v) {
        state.speed = v;
        renderStatic();
      },
    });
    speedField.field.style.flex = "1 1 180px";

    var fpsField = makeSelectField({
      idPrefix: "mv-fps",
      label: "FPS",
      value: String(state.fps),
      options: [
        { value: "30", label: "30 FPS" },
        { value: "60", label: "60 FPS" },
        { value: "120", label: "120 FPS" },
      ],
      formatOutput: function (v) {
        return "delta = " + (1 / parseInt(v, 10)).toFixed(4) + " s";
      },
      onChange: function (v) {
        state.fps = parseInt(v, 10);
        accumulator = 0;
        renderStatic();
      },
    });
    fpsField.field.style.flex = "0 1 200px";

    var btnNormalize = el("button", {
      type: "button",
      className: "iw-btn",
      "aria-pressed": "true",
      text: ".normalized(): ON",
    });

    var btnHoldLatch = el("button", {
      type: "button",
      className: "iw-btn",
      "aria-pressed": "false",
      text: "Hold Dir: OFF",
    });

    var btnStep = el("button", {
      type: "button",
      className: "iw-btn",
      text: "Step 1 Frame",
    });

    var btnReset = el("button", {
      type: "button",
      className: "iw-btn",
      text: "Reset",
    });

    controlsRow.appendChild(speedField.field);
    controlsRow.appendChild(fpsField.field);

    var buttonsRow = el("div", { className: "iw-controls-row" }, [
      btnNormalize,
      btnHoldLatch,
      btnStep,
      btnReset,
    ]);

    root.appendChild(controlsRow);
    root.appendChild(buttonsRow);

    // Split view: Left visual arena + D-pad, Right live GDScript trace
    var split = el("div", { className: "iw-split" });
    var leftCol = el("div", { style: "display:flex;flex-direction:column;gap:0.75rem;" });
    var rightCol = el("div");

    // Focus chip & Arena SVG
    var focusChip = el("span", {
      className: "iw-chip",
      text: "Click arena or Tab into it for WASD / Arrows",
    });
    var bugChip = el("span", {
      className: "iw-chip is-ok",
      text: "Vector: Idle",
    });
    var chipRow = el("div", {
      style: "display:flex;flex-wrap:wrap;gap:0.4rem;align-items:center;justify-content:space-between;",
    }, [focusChip, bugChip]);

    var svg = svgEl("svg", {
      className: "iw-svg",
      viewBox: "0 0 " + ARENA_W + " " + ARENA_H,
      tabindex: "0",
      role: "application",
      "aria-label": "Movement vector 2D arena. Focus and press Arrow keys or WASD to move Sprite2D.",
    });
    svg.appendChild(
      svgEl("title", {}, [
        document.createTextNode("2D Sprite2D velocity vector and breadcrumb trail arena"),
      ])
    );

    svg.appendChild(svgEl("rect", { x: 0, y: 0, width: ARENA_W, height: ARENA_H, fill: "#020617" }));

    var gridGroup = svgEl("g", { "aria-hidden": "true" });
    for (var gx = 20; gx < ARENA_W; gx += 20) {
      gridGroup.appendChild(
        svgEl("line", {
          x1: gx,
          y1: 0,
          x2: gx,
          y2: ARENA_H,
          stroke: gx === 180 ? "rgba(56, 189, 248, 0.16)" : "rgba(148, 163, 184, 0.1)",
          "stroke-width": 1,
        })
      );
    }
    for (var gy = 20; gy < ARENA_H; gy += 20) {
      gridGroup.appendChild(
        svgEl("line", {
          x1: 0,
          y1: gy,
          x2: ARENA_W,
          y2: gy,
          stroke: gy === 130 ? "rgba(56, 189, 248, 0.16)" : "rgba(148, 163, 184, 0.1)",
          "stroke-width": 1,
        })
      );
    }
    svg.appendChild(gridGroup);

    // Arena focus border rect inside SVG
    var focusBorder = svgEl("rect", {
      x: 1,
      y: 1,
      width: ARENA_W - 2,
      height: ARENA_H - 2,
      rx: 6,
      fill: "none",
      stroke: "transparent",
      "stroke-width": 2,
    });
    svg.appendChild(focusBorder);

    var trailGroup = svgEl("g", { "aria-hidden": "true" });
    svg.appendChild(trailGroup);

    // Unit-speed reference circle around player (shows 1.0x vs 1.41x overshoot)
    var unitCircle = svgEl("circle", {
      cx: START_X,
      cy: START_Y,
      r: 44,
      fill: "none",
      stroke: "rgba(148, 163, 184, 0.3)",
      "stroke-width": 1,
      "stroke-dasharray": "3 3",
      opacity: "0",
    });
    svg.appendChild(unitCircle);

    // Velocity vector line + arrowhead
    var vecLine = svgEl("line", {
      x1: START_X,
      y1: START_Y,
      x2: START_X,
      y2: START_Y,
      stroke: "#38bdf8",
      "stroke-width": 2.5,
      "stroke-linecap": "round",
      opacity: "0",
    });
    var vecHead = svgEl("polygon", {
      points: "0,0 0,0 0,0",
      fill: "#38bdf8",
      opacity: "0",
    });
    svg.appendChild(vecLine);
    svg.appendChild(vecHead);

    // Player Sprite2D icon
    var spriteGroup = svgEl("g", { transform: "translate(" + START_X + "," + START_Y + ")" });
    spriteGroup.appendChild(
      svgEl("rect", {
        x: -12,
        y: -12,
        width: 24,
        height: 24,
        rx: 5,
        fill: "#0284c7",
        stroke: "#7dd3fc",
        "stroke-width": 2,
      })
    );
    spriteGroup.appendChild(
      svgEl("circle", { cx: -4, cy: -2, r: 2, fill: "#f8fafc" })
    );
    spriteGroup.appendChild(
      svgEl("circle", { cx: 4, cy: -2, r: 2, fill: "#f8fafc" })
    );
    spriteGroup.appendChild(
      svgEl("path", {
        d: "M -4 4 Q 0 7 4 4",
        fill: "none",
        stroke: "#f8fafc",
        "stroke-width": 1.6,
        "stroke-linecap": "round",
      })
    );
    spriteGroup.appendChild(
      svgEl("text", {
        x: 0,
        y: -17,
        "text-anchor": "middle",
        fill: "#bae6fd",
        "font-size": "9",
        "font-family": "JetBrains Mono, monospace",
        text: "Sprite2D",
      })
    );
    svg.appendChild(spriteGroup);

    // D-pad + quick legend row
    var dpad = makeDPad({
      ariaLabel: "8-way movement D-pad for Sprite2D",
      onPressStart: function (dx, dy) {
        if (state.holdLatch) {
          if (state.latchedDx === dx && state.latchedDy === dy) {
            state.latchedDx = 0;
            state.latchedDy = 0;
          } else {
            state.latchedDx = dx;
            state.latchedDy = dy;
          }
          syncLoop();
          renderStatic();
        } else {
          state.heldDx = dx;
          state.heldDy = dy;
          stepSimulation(1 / state.fps);
          syncLoop();
        }
      },
      onPressEnd: function () {
        if (!state.holdLatch) {
          state.heldDx = 0;
          state.heldDy = 0;
          syncLoop();
          renderStatic();
        }
      },
      onKeyboardActivate: function (dx, dy) {
        if (state.holdLatch) {
          if (state.latchedDx === dx && state.latchedDy === dy) {
            state.latchedDx = 0;
            state.latchedDy = 0;
          } else {
            state.latchedDx = dx;
            state.latchedDy = dy;
          }
          syncLoop();
          renderStatic();
        } else {
          // Single-frame step on discrete keyboard Enter/Space press of D-pad button
          stepWithDir(dx, dy, 1 / state.fps);
        }
      },
      onStop: function () {
        state.latchedDx = 0;
        state.latchedDy = 0;
        state.heldDx = 0;
        state.heldDy = 0;
        kb.clear();
        syncLoop();
        renderStatic();
      },
    });

    var dpadPanel = el(
      "div",
      {
        className: "iw-panel",
        style: "display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:0.75rem;",
      },
      [
        dpad.grid,
        el("div", { style: "flex:1 1 150px;font-size:0.78rem;color:#94a3b8;" }, [
          el("div", {
            style: "color:#e2e8f0;font-weight:600;margin-bottom:0.2rem;",
            text: "Controls",
          }),
          el("div", {
            text: "Hold a D-pad arrow, toggle Hold Dir to latch, click Step 1 Frame, or focus the arena for WASD / Arrows.",
          }),
        ]),
      ]
    );

    leftCol.appendChild(chipRow);
    leftCol.appendChild(svg);
    leftCol.appendChild(dpadPanel);

    // Readout cards
    var magCard = makeStatCard("|direction|", "0.00");
    var pxFrameCard = makeStatCard("Step (px/frame)", "0.00 px");
    var speedCard = makeStatCard("Actual Speed", "0.0 px/s");
    var posCard = makeStatCard("position", "(180, 130)");
    var readoutGrid = el("div", { className: "iw-readout-grid" }, [
      magCard.card,
      pxFrameCard.card,
      speedCard.card,
      posCard.card,
    ]);
    var liveSummary = el("div", {
      className: "iw-banner",
      "aria-live": "polite",
      text: "Idle at (180, 130). Pick a direction to trace _process(delta).",
    });

    // Right column: GDScript live trace
    var codePanel = makeCodePanel("sprite_2d.gd", "60 FPS · delta=0.0167s", [
      { id: "ext", text: "extends Sprite2D" },
      { id: "spd", text: "@export var speed: float = 200.0" },
      { id: "fn", text: "func _process(delta: float) -> void:" },
      { id: "zero", text: "  var direction := Vector2.ZERO" },
      { id: "ifR", text: '  if Input.is_action_pressed("ui_right"):' },
      { id: "addR", text: "    direction.x += 1.0" },
      { id: "ifL", text: '  if Input.is_action_pressed("ui_left"):' },
      { id: "addL", text: "    direction.x -= 1.0" },
      { id: "ifD", text: '  if Input.is_action_pressed("ui_down"):' },
      { id: "addD", text: "    direction.y += 1.0" },
      { id: "ifU", text: '  if Input.is_action_pressed("ui_up"):' },
      { id: "addU", text: "    direction.y -= 1.0" },
      { id: "ifNZ", text: "  if direction != Vector2.ZERO:" },
      { id: "norm", text: "    direction = direction.normalized()" },
      { id: "pos", text: "  position += direction * speed * delta" },
    ]);

    rightCol.appendChild(codePanel.panel);

    split.appendChild(leftCol);
    split.appendChild(rightCol);
    root.appendChild(split);
    root.appendChild(readoutGrid);
    root.appendChild(liveSummary);

    var kb = bindArenaKeyboard(svg, function () {
      syncLoop();
      renderStatic();
    });

    svg.addEventListener("focus", function () {
      state.arenaFocused = true;
      renderStatic();
    });
    svg.addEventListener("blur", function () {
      state.arenaFocused = false;
      renderStatic();
    });

    function getActiveInputDir() {
      if (kb.hasAny()) return kb.getDir();
      if (state.heldDx !== 0 || state.heldDy !== 0) {
        return { dx: state.heldDx, dy: state.heldDy };
      }
      return { dx: state.latchedDx, dy: state.latchedDy };
    }

    function computeVector(rawDx, rawDy) {
      var rawLen = Math.hypot(rawDx, rawDy);
      var isDiag = rawDx !== 0 && rawDy !== 0;
      var dirX = rawDx;
      var dirY = rawDy;
      if (state.normalize && rawLen > 0) {
        dirX = rawDx / rawLen;
        dirY = rawDy / rawLen;
      }
      var len = Math.hypot(dirX, dirY);
      return {
        rawDx: rawDx,
        rawDy: rawDy,
        dirX: dirX,
        dirY: dirY,
        len: len,
        isDiag: isDiag,
        isBug: isDiag && !state.normalize,
      };
    }

    function stepWithDir(rawDx, rawDy, dt) {
      var vec = computeVector(rawDx, rawDy);
      if (vec.len === 0) {
        renderStatic();
        return;
      }
      var stepX = vec.dirX * state.speed * dt;
      var stepY = vec.dirY * state.speed * dt;
      var nextX = Math.max(PAD, Math.min(ARENA_W - PAD, state.x + stepX));
      var nextY = Math.max(PAD, Math.min(ARENA_H - PAD, state.y + stepY));

      if (
        state.trail.length === 0 ||
        Math.hypot(nextX - state.trail[state.trail.length - 1].x, nextY - state.trail[state.trail.length - 1].y) >= 1.5
      ) {
        state.trail.push({ x: state.x, y: state.y, bug: vec.isBug });
        if (state.trail.length > 28) state.trail.shift();
      }
      state.x = nextX;
      state.y = nextY;
      state.frames += 1;
      renderStatic(vec);
    }

    function stepSimulation(dt) {
      var dir = getActiveInputDir();
      stepWithDir(dir.dx, dir.dy, dt);
    }

    function stopLoop() {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
      lastTime = 0;
      accumulator = 0;
    }

    function tick(now) {
      var dir = getActiveInputDir();
      if (dir.dx === 0 && dir.dy === 0) {
        stopLoop();
        renderStatic();
        return;
      }
      if (!lastTime) lastTime = now;
      var elapsed = Math.min(0.1, (now - lastTime) / 1000);
      lastTime = now;
      var fixedDt = 1 / state.fps;
      accumulator += elapsed;
      while (accumulator >= fixedDt) {
        stepWithDir(dir.dx, dir.dy, fixedDt);
        accumulator -= fixedDt;
      }
      rafId = requestAnimationFrame(tick);
    }

    function syncLoop() {
      var dir = getActiveInputDir();
      var moving = dir.dx !== 0 || dir.dy !== 0;
      if (moving && rafId === null) {
        lastTime = 0;
        accumulator = 0;
        rafId = requestAnimationFrame(tick);
      } else if (!moving && rafId !== null) {
        stopLoop();
      }
    }

    function renderStatic(vecOverride) {
      var dir = getActiveInputDir();
      var vec = vecOverride || computeVector(dir.dx, dir.dy);
      var dt = 1 / state.fps;
      var stepMag = vec.len * state.speed * dt;
      var actualSpeed = vec.len * state.speed;

      dpad.syncActive(dir.dx, dir.dy);

      focusChip.textContent = state.arenaFocused
        ? "Arena Focused: WASD / Arrows active"
        : "Click arena or Tab into it for WASD / Arrows";
      focusChip.className = state.arenaFocused ? "iw-chip is-sky" : "iw-chip";
      focusBorder.setAttribute("stroke", state.arenaFocused ? "#38bdf8" : "transparent");

      if (vec.len === 0) {
        bugChip.textContent = "Vector: Idle (0, 0)";
        bugChip.className = "iw-chip";
      } else if (vec.isBug) {
        bugChip.textContent = "1.41x Diagonal Speed Bug!";
        bugChip.className = "iw-chip is-warn";
      } else if (vec.isDiag) {
        bugChip.textContent = "Normalized Diagonal (1.00x)";
        bugChip.className = "iw-chip is-ok";
      } else {
        bugChip.textContent = "Cardinal Unit Vector (1.00x)";
        bugChip.className = "iw-chip is-sky";
      }

      // Move Sprite2D
      spriteGroup.setAttribute("transform", "translate(" + fmt(state.x, 1) + "," + fmt(state.y, 1) + ")");

      // Trail breadcrumbs
      while (trailGroup.firstChild) {
        trailGroup.removeChild(trailGroup.firstChild);
      }
      for (var i = 0; i < state.trail.length; i += 1) {
        var pt = state.trail[i];
        var alpha = ((i + 1) / (state.trail.length + 1)) * 0.75;
        trailGroup.appendChild(
          svgEl("circle", {
            cx: fmt(pt.x, 1),
            cy: fmt(pt.y, 1),
            r: 2.5,
            fill: pt.bug ? "#fb7185" : "#38bdf8",
            opacity: alpha.toFixed(2),
          })
        );
      }

      // Unit circle & velocity vector arrow
      var baseArrowLen = 30 + (state.speed / 300) * 28;
      if (vec.len > 0) {
        var tipX = state.x + vec.dirX * baseArrowLen;
        var tipY = state.y + vec.dirY * baseArrowLen;
        var color = vec.isBug ? "#f43f5e" : vec.isDiag ? "#34d399" : "#38bdf8";

        unitCircle.setAttribute("cx", fmt(state.x, 1));
        unitCircle.setAttribute("cy", fmt(state.y, 1));
        unitCircle.setAttribute("r", fmt(baseArrowLen, 1));
        unitCircle.setAttribute("opacity", "1");

        vecLine.setAttribute("x1", fmt(state.x, 1));
        vecLine.setAttribute("y1", fmt(state.y, 1));
        vecLine.setAttribute("x2", fmt(tipX, 1));
        vecLine.setAttribute("y2", fmt(tipY, 1));
        vecLine.setAttribute("stroke", color);
        vecLine.setAttribute("opacity", "1");

        var angle = Math.atan2(vec.dirY, vec.dirX);
        var headLen = 9;
        var p1x = tipX - headLen * Math.cos(angle - Math.PI / 6);
        var p1y = tipY - headLen * Math.sin(angle - Math.PI / 6);
        var p2x = tipX - headLen * Math.cos(angle + Math.PI / 6);
        var p2y = tipY - headLen * Math.sin(angle + Math.PI / 6);
        vecHead.setAttribute(
          "points",
          fmt(tipX, 1) + "," + fmt(tipY, 1) + " " + fmt(p1x, 1) + "," + fmt(p1y, 1) + " " + fmt(p2x, 1) + "," + fmt(p2y, 1)
        );
        vecHead.setAttribute("fill", color);
        vecHead.setAttribute("opacity", "1");
      } else {
        unitCircle.setAttribute("opacity", "0");
        vecLine.setAttribute("opacity", "0");
        vecHead.setAttribute("opacity", "0");
      }

      // Readout cards
      magCard.valueEl.textContent = vec.isBug ? "1.41 (BUG!)" : fmt(vec.len, 2);
      pxFrameCard.valueEl.textContent = fmt(stepMag, 2) + " px";
      speedCard.valueEl.textContent = fmt(actualSpeed, 1) + " px/s";
      posCard.valueEl.textContent = "(" + Math.round(state.x) + ", " + Math.round(state.y) + ")";

      // Live summary (avoid spamming at 60Hz while held; update clearly when idle/bug/fps)
      if (vec.len === 0) {
        liveSummary.textContent =
          "Idle at (" +
          Math.round(state.x) +
          ", " +
          Math.round(state.y) +
          "). At " +
          state.fps +
          " FPS (delta = " +
          fmt(dt, 4) +
          "s), 1 frame moves " +
          fmt(state.speed * dt, 2) +
          " px horizontally.";
      } else if (vec.isBug) {
        liveSummary.textContent =
          "Diagonal unnormalized: |direction| = 1.41, so speed jumps from " +
          state.speed +
          " to " +
          fmt(actualSpeed, 1) +
          " px/s (+41% faster!).";
      } else {
        liveSummary.textContent =
          "Moving (" +
          fmt(vec.dirX, 2) +
          ", " +
          fmt(vec.dirY, 2) +
          ") at " +
          fmt(actualSpeed, 1) +
          " px/s -> " +
          fmt(stepMag, 2) +
          " px/frame at " +
          state.fps +
          " FPS.";
      }

      // Update GDScript code trace
      codePanel.headerRight.textContent = state.fps + " FPS · delta=" + fmt(dt, 4) + "s";
      codePanel.setLine("spd", "@export var speed: float = " + fmt(state.speed, 1), "");
      codePanel.setLine("fn", "func _process(delta: float) -> void: # " + fmt(dt, 4) + "s", "");

      var rOn = dir.dx > 0;
      var lOn = dir.dx < 0;
      var dOn = dir.dy > 0;
      var uOn = dir.dy < 0;

      codePanel.setLine("ifR", '  if Input.is_action_pressed("ui_right"):', rOn ? "is-active" : "");
      codePanel.setLine("addR", "    direction.x += 1.0", rOn ? "is-active" : "");
      codePanel.setLine("ifL", '  if Input.is_action_pressed("ui_left"):', lOn ? "is-active" : "");
      codePanel.setLine("addL", "    direction.x -= 1.0", lOn ? "is-active" : "");
      codePanel.setLine("ifD", '  if Input.is_action_pressed("ui_down"):', dOn ? "is-active" : "");
      codePanel.setLine("addD", "    direction.y += 1.0", dOn ? "is-active" : "");
      codePanel.setLine("ifU", '  if Input.is_action_pressed("ui_up"):', uOn ? "is-active" : "");
      codePanel.setLine("addU", "    direction.y -= 1.0", uOn ? "is-active" : "");

      codePanel.setLine(
        "ifNZ",
        "  if direction != Vector2.ZERO: # (" + dir.dx + ", " + dir.dy + ")",
        vec.len > 0 ? "is-active" : ""
      );

      if (!state.normalize) {
        codePanel.setLine(
          "norm",
          "    # direction = direction.normalized() # OFF! |dir|=" + fmt(vec.len, 2),
          vec.isBug ? "is-warn" : ""
        );
      } else {
        codePanel.setLine(
          "norm",
          "    direction = direction.normalized() # (" + fmt(vec.dirX, 2) + ", " + fmt(vec.dirY, 2) + ")",
          vec.isDiag ? "is-ok" : vec.len > 0 ? "is-active" : ""
        );
      }

      var dxPx = vec.dirX * state.speed * dt;
      var dyPx = vec.dirY * state.speed * dt;
      codePanel.setLine(
        "pos",
        "  position += direction * " + state.speed + " * " + fmt(dt, 4) + " # +(" + fmt(dxPx, 2) + ", " + fmt(dyPx, 2) + ")",
        vec.isBug ? "is-warn" : vec.isDiag ? "is-ok" : vec.len > 0 ? "is-active" : ""
      );
    }

    btnNormalize.addEventListener("click", function () {
      state.normalize = !state.normalize;
      btnNormalize.setAttribute("aria-pressed", state.normalize ? "true" : "false");
      btnNormalize.textContent = state.normalize ? ".normalized(): ON" : ".normalized(): OFF";
      renderStatic();
    });

    btnHoldLatch.addEventListener("click", function () {
      state.holdLatch = !state.holdLatch;
      btnHoldLatch.setAttribute("aria-pressed", state.holdLatch ? "true" : "false");
      btnHoldLatch.textContent = state.holdLatch ? "Hold Dir: ON" : "Hold Dir: OFF";
      if (!state.holdLatch) {
        state.latchedDx = 0;
        state.latchedDy = 0;
        syncLoop();
      }
      renderStatic();
    });

    btnStep.addEventListener("click", function () {
      var dir = getActiveInputDir();
      if (dir.dx === 0 && dir.dy === 0) {
        // Default step down-right so a learner clicking Step 1 Frame immediately sees diagonal behavior
        stepWithDir(1, 1, 1 / state.fps);
      } else {
        stepWithDir(dir.dx, dir.dy, 1 / state.fps);
      }
    });

    btnReset.addEventListener("click", function () {
      stopLoop();
      state.x = START_X;
      state.y = START_Y;
      state.speed = 200;
      state.fps = 60;
      state.normalize = true;
      state.holdLatch = false;
      state.latchedDx = 0;
      state.latchedDy = 0;
      state.heldDx = 0;
      state.heldDy = 0;
      state.trail = [];
      state.frames = 0;
      kb.clear();
      speedField.setValue(200);
      fpsField.setValue("60");
      btnNormalize.setAttribute("aria-pressed", "true");
      btnNormalize.textContent = ".normalized(): ON";
      btnHoldLatch.setAttribute("aria-pressed", "false");
      btnHoldLatch.textContent = "Hold Dir: OFF";
      renderStatic();
    });

    renderStatic();
  }

  // ─── 2. Collision, Layer/Mask & Signal Lab (M03) ──────────────────────────

  function mountCollisionSignalLab(root) {
    var WORLD_W = 640;
    var WORLD_H = 360;
    var PLAYER_HALF = 20;
    var SPEED = 200;
    var PHYSICS_DT = 1 / 60;

    // Wall (StaticBody2D) positioned between Player start (340, 115) and TestZone (160, 180)
    var WALL = { x: 248, y: 52, w: 32, h: 93 };
    // TestZone (Area2D) centered at (160, 180), size 100x100 (matches Module 03!)
    var ZONE = { x: 110, y: 130, w: 100, h: 100 };

    var state = {
      px: 340,
      py: 115,
      playerLayer1: true,
      wallLayer1: true,
      zoneMask1: true,
      holdLatch: false,
      latchedDx: 0,
      latchedDy: 0,
      heldDx: 0,
      heldDy: 0,
      arenaFocused: false,
      slidingAxis: null, // "x" | "y" | "xy" | null
      wasDetectedInZone: false,
      pulseActive: false,
      pulseProgress: 0,
      logs: ["# Output ready. Move Player into TestZone (100x100) at (160, 180)."],
    };

    var rafId = null;
    var lastTime = 0;
    var accumulator = 0;

    root.appendChild(
      makeHeader(
        "Collision, Layer/Mask & Signal Lab",
        "Module 03",
        "Slide Player (CharacterBody2D) along Wall (StaticBody2D) with move_and_slide(), enter TestZone (Area2D) to emit body_entered, and toggle Layer/Mask bits."
      )
    );

    // Controls row
    var chkPlayerLayer = makeCheckboxField({
      idPrefix: "cs-pl1",
      label: "Player Layer 1",
      checked: state.playerLayer1,
      onChange: function (checked) {
        state.playerLayer1 = checked;
        checkZoneSignal(false);
        render();
      },
    });
    var chkWallLayer = makeCheckboxField({
      idPrefix: "cs-wl1",
      label: "Wall Layer 1",
      checked: state.wallLayer1,
      onChange: function (checked) {
        state.wallLayer1 = checked;
        render();
      },
    });
    var chkZoneMask = makeCheckboxField({
      idPrefix: "cs-zm1",
      label: "TestZone Mask 1",
      checked: state.zoneMask1,
      onChange: function (checked) {
        state.zoneMask1 = checked;
        checkZoneSignal(false);
        render();
      },
    });

    var btnHoldLatch = el("button", {
      type: "button",
      className: "iw-btn",
      "aria-pressed": "false",
      text: "Hold Dir: OFF",
    });
    var btnStep = el("button", {
      type: "button",
      className: "iw-btn",
      text: "Step 1 Frame",
    });
    var btnReset = el("button", {
      type: "button",
      className: "iw-btn",
      text: "Reset",
    });

    root.appendChild(
      el("div", { className: "iw-controls-row" }, [
        chkPlayerLayer.label,
        chkWallLayer.label,
        chkZoneMask.label,
      ])
    );
    root.appendChild(
      el("div", { className: "iw-controls-row" }, [btnHoldLatch, btnStep, btnReset])
    );

    var split = el("div", { className: "iw-split" });
    var leftCol = el("div", { style: "display:flex;flex-direction:column;gap:0.75rem;" });
    var rightCol = el("div", { style: "display:flex;flex-direction:column;gap:0.75rem;" });

    var focusChip = el("span", {
      className: "iw-chip",
      text: "Click arena or Tab into it for WASD / Arrows",
    });
    var statusChip = el("span", {
      className: "iw-chip is-sky",
      text: "Idle",
    });
    leftCol.appendChild(
      el("div", {
        style: "display:flex;flex-wrap:wrap;gap:0.4rem;align-items:center;justify-content:space-between;",
      }, [focusChip, statusChip])
    );

    // SVG Arena (640x360)
    var svg = svgEl("svg", {
      className: "iw-svg",
      viewBox: "0 0 " + WORLD_W + " " + WORLD_H,
      tabindex: "0",
      role: "application",
      "aria-label": "Collision and signal 2D arena. Focus and use Arrow keys or WASD to move Player.",
    });
    svg.appendChild(
      svgEl("title", {}, [
        document.createTextNode("Main scene with Player CharacterBody2D, Wall StaticBody2D, and TestZone Area2D"),
      ])
    );

    svg.appendChild(svgEl("rect", { x: 0, y: 0, width: WORLD_W, height: WORLD_H, fill: "#020617" }));

    var gridGroup = svgEl("g", { "aria-hidden": "true" });
    for (var gx = 40; gx < WORLD_W; gx += 40) {
      gridGroup.appendChild(
        svgEl("line", { x1: gx, y1: 0, x2: gx, y2: WORLD_H, stroke: "rgba(148,163,184,0.08)", "stroke-width": 1 })
      );
    }
    for (var gy = 40; gy < WORLD_H; gy += 40) {
      gridGroup.appendChild(
        svgEl("line", { x1: 0, y1: gy, x2: WORLD_W, y2: gy, stroke: "rgba(148,163,184,0.08)", "stroke-width": 1 })
      );
    }
    svg.appendChild(gridGroup);

    var focusBorder = svgEl("rect", {
      x: 1,
      y: 1,
      width: WORLD_W - 2,
      height: WORLD_H - 2,
      rx: 6,
      fill: "none",
      stroke: "transparent",
      "stroke-width": 3,
    });
    svg.appendChild(focusBorder);

    // TestZone (Area2D)
    var zoneRect = svgEl("rect", {
      x: ZONE.x,
      y: ZONE.y,
      width: ZONE.w,
      height: ZONE.h,
      rx: 6,
      fill: "rgba(52, 211, 153, 0.14)",
      stroke: "#34d399",
      "stroke-width": 2,
      "stroke-dasharray": "6 4",
    });
    var zoneLabel = svgEl("text", {
      x: ZONE.x + ZONE.w / 2,
      y: ZONE.y - 10,
      "text-anchor": "middle",
      fill: "#6ee7b7",
      "font-size": "12",
      "font-family": "JetBrains Mono, monospace",
      text: "TestZone (Area2D)",
    });
    var zoneSub = svgEl("text", {
      x: ZONE.x + ZONE.w / 2,
      y: ZONE.y + ZONE.h / 2 + 4,
      "text-anchor": "middle",
      fill: "#a7f3d0",
      "font-size": "11",
      "font-family": "JetBrains Mono, monospace",
      text: "Mask: [1]",
    });
    svg.appendChild(zoneRect);
    svg.appendChild(zoneLabel);
    svg.appendChild(zoneSub);

    // Wall (StaticBody2D)
    var wallRect = svgEl("rect", {
      x: WALL.x,
      y: WALL.y,
      width: WALL.w,
      height: WALL.h,
      rx: 4,
      fill: "#334155",
      stroke: "#94a3b8",
      "stroke-width": 2,
    });
    var wallLabel = svgEl("text", {
      x: WALL.x + WALL.w / 2,
      y: WALL.y - 10,
      "text-anchor": "middle",
      fill: "#cbd5e1",
      "font-size": "12",
      "font-family": "JetBrains Mono, monospace",
      text: "Wall (StaticBody2D)",
    });
    var wallLayerTag = svgEl("text", {
      x: WALL.x + WALL.w / 2,
      y: WALL.y + WALL.h + 16,
      "text-anchor": "middle",
      fill: "#94a3b8",
      "font-size": "11",
      "font-family": "JetBrains Mono, monospace",
      text: "Layer: [1]",
    });
    svg.appendChild(wallRect);
    svg.appendChild(wallLabel);
    svg.appendChild(wallLayerTag);

    // Signal bus header inside SVG (TestZone --body_entered--> Main)
    var signalWire = svgEl("line", {
      x1: 185,
      y1: 28,
      x2: 430,
      y2: 28,
      stroke: "#475569",
      "stroke-width": 2.5,
      "stroke-dasharray": "5 4",
    });
    var signalPulseDot = svgEl("circle", {
      cx: 185,
      cy: 28,
      r: 6,
      fill: "#34d399",
      opacity: "0",
    });
    var signalBadgeRect = svgEl("rect", {
      x: 240,
      y: 12,
      width: 135,
      height: 22,
      rx: 11,
      fill: "#0f172a",
      stroke: "#475569",
      "stroke-width": 1.5,
    });
    var signalBadgeText = svgEl("text", {
      x: 307.5,
      y: 27,
      "text-anchor": "middle",
      fill: "#94a3b8",
      "font-size": "11",
      "font-family": "JetBrains Mono, monospace",
      text: "body_entered",
    });
    svg.appendChild(
      svgEl("rect", {
        x: 75,
        y: 12,
        width: 110,
        height: 26,
        rx: 5,
        fill: "#0f172a",
        stroke: "#34d399",
        "stroke-width": 1.5,
      })
    );
    svg.appendChild(
      svgEl("text", {
        x: 130,
        y: 29,
        "text-anchor": "middle",
        fill: "#6ee7b7",
        "font-size": "11",
        "font-family": "JetBrains Mono, monospace",
        text: "TestZone",
      })
    );
    svg.appendChild(signalWire);
    svg.appendChild(signalBadgeRect);
    svg.appendChild(signalBadgeText);
    svg.appendChild(signalPulseDot);
    svg.appendChild(
      svgEl("rect", {
        x: 430,
        y: 12,
        width: 120,
        height: 26,
        rx: 5,
        fill: "#0f172a",
        stroke: "#38bdf8",
        "stroke-width": 1.5,
      })
    );
    svg.appendChild(
      svgEl("text", {
        x: 490,
        y: 29,
        "text-anchor": "middle",
        fill: "#7dd3fc",
        "font-size": "11",
        "font-family": "JetBrains Mono, monospace",
        text: "Main (Node2D)",
      })
    );

    // Player (CharacterBody2D)
    var playerGroup = svgEl("g", { transform: "translate(" + state.px + "," + state.py + ")" });
    var playerHitbox = svgEl("rect", {
      x: -PLAYER_HALF,
      y: -PLAYER_HALF,
      width: PLAYER_HALF * 2,
      height: PLAYER_HALF * 2,
      rx: 4,
      fill: "rgba(56, 189, 248, 0.25)",
      stroke: "#38bdf8",
      "stroke-width": 2,
    });
    var playerCore = svgEl("circle", {
      cx: 0,
      cy: 0,
      r: 8,
      fill: "#38bdf8",
    });
    var playerLabel = svgEl("text", {
      x: 0,
      y: -26,
      "text-anchor": "middle",
      fill: "#bae6fd",
      "font-size": "12",
      "font-family": "JetBrains Mono, monospace",
      text: "Player (Layer 1)",
    });
    playerGroup.appendChild(playerHitbox);
    playerGroup.appendChild(playerCore);
    playerGroup.appendChild(playerLabel);
    svg.appendChild(playerGroup);

    var dpad = makeDPad({
      ariaLabel: "8-way movement D-pad for Collision Lab",
      onPressStart: function (dx, dy) {
        if (state.holdLatch) {
          if (state.latchedDx === dx && state.latchedDy === dy) {
            state.latchedDx = 0;
            state.latchedDy = 0;
          } else {
            state.latchedDx = dx;
            state.latchedDy = dy;
          }
          syncLoop();
          render();
        } else {
          state.heldDx = dx;
          state.heldDy = dy;
          stepPhysics(PHYSICS_DT);
          syncLoop();
        }
      },
      onPressEnd: function () {
        if (!state.holdLatch) {
          state.heldDx = 0;
          state.heldDy = 0;
          syncLoop();
          render();
        }
      },
      onKeyboardActivate: function (dx, dy) {
        if (state.holdLatch) {
          if (state.latchedDx === dx && state.latchedDy === dy) {
            state.latchedDx = 0;
            state.latchedDy = 0;
          } else {
            state.latchedDx = dx;
            state.latchedDy = dy;
          }
          syncLoop();
          render();
        } else {
          stepWithDir(dx, dy, PHYSICS_DT);
        }
      },
      onStop: function () {
        state.latchedDx = 0;
        state.latchedDy = 0;
        state.heldDx = 0;
        state.heldDy = 0;
        kb.clear();
        syncLoop();
        render();
      },
    });

    leftCol.appendChild(svg);
    leftCol.appendChild(
      el(
        "div",
        {
          className: "iw-panel",
          style: "display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:0.75rem;",
        },
        [
          dpad.grid,
          el("div", { style: "flex:1 1 160px;font-size:0.78rem;color:#94a3b8;" }, [
            el("div", {
              style: "color:#e2e8f0;font-weight:600;margin-bottom:0.2rem;",
              text: "Try this:",
            }),
            el("div", {
              text: "Hold ↙ or ↖ into Wall to watch move_and_slide() slide smoothly around it into TestZone, or uncheck Wall Layer 1 to walk straight through!",
            }),
          ]),
        ]
      )
    );

    // Right column: GDScript trace + Output console
    var codePanel = makeCodePanel("player.gd + main.gd", "_physics_process (60 Hz)", [
      { id: "p_ext", text: "extends CharacterBody2D # player.gd" },
      { id: "p_fn", text: "func _physics_process(_delta: float) -> void:" },
      { id: "p_dir", text: "  var direction := _get_input_direction()" },
      { id: "p_vel", text: "  velocity = direction * 200.0" },
      { id: "p_slide", text: "  move_and_slide()" },
      { id: "sep", text: "# ── main.gd ──────────────────────────────" },
      { id: "m_fn", text: "func _on_test_zone_body_entered(body: Node2D):" },
      { id: "m_prt", text: '  print("Something entered the zone: ", body.name)' },
    ]);

    var consoleLabel = el("div", {
      className: "iw-label",
      style: "font-size:0.75rem;text-transform:uppercase;letter-spacing:0.04em;",
      text: "Godot Output Console",
    });
    var consoleBox = el("div", {
      className: "iw-console",
      "aria-live": "polite",
      role: "log",
      "aria-label": "Godot Output panel log",
    });

    rightCol.appendChild(codePanel.panel);
    rightCol.appendChild(consoleLabel);
    rightCol.appendChild(consoleBox);

    split.appendChild(leftCol);
    split.appendChild(rightCol);
    root.appendChild(split);

    var kb = bindArenaKeyboard(svg, function () {
      syncLoop();
      render();
    });

    svg.addEventListener("focus", function () {
      state.arenaFocused = true;
      render();
    });
    svg.addEventListener("blur", function () {
      state.arenaFocused = false;
      render();
    });

    function appendLog(line) {
      state.logs.push(line);
      if (state.logs.length > 18) state.logs.shift();
      renderConsole();
    }

    function renderConsole() {
      while (consoleBox.firstChild) {
        consoleBox.removeChild(consoleBox.firstChild);
      }
      state.logs.forEach(function (line) {
        consoleBox.appendChild(el("div", { text: line }));
      });
      consoleBox.scrollTop = consoleBox.scrollHeight;
    }

    function overlapsWall(cx, cy) {
      return (
        cx + PLAYER_HALF > WALL.x &&
        cx - PLAYER_HALF < WALL.x + WALL.w &&
        cy + PLAYER_HALF > WALL.y &&
        cy - PLAYER_HALF < WALL.y + WALL.h
      );
    }

    function overlapsZone(cx, cy) {
      return (
        cx + PLAYER_HALF > ZONE.x &&
        cx - PLAYER_HALF < ZONE.x + ZONE.w &&
        cy + PLAYER_HALF > ZONE.y &&
        cy - PLAYER_HALF < ZONE.y + ZONE.h
      );
    }

    function checkZoneSignal(allowPulse) {
      var inZone = overlapsZone(state.px, state.py);
      var canDetect = state.playerLayer1 && state.zoneMask1;
      var detected = inZone && canDetect;
      if (detected && !state.wasDetectedInZone) {
        appendLog("Something entered the zone: Player");
        if (allowPulse && !prefersReducedMotion()) {
          state.pulseActive = true;
          state.pulseProgress = 0;
          syncLoop();
        }
      }
      state.wasDetectedInZone = detected;
    }

    function getActiveInputDir() {
      if (kb.hasAny()) return kb.getDir();
      if (state.heldDx !== 0 || state.heldDy !== 0) {
        return { dx: state.heldDx, dy: state.heldDy };
      }
      return { dx: state.latchedDx, dy: state.latchedDy };
    }

    function stepWithDir(dx, dy, dt) {
      var len = Math.hypot(dx, dy);
      var nx = len > 0 ? dx / len : 0;
      var ny = len > 0 ? dy / len : 0;
      var moveX = nx * SPEED * dt;
      var moveY = ny * SPEED * dt;

      var slidX = false;
      var slidY = false;

      // Move X and resolve Wall AABB
      var tryX = Math.max(PLAYER_HALF, Math.min(WORLD_W - PLAYER_HALF, state.px + moveX));
      if (state.wallLayer1 && overlapsWall(tryX, state.py)) {
        if (moveX > 0) {
          tryX = WALL.x - PLAYER_HALF;
        } else if (moveX < 0) {
          tryX = WALL.x + WALL.w + PLAYER_HALF;
        }
        slidX = true;
      }
      state.px = tryX;

      // Move Y and resolve Wall AABB
      var tryY = Math.max(PLAYER_HALF + 44, Math.min(WORLD_H - PLAYER_HALF, state.py + moveY));
      if (state.wallLayer1 && overlapsWall(state.px, tryY)) {
        if (moveY > 0) {
          tryY = WALL.y - PLAYER_HALF;
        } else if (moveY < 0) {
          tryY = WALL.y + WALL.h + PLAYER_HALF;
        }
        slidY = true;
      }
      state.py = tryY;

      state.slidingAxis = slidX && slidY ? "xy" : slidX ? "x" : slidY ? "y" : null;
      checkZoneSignal(true);
      render(nx, ny);
    }

    function stepPhysics(dt) {
      var dir = getActiveInputDir();
      stepWithDir(dir.dx, dir.dy, dt);
    }

    function stopLoop() {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
      lastTime = 0;
      accumulator = 0;
    }

    function tick(now) {
      var dir = getActiveInputDir();
      var moving = dir.dx !== 0 || dir.dy !== 0;
      if (!moving && !state.pulseActive) {
        stopLoop();
        render();
        return;
      }
      if (!lastTime) lastTime = now;
      var elapsed = Math.min(0.1, (now - lastTime) / 1000);
      lastTime = now;

      if (moving) {
        accumulator += elapsed;
        while (accumulator >= PHYSICS_DT) {
          stepWithDir(dir.dx, dir.dy, PHYSICS_DT);
          accumulator -= PHYSICS_DT;
        }
      }
      if (state.pulseActive) {
        state.pulseProgress += elapsed * 2.2;
        if (state.pulseProgress >= 1) {
          state.pulseActive = false;
          state.pulseProgress = 0;
        }
        render();
      }
      if (moving || state.pulseActive) {
        rafId = requestAnimationFrame(tick);
      } else {
        stopLoop();
      }
    }

    function syncLoop() {
      var dir = getActiveInputDir();
      var moving = dir.dx !== 0 || dir.dy !== 0;
      if ((moving || state.pulseActive) && rafId === null) {
        lastTime = 0;
        accumulator = 0;
        rafId = requestAnimationFrame(tick);
      } else if (!moving && !state.pulseActive && rafId !== null) {
        stopLoop();
      }
    }

    function render(nxOpt, nyOpt) {
      var dir = getActiveInputDir();
      var len = Math.hypot(dir.dx, dir.dy);
      var nx = nxOpt !== undefined ? nxOpt : len > 0 ? dir.dx / len : 0;
      var ny = nyOpt !== undefined ? nyOpt : len > 0 ? dir.dy / len : 0;
      var moving = len > 0;
      var inZone = overlapsZone(state.px, state.py);
      var canDetect = state.playerLayer1 && state.zoneMask1;
      var detected = inZone && canDetect;

      dpad.syncActive(dir.dx, dir.dy);

      focusChip.textContent = state.arenaFocused
        ? "Arena Focused: WASD / Arrows active"
        : "Click arena or Tab into it for WASD / Arrows";
      focusChip.className = state.arenaFocused ? "iw-chip is-sky" : "iw-chip";
      focusBorder.setAttribute("stroke", state.arenaFocused ? "#38bdf8" : "transparent");

      if (detected) {
        statusChip.textContent = "Signal: body_entered(Player)";
        statusChip.className = "iw-chip is-ok";
      } else if (inZone && !canDetect) {
        statusChip.textContent = "Inside TestZone (Mask/Layer Mismatch — Silent)";
        statusChip.className = "iw-chip is-amber";
      } else if (state.slidingAxis) {
        statusChip.textContent = "move_and_slide(): Sliding along Wall";
        statusChip.className = "iw-chip is-sky";
      } else if (moving) {
        statusChip.textContent = "Moving (" + fmt(nx * SPEED, 0) + ", " + fmt(ny * SPEED, 0) + ") px/s";
        statusChip.className = "iw-chip is-sky";
      } else {
        statusChip.textContent = "Idle at (" + Math.round(state.px) + ", " + Math.round(state.py) + ")";
        statusChip.className = "iw-chip";
      }

      // Wall styling based on Wall Layer 1
      wallRect.setAttribute("fill", state.wallLayer1 ? "#334155" : "rgba(51, 65, 85, 0.15)");
      wallRect.setAttribute("stroke", state.wallLayer1 ? "#94a3b8" : "#475569");
      wallRect.setAttribute("stroke-dasharray", state.wallLayer1 ? "none" : "5 4");
      wallLayerTag.textContent = state.wallLayer1 ? "Layer: [1] (Solid)" : "Layer: [] (Pass-through)";
      wallLayerTag.setAttribute("fill", state.wallLayer1 ? "#94a3b8" : "#fda4af");

      // TestZone styling
      zoneRect.setAttribute(
        "fill",
        detected
          ? "rgba(52, 211, 153, 0.34)"
          : inZone
            ? "rgba(251, 191, 36, 0.16)"
            : "rgba(52, 211, 153, 0.12)"
      );
      zoneRect.setAttribute(
        "stroke",
        detected ? "#34d399" : state.zoneMask1 ? "#34d399" : "#64748b"
      );
      zoneSub.textContent = state.zoneMask1 ? "Mask: [1]" : "Mask: [] (Off)";
      zoneSub.setAttribute("fill", state.zoneMask1 ? "#a7f3d0" : "#fda4af");

      // Player visual
      playerGroup.setAttribute("transform", "translate(" + fmt(state.px, 1) + "," + fmt(state.py, 1) + ")");
      playerHitbox.setAttribute("stroke", state.playerLayer1 ? "#38bdf8" : "#fbbf24");
      playerHitbox.setAttribute(
        "fill",
        state.playerLayer1 ? "rgba(56, 189, 248, 0.25)" : "rgba(251, 191, 36, 0.16)"
      );
      playerLabel.textContent = state.playerLayer1 ? "Player (Layer 1)" : "Player (Layer [])";

      // Signal wire & pulse
      if (state.pulseActive) {
        signalWire.setAttribute("stroke", "#34d399");
        signalBadgeRect.setAttribute("stroke", "#34d399");
        signalBadgeText.setAttribute("fill", "#6ee7b7");
        signalPulseDot.setAttribute("cx", String(185 + state.pulseProgress * (430 - 185)));
        signalPulseDot.setAttribute("opacity", "1");
      } else if (detected) {
        signalWire.setAttribute("stroke", "#34d399");
        signalBadgeRect.setAttribute("stroke", "#34d399");
        signalBadgeText.setAttribute("fill", "#6ee7b7");
        signalPulseDot.setAttribute("opacity", "0");
      } else {
        signalWire.setAttribute("stroke", "#475569");
        signalBadgeRect.setAttribute("stroke", "#475569");
        signalBadgeText.setAttribute("fill", "#94a3b8");
        signalPulseDot.setAttribute("opacity", "0");
      }

      // Code trace
      var vx = Math.round(nx * SPEED);
      var vy = Math.round(ny * SPEED);
      codePanel.setLine("p_dir", "  var direction := Vector2(" + fmt(nx, 2) + ", " + fmt(ny, 2) + ")", moving ? "is-active" : "");
      codePanel.setLine("p_vel", "  velocity = Vector2(" + vx + ", " + vy + ")", moving ? "is-active" : "");
      codePanel.setLine(
        "p_slide",
        state.slidingAxis
          ? "  move_and_slide() # sliding along Wall!"
          : !state.wallLayer1 && overlapsWall(state.px, state.py)
            ? "  move_and_slide() # Wall Layer 1 OFF!"
            : "  move_and_slide()",
        state.slidingAxis ? "is-ok" : moving ? "is-active" : ""
      );
      codePanel.setLine(
        "m_fn",
        "func _on_test_zone_body_entered(body: Node2D):",
        detected ? "is-ok" : inZone && !canDetect ? "is-warn" : ""
      );
      codePanel.setLine(
        "m_prt",
        detected
          ? '  print("Something entered the zone: ", "Player")'
          : inZone && !canDetect
            ? "  # blocked: Layer 1 & Mask 1 must both match"
            : '  print("Something entered the zone: ", body.name)',
        detected ? "is-ok" : inZone && !canDetect ? "is-warn" : ""
      );

      // Console updates only via renderConsole() on log changes to avoid 60Hz live-region noise
    }

    btnHoldLatch.addEventListener("click", function () {
      state.holdLatch = !state.holdLatch;
      btnHoldLatch.setAttribute("aria-pressed", state.holdLatch ? "true" : "false");
      btnHoldLatch.textContent = state.holdLatch ? "Hold Dir: ON" : "Hold Dir: OFF";
      if (!state.holdLatch) {
        state.latchedDx = 0;
        state.latchedDy = 0;
        syncLoop();
      }
      render();
    });

    btnStep.addEventListener("click", function () {
      var dir = getActiveInputDir();
      if (dir.dx === 0 && dir.dy === 0) {
        stepWithDir(-1, 1, PHYSICS_DT * 4);
      } else {
        stepWithDir(dir.dx, dir.dy, PHYSICS_DT * 4);
      }
    });

    btnReset.addEventListener("click", function () {
      stopLoop();
      state.px = 340;
      state.py = 115;
      state.playerLayer1 = true;
      state.wallLayer1 = true;
      state.zoneMask1 = true;
      state.holdLatch = false;
      state.latchedDx = 0;
      state.latchedDy = 0;
      state.heldDx = 0;
      state.heldDy = 0;
      state.slidingAxis = null;
      state.wasDetectedInZone = false;
      state.pulseActive = false;
      state.pulseProgress = 0;
      state.logs = ["# Output ready. Move Player into TestZone (100x100) at (160, 180)."];
      kb.clear();
      chkPlayerLayer.setChecked(true);
      chkWallLayer.setChecked(true);
      chkZoneMask.setChecked(true);
      btnHoldLatch.setAttribute("aria-pressed", "false");
      btnHoldLatch.textContent = "Hold Dir: OFF";
      renderConsole();
      render();
    });

    renderConsole();
    render();
  }

  // ─── 3. Camera2D Limits & Smoothing Lab (M05) ─────────────────────────────

  function mountCameraLimitsLab(root) {
    var MAP_W = 640;
    var MAP_H = 480;
    var VIEW_W = 640;
    var VIEW_H = 360;
    var VB_X = -340;
    var VB_Y = -200;
    var VB_W = 1320;
    var VB_H = 880;
    var PLAYER_SPEED = 240;

    var PRESETS = {
      willowbrook: {
        id: "willowbrook",
        label: "Willowbrook 0..640x480",
        left: 0,
        top: 0,
        right: 640,
        bottom: 480,
      },
      unlimited: {
        id: "unlimited",
        label: "Default +/-10000000 (Void Bleed)",
        left: -10000000,
        top: -10000000,
        right: 10000000,
        bottom: 10000000,
      },
      zeros: {
        id: "zeros",
        label: "All Zeros Trap (0,0)",
        left: 0,
        top: 0,
        right: 0,
        bottom: 0,
      },
    };

    var state = {
      px: 120,
      py: 100,
      camX: 0,
      camY: 0,
      preset: "willowbrook",
      smoothing: true,
      useResetSmoothing: true,
      holdLatch: false,
      latchedDx: 0,
      latchedDy: 0,
      heldDx: 0,
      heldDy: 0,
      arenaFocused: false,
      lastTeleported: false,
      lastTeleportResetCalled: false,
    };

    // Compute exact initial camera top-left
    function computeTargetCam(px, py, presetId) {
      var p = PRESETS[presetId];
      if (presetId === "zeros") {
        // Godot pins viewport top-left at (0, 0) when all 4 limits are 0
        return { x: 0, y: 0 };
      }
      var tx = px - VIEW_W / 2;
      var ty = py - VIEW_H / 2;
      var maxX = Math.max(p.left, p.right - VIEW_W);
      var maxY = Math.max(p.top, p.bottom - VIEW_H);
      return {
        x: Math.max(p.left, Math.min(maxX, tx)),
        y: Math.max(p.top, Math.min(maxY, ty)),
      };
    }

    var initCam = computeTargetCam(state.px, state.py, state.preset);
    state.camX = initCam.x;
    state.camY = initCam.y;

    var rafId = null;
    var lastTime = 0;

    root.appendChild(
      makeHeader(
        "Camera2D Limits & Smoothing Lab",
        "Module 05",
        "Move Player across Willowbrook (640x480) or click anywhere on the map. Compare clamped limits against default ±10000000 void bleed and the (0,0) trap, then test reset_smoothing() on teleport."
      )
    );

    // Preset buttons
    var presetBtns = {};
    var presetRow = el("div", {
      className: "iw-controls-row",
      role: "group",
      "aria-label": "Camera2D limit presets",
    });
    Object.keys(PRESETS).forEach(function (key) {
      var p = PRESETS[key];
      var btn = el("button", {
        type: "button",
        className: "iw-btn",
        "aria-pressed": key === state.preset ? "true" : "false",
        text: p.label,
      });
      btn.addEventListener("click", function () {
        state.preset = key;
        state.lastTeleported = false;
        if (!state.smoothing || prefersReducedMotion()) {
          var t = computeTargetCam(state.px, state.py, state.preset);
          state.camX = t.x;
          state.camY = t.y;
        }
        syncLoop();
        render();
      });
      presetBtns[key] = btn;
      presetRow.appendChild(btn);
    });

    var btnSmoothing = el("button", {
      type: "button",
      className: "iw-btn",
      "aria-pressed": "true",
      text: "Position Smoothing (5.0): ON",
    });
    var btnResetSmoothOpt = el("button", {
      type: "button",
      className: "iw-btn",
      "aria-pressed": "true",
      text: "reset_smoothing(): ON",
    });
    var btnTeleport = el("button", {
      type: "button",
      className: "iw-btn iw-btn-primary",
      text: "Teleport Across Map",
    });
    var btnHoldLatch = el("button", {
      type: "button",
      className: "iw-btn",
      "aria-pressed": "false",
      text: "Hold Dir: OFF",
    });
    var btnReset = el("button", {
      type: "button",
      className: "iw-btn",
      text: "Reset",
    });

    root.appendChild(presetRow);
    root.appendChild(
      el("div", { className: "iw-controls-row" }, [
        btnSmoothing,
        btnResetSmoothOpt,
        btnTeleport,
        btnHoldLatch,
        btnReset,
      ])
    );

    var split = el("div", { className: "iw-split" });
    var leftCol = el("div", { style: "display:flex;flex-direction:column;gap:0.75rem;" });
    var rightCol = el("div", { style: "display:flex;flex-direction:column;gap:0.75rem;" });

    var focusChip = el("span", {
      className: "iw-chip",
      text: "Click map to move Player · Focus for WASD / Arrows",
    });
    var bleedChip = el("span", {
      className: "iw-chip is-ok",
      text: "Void Bleed: 0%",
    });
    leftCol.appendChild(
      el("div", {
        style: "display:flex;flex-wrap:wrap;gap:0.4rem;align-items:center;justify-content:space-between;",
      }, [focusChip, bleedChip])
    );

    // SVG Map
    var svg = svgEl("svg", {
      className: "iw-svg",
      viewBox: VB_X + " " + VB_Y + " " + VB_W + " " + VB_H,
      tabindex: "0",
      role: "application",
      "aria-label": "Willowbrook 640 by 480 map inside void backdrop. Click to place Player or focus and use Arrow keys or WASD.",
      style: "cursor:crosshair;",
    });
    svg.appendChild(
      svgEl("title", {}, [
        document.createTextNode("Willowbrook 640x480 tilemap and Camera2D 640x360 viewport frame"),
      ])
    );

    // Void backdrop
    var defs = svgEl("defs");
    var voidPattern = svgEl("pattern", {
      id: nextId("voidpat"),
      width: 24,
      height: 24,
      patternUnits: "userSpaceOnUse",
    });
    voidPattern.appendChild(svgEl("rect", { width: 24, height: 24, fill: "#020617" }));
    voidPattern.appendChild(
      svgEl("path", {
        d: "M 0 24 L 24 0 M -6 6 L 6 -6 M 18 30 L 30 18",
        stroke: "rgba(148, 163, 184, 0.14)",
        "stroke-width": 1.5,
      })
    );
    defs.appendChild(voidPattern);
    svg.appendChild(defs);

    svg.appendChild(
      svgEl("rect", {
        x: VB_X,
        y: VB_Y,
        width: VB_W,
        height: VB_H,
        fill: "url(#" + voidPattern.getAttribute("id") + ")",
      })
    );
    svg.appendChild(
      svgEl("text", {
        x: -170,
        y: -115,
        fill: "#64748b",
        "font-size": "24",
        "font-family": "JetBrains Mono, monospace",
        text: "VOID (Outside Map)",
      })
    );

    // Willowbrook 640x480 map
    var mapGroup = svgEl("g");
    mapGroup.appendChild(
      svgEl("rect", {
        x: 0,
        y: 0,
        width: MAP_W,
        height: MAP_H,
        fill: "#143524",
        stroke: "#34d399",
        "stroke-width": 3,
      })
    );
    // Cobble crossroads
    mapGroup.appendChild(svgEl("rect", { x: 280, y: 0, width: 80, height: MAP_H, fill: "#334155", opacity: "0.7" }));
    mapGroup.appendChild(svgEl("rect", { x: 0, y: 205, width: MAP_W, height: 70, fill: "#334155", opacity: "0.7" }));
    // Town roofs & pond landmarks
    mapGroup.appendChild(svgEl("rect", { x: 70, y: 55, width: 120, height: 85, rx: 8, fill: "#7c2d12", stroke: "#ea580c", "stroke-width": 2 }));
    mapGroup.appendChild(svgEl("rect", { x: 430, y: 65, width: 130, height: 90, rx: 8, fill: "#1e3a8a", stroke: "#60a5fa", "stroke-width": 2 }));
    mapGroup.appendChild(svgEl("ellipse", { cx: 145, cy: 375, rx: 75, ry: 48, fill: "#0369a1", stroke: "#38bdf8", "stroke-width": 2 }));
    mapGroup.appendChild(svgEl("rect", { x: 425, y: 330, width: 145, height: 95, rx: 8, fill: "#78350f", stroke: "#f59e0b", "stroke-width": 2 }));
    mapGroup.appendChild(
      svgEl("text", {
        x: 320,
        y: 34,
        "text-anchor": "middle",
        fill: "#a7f3d0",
        "font-size": "22",
        "font-weight": "700",
        "font-family": "JetBrains Mono, monospace",
        text: "Willowbrook (640 x 480)",
      })
    );
    svg.appendChild(mapGroup);

    // Void bleed overlay group (rendered inside camera viewport wherever outside 0..640 x 0..480)
    var voidBleedGroup = svgEl("g", { "aria-hidden": "true" });
    svg.appendChild(voidBleedGroup);

    // Camera2D 640x360 viewport frame
    var camRect = svgEl("rect", {
      x: state.camX,
      y: state.camY,
      width: VIEW_W,
      height: VIEW_H,
      fill: "rgba(56, 189, 248, 0.08)",
      stroke: "#38bdf8",
      "stroke-width": 4,
    });
    var camLabel = svgEl("text", {
      x: state.camX + 14,
      y: state.camY + 28,
      fill: "#7dd3fc",
      "font-size": "20",
      "font-weight": "600",
      "font-family": "JetBrains Mono, monospace",
      text: "Camera2D (640x360)",
    });
    svg.appendChild(camRect);
    svg.appendChild(camLabel);

    // Player dot
    var playerDotGroup = svgEl("g", { transform: "translate(" + state.px + "," + state.py + ")" });
    playerDotGroup.appendChild(
      svgEl("circle", { cx: 0, cy: 0, r: 16, fill: "#38bdf8", stroke: "#f8fafc", "stroke-width": 3 })
    );
    playerDotGroup.appendChild(
      svgEl("text", {
        x: 0,
        y: -24,
        "text-anchor": "middle",
        fill: "#f8fafc",
        "font-size": "19",
        "font-weight": "700",
        "font-family": "JetBrains Mono, monospace",
        text: "Player",
      })
    );
    svg.appendChild(playerDotGroup);

    var focusBorder = svgEl("rect", {
      x: VB_X + 3,
      y: VB_Y + 3,
      width: VB_W - 6,
      height: VB_H - 6,
      fill: "none",
      stroke: "transparent",
      "stroke-width": 6,
    });
    svg.appendChild(focusBorder);

    var dpad = makeDPad({
      ariaLabel: "8-way movement D-pad for Willowbrook Camera2D",
      onPressStart: function (dx, dy) {
        if (state.holdLatch) {
          if (state.latchedDx === dx && state.latchedDy === dy) {
            state.latchedDx = 0;
            state.latchedDy = 0;
          } else {
            state.latchedDx = dx;
            state.latchedDy = dy;
          }
          syncLoop();
          render();
        } else {
          state.heldDx = dx;
          state.heldDy = dy;
          stepCameraLab(1 / 60);
          syncLoop();
        }
      },
      onPressEnd: function () {
        if (!state.holdLatch) {
          state.heldDx = 0;
          state.heldDy = 0;
          syncLoop();
          render();
        }
      },
      onKeyboardActivate: function (dx, dy) {
        if (state.holdLatch) {
          if (state.latchedDx === dx && state.latchedDy === dy) {
            state.latchedDx = 0;
            state.latchedDy = 0;
          } else {
            state.latchedDx = dx;
            state.latchedDy = dy;
          }
          syncLoop();
          render();
        } else {
          movePlayerBy(dx, dy, 1 / 20);
        }
      },
      onStop: function () {
        state.latchedDx = 0;
        state.latchedDy = 0;
        state.heldDx = 0;
        state.heldDy = 0;
        kb.clear();
        syncLoop();
        render();
      },
    });

    leftCol.appendChild(svg);
    leftCol.appendChild(
      el(
        "div",
        {
          className: "iw-panel",
          style: "display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:0.75rem;",
        },
        [
          dpad.grid,
          el("div", { style: "flex:1 1 160px;font-size:0.78rem;color:#94a3b8;" }, [
            el("div", {
              style: "color:#e2e8f0;font-weight:600;margin-bottom:0.2rem;",
              text: "Try this:",
            }),
            el("div", {
              text: "Click near a corner of Willowbrook, switch to Default ±10000000 to see rose Void Bleed, or toggle reset_smoothing() OFF before Teleport Across Map.",
            }),
          ]),
        ]
      )
    );

    // Right column: Inspector & GDScript trace
    var codePanel = makeCodePanel("Camera2D Inspector + Teleport", "M05", [
      { id: "hdr", text: "# Camera2D Inspector Properties" },
      { id: "en", text: "enabled = true" },
      { id: "lL", text: "limit_left = 0" },
      { id: "lT", text: "limit_top = 0" },
      { id: "lR", text: "limit_right = 640" },
      { id: "lB", text: "limit_bottom = 480" },
      { id: "smEn", text: "position_smoothing_enabled = true" },
      { id: "smSp", text: "position_smoothing_speed = 5.0" },
      { id: "sep", text: "# ── Teleport / Scene Entry ──────────────" },
      { id: "tp", text: "player.global_position = Vector2(120, 100)" },
      { id: "rst", text: "$Player/Camera2D.reset_smoothing()" },
    ]);

    var readoutGrid = el("div", { className: "iw-readout-grid" });
    var playerPosCard = makeStatCard("Player Position", "(120, 100)");
    var camOriginCard = makeStatCard("Camera Viewport", "(0, 0)");
    var bleedCard = makeStatCard("Void Bleed", "0%");
    readoutGrid.appendChild(playerPosCard.card);
    readoutGrid.appendChild(camOriginCard.card);
    readoutGrid.appendChild(bleedCard.card);

    var liveBanner = el("div", {
      className: "iw-banner",
      "aria-live": "polite",
      text: "Willowbrook limits (0..640 x 0..480) clamp the 640x360 viewport inside the map.",
    });

    rightCol.appendChild(codePanel.panel);
    rightCol.appendChild(readoutGrid);

    split.appendChild(leftCol);
    split.appendChild(rightCol);
    root.appendChild(split);
    root.appendChild(liveBanner);

    var kb = bindArenaKeyboard(svg, function () {
      syncLoop();
      render();
    });

    svg.addEventListener("focus", function () {
      state.arenaFocused = true;
      render();
    });
    svg.addEventListener("blur", function () {
      state.arenaFocused = false;
      render();
    });

    // Click-on-map to move Player
    svg.addEventListener("click", function (e) {
      var rect = svg.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      var sx = VB_X + ((e.clientX - rect.left) / rect.width) * VB_W;
      var sy = VB_Y + ((e.clientY - rect.top) / rect.height) * VB_H;
      state.px = Math.max(16, Math.min(MAP_W - 16, sx));
      state.py = Math.max(16, Math.min(MAP_H - 16, sy));
      state.lastTeleported = false;
      if (!state.smoothing || prefersReducedMotion()) {
        var t = computeTargetCam(state.px, state.py, state.preset);
        state.camX = t.x;
        state.camY = t.y;
      }
      syncLoop();
      render();
    });

    function getActiveInputDir() {
      if (kb.hasAny()) return kb.getDir();
      if (state.heldDx !== 0 || state.heldDy !== 0) {
        return { dx: state.heldDx, dy: state.heldDy };
      }
      return { dx: state.latchedDx, dy: state.latchedDy };
    }

    function movePlayerBy(dx, dy, dt) {
      var len = Math.hypot(dx, dy);
      if (len > 0) {
        var nx = dx / len;
        var ny = dy / len;
        state.px = Math.max(16, Math.min(MAP_W - 16, state.px + nx * PLAYER_SPEED * dt));
        state.py = Math.max(16, Math.min(MAP_H - 16, state.py + ny * PLAYER_SPEED * dt));
        state.lastTeleported = false;
      }
      var target = computeTargetCam(state.px, state.py, state.preset);
      if (!state.smoothing || prefersReducedMotion()) {
        state.camX = target.x;
        state.camY = target.y;
      } else {
        var alpha = 1 - Math.exp(-5.0 * dt);
        state.camX += (target.x - state.camX) * alpha;
        state.camY += (target.y - state.camY) * alpha;
        if (Math.hypot(target.x - state.camX, target.y - state.camY) < 0.35) {
          state.camX = target.x;
          state.camY = target.y;
        }
      }
      render();
    }

    function stepCameraLab(dt) {
      var dir = getActiveInputDir();
      movePlayerBy(dir.dx, dir.dy, dt);
    }

    function isCameraSettled() {
      var target = computeTargetCam(state.px, state.py, state.preset);
      return Math.hypot(target.x - state.camX, target.y - state.camY) < 0.35;
    }

    function stopLoop() {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
      lastTime = 0;
    }

    function tick(now) {
      var dir = getActiveInputDir();
      var moving = dir.dx !== 0 || dir.dy !== 0;
      var settling = !isCameraSettled();
      if (!moving && !settling) {
        stopLoop();
        render();
        return;
      }
      if (!lastTime) lastTime = now;
      var dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      movePlayerBy(dir.dx, dir.dy, dt);

      if (moving || !isCameraSettled()) {
        rafId = requestAnimationFrame(tick);
      } else {
        stopLoop();
        render();
      }
    }

    function syncLoop() {
      var dir = getActiveInputDir();
      var moving = dir.dx !== 0 || dir.dy !== 0;
      var settling = !isCameraSettled();
      if ((moving || settling) && rafId === null) {
        lastTime = 0;
        rafId = requestAnimationFrame(tick);
      } else if (!moving && !settling && rafId !== null) {
        stopLoop();
      }
    }

    function computeVoidBleedRects(cx, cy) {
      var rects = [];
      var vx1 = cx;
      var vy1 = cy;
      var vx2 = cx + VIEW_W;
      var vy2 = cy + VIEW_H;

      // Intersection with [0, MAP_W] x [0, MAP_H]
      var ix1 = Math.max(0, vx1);
      var iy1 = Math.max(0, vy1);
      var ix2 = Math.min(MAP_W, vx2);
      var iy2 = Math.min(MAP_H, vy2);
      var insideArea = ix2 > ix1 && iy2 > iy1 ? (ix2 - ix1) * (iy2 - iy1) : 0;
      var totalArea = VIEW_W * VIEW_H;
      var bleedPct = Math.max(0, ((totalArea - insideArea) / totalArea) * 100);

      // Left bleed
      if (vx1 < 0) {
        rects.push({ x: vx1, y: vy1, w: Math.min(VIEW_W, -vx1), h: VIEW_H });
      }
      // Right bleed
      if (vx2 > MAP_W) {
        var rx = Math.max(vx1, MAP_W);
        rects.push({ x: rx, y: vy1, w: vx2 - rx, h: VIEW_H });
      }
      // Top bleed (middle horizontal strip to avoid double-alpha overlap)
      var mx1 = Math.max(0, vx1);
      var mx2 = Math.min(MAP_W, vx2);
      if (vy1 < 0 && mx2 > mx1) {
        rects.push({ x: mx1, y: vy1, w: mx2 - mx1, h: Math.min(VIEW_H, -vy1) });
      }
      // Bottom bleed
      if (vy2 > MAP_H && mx2 > mx1) {
        var by = Math.max(vy1, MAP_H);
        rects.push({ x: mx1, y: by, w: mx2 - mx1, h: vy2 - by });
      }

      return { rects: rects, bleedPct: bleedPct };
    }

    function render() {
      var dir = getActiveInputDir();
      var p = PRESETS[state.preset];
      dpad.syncActive(dir.dx, dir.dy);

      Object.keys(presetBtns).forEach(function (key) {
        presetBtns[key].setAttribute("aria-pressed", key === state.preset ? "true" : "false");
      });

      focusChip.textContent = state.arenaFocused
        ? "Map Focused: WASD / Arrows active"
        : "Click map to move Player · Focus for WASD / Arrows";
      focusChip.className = state.arenaFocused ? "iw-chip is-sky" : "iw-chip";
      focusBorder.setAttribute("stroke", state.arenaFocused ? "#38bdf8" : "transparent");

      // Player & Camera SVG
      playerDotGroup.setAttribute("transform", "translate(" + fmt(state.px, 1) + "," + fmt(state.py, 1) + ")");
      camRect.setAttribute("x", fmt(state.camX, 1));
      camRect.setAttribute("y", fmt(state.camY, 1));
      camLabel.setAttribute("x", fmt(state.camX + 14, 1));
      camLabel.setAttribute("y", fmt(state.camY + 28, 1));

      var bleed = computeVoidBleedRects(state.camX, state.camY);
      while (voidBleedGroup.firstChild) {
        voidBleedGroup.removeChild(voidBleedGroup.firstChild);
      }
      bleed.rects.forEach(function (r) {
        if (r.w <= 0.5 || r.h <= 0.5) return;
        voidBleedGroup.appendChild(
          svgEl("rect", {
            x: fmt(r.x, 1),
            y: fmt(r.y, 1),
            width: fmt(r.w, 1),
            height: fmt(r.h, 1),
            fill: "rgba(244, 63, 94, 0.34)",
            stroke: "#f43f5e",
            "stroke-width": 2,
            "stroke-dasharray": "6 4",
          })
        );
      });

      var playerOutOfCam =
        state.px < state.camX ||
        state.px > state.camX + VIEW_W ||
        state.py < state.camY ||
        state.py > state.camY + VIEW_H;
      var hasWarn = bleed.bleedPct > 0.1 || state.preset === "zeros";

      camRect.setAttribute("stroke", hasWarn ? "#f43f5e" : "#38bdf8");
      camRect.setAttribute("fill", hasWarn ? "rgba(244, 63, 94, 0.06)" : "rgba(56, 189, 248, 0.08)");
      camLabel.setAttribute("fill", hasWarn ? "#fda4af" : "#7dd3fc");
      camLabel.textContent =
        state.preset === "zeros"
          ? "Camera2D PINNED (0, 0)"
          : bleed.bleedPct > 0.1
            ? "Camera2D (VOID BLEED!)"
            : "Camera2D (640x360)";

      if (state.preset === "zeros") {
        bleedChip.textContent = playerOutOfCam ? "Pinned at (0,0) — Player Off-Screen!" : "Pinned at (0,0) Trap!";
        bleedChip.className = "iw-chip is-warn";
      } else if (bleed.bleedPct > 0.1) {
        bleedChip.textContent = "Void Bleed: " + fmt(bleed.bleedPct, 0) + "%";
        bleedChip.className = "iw-chip is-warn";
      } else {
        bleedChip.textContent = "Void Bleed: 0% (Clamped)";
        bleedChip.className = "iw-chip is-ok";
      }

      playerPosCard.valueEl.textContent = "(" + Math.round(state.px) + ", " + Math.round(state.py) + ")";
      camOriginCard.valueEl.textContent = "(" + Math.round(state.camX) + ", " + Math.round(state.camY) + ")";
      bleedCard.valueEl.textContent = state.preset === "zeros" ? "Pinned (0,0)" : fmt(bleed.bleedPct, 0) + "%";

      // Inspector / GDScript lines
      var limitClass = state.preset === "willowbrook" ? "is-ok" : "is-warn";
      codePanel.setLine("lL", "limit_left = " + p.left, limitClass);
      codePanel.setLine("lT", "limit_top = " + p.top, limitClass);
      codePanel.setLine("lR", "limit_right = " + p.right, limitClass);
      codePanel.setLine("lB", "limit_bottom = " + p.bottom, limitClass);
      codePanel.setLine(
        "smEn",
        "position_smoothing_enabled = " + String(state.smoothing),
        state.smoothing ? "is-active" : ""
      );
      codePanel.setLine("smSp", "position_smoothing_speed = 5.0", state.smoothing ? "is-active" : "");
      codePanel.setLine(
        "tp",
        "player.global_position = Vector2(" + Math.round(state.px) + ", " + Math.round(state.py) + ")",
        state.lastTeleported ? "is-active" : ""
      );

      if (state.lastTeleported) {
        if (state.lastTeleportResetCalled) {
          codePanel.setLine("rst", "$Player/Camera2D.reset_smoothing() # snapped!", "is-ok");
        } else {
          codePanel.setLine("rst", "# reset_smoothing() skipped -> camera swoops!", "is-warn");
        }
      } else {
        codePanel.setLine(
          "rst",
          state.useResetSmoothing
            ? "$Player/Camera2D.reset_smoothing()"
            : "# $Player/Camera2D.reset_smoothing() # OFF",
          ""
        );
      }

      if (rafId === null) {
        if (state.preset === "zeros") {
          liveBanner.textContent =
            "All Zeros Trap: setting all four limits to 0 pins Camera2D at (0, 0). Walk below y = 360 and Player leaves the screen!";
        } else if (bleed.bleedPct > 0.1) {
          liveBanner.textContent =
            "Default ±10000000 limits allow " +
            fmt(bleed.bleedPct, 0) +
            "% void bleed outside Willowbrook (640x480). Switch to Willowbrook limits to clamp.";
        } else if (state.lastTeleported && !state.lastTeleportResetCalled && state.smoothing) {
          liveBanner.textContent =
            "Teleported without reset_smoothing(): Camera2D glides across the map at speed 5.0 instead of cutting cleanly.";
        } else if (state.lastTeleported && state.lastTeleportResetCalled) {
          liveBanner.textContent =
            "Teleported with reset_smoothing(): Camera2D snapped immediately to the destination with zero swoop.";
        } else {
          liveBanner.textContent =
            "Willowbrook limits (0..640 x 0..480) keep the 640x360 viewport inside the map with 0% void bleed.";
        }
      }
    }

    btnSmoothing.addEventListener("click", function () {
      state.smoothing = !state.smoothing;
      btnSmoothing.setAttribute("aria-pressed", state.smoothing ? "true" : "false");
      btnSmoothing.textContent = state.smoothing
        ? "Position Smoothing (5.0): ON"
        : "Position Smoothing (5.0): OFF";
      if (!state.smoothing) {
        var t = computeTargetCam(state.px, state.py, state.preset);
        state.camX = t.x;
        state.camY = t.y;
      }
      syncLoop();
      render();
    });

    btnResetSmoothOpt.addEventListener("click", function () {
      state.useResetSmoothing = !state.useResetSmoothing;
      btnResetSmoothOpt.setAttribute("aria-pressed", state.useResetSmoothing ? "true" : "false");
      btnResetSmoothOpt.textContent = state.useResetSmoothing
        ? "reset_smoothing(): ON"
        : "reset_smoothing(): OFF";
      render();
    });

    btnTeleport.addEventListener("click", function () {
      // Teleport to opposite quadrant of Willowbrook
      var goRight = state.px < MAP_W / 2;
      var goBottom = state.py < MAP_H / 2;
      state.px = goRight ? 540 : 100;
      state.py = goBottom ? 420 : 80;
      state.lastTeleported = true;
      state.lastTeleportResetCalled = state.useResetSmoothing;

      if (state.useResetSmoothing || !state.smoothing || prefersReducedMotion()) {
        var t = computeTargetCam(state.px, state.py, state.preset);
        state.camX = t.x;
        state.camY = t.y;
      }
      syncLoop();
      render();
    });

    btnHoldLatch.addEventListener("click", function () {
      state.holdLatch = !state.holdLatch;
      btnHoldLatch.setAttribute("aria-pressed", state.holdLatch ? "true" : "false");
      btnHoldLatch.textContent = state.holdLatch ? "Hold Dir: ON" : "Hold Dir: OFF";
      if (!state.holdLatch) {
        state.latchedDx = 0;
        state.latchedDy = 0;
        syncLoop();
      }
      render();
    });

    btnReset.addEventListener("click", function () {
      stopLoop();
      state.px = 120;
      state.py = 100;
      state.preset = "willowbrook";
      state.smoothing = true;
      state.useResetSmoothing = true;
      state.holdLatch = false;
      state.latchedDx = 0;
      state.latchedDy = 0;
      state.heldDx = 0;
      state.heldDy = 0;
      state.lastTeleported = false;
      state.lastTeleportResetCalled = false;
      kb.clear();
      var t = computeTargetCam(state.px, state.py, state.preset);
      state.camX = t.x;
      state.camY = t.y;
      btnSmoothing.setAttribute("aria-pressed", "true");
      btnSmoothing.textContent = "Position Smoothing (5.0): ON";
      btnResetSmoothOpt.setAttribute("aria-pressed", "true");
      btnResetSmoothOpt.textContent = "reset_smoothing(): ON";
      btnHoldLatch.setAttribute("aria-pressed", "false");
      btnHoldLatch.textContent = "Hold Dir: OFF";
      render();
    });

    render();
  }

  // ─── Mount Registry ───────────────────────────────────────────────────────

  var WIDGETS = {
    "movement-vector-lab": mountMovementVectorLab,
    "collision-signal-lab": mountCollisionSignalLab,
    "camera-limits-lab": mountCameraLimitsLab,
  };

  function initLabsPart1() {
    var containers = document.querySelectorAll(".interactive-widget[data-widget]");
    containers.forEach(function (container) {
      if (container.getAttribute("data-widget-mounted") === "true") return;
      var name = container.getAttribute("data-widget");
      var mountFn = WIDGETS[name];
      if (!mountFn) return;
      container.setAttribute("data-widget-mounted", "true");
      while (container.firstChild) {
        container.removeChild(container.firstChild);
      }
      mountFn(container);
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initLabsPart1);
  } else {
    initLabsPart1();
  }
})();
