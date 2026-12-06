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
    return "iw2-" + prefix + "-" + widgetCounter;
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
        if (typeof child === "string") {
          node.appendChild(document.createTextNode(child));
        } else {
          node.appendChild(child);
        }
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

  function makeStatCard(labelText, initialValue) {
    var valEl = el("output", { className: "iw-stat-value", text: initialValue });
    var card = el("div", { className: "iw-stat-card" }, [
      el("span", { className: "iw-stat-label", text: labelText }),
      valEl,
    ]);
    return { card: card, valueEl: valEl };
  }

  function makeCodePanel(titleText, rightMetaText) {
    var headerRight = el("span", { text: rightMetaText || "" });
    var header = el("div", { className: "iw-code-header" }, [
      el("span", { text: titleText }),
      headerRight,
    ]);
    var body = el("div");
    var panel = el("div", { className: "iw-code-panel" }, [header, body]);

    return {
      panel: panel,
      setMeta: function (text) {
        headerRight.textContent = text;
      },
      setLines: function (lines) {
        body.textContent = "";
        lines.forEach(function (item) {
          var cls = "iw-code-line";
          if (item.state === "active") cls += " is-active";
          else if (item.state === "warn") cls += " is-warn";
          else if (item.state === "ok") cls += " is-ok";
          var lineNode = el("code", { className: cls, text: item.text });
          body.appendChild(lineNode);
        });
      },
    };
  }

  function makeConsole(ariaLabel) {
    var box = el("div", {
      className: "iw-console",
      role: "log",
      "aria-live": "polite",
      "aria-label": ariaLabel || "Execution log",
    });
    var entries = [];

    function renderEntries() {
      box.textContent = "";
      entries.forEach(function (entry) {
        var row = el("div", {
          text: entry.text,
          style:
            entry.tone === "warn"
              ? "color: #fda4af;"
              : entry.tone === "sky"
                ? "color: #7dd3fc;"
                : "color: #a7f3d0;",
        });
        box.appendChild(row);
      });
      box.scrollTop = box.scrollHeight;
    }

    return {
      el: box,
      clear: function (initialText) {
        entries = initialText ? [{ text: initialText, tone: "sky" }] : [];
        renderEntries();
      },
      log: function (text, tone) {
        entries.push({ text: text, tone: tone || "ok" });
        if (entries.length > 24) {
          entries.shift();
        }
        renderEntries();
      },
    };
  }

  function addArrowMarker(defs, id, color) {
    var marker = svgEl("marker", {
      id: id,
      viewBox: "0 0 10 10",
      refX: "8",
      refY: "5",
      markerWidth: "6",
      markerHeight: "6",
      orient: "auto-start-reverse",
    });
    marker.appendChild(
      svgEl("path", {
        d: "M 0 1 L 10 5 L 0 9 z",
        fill: color,
      })
    );
    defs.appendChild(marker);
  }

  // ─── 1. Resource Cache & Duplicate Lab (Module 09) ─────────────────────────

  function mountResourceCacheLab(root) {
    root.textContent = "";

    var STRATEGIES = [
      {
        id: "reuse",
        label: "load() (CACHE_MODE_REUSE)",
        short: "CACHE_MODE_REUSE",
      },
      {
        id: "duplicate",
        label: "aiden.duplicate(true)",
        short: "duplicate(true)",
      },
      {
        id: "ignore",
        label: "ResourceLoader.load(..., CACHE_MODE_IGNORE)",
        short: "CACHE_MODE_IGNORE",
      },
    ];

    var state = {
      strategy: "reuse",
      cacheHp: 100,
      dupHp: 100,
      freshHp: 100,
      newGameLoaded: false,
      lastStep: "init",
    };

    root.appendChild(
      makeHeader(
        "ResourceLoader Cache & Heap Pointer Lab",
        "Module 09",
        "Compare ResourceLoader's path cache (CACHE_MODE_REUSE), aiden.duplicate(true), and CACHE_MODE_IGNORE when mutating CharacterData HP in battle."
      )
    );

    // Strategy selector row
    var stratRow = el("div", {
      className: "iw-controls-row",
      role: "group",
      "aria-label": "Resource loading strategy",
    });
    var stratBtns = {};
    STRATEGIES.forEach(function (strat) {
      var btn = el("button", {
        type: "button",
        className: "iw-btn",
        "aria-pressed": state.strategy === strat.id ? "true" : "false",
        text: strat.label,
      });
      btn.addEventListener("click", function () {
        state.strategy = strat.id;
        state.cacheHp = 100;
        state.dupHp = 100;
        state.freshHp = 100;
        state.newGameLoaded = false;
        state.lastStep = "select";
        consoleBox.clear(
          "Strategy -> " + strat.short + " | Cache #0x4A10 reset to current_hp: 100."
        );
        render();
      });
      stratBtns[strat.id] = btn;
      stratRow.appendChild(btn);
    });
    root.appendChild(stratRow);

    // Action buttons row
    var actionRow = el("div", { className: "iw-controls-row" });
    var btnDamage = el("button", {
      type: "button",
      className: "iw-btn iw-btn-primary",
      text: "Deal 15 Damage to Battle Copy",
    });
    var btnNewGame = el("button", {
      type: "button",
      className: "iw-btn",
      text: "Start New Game (Reload aiden.tres)",
    });
    var btnReset = el("button", {
      type: "button",
      className: "iw-btn",
      text: "Reset",
    });
    actionRow.appendChild(btnDamage);
    actionRow.appendChild(btnNewGame);
    actionRow.appendChild(btnReset);
    root.appendChild(actionRow);

    // Split workspace: left SVG heap diagram, right GDScript code trace + console
    var split = el("div", { className: "iw-split" });

    var svgWrap = el("div", { className: "iw-panel", style: "padding: 0.75rem;" });
    var svg = svgEl("svg", {
      className: "iw-svg",
      viewBox: "0 0 600 320",
      role: "img",
      "aria-label": "Heap memory and pointer arrows showing PartyManager.aiden, BattleCopy, and NewGameAiden",
    });
    var svgTitle = svgEl("title", {
      text: "ResourceLoader path cache heap pointer diagram",
    });
    svg.appendChild(svgTitle);

    var defs = svgEl("defs");
    var markerIdSky = nextId("arr-sky");
    var markerIdWarn = nextId("arr-warn");
    var markerIdOk = nextId("arr-ok");
    var markerIdMuted = nextId("arr-muted");
    addArrowMarker(defs, markerIdSky, "#38bdf8");
    addArrowMarker(defs, markerIdWarn, "#f43f5e");
    addArrowMarker(defs, markerIdOk, "#34d399");
    addArrowMarker(defs, markerIdMuted, "#64748b");
    svg.appendChild(defs);

    var svgScene = svgEl("g");
    svg.appendChild(svgScene);
    svgWrap.appendChild(svg);

    var readoutGrid = el("div", { className: "iw-readout-grid" });
    var statParty = makeStatCard("PartyManager.aiden", "100 / 100 (#0x4A10)");
    var statBattle = makeStatCard("BattleCopy", "100 / 100 (#0x4A10)");
    var statNewGame = makeStatCard("NewGameAiden", "Not loaded");
    statParty.valueEl.setAttribute("aria-live", "polite");
    statBattle.valueEl.setAttribute("aria-live", "polite");
    statNewGame.valueEl.setAttribute("aria-live", "polite");
    readoutGrid.appendChild(statParty.card);
    readoutGrid.appendChild(statBattle.card);
    readoutGrid.appendChild(statNewGame.card);
    svgWrap.appendChild(readoutGrid);

    var rightCol = el("div", {
      style: "display: flex; flex-direction: column; gap: 0.75rem;",
    });
    var codePanel = makeCodePanel("GDScript Execution Trace", "res://data/characters/aiden.tres");
    var consoleBox = makeConsole("ResourceLoader heap log");
    consoleBox.clear("Loaded res://data/characters/aiden.tres into cache slot #0x4A10 (current_hp: 100).");

    rightCol.appendChild(codePanel.panel);
    rightCol.appendChild(consoleBox.el);

    split.appendChild(svgWrap);
    split.appendChild(rightCol);
    root.appendChild(split);

    var banner = el("output", {
      className: "iw-banner",
      "aria-live": "polite",
    });
    root.appendChild(banner);

    btnDamage.addEventListener("click", function () {
      state.lastStep = "damage";
      if (state.strategy === "duplicate") {
        var prevDup = state.dupHp;
        state.dupHp = Math.max(0, state.dupHp - 15);
        consoleBox.log(
          "battle_copy.current_hp -= 15 -> #0x7C20 current_hp: " + prevDup + " -> " + state.dupHp + " (#0x4A10 untouched at " + state.cacheHp + ")",
          "ok"
        );
      } else {
        var prevCache = state.cacheHp;
        state.cacheHp = Math.max(0, state.cacheHp - 15);
        consoleBox.log(
          "battle_copy.current_hp -= 15 -> Mutated cached #0x4A10 current_hp: " + prevCache + " -> " + state.cacheHp + "!",
          "warn"
        );
      }
      render();
    });

    btnNewGame.addEventListener("click", function () {
      state.newGameLoaded = true;
      state.lastStep = "newgame";
      if (state.strategy === "reuse") {
        consoleBox.log(
          "NewGame: load() returned cached #0x4A10 (current_hp: " + state.cacheHp + ")" +
            (state.cacheHp < 100 ? " -> CORRUPTED NEW GAME!" : " (still 100)"),
          state.cacheHp < 100 ? "warn" : "sky"
        );
      } else if (state.strategy === "duplicate") {
        consoleBox.log(
          "NewGame: load() returned clean cached #0x4A10 (current_hp: " + state.cacheHp + ").",
          "ok"
        );
      } else {
        state.freshHp = 100;
        consoleBox.log(
          "NewGame: CACHE_MODE_IGNORE bypassed cache -> disk #0x9E40 (current_hp: 100).",
          "ok"
        );
      }
      render();
    });

    btnReset.addEventListener("click", function () {
      state.cacheHp = 100;
      state.dupHp = 100;
      state.freshHp = 100;
      state.newGameLoaded = false;
      state.lastStep = "init";
      consoleBox.clear("Reset heap: #0x4A10 restored to current_hp: 100.");
      render();
    });

    function drawCallerCard(x, y, title, sub, tone) {
      var stroke =
        tone === "warn"
          ? "#f43f5e"
          : tone === "ok"
            ? "#34d399"
            : tone === "muted"
              ? "#475569"
              : "#38bdf8";
      var fill =
        tone === "warn"
          ? "rgba(244, 63, 94, 0.14)"
          : tone === "ok"
            ? "rgba(52, 211, 153, 0.12)"
            : tone === "muted"
              ? "rgba(30, 41, 59, 0.55)"
              : "#1e293b";

      var g = svgEl("g");
      g.appendChild(
        svgEl("rect", {
          x: x,
          y: y,
          width: 210,
          height: 68,
          rx: 8,
          fill: fill,
          stroke: stroke,
          "stroke-width": 1.75,
        })
      );
      g.appendChild(
        svgEl("text", {
          x: x + 12,
          y: y + 26,
          fill: tone === "muted" ? "#94a3b8" : "#f8fafc",
          "font-size": 13,
          "font-weight": 600,
          "font-family": "JetBrains Mono, monospace",
          text: title,
        })
      );
      g.appendChild(
        svgEl("text", {
          x: x + 12,
          y: y + 48,
          fill: tone === "warn" ? "#fda4af" : tone === "ok" ? "#6ee7b7" : "#94a3b8",
          "font-size": 11,
          "font-family": "JetBrains Mono, monospace",
          text: sub,
        })
      );
      svgScene.appendChild(g);
    }

    function drawHeapBox(x, y, addr, tag, hp, tone) {
      var stroke =
        tone === "warn" ? "#f43f5e" : tone === "ok" ? "#34d399" : "#38bdf8";
      var fill =
        tone === "warn"
          ? "rgba(244, 63, 94, 0.14)"
          : tone === "ok"
            ? "rgba(52, 211, 153, 0.12)"
            : "#0f172a";

      var g = svgEl("g");
      g.appendChild(
        svgEl("rect", {
          x: x,
          y: y,
          width: 232,
          height: 82,
          rx: 10,
          fill: fill,
          stroke: stroke,
          "stroke-width": 2,
        })
      );
      g.appendChild(
        svgEl("text", {
          x: x + 12,
          y: y + 22,
          fill: "#38bdf8",
          "font-size": 11,
          "font-weight": 700,
          "font-family": "JetBrains Mono, monospace",
          text: addr + "  " + tag,
        })
      );
      g.appendChild(
        svgEl("text", {
          x: x + 12,
          y: y + 43,
          fill: "#cbd5e1",
          "font-size": 11.5,
          "font-family": "JetBrains Mono, monospace",
          text: 'CharacterData("aiden.tres")',
        })
      );
      var hpColor = hp < 100 && tone === "warn" ? "#fda4af" : hp < 100 ? "#fcd34d" : "#6ee7b7";
      var hpText = hp < 100 ? "current_hp: 100 -> " + hp + " (mutated)" : "current_hp: " + hp + " / 100";
      g.appendChild(
        svgEl("text", {
          x: x + 12,
          y: y + 66,
          fill: hpColor,
          "font-size": 13,
          "font-weight": 700,
          "font-family": "JetBrains Mono, monospace",
          text: hpText,
        })
      );
      svgScene.appendChild(g);
    }

    function drawPointer(x1, y1, x2, y2, tone, dashed) {
      var color =
        tone === "warn"
          ? "#f43f5e"
          : tone === "ok"
            ? "#34d399"
            : tone === "muted"
              ? "#64748b"
              : "#38bdf8";
      var markerId =
        tone === "warn"
          ? markerIdWarn
          : tone === "ok"
            ? markerIdOk
            : tone === "muted"
              ? markerIdMuted
              : markerIdSky;
      var cx1 = x1 + 52;
      var cx2 = x2 - 52;
      var d = "M " + x1 + " " + y1 + " C " + cx1 + " " + y1 + ", " + cx2 + " " + y2 + ", " + x2 + " " + y2;
      svgScene.appendChild(
        svgEl("path", {
          d: d,
          fill: "none",
          stroke: color,
          "stroke-width": 2.2,
          "stroke-dasharray": dashed ? "5 4" : null,
          "marker-end": "url(#" + markerId + ")",
        })
      );
    }

    function renderSvg() {
      svgScene.textContent = "";

      // Column headers
      svgScene.appendChild(
        svgEl("rect", { x: 0, y: 0, width: 600, height: 320, fill: "#020617" })
      );
      svgScene.appendChild(
        svgEl("text", {
          x: 20,
          y: 26,
          fill: "#94a3b8",
          "font-size": 11,
          "font-weight": 700,
          "letter-spacing": "0.08em",
          text: "CALLER REFERENCES",
        })
      );
      svgScene.appendChild(
        svgEl("text", {
          x: 348,
          y: 26,
          fill: "#94a3b8",
          "font-size": 11,
          "font-weight": 700,
          "letter-spacing": "0.08em",
          text: "HEAP OBJECTS (MEMORY)",
        })
      );

      var cacheDamaged = state.cacheHp < 100;
      var dupDamaged = state.dupHp < 100;
      var isReuse = state.strategy === "reuse";
      var isDup = state.strategy === "duplicate";
      var isIgnore = state.strategy === "ignore";

      // Heap boxes
      var cacheTone = cacheDamaged ? "warn" : "ok";
      drawHeapBox(348, 44, "#0x4A10", "[Cache]", state.cacheHp, cacheTone);

      if (isDup) {
        drawHeapBox(
          348,
          144,
          "#0x7C20",
          "[Clone]",
          state.dupHp,
          dupDamaged ? "sky" : "sky"
        );
      }

      if (isIgnore && state.newGameLoaded) {
        drawHeapBox(348, 224, "#0x9E40", "[Disk]", state.freshHp, "ok");
      }

      // Caller 1: PartyManager.aiden
      drawCallerCard(
        20,
        44,
        "PartyManager.aiden",
        "-> #0x4A10 (" + (cacheDamaged ? "corrupted!" : "shared cache") + ")",
        cacheDamaged ? "warn" : "sky"
      );
      drawPointer(230, 78, 344, 78, cacheDamaged ? "warn" : "sky", false);

      // Caller 2: BattleCopy
      if (isDup) {
        drawCallerCard(
          20,
          132,
          "BattleCopy",
          "-> #0x7C20 (duplicate(true))",
          "ok"
        );
        drawPointer(230, 166, 344, 185, "ok", false);
      } else {
        drawCallerCard(
          20,
          132,
          "BattleCopy",
          "-> #0x4A10 (same ref!)",
          cacheDamaged ? "warn" : "sky"
        );
        drawPointer(230, 166, 344, 96, cacheDamaged ? "warn" : "sky", false);
      }

      // Caller 3: NewGameAiden
      if (!state.newGameLoaded) {
        drawCallerCard(
          20,
          220,
          "NewGameAiden",
          "(click Start New Game)",
          "muted"
        );
      } else if (isReuse) {
        drawCallerCard(
          20,
          220,
          "NewGameAiden",
          "-> #0x4A10 (hp: " + state.cacheHp + ")",
          cacheDamaged ? "warn" : "ok"
        );
        drawPointer(230, 254, 344, 112, cacheDamaged ? "warn" : "ok", false);
      } else if (isDup) {
        drawCallerCard(
          20,
          220,
          "NewGameAiden",
          "-> #0x4A10 (hp: " + state.cacheHp + ")",
          "ok"
        );
        drawPointer(230, 254, 344, 112, "ok", false);
      } else {
        drawCallerCard(
          20,
          220,
          "NewGameAiden",
          "-> #0x9E40 (hp: 100 fresh)",
          "ok"
        );
        drawPointer(230, 254, 344, 265, "ok", false);
      }
    }

    function renderCode() {
      var step = state.lastStep;
      var lines;
      if (state.strategy === "reuse") {
        lines = [
          {
            text: 'var aiden = load("res://data/characters/aiden.tres")  # #0x4A10',
            state: step === "init" || step === "select" ? "active" : "",
          },
          {
            text: 'var battle_copy = load("res://data/characters/aiden.tres")  # #0x4A10',
            state: step === "select" ? "active" : "",
          },
          {
            text: "battle_copy.current_hp -= 15  # #0x4A10 current_hp = " + state.cacheHp,
            state: step === "damage" ? "warn" : state.cacheHp < 100 ? "warn" : "",
          },
          {
            text: 'var new_game = load("res://data/characters/aiden.tres")  # returns #0x4A10!',
            state:
              state.newGameLoaded && state.cacheHp < 100
                ? "warn"
                : state.newGameLoaded
                  ? "active"
                  : "",
          },
        ];
      } else if (state.strategy === "duplicate") {
        lines = [
          {
            text: 'var aiden = load("res://data/characters/aiden.tres")  # #0x4A10',
            state: step === "init" ? "active" : "",
          },
          {
            text: "var battle_copy = aiden.duplicate(true)  # #0x7C20 (new heap obj)",
            state: step === "select" ? "ok" : "",
          },
          {
            text: "battle_copy.current_hp -= 15  # #0x7C20 current_hp = " + state.dupHp + " (#0x4A10 = 100)",
            state: step === "damage" ? "ok" : "",
          },
          {
            text: 'var new_game = load("res://data/characters/aiden.tres")  # #0x4A10 (current_hp: 100)',
            state: state.newGameLoaded ? "ok" : "",
          },
        ];
      } else {
        lines = [
          {
            text: 'var aiden = load("res://data/characters/aiden.tres")  # #0x4A10',
            state: step === "init" || step === "select" ? "active" : "",
          },
          {
            text: "var battle_copy = aiden  # shares #0x4A10",
            state: "",
          },
          {
            text: "battle_copy.current_hp -= 15  # #0x4A10 current_hp = " + state.cacheHp + " (dirty cache)",
            state: step === "damage" ? "warn" : state.cacheHp < 100 ? "warn" : "",
          },
          {
            text: "var new_game = ResourceLoader.load(",
            state: state.newGameLoaded ? "ok" : "",
          },
          {
            text: '    "res://data/characters/aiden.tres", "", ResourceLoader.CACHE_MODE_IGNORE)',
            state: state.newGameLoaded ? "ok" : "",
          },
        ];
      }
      codePanel.setLines(lines);
    }

    function render() {
      STRATEGIES.forEach(function (s) {
        stratBtns[s.id].setAttribute(
          "aria-pressed",
          state.strategy === s.id ? "true" : "false"
        );
      });

      statParty.valueEl.textContent = state.cacheHp + " / 100 (#0x4A10)";
      if (state.strategy === "duplicate") {
        statBattle.valueEl.textContent = state.dupHp + " / 100 (#0x7C20)";
      } else {
        statBattle.valueEl.textContent = state.cacheHp + " / 100 (#0x4A10)";
      }

      if (!state.newGameLoaded) {
        statNewGame.valueEl.textContent = "Not loaded yet";
      } else if (state.strategy === "ignore") {
        statNewGame.valueEl.textContent = state.freshHp + " / 100 (#0x9E40)";
      } else {
        statNewGame.valueEl.textContent = state.cacheHp + " / 100 (#0x4A10)";
      }

      if (state.strategy === "reuse") {
        if (state.newGameLoaded && state.cacheHp < 100) {
          banner.textContent =
            "Bug reproduced! NewGameAiden received the same cached pointer #0x4A10 with current_hp = " +
            state.cacheHp +
            " instead of 100.";
        } else if (state.cacheHp < 100) {
          banner.textContent =
            "Warning: damaging BattleCopy also changed PartyManager.aiden (#0x4A10) to " +
            state.cacheHp +
            " HP. Click Start New Game to see cache corruption.";
        } else {
          banner.textContent =
            "CACHE_MODE_REUSE: both PartyManager.aiden and BattleCopy point to #0x4A10. Deal damage to see shared mutation.";
        }
      } else if (state.strategy === "duplicate") {
        banner.textContent =
          "Safe! aiden.duplicate(true) cloned #0x7C20 for battle (" +
          state.dupHp +
          " HP), leaving cached #0x4A10 pristine at " +
          state.cacheHp +
          " HP.";
      } else {
        if (state.newGameLoaded) {
          banner.textContent =
            "Safe! CACHE_MODE_IGNORE bypassed dirty cache #0x4A10 and loaded a fresh #0x9E40 from disk at 100 HP.";
        } else {
          banner.textContent =
            "CACHE_MODE_IGNORE: deal damage to #0x4A10, then click Start New Game to bypass the dirty path cache.";
        }
      }

      renderSvg();
      renderCode();
    }

    render();
  }

  // ─── 2. BattleStateMachine Stepper Lab (Module 14) ────────────────────────

  function mountBattleFsmLab(root) {
    root.textContent = "";

    var STATES = [
      { id: "Intro", x: 52, y: 42, w: 96, h: 42 },
      { id: "TurnStart", x: 196, y: 42, w: 112, h: 42 },
      { id: "PlayerChoice", x: 368, y: 18, w: 120, h: 42 },
      { id: "ActionExecute", x: 368, y: 102, w: 126, h: 42 },
      { id: "CheckResult", x: 196, y: 158, w: 118, h: 42 },
      { id: "Victory", x: 46, y: 142, w: 96, h: 38 },
      { id: "Defeat", x: 46, y: 196, w: 96, h: 38 },
    ];

    function initialState() {
      return {
        currentState: "Intro",
        prevState: "",
        lastTransition: "start(\"Intro\")",
        round: 0,
        queue: [],
        actedIds: {},
        currentBattlerId: null,
        pendingAction: null,
        autoRunning: false,
        battlers: [
          { id: "lira", name: "Lira", spd: 12, hp: 60, maxHp: 60, isPlayer: true, defBoost: 0 },
          { id: "aiden", name: "Aiden", spd: 10, hp: 80, maxHp: 80, isPlayer: true, defBoost: 0 },
          { id: "slime", name: "Crystal Slime", spd: 8, hp: 75, maxHp: 75, isPlayer: false, defBoost: 0 },
        ],
      };
    }

    var state = initialState();
    var autoTimer = null;

    root.appendChild(
      makeHeader(
        "BattleStateMachine Lifecycle & Turn Queue Lab",
        "Module 14",
        "Step through all 7 BattleState nodes (exit() -> state_changed -> enter()), speed-sorted turn_queue pops, and Victory/Defeat branching."
      )
    );

    // Controls row
    var ctrlRow = el("div", { className: "iw-controls-row" });
    var btnStep = el("button", {
      type: "button",
      className: "iw-btn iw-btn-primary",
      text: "Step Next State",
    });
    var btnAuto = el("button", {
      type: "button",
      className: "iw-btn",
      "aria-pressed": "false",
      text: "Auto-Step",
    });
    var autoStatus = el("output", {
      className: "iw-pill iw-pill-slate",
      "aria-live": "polite",
      text: "Paused",
    });
    var btnAttack = el("button", {
      type: "button",
      className: "iw-btn",
      text: "Attack (25 dmg)",
      disabled: true,
    });
    var btnDefend = el("button", {
      type: "button",
      className: "iw-btn",
      text: "Defend",
      disabled: true,
    });
    var btnReset = el("button", {
      type: "button",
      className: "iw-btn",
      text: "Reset Battle",
    });

    ctrlRow.appendChild(btnStep);
    ctrlRow.appendChild(btnAuto);
    ctrlRow.appendChild(autoStatus);
    ctrlRow.appendChild(btnAttack);
    ctrlRow.appendChild(btnDefend);
    ctrlRow.appendChild(btnReset);
    root.appendChild(ctrlRow);

    // Split view: left FSM graph + Queue + HP bars, right GDScript + Console
    var split = el("div", { className: "iw-split" });
    var leftCol = el("div", {
      style: "display: flex; flex-direction: column; gap: 0.75rem;",
    });

    // State Graph SVG
    var svgPanel = el("div", { className: "iw-panel", style: "padding: 0.75rem;" });
    var svg = svgEl("svg", {
      className: "iw-svg",
      viewBox: "0 0 530 250",
      role: "img",
      "aria-label": "7-state BattleStateMachine flow graph",
    });
    svg.appendChild(svgEl("title", { text: "BattleStateMachine 7-state graph" }));

    var defs = svgEl("defs");
    var mIdle = nextId("fsm-idle");
    var mActive = nextId("fsm-active");
    addArrowMarker(defs, mIdle, "#475569");
    addArrowMarker(defs, mActive, "#38bdf8");
    svg.appendChild(defs);

    var svgLayer = svgEl("g");
    svg.appendChild(svgLayer);
    svgPanel.appendChild(svg);
    leftCol.appendChild(svgPanel);

    // Turn Queue panel
    var queuePanel = el("div", { className: "iw-panel" });
    var roundOut = el("output", {
      className: "iw-output",
      "aria-live": "polite",
      text: "Round 0",
    });
    var queueHeader = el("div", { className: "iw-field-head" }, [
      el("span", { className: "iw-label", text: "turn_queue (sorted by current_speed)" }),
      roundOut,
    ]);
    var queueList = el("div", { className: "iw-queue-list" });
    queuePanel.appendChild(queueHeader);
    queuePanel.appendChild(queueList);
    leftCol.appendChild(queuePanel);

    // HP Bars panel
    var hpPanel = el("div", { className: "iw-panel" });
    var hpList = el("div", {
      style: "display: flex; flex-direction: column; gap: 0.55rem;",
    });
    hpPanel.appendChild(hpList);
    leftCol.appendChild(hpPanel);

    // Right column: GDScript trace + Console
    var rightCol = el("div", {
      style: "display: flex; flex-direction: column; gap: 0.75rem;",
    });
    var codePanel = makeCodePanel("BattleStateMachine.gd", "Intro");
    var consoleBox = makeConsole("BattleStateMachine transition log");
    consoleBox.clear("[start] -> Intro.enter()");
    rightCol.appendChild(codePanel.panel);
    rightCol.appendChild(consoleBox.el);

    split.appendChild(leftCol);
    split.appendChild(rightCol);
    root.appendChild(split);

    var banner = el("output", {
      className: "iw-banner",
      "aria-live": "polite",
    });
    root.appendChild(banner);

    function findBattler(id) {
      for (var i = 0; i < state.battlers.length; i += 1) {
        if (state.battlers[i].id === id) return state.battlers[i];
      }
      return null;
    }

    function isPartyAlive() {
      return state.battlers.some(function (b) {
        return b.isPlayer && b.hp > 0;
      });
    }

    function isEnemyAlive() {
      return state.battlers.some(function (b) {
        return !b.isPlayer && b.hp > 0;
      });
    }

    function buildTurnQueue() {
      state.round += 1;
      state.actedIds = {};
      var alive = state.battlers.filter(function (b) {
        return b.hp > 0;
      });
      alive.sort(function (a, b) {
        return b.spd - a.spd;
      });
      state.queue = alive.map(function (b) {
        return b.id;
      });
    }

    function popNextBattler() {
      while (state.queue.length > 0) {
        var nextIdVal = state.queue.shift();
        var battler = findBattler(nextIdVal);
        if (battler && battler.hp > 0) {
          return battler;
        }
      }
      return null;
    }

    function transitionTo(nextName) {
      var prev = state.currentState;
      state.prevState = prev;
      state.currentState = nextName;
      state.lastTransition = prev + ".exit() -> " + nextName + ".enter()";
      consoleBox.log(
        "state_changed(\"" + prev + "\", \"" + nextName + "\") | " + state.lastTransition,
        nextName === "Victory" ? "ok" : nextName === "Defeat" ? "warn" : "sky"
      );
    }

    function executeCurrentAction() {
      var actor = findBattler(state.currentBattlerId);
      var action = state.pendingAction;
      if (!actor || !action) return;

      if (action.type === "attack") {
        var target = findBattler(action.targetId);
        if (target) {
          var prevHp = target.hp;
          target.hp = Math.max(0, target.hp - 25);
          consoleBox.log(
            "  ActionExecute: " + actor.name + " attacks " + target.name +
              " for 25 dmg (" + prevHp + " -> " + target.hp + " HP)",
            "ok"
          );
        }
      } else if (action.type === "defend") {
        actor.defBoost = 1;
        consoleBox.log(
          "  ActionExecute: " + actor.name + " braces! (defense_boost active until next turn)",
          "sky"
        );
      } else if (action.type === "enemy_turn") {
        var aliveParty = state.battlers.filter(function (b) {
          return b.isPlayer && b.hp > 0;
        });
        if (aliveParty.length > 0) {
          // Pick alive party member with lowest HP ratio or first alive
          var hero = aliveParty[0];
          var rawDmg = 18;
          var dmg = hero.defBoost > 0 ? 9 : rawDmg;
          var oldHp = hero.hp;
          hero.hp = Math.max(0, hero.hp - dmg);
          consoleBox.log(
            "  ActionExecute: " + actor.name + " hits " + hero.name + " for " + dmg +
              (hero.defBoost > 0 ? " (halved by Defend!)" : "") +
              " (" + oldHp + " -> " + hero.hp + " HP)",
            "warn"
          );
        }
      }
      state.actedIds[actor.id] = true;
    }

    function stepFsm(chosenPlayerAction) {
      var cur = state.currentState;
      if (cur === "Victory" || cur === "Defeat") {
        stopAuto();
        return;
      }

      if (cur === "Intro") {
        transitionTo("TurnStart");
        if (state.queue.length === 0) {
          buildTurnQueue();
        }
        var first = popNextBattler();
        if (first) {
          first.defBoost = 0;
          state.currentBattlerId = first.id;
          consoleBox.log("  TurnStart: popped " + first.name + " (SPD " + first.spd + ")", "sky");
        }
      } else if (cur === "TurnStart") {
        var active = findBattler(state.currentBattlerId);
        if (!active || active.hp <= 0) {
          if (state.queue.length === 0) buildTurnQueue();
          active = popNextBattler();
          if (active) {
            active.defBoost = 0;
            state.currentBattlerId = active.id;
          }
        }
        if (active && active.isPlayer) {
          transitionTo("PlayerChoice");
        } else if (active) {
          state.pendingAction = { type: "enemy_turn" };
          transitionTo("ActionExecute");
          executeCurrentAction();
        }
      } else if (cur === "PlayerChoice") {
        var choice = chosenPlayerAction || "attack";
        state.pendingAction =
          choice === "defend"
            ? { type: "defend" }
            : { type: "attack", targetId: "slime" };
        transitionTo("ActionExecute");
        executeCurrentAction();
      } else if (cur === "ActionExecute") {
        transitionTo("CheckResult");
      } else if (cur === "CheckResult") {
        if (!isEnemyAlive()) {
          transitionTo("Victory");
          stopAuto();
        } else if (!isPartyAlive()) {
          transitionTo("Defeat");
          stopAuto();
        } else {
          transitionTo("TurnStart");
          if (state.queue.length === 0) {
            buildTurnQueue();
          }
          var nxt = popNextBattler();
          if (!nxt) {
            buildTurnQueue();
            nxt = popNextBattler();
          }
          if (nxt) {
            nxt.defBoost = 0;
            state.currentBattlerId = nxt.id;
            consoleBox.log("  TurnStart: popped " + nxt.name + " (SPD " + nxt.spd + ")", "sky");
          }
        }
      }

      render();
    }

    function stopAuto() {
      state.autoRunning = false;
      if (autoTimer !== null) {
        window.clearInterval(autoTimer);
        autoTimer = null;
      }
    }

    function startAuto() {
      if (state.currentState === "Victory" || state.currentState === "Defeat") {
        return;
      }
      stopAuto();
      state.autoRunning = true;
      var intervalMs = prefersReducedMotion() ? 1250 : 850;
      autoTimer = window.setInterval(function () {
        if (state.currentState === "Victory" || state.currentState === "Defeat") {
          stopAuto();
          render();
          return;
        }
        stepFsm(null);
      }, intervalMs);
    }

    btnStep.addEventListener("click", function () {
      stepFsm(null);
    });

    btnAttack.addEventListener("click", function () {
      if (state.currentState !== "PlayerChoice") return;
      stepFsm("attack");
    });

    btnDefend.addEventListener("click", function () {
      if (state.currentState !== "PlayerChoice") return;
      stepFsm("defend");
    });

    btnAuto.addEventListener("click", function () {
      if (state.autoRunning) {
        stopAuto();
      } else {
        startAuto();
      }
      render();
    });

    btnReset.addEventListener("click", function () {
      stopAuto();
      state = initialState();
      consoleBox.clear("[start] -> Intro.enter() (paused by default)");
      render();
    });

    function drawEdge(x1, y1, x2, y2, isLast) {
      svgLayer.appendChild(
        svgEl("line", {
          x1: x1,
          y1: y1,
          x2: x2,
          y2: y2,
          stroke: isLast ? "#38bdf8" : "#334155",
          "stroke-width": isLast ? 2.4 : 1.6,
          "marker-end": "url(#" + (isLast ? mActive : mIdle) + ")",
        })
      );
    }

    function renderSvg() {
      svgLayer.textContent = "";
      svgLayer.appendChild(
        svgEl("rect", { x: 0, y: 0, width: 530, height: 250, fill: "#020617" })
      );

      var p = state.prevState;
      var c = state.currentState;
      function isEdge(a, b) {
        return p === a && c === b;
      }

      // Edges matching BattleStateMachine flow
      drawEdge(148, 63, 192, 63, isEdge("Intro", "TurnStart"));
      drawEdge(308, 54, 364, 39, isEdge("TurnStart", "PlayerChoice"));
      drawEdge(308, 72, 364, 118, isEdge("TurnStart", "ActionExecute"));
      drawEdge(428, 60, 428, 98, isEdge("PlayerChoice", "ActionExecute"));
      drawEdge(368, 134, 316, 168, isEdge("ActionExecute", "CheckResult"));
      drawEdge(255, 158, 255, 88, isEdge("CheckResult", "TurnStart"));
      drawEdge(196, 174, 146, 161, isEdge("CheckResult", "Victory"));
      drawEdge(196, 186, 146, 212, isEdge("CheckResult", "Defeat"));

      // Nodes
      STATES.forEach(function (st) {
        var isCurrent = state.currentState === st.id;
        var fill = "#1e293b";
        var stroke = "#475569";
        var textColor = "#cbd5e1";

        if (isCurrent) {
          if (st.id === "Victory") {
            fill = "rgba(52, 211, 153, 0.22)";
            stroke = "#34d399";
            textColor = "#d1fae5";
          } else if (st.id === "Defeat") {
            fill = "rgba(244, 63, 94, 0.22)";
            stroke = "#f43f5e";
            textColor = "#fecdd3";
          } else {
            fill = "rgba(56, 189, 248, 0.22)";
            stroke = "#38bdf8";
            textColor = "#f0f9ff";
          }
        }

        svgLayer.appendChild(
          svgEl("rect", {
            x: st.x,
            y: st.y,
            width: st.w,
            height: st.h,
            rx: 8,
            fill: fill,
            stroke: stroke,
            "stroke-width": isCurrent ? 2.4 : 1.4,
          })
        );
        svgLayer.appendChild(
          svgEl("text", {
            x: st.x + st.w / 2,
            y: st.y + st.h / 2 + 4,
            "text-anchor": "middle",
            fill: textColor,
            "font-size": 12,
            "font-weight": isCurrent ? 700 : 500,
            "font-family": "JetBrains Mono, monospace",
            text: st.id,
          })
        );
      });
    }

    function renderQueueAndHp() {
      roundOut.textContent = "Round " + state.round;
      queueList.textContent = "";

      if (state.round === 0) {
        queueList.appendChild(
          el("span", {
            className: "iw-chip",
            text: "Queue empty until TurnStart.enter() calls build_turn_queue()",
          })
        );
      } else {
        var ordered = state.battlers.slice().sort(function (a, b) {
          return b.spd - a.spd;
        });
        ordered.forEach(function (b) {
          var isActive = state.currentBattlerId === b.id && state.currentState !== "Victory" && state.currentState !== "Defeat";
          var isQueued = state.queue.indexOf(b.id) !== -1;
          var cls = "iw-chip";
          var tag = "ACTED";
          if (b.hp <= 0) {
            cls += " is-warn";
            tag = "KO";
          } else if (isActive) {
            cls += " is-sky";
            tag = "ACTIVE";
          } else if (isQueued) {
            cls += " is-ok";
            tag = "QUEUED";
          }
          queueList.appendChild(
            el("span", {
              className: cls,
              text: b.name + " SPD " + b.spd + " [" + tag + "]",
            })
          );
        });
      }

      hpList.textContent = "";
      state.battlers.forEach(function (b) {
        var pct = Math.round((b.hp / b.maxHp) * 100);
        var isActive = state.currentBattlerId === b.id && state.currentState !== "Victory" && state.currentState !== "Defeat";
        var barColor = b.hp <= 0 ? "#f43f5e" : b.isPlayer ? "#34d399" : "#fb923c";

        var head = el("div", { className: "iw-battler-head" }, [
          el("span", {
            className: "iw-battler-name",
            text:
              b.name +
              (b.defBoost > 0 ? " (Defending)" : "") +
              (isActive ? " *" : ""),
          }),
          el("span", {
            className: "iw-output",
            text: b.hp + " / " + b.maxHp + " HP",
          }),
        ]);

        var track = el("div", {
          style:
            "width: 100%; height: 8px; border-radius: 9999px; background: #0f172a; overflow: hidden; border: 1px solid #334155;",
        });
        var fill = el("div", {
          style:
            "height: 100%; width: " +
            pct +
            "%; background-color: " +
            barColor +
            ";",
        });
        track.appendChild(fill);

        hpList.appendChild(el("div", {}, [head, track]));
      });
    }

    function renderCode() {
      var cur = state.currentState;
      var activeActor = findBattler(state.currentBattlerId);
      var actorName = activeActor ? activeActor.name : "None";
      codePanel.setMeta(cur + " active");

      var lines = [
        {
          text: "func transition_to(target_state_name: String, context := {}) -> void:",
          state: "",
        },
        {
          text: "    if current_state: current_state.exit()  # " + (state.prevState || "none"),
          state: state.prevState ? "active" : "",
        },
        {
          text: '    state_changed.emit(old_name, "' + cur + '")',
          state: state.prevState ? "active" : "",
        },
        {
          text: "    current_state.enter(context)  # " + cur + ".enter()",
          state: "ok",
        },
        { text: "# --- Active State: " + cur + " ---", state: "" },
      ];

      if (cur === "Intro") {
        lines.push({
          text: 'func enter(_ctx): transition_to("TurnStart")',
          state: "active",
        });
      } else if (cur === "TurnStart") {
        lines.push({
          text: "if turn_queue.is_empty(): build_turn_queue()  # Round " + state.round,
          state: "active",
        });
        lines.push({
          text: "current_battler = get_next_battler()  # -> " + actorName,
          state: "ok",
        });
        lines.push({
          text:
            activeActor && activeActor.isPlayer
              ? 'transition_to("PlayerChoice", {battler = ' + actorName + "})"
              : 'transition_to("ActionExecute", {action = "enemy_turn"})',
          state: "active",
        });
      } else if (cur === "PlayerChoice") {
        lines.push({
          text: "# Waiting for " + actorName + " command (Attack or Defend)",
          state: "active",
        });
        lines.push({
          text: 'transition_to("ActionExecute", {battler = ' + actorName + ", action = choice})",
          state: "",
        });
      } else if (cur === "ActionExecute") {
        var actType = state.pendingAction ? state.pendingAction.type : "attack";
        lines.push({
          text: 'match action: "' + actType + '" -> resolve for ' + actorName,
          state: actType === "enemy_turn" ? "warn" : "ok",
        });
        lines.push({
          text: 'transition_to("CheckResult")',
          state: "active",
        });
      } else if (cur === "CheckResult") {
        lines.push({
          text: 'if not is_enemy_alive(): transition_to("Victory")',
          state: !isEnemyAlive() ? "ok" : "",
        });
        lines.push({
          text: 'elif not is_party_alive(): transition_to("Defeat")',
          state: !isPartyAlive() ? "warn" : "",
        });
        lines.push({
          text: 'else: transition_to("TurnStart")',
          state: isEnemyAlive() && isPartyAlive() ? "active" : "",
        });
      } else if (cur === "Victory") {
        lines.push({
          text: 'func enter(_ctx): battle_won.emit()  # All enemies defeated!',
          state: "ok",
        });
      } else if (cur === "Defeat") {
        lines.push({
          text: 'func enter(_ctx): battle_lost.emit()  # Party wiped.',
          state: "warn",
        });
      }

      codePanel.setLines(lines);
    }

    function render() {
      var cur = state.currentState;
      var finished = cur === "Victory" || cur === "Defeat";
      var inChoice = cur === "PlayerChoice";

      btnStep.disabled = finished;
      btnAttack.disabled = !inChoice;
      btnDefend.disabled = !inChoice;
      btnAuto.disabled = finished;
      btnAuto.setAttribute("aria-pressed", state.autoRunning ? "true" : "false");
      autoStatus.textContent = state.autoRunning ? "Auto-Step: On" : "Paused";
      autoStatus.className =
        "iw-pill " + (state.autoRunning ? "iw-pill-sky" : "iw-pill-slate");

      var activeActor = findBattler(state.currentBattlerId);
      if (cur === "Intro") {
        banner.textContent =
          "Intro state: click Step Next State (or opt into Auto-Step) to enter TurnStart and sort the speed queue.";
      } else if (cur === "PlayerChoice" && activeActor) {
        banner.textContent =
          "PlayerChoice for " +
          activeActor.name +
          ": click Attack (25 dmg) or Defend (or click Step Next State to auto-attack).";
      } else if (cur === "Victory") {
        banner.textContent =
          "Victory! CheckResult confirmed not is_enemy_alive(). Click Reset Battle to run again.";
      } else if (cur === "Defeat") {
        banner.textContent =
          "Defeat! CheckResult confirmed not is_party_alive(). Click Reset Battle to try defending or attacking sooner.";
      } else {
        banner.textContent =
          "Current state: " +
          cur +
          (activeActor ? " | Active battler: " + activeActor.name : "") +
          ".";
      }

      renderSvg();
      renderQueueAndHp();
      renderCode();
    }

    render();
  }

  // ─── 3. Oddment Table & AIController Lab (Module 17) ──────────────────────

  function mountOddmentAiLab(root) {
    root.textContent = "";

    var ENCOUNTERS = [
      { id: "bats", name: "Cave Bats", defaultWeight: 1.0, color: "#38bdf8" },
      { id: "slimes", name: "Crystal Slimes", defaultWeight: 0.6, color: "#34d399" },
      { id: "golem", name: "Stone Golem", defaultWeight: 0.3, color: "#fbbf24" },
    ];

    var PARTY_TARGETS = [
      { id: "aiden", name: "Aiden", hp: 45, maxHp: 120 },
      { id: "lira", name: "Lira", hp: 80, maxHp: 80 },
    ];

    var state = {
      weights: { bats: 1.0, slimes: 0.6, golem: 0.3 },
      rolls: { bats: 0, slimes: 0, golem: 0 },
      totalRolls: 0,
      lastRoll: null,
      aiBehavior: "AGGRESSIVE",
      enemyHpPct: 50,
      lastAiRandf: 0.42,
      lastAiTargetIdx: 0,
    };

    root.appendChild(
      makeHeader(
        "Oddment Table & AIController Decision Lab",
        "Module 17",
        "Part A explores relative encounter weights without needing a sum of 1.0; Part B inspects AIController.choose_enemy_action() emitting the unified Command Dictionary."
      )
    );

    // ── Part A: Oddment Table Roller ───────────────────────────────────────
    var partA = el("section", {
      className: "iw-panel",
      style: "margin-bottom: 1rem;",
      "aria-label": "Part A: Oddment Table Roller",
    });
    partA.appendChild(
      el("h4", {
        className: "iw-title",
        style: "font-size: 0.92rem; margin-bottom: 0.65rem;",
        text: "Part A — Oddment Table Weighted Encounter Roller",
      })
    );

    var sliderGrid = el("div", { className: "iw-grid-2", style: "margin-bottom: 0.75rem;" });
    var sliders = {};
    ENCOUNTERS.forEach(function (enc) {
      var rf = makeRangeField({
        idPrefix: "odd-" + enc.id,
        label: enc.name + " weight",
        min: 0,
        max: 2,
        step: 0.1,
        value: state.weights[enc.id],
        format: function (v) {
          return v.toFixed(1);
        },
        onInput: function (v) {
          state.weights[enc.id] = Math.round(v * 10) / 10;
          renderPartA();
        },
      });
      sliders[enc.id] = rf;
      sliderGrid.appendChild(rf.field);
    });

    var totalStat = makeStatCard("Total Weight", "1.9");
    totalStat.valueEl.setAttribute("aria-live", "polite");
    sliderGrid.appendChild(totalStat.card);
    partA.appendChild(sliderGrid);

    // Normalized probability bar
    var probWrap = el("div", { style: "margin-bottom: 0.75rem;" });
    var probBar = el("div", {
      style:
        "display: flex; width: 100%; height: 22px; border-radius: 6px; overflow: hidden; border: 1px solid #334155; background: #020617;",
      role: "img",
      "aria-label": "Normalized encounter probabilities",
    });
    var probSegments = {};
    ENCOUNTERS.forEach(function (enc) {
      var seg = el("div", {
        style:
          "height: 100%; display: flex; align-items: center; justify-content: center; font-size: 0.7rem; font-weight: 700; color: #020617; overflow: hidden; white-space: nowrap; background-color: " +
          enc.color +
          ";",
      });
      probSegments[enc.id] = seg;
      probBar.appendChild(seg);
    });
    probWrap.appendChild(probBar);
    partA.appendChild(probWrap);

    // Roll buttons
    var rollRow = el("div", { className: "iw-controls-row" });
    var btnRoll1 = el("button", {
      type: "button",
      className: "iw-btn iw-btn-primary",
      text: "Roll 1",
    });
    var btnRoll100 = el("button", {
      type: "button",
      className: "iw-btn",
      text: "Roll 100",
    });
    var btnResetRolls = el("button", {
      type: "button",
      className: "iw-btn",
      text: "Reset Rolls",
    });
    rollRow.appendChild(btnRoll1);
    rollRow.appendChild(btnRoll100);
    rollRow.appendChild(btnResetRolls);
    partA.appendChild(rollRow);

    var splitA = el("div", { className: "iw-split" });
    var compareGrid = el("div", { className: "iw-readout-grid", style: "margin-top: 0;" });
    var compareCards = {};
    ENCOUNTERS.forEach(function (enc) {
      var card = makeStatCard(enc.name, "Theo 0% | 0 rolls");
      card.valueEl.setAttribute("aria-live", "polite");
      compareCards[enc.id] = card;
      compareGrid.appendChild(card.card);
    });

    var codeA = makeCodePanel("_pick_weighted_encounter()", "GDScript");
    splitA.appendChild(compareGrid);
    splitA.appendChild(codeA.panel);
    partA.appendChild(splitA);

    var rollBanner = el("output", {
      className: "iw-banner",
      "aria-live": "polite",
    });
    partA.appendChild(rollBanner);
    root.appendChild(partA);

    function getTotalWeight() {
      return (
        Math.max(0, state.weights.bats) +
        Math.max(0, state.weights.slimes) +
        Math.max(0, state.weights.golem)
      );
    }

    function pickOnce() {
      var total = getTotalWeight();
      if (total <= 0) {
        return { winnerId: null, roll: 0, total: 0, cumulativeAtWin: 0 };
      }
      var roll = Math.random() * total;
      var cumulative = 0;
      var lastPositive = null;
      for (var i = 0; i < ENCOUNTERS.length; i += 1) {
        var enc = ENCOUNTERS[i];
        var w = Math.max(0, state.weights[enc.id]);
        if (w <= 0) continue;
        lastPositive = enc;
        cumulative += w;
        if (roll < cumulative) {
          return {
            winnerId: enc.id,
            winnerName: enc.name,
            roll: roll,
            total: total,
            cumulativeAtWin: cumulative,
          };
        }
      }
      var fallback = lastPositive || ENCOUNTERS[ENCOUNTERS.length - 1];
      return {
        winnerId: fallback.id,
        winnerName: fallback.name,
        roll: roll,
        total: total,
        cumulativeAtWin: total,
      };
    }

    btnRoll1.addEventListener("click", function () {
      var res = pickOnce();
      state.lastRoll = res;
      if (res.winnerId) {
        state.rolls[res.winnerId] += 1;
        state.totalRolls += 1;
      }
      renderPartA();
    });

    btnRoll100.addEventListener("click", function () {
      var res = null;
      for (var i = 0; i < 100; i += 1) {
        res = pickOnce();
        if (res.winnerId) {
          state.rolls[res.winnerId] += 1;
          state.totalRolls += 1;
        }
      }
      state.lastRoll = res;
      renderPartA();
    });

    btnResetRolls.addEventListener("click", function () {
      state.rolls = { bats: 0, slimes: 0, golem: 0 };
      state.totalRolls = 0;
      state.lastRoll = null;
      renderPartA();
    });

    function renderPartA() {
      var total = getTotalWeight();
      totalStat.valueEl.textContent = total.toFixed(1);

      ENCOUNTERS.forEach(function (enc) {
        var w = Math.max(0, state.weights[enc.id]);
        var theoPct = total > 0 ? (w / total) * 100 : 0;
        var seg = probSegments[enc.id];
        seg.style.width = theoPct.toFixed(2) + "%";
        seg.textContent = theoPct >= 14 ? Math.round(theoPct) + "%" : "";

        var count = state.rolls[enc.id];
        var empPct = state.totalRolls > 0 ? (count / state.totalRolls) * 100 : 0;
        compareCards[enc.id].valueEl.textContent =
          "Theo " +
          theoPct.toFixed(1) +
          "% | " +
          count +
          (state.totalRolls > 0 ? " (" + empPct.toFixed(1) + "%)" : " rolls");
      });

      var isZero = total <= 0;
      var winId = state.lastRoll ? state.lastRoll.winnerId : null;
      var rollVal = state.lastRoll ? state.lastRoll.roll.toFixed(2) : "randf() * " + total.toFixed(1);

      var cBats = state.weights.bats.toFixed(1);
      var cSlimes = (state.weights.bats + state.weights.slimes).toFixed(1);
      var cGolem = total.toFixed(1);

      codeA.setMeta(isZero ? "total_weight == 0.0" : "total = " + total.toFixed(1));
      codeA.setLines([
        {
          text: "var total_weight: float = " + total.toFixed(1),
          state: isZero ? "warn" : "",
        },
        {
          text: "if total_weight <= 0.0: return null  # Safe zero-weight guard",
          state: isZero ? "warn" : "",
        },
        {
          text: "var roll: float = " + (state.lastRoll ? state.lastRoll.roll.toFixed(2) : "randf() * total_weight"),
          state: !isZero && state.lastRoll ? "active" : "",
        },
        {
          text: "for enc in encounters: cumulative += enc.weight",
          state: "",
        },
        {
          text: "  # Bats < " + cBats + " | Slimes < " + cSlimes + " | Golem < " + cGolem,
          state: "",
        },
        {
          text:
            "  if roll < cumulative: return " +
            (winId ? state.lastRoll.winnerName : "enc") +
            (winId ? "  # (" + rollVal + " < " + state.lastRoll.cumulativeAtWin.toFixed(1) + ")" : ""),
          state: !isZero && winId ? "ok" : "",
        },
      ]);

      if (isZero) {
        rollBanner.textContent =
          "All encounter weights are 0.0. total_weight <= 0.0 safely returns null without dividing by zero.";
      } else if (state.lastRoll && state.lastRoll.winnerName) {
        rollBanner.textContent =
          "Last roll: " +
          state.lastRoll.roll.toFixed(2) +
          " / " +
          total.toFixed(1) +
          " -> matched " +
          state.lastRoll.winnerName +
          " at cumulative < " +
          state.lastRoll.cumulativeAtWin.toFixed(1) +
          " (" +
          state.totalRolls +
          " total rolls).";
      } else {
        rollBanner.textContent =
          "Weights sum to " +
          total.toFixed(1) +
          " (no need to sum to 1.0). Click Roll 1 or Roll 100 to test empirical vs theoretical odds.";
      }
    }

    // ── Part B: AIController.choose_enemy_action() Inspector ───────────────
    var partB = el("section", {
      className: "iw-panel",
      "aria-label": "Part B: AIController.choose_enemy_action() Inspector",
    });
    partB.appendChild(
      el("h4", {
        className: "iw-title",
        style: "font-size: 0.92rem; margin-bottom: 0.65rem;",
        text: "Part B — AIController.choose_enemy_action() Command Dictionary Inspector",
      })
    );

    var aiControlsRow = el("div", { className: "iw-controls-row" });
    var AI_TYPES = ["AGGRESSIVE", "CAUTIOUS", "BALANCED"];
    var aiBtns = {};
    AI_TYPES.forEach(function (aiType) {
      var btn = el("button", {
        type: "button",
        className: "iw-btn",
        "aria-pressed": state.aiBehavior === aiType ? "true" : "false",
        text: aiType,
      });
      btn.addEventListener("click", function () {
        state.aiBehavior = aiType;
        state.lastAiRandf = Number(Math.random().toFixed(2));
        state.lastAiTargetIdx = Math.floor(Math.random() * PARTY_TARGETS.length);
        renderPartB();
      });
      aiBtns[aiType] = btn;
      aiControlsRow.appendChild(btn);
    });

    var btnSimAi = el("button", {
      type: "button",
      className: "iw-btn iw-btn-primary",
      text: "Re-roll AI Turn",
    });
    btnSimAi.addEventListener("click", function () {
      state.lastAiRandf = Number(Math.random().toFixed(2));
      state.lastAiTargetIdx = Math.floor(Math.random() * PARTY_TARGETS.length);
      renderPartB();
    });
    aiControlsRow.appendChild(btnSimAi);
    partB.appendChild(aiControlsRow);

    var hpRange = makeRangeField({
      idPrefix: "ai-hp-pct",
      label: "Enemy HP%",
      min: 10,
      max: 100,
      step: 5,
      value: state.enemyHpPct,
      format: function (v) {
        return v + "%";
      },
      onInput: function (v) {
        state.enemyHpPct = v;
        renderPartB();
      },
    });
    hpRange.field.style.marginBottom = "0.75rem";
    partB.appendChild(hpRange.field);

    var splitB = el("div", { className: "iw-split" });
    var codeB = makeCodePanel("AIController.choose_enemy_action()", "match enemy_data.ai_type");
    var dictPanel = makeCodePanel("Returned Command Dictionary -> ActionExecute", "Unified Contract");

    splitB.appendChild(codeB.panel);
    splitB.appendChild(dictPanel.panel);
    partB.appendChild(splitB);

    var aiBanner = el("output", {
      className: "iw-banner",
      "aria-live": "polite",
    });
    partB.appendChild(aiBanner);
    root.appendChild(partB);

    function evaluateAi() {
      var hpRatio = state.enemyHpPct / 100;
      var actorName =
        state.aiBehavior === "AGGRESSIVE"
          ? "Cave Bat"
          : state.aiBehavior === "CAUTIOUS"
            ? "Stone Golem"
            : "Crystal Slime";
      var randomTarget = PARTY_TARGETS[state.lastAiTargetIdx];

      if (state.aiBehavior === "AGGRESSIVE") {
        // Always lowest HP party member (Aiden: 45 HP vs Lira: 80 HP)
        return {
          type: "attack",
          actor: actorName,
          target: "Aiden (45/120 HP)",
          reason: "AGGRESSIVE always picks the lowest-HP party member (Aiden 45 < Lira 80).",
        };
      }

      if (state.aiBehavior === "CAUTIOUS") {
        if (hpRatio < 0.3) {
          return {
            type: "defend",
            actor: actorName,
            target: actorName + " (self)",
            reason: "CAUTIOUS sees HP " + state.enemyHpPct + "% < 30% -> emits defend command.",
          };
        }
        return {
          type: "attack",
          actor: actorName,
          target: randomTarget.name + " (" + randomTarget.hp + "/" + randomTarget.maxHp + " HP)",
          reason: "CAUTIOUS has HP " + state.enemyHpPct + "% >= 30% -> attacks random party target.",
        };
      }

      // BALANCED: 30% defend, 70% attack
      if (state.lastAiRandf < 0.3) {
        return {
          type: "defend",
          actor: actorName,
          target: actorName + " (self)",
          reason: "BALANCED rolled randf() = " + state.lastAiRandf.toFixed(2) + " (< 0.30) -> defends.",
        };
      }
      return {
        type: "attack",
        actor: actorName,
        target: randomTarget.name + " (" + randomTarget.hp + "/" + randomTarget.maxHp + " HP)",
        reason: "BALANCED rolled randf() = " + state.lastAiRandf.toFixed(2) + " (>= 0.30) -> attacks random target.",
      };
    }

    function renderPartB() {
      AI_TYPES.forEach(function (t) {
        aiBtns[t].setAttribute("aria-pressed", state.aiBehavior === t ? "true" : "false");
      });

      var cmd = evaluateAi();
      var isAgg = state.aiBehavior === "AGGRESSIVE";
      var isCaut = state.aiBehavior === "CAUTIOUS";
      var isBal = state.aiBehavior === "BALANCED";
      var cautiousDefend = isCaut && state.enemyHpPct < 30;
      var balancedDefend = isBal && state.lastAiRandf < 0.3;

      codeB.setMeta(state.aiBehavior + " | HP " + state.enemyHpPct + "%");
      codeB.setLines([
        { text: "match enemy_data.ai_type:", state: "" },
        {
          text: "  EnemyData.AIType.AGGRESSIVE:",
          state: isAgg ? "active" : "",
        },
        {
          text: '    return {action = "attack", battler = battler, target = weakest}',
          state: isAgg ? "warn" : "",
        },
        {
          text: "  EnemyData.AIType.CAUTIOUS:",
          state: isCaut ? "active" : "",
        },
        {
          text: '    if hp_ratio < 0.3: return {action = "defend", battler = battler, target = battler}',
          state: cautiousDefend ? "ok" : "",
        },
        {
          text: '    return {action = "attack", battler = battler, target = target}',
          state: isCaut && !cautiousDefend ? "warn" : "",
        },
        {
          text: "  EnemyData.AIType.BALANCED:",
          state: isBal ? "active" : "",
        },
        {
          text: '    if randf() < 0.3: return {action = "defend", battler = battler, target = battler}',
          state: balancedDefend ? "ok" : "",
        },
        {
          text: '    return {action = "attack", battler = battler, target = target}',
          state: isBal && !balancedDefend ? "warn" : "",
        },
      ]);

      dictPanel.setMeta("-> ActionExecute.enter(cmd)");
      dictPanel.setLines([
        { text: "{", state: "" },
        {
          text: '  "action": "' + cmd.type + '",',
          state: cmd.type === "defend" ? "ok" : "warn",
        },
        { text: '  "battler": "' + cmd.actor + '",', state: "active" },
        { text: '  "target": "' + cmd.target + '"', state: "active" },
        { text: "}", state: "" },
        { text: "# Party pool: Aiden (45 HP), Lira (80 HP)", state: "" },
      ]);

      aiBanner.textContent = cmd.reason;
    }

    renderPartA();
    renderPartB();
  }

  // ─── Mount Registry ───────────────────────────────────────────────────────

  var WIDGETS = {
    "resource-cache-lab": mountResourceCacheLab,
    "battle-fsm-lab": mountBattleFsmLab,
    "oddment-ai-lab": mountOddmentAiLab,
  };

  function initLabsPart2() {
    var containers = document.querySelectorAll(".interactive-widget[data-widget]");
    containers.forEach(function (container) {
      if (container.getAttribute("data-widget-mounted") === "true") return;
      var name = container.getAttribute("data-widget");
      var mountFn = WIDGETS[name];
      if (!mountFn) return;
      container.setAttribute("data-widget-mounted", "true");
      mountFn(container);
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initLabsPart2);
  } else {
    initLabsPart2();
  }
})();
