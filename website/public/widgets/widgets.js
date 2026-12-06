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
    return "iw-" + prefix + "-" + widgetCounter;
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

  function makeStatCard(labelText, initialValue) {
    var valEl = el("output", { className: "iw-stat-value", text: initialValue });
    var card = el("div", { className: "iw-stat-card" }, [
      el("span", { className: "iw-stat-label", text: labelText }),
      valEl,
    ]);
    return { card: card, valueEl: valEl };
  }

  // ─── 1. Y-Sort Playground (M06) ───────────────────────────────────────────

  function mountYSortPlayground(root) {
    var state = { heroY: 104, origin: 0 };
    var TREE_CENTER_Y = 100;

    root.appendChild(
      makeHeader(
        "Y-Sort & Origin Playground",
        "Module 06",
        "Drag Hero Y across the tree's sort horizon, then toggle TileMapLayer.y_sort_origin between 0 (center) and +8 (feet)."
      )
    );

    var controlsRow = el("div", { className: "iw-controls-row" });

    var heroControl = makeRangeField({
      idPrefix: "ysort-y",
      label: "Player global_position.y",
      min: 40,
      max: 160,
      step: 1,
      value: state.heroY,
      format: function (v) {
        return v + " px";
      },
      onInput: function (v) {
        state.heroY = v;
        render();
      },
    });
    heroControl.field.style.flex = "1 1 220px";

    var originGroupLabel = el("span", {
      className: "iw-label",
      text: "TileMapLayer.y_sort_origin:",
      style: "font-size: 0.8125rem;",
    });
    var btnOrigin0 = el("button", {
      type: "button",
      className: "iw-btn",
      "aria-pressed": "true",
      text: "0 px (Center)",
    });
    var btnOrigin8 = el("button", {
      type: "button",
      className: "iw-btn",
      "aria-pressed": "false",
      text: "+8 px (Feet)",
    });

    btnOrigin0.addEventListener("click", function () {
      state.origin = 0;
      render();
    });
    btnOrigin8.addEventListener("click", function () {
      state.origin = 8;
      render();
    });

    controlsRow.appendChild(heroControl.field);
    var toggleWrap = el("div", { className: "iw-controls-row", style: "margin-bottom: 0;" }, [
      originGroupLabel,
      btnOrigin0,
      btnOrigin8,
    ]);

    root.appendChild(controlsRow);
    root.appendChild(
      el("div", { className: "iw-controls-row" }, [toggleWrap])
    );

    // SVG Canvas (1:1 Y coordinates from 0 to 200)
    var svg = svgEl("svg", {
      class: "iw-svg",
      viewBox: "0 0 360 200",
      role: "img",
      "aria-label": "2D Y-sort depth scene comparing Player Y and Tree Sort Y",
    });
    svg.appendChild(
      svgEl("title", {}, [
        document.createTextNode("Willowbrook YSortGroup depth-sorting scene"),
      ])
    );

    // Grass background + 16px tile grid
    svg.appendChild(
      svgEl("rect", { x: 0, y: 0, width: 360, height: 200, fill: "#0b1727" })
    );
    var gridGroup = svgEl("g", { "aria-hidden": "true" });
    for (var gx = 0; gx <= 360; gx += 16) {
      gridGroup.appendChild(
        svgEl("line", {
          x1: gx,
          y1: 0,
          x2: gx,
          y2: 200,
          stroke: "rgba(148, 163, 184, 0.1)",
          "stroke-width": 1,
        })
      );
    }
    for (var gy = 12; gy <= 200; gy += 16) {
      gridGroup.appendChild(
        svgEl("line", {
          x1: 0,
          y1: gy,
          x2: 360,
          y2: gy,
          stroke: "rgba(148, 163, 184, 0.1)",
          "stroke-width": 1,
        })
      );
    }
    svg.appendChild(gridGroup);

    // Cobble path hint on right
    svg.appendChild(
      svgEl("rect", {
        x: 224,
        y: 0,
        width: 48,
        height: 200,
        fill: "rgba(100, 116, 139, 0.14)",
      })
    );

    // Dynamic sort layer
    var sortLayer = svgEl("g");
    svg.appendChild(sortLayer);

    // Tree Group (base 16x16 tile spans y=92..108, center y=100)
    var treeGroup = svgEl("g");
    // Base tile footprint outline
    treeGroup.appendChild(
      svgEl("rect", {
        x: 152,
        y: 92,
        width: 32,
        height: 16,
        fill: "rgba(52, 211, 153, 0.12)",
        stroke: "rgba(52, 211, 153, 0.45)",
        "stroke-width": 1,
        "stroke-dasharray": "2 2",
      })
    );
    // Trunk
    treeGroup.appendChild(
      svgEl("rect", {
        x: 161,
        y: 84,
        width: 14,
        height: 22,
        rx: 2,
        fill: "#78350f",
        stroke: "#451a03",
        "stroke-width": 1.5,
      })
    );
    // Canopy layers
    treeGroup.appendChild(
      svgEl("polygon", {
        points: "168,42 134,88 202,88",
        fill: "#15803d",
        stroke: "#22c55e",
        "stroke-width": 1.5,
      })
    );
    treeGroup.appendChild(
      svgEl("polygon", {
        points: "168,30 142,68 194,68",
        fill: "#16a34a",
        stroke: "#4ade80",
        "stroke-width": 1.5,
      })
    );
    treeGroup.appendChild(
      svgEl("text", {
        x: 168,
        y: 24,
        "text-anchor": "middle",
        fill: "#86efac",
        "font-size": "9",
        "font-family": "JetBrains Mono, monospace",
        text: "Tree (Objects)",
      })
    );

    // Hero Group (centered around y = 0 in local coords, translated to heroY)
    var heroGroup = svgEl("g");
    // Shadow
    heroGroup.appendChild(
      svgEl("ellipse", {
        cx: 188,
        cy: 11,
        rx: 9,
        ry: 4,
        fill: "rgba(0, 0, 0, 0.45)",
      })
    );
    // Boots
    heroGroup.appendChild(
      svgEl("rect", { x: 182, y: 7, width: 5, height: 5, rx: 1, fill: "#1e293b" })
    );
    heroGroup.appendChild(
      svgEl("rect", { x: 189, y: 7, width: 5, height: 5, rx: 1, fill: "#1e293b" })
    );
    // Blue tunic body
    heroGroup.appendChild(
      svgEl("rect", {
        x: 180,
        y: -5,
        width: 16,
        height: 13,
        rx: 3,
        fill: "#0284c7",
        stroke: "#7dd3fc",
        "stroke-width": 1.5,
      })
    );
    // Head
    heroGroup.appendChild(
      svgEl("circle", {
        cx: 188,
        cy: -11,
        r: 7,
        fill: "#fde68a",
        stroke: "#f59e0b",
        "stroke-width": 1.2,
      })
    );
    // Hair
    heroGroup.appendChild(
      svgEl("path", {
        d: "M181,-12 Q188,-21 195,-12 Z",
        fill: "#92400e",
      })
    );
    // Center origin marker dot
    heroGroup.appendChild(
      svgEl("circle", {
        cx: 188,
        cy: 0,
        r: 3,
        fill: "#38bdf8",
        stroke: "#0f172a",
        "stroke-width": 1,
      })
    );

    // Horizon overlay lines
    var treeHorizonLine = svgEl("line", {
      x1: 12,
      y1: 100,
      x2: 348,
      y2: 100,
      stroke: "#34d399",
      "stroke-width": 1.5,
      "stroke-dasharray": "5 4",
    });
    var treeHorizonText = svgEl("text", {
      x: 16,
      y: 95,
      fill: "#6ee7b7",
      "font-size": "10",
      "font-family": "JetBrains Mono, monospace",
    });
    var treeOriginDot = svgEl("circle", {
      cx: 168,
      cy: 100,
      r: 3.5,
      fill: "#34d399",
      stroke: "#020617",
      "stroke-width": 1,
    });

    var heroHorizonLine = svgEl("line", {
      x1: 12,
      y1: 104,
      x2: 348,
      y2: 104,
      stroke: "#38bdf8",
      "stroke-width": 1.5,
      "stroke-dasharray": "3 3",
    });
    var heroHorizonText = svgEl("text", {
      x: 344,
      y: 99,
      "text-anchor": "end",
      fill: "#7dd3fc",
      "font-size": "10",
      "font-family": "JetBrains Mono, monospace",
    });

    svg.appendChild(treeHorizonLine);
    svg.appendChild(treeOriginDot);
    svg.appendChild(treeHorizonText);
    svg.appendChild(heroHorizonLine);
    svg.appendChild(heroHorizonText);
    root.appendChild(svg);

    var readoutGrid = el("div", { className: "iw-readout-grid" });
    var statHeroY = makeStatCard("global_position.y", "104 px");
    var statTreeY = makeStatCard("Tree Sort Y", "100 px");
    var statOrder = makeStatCard("Draw Order", "In Front of Tree");
    readoutGrid.appendChild(statHeroY.card);
    readoutGrid.appendChild(statTreeY.card);
    readoutGrid.appendChild(statOrder.card);
    root.appendChild(readoutGrid);

    var banner = el("output", {
      className: "iw-banner",
      "aria-live": "polite",
    });
    root.appendChild(banner);

    function render() {
      var treeSortY = TREE_CENTER_Y + state.origin;
      var inFront = state.heroY >= treeSortY;

      btnOrigin0.setAttribute("aria-pressed", state.origin === 0 ? "true" : "false");
      btnOrigin8.setAttribute("aria-pressed", state.origin === 8 ? "true" : "false");

      heroGroup.setAttribute("transform", "translate(0, " + state.heroY + ")");

      while (sortLayer.firstChild) {
        sortLayer.removeChild(sortLayer.firstChild);
      }
      if (inFront) {
        sortLayer.appendChild(treeGroup);
        sortLayer.appendChild(heroGroup);
      } else {
        sortLayer.appendChild(heroGroup);
        sortLayer.appendChild(treeGroup);
      }

      treeHorizonLine.setAttribute("y1", String(treeSortY));
      treeHorizonLine.setAttribute("y2", String(treeSortY));
      treeOriginDot.setAttribute("cy", String(treeSortY));
      treeHorizonText.setAttribute("y", String(treeSortY - 5));
      treeHorizonText.textContent =
        "Tree Sort Y = " + treeSortY + " (origin " + (state.origin === 8 ? "+8" : "0") + ")";

      heroHorizonLine.setAttribute("y1", String(state.heroY));
      heroHorizonLine.setAttribute("y2", String(state.heroY));
      var heroLabelY =
        Math.abs(state.heroY - treeSortY) < 14
          ? state.heroY + 13
          : state.heroY - 5;
      heroHorizonText.setAttribute("y", String(heroLabelY));
      heroHorizonText.textContent = "Player Y = " + state.heroY;

      statHeroY.valueEl.textContent = state.heroY + " px";
      statTreeY.valueEl.textContent = treeSortY + " px";
      statOrder.valueEl.textContent = inFront ? "In Front of Tree" : "Behind Tree";
      statOrder.valueEl.style.color = inFront ? "#6ee7b7" : "#fcd34d";

      if (state.heroY < treeSortY) {
        banner.textContent =
          "Behind Tree: Player Y (" +
          state.heroY +
          ") < Tree Sort Y (" +
          treeSortY +
          "). Godot draws Player first, then Objects (Tree) on top.";
      } else if (state.heroY === treeSortY) {
        banner.textContent =
          "In Front of Tree (Tie at Y = " +
          treeSortY +
          "): Equal Y uses scene-tree order inside YSortGroup — Player sits below Objects, so Player draws on top.";
      } else {
        banner.textContent =
          "In Front of Tree: Player Y (" +
          state.heroY +
          ") > Tree Sort Y (" +
          treeSortY +
          "). Godot draws Objects (Tree) first, then Player on top.";
      }
    }

    render();
  }

  // ─── 2. Control Anchors & Offsets Sandbox (M11) ──────────────────────────

  function mountControlAnchors(root) {
    var PRESETS = {
      "Full Rect": { al: 0, at: 0, ar: 1, ab: 1, ol: 0, ot: 0, or: 0, ob: 0 },
      "Bottom Wide": { al: 0, at: 1, ar: 1, ab: 1, ol: 0, ot: -80, or: 0, ob: 0 },
      "Top Wide": { al: 0, at: 0, ar: 1, ab: 0, ol: 0, ot: 0, or: 0, ob: 64 },
      Center: { al: 0.5, at: 0.5, ar: 0.5, ab: 0.5, ol: -120, ot: -60, or: 120, ob: 60 },
    };

    var state = {
      preset: "Bottom Wide",
      al: 0,
      at: 1.0,
      ar: 1,
      ab: 1,
      ol: 0,
      ot: -80,
      or: 0,
      ob: 0,
      vpW: 640,
      vpH: 360,
    };

    root.appendChild(
      makeHeader(
        "Control Anchors & Offsets Sandbox",
        "Module 11",
        "Test Godot's anchor presets, adjust anchor_top and offset_top, and compare 640×360 vs 1280×720 scaling."
      )
    );

    var presetRow = el("div", { className: "iw-controls-row" });
    var presetBtns = {};
    Object.keys(PRESETS).forEach(function (name) {
      var btn = el("button", {
        type: "button",
        className: "iw-btn",
        "aria-pressed": name === state.preset ? "true" : "false",
        text: name,
      });
      btn.addEventListener("click", function () {
        var p = PRESETS[name];
        state.preset = name;
        state.al = p.al;
        state.at = p.at;
        state.ar = p.ar;
        state.ab = p.ab;
        state.ol = p.ol;
        state.ot = p.ot;
        state.or = p.or;
        state.ob = p.ob;
        anchorTopCtrl.setValue(state.at);
        offsetTopCtrl.setValue(state.ot);
        render();
      });
      presetBtns[name] = btn;
      presetRow.appendChild(btn);
    });

    var vpBtn640 = el("button", {
      type: "button",
      className: "iw-btn",
      "aria-pressed": "true",
      text: "640×360",
    });
    var vpBtn1280 = el("button", {
      type: "button",
      className: "iw-btn",
      "aria-pressed": "false",
      text: "1280×720",
    });
    vpBtn640.addEventListener("click", function () {
      state.vpW = 640;
      state.vpH = 360;
      render();
    });
    vpBtn1280.addEventListener("click", function () {
      state.vpW = 1280;
      state.vpH = 720;
      render();
    });

    presetRow.appendChild(
      el("span", { className: "iw-label", text: "Viewport:", style: "margin-left: auto; font-size: 0.8rem;" })
    );
    presetRow.appendChild(vpBtn640);
    presetRow.appendChild(vpBtn1280);
    root.appendChild(presetRow);

    var anchorTopCtrl = makeRangeField({
      idPrefix: "ca-at",
      label: "anchor_top",
      min: 0,
      max: 1,
      step: 0.05,
      value: state.at,
      format: function (v) {
        return v.toFixed(2);
      },
      onInput: function (v) {
        state.at = v;
        state.preset = "";
        render();
      },
    });

    var offsetTopCtrl = makeRangeField({
      idPrefix: "ca-ot",
      label: "offset_top",
      min: -80,
      max: 80,
      step: 1,
      value: state.ot,
      format: function (v) {
        return v + " px";
      },
      onInput: function (v) {
        state.ot = v;
        state.preset = "";
        render();
      },
    });

    root.appendChild(
      el("div", { className: "iw-grid-2", style: "margin-bottom: 0.875rem;" }, [
        anchorTopCtrl.field,
        offsetTopCtrl.field,
      ])
    );

    // Live Preview + Inspector Grid
    var previewBox = el("div", { className: "iw-anchor-box" }, [
      el("span", { className: "iw-anchor-box-title", text: "PanelContainer" }),
      el("span", { className: "iw-anchor-box-dims" }),
    ]);
    var dimsLabel = previewBox.querySelector(".iw-anchor-box-dims");

    var guideLabel = el("span", { className: "iw-anchor-guide-label" });
    var anchorGuide = el("div", { className: "iw-anchor-guide" }, [guideLabel]);

    var viewportFrame = el("div", { className: "iw-viewport-frame" }, [
      anchorGuide,
      previewBox,
    ]);

    var inspectorPanel = el("div", { className: "iw-panel" }, [
      el("div", {
        className: "iw-label",
        text: "Inspector → Layout → Transform",
        style: "margin-bottom: 0.5rem; font-size: 0.8rem;",
      }),
    ]);
    var inspectorGrid = el("div", { className: "iw-inspector-table" });
    var propKeys = [
      "anchor_left",
      "anchor_top",
      "anchor_right",
      "anchor_bottom",
      "offset_left",
      "offset_top",
      "offset_right",
      "offset_bottom",
      "position",
      "size",
    ];
    var propVals = {};
    propKeys.forEach(function (k) {
      var valEl = el("span", { className: "iw-inspector-val", text: "0" });
      propVals[k] = valEl;
      inspectorGrid.appendChild(
        el("div", { className: "iw-inspector-row" }, [
          el("span", { className: "iw-inspector-key", text: k }),
          valEl,
        ])
      );
    });
    inspectorPanel.appendChild(inspectorGrid);

    root.appendChild(
      el("div", { className: "iw-grid-2" }, [viewportFrame, inspectorPanel])
    );

    var banner = el("output", {
      className: "iw-banner",
      "aria-live": "polite",
    });
    root.appendChild(banner);

    function render() {
      Object.keys(presetBtns).forEach(function (name) {
        presetBtns[name].setAttribute(
          "aria-pressed",
          state.preset === name ? "true" : "false"
        );
      });
      vpBtn640.setAttribute("aria-pressed", state.vpW === 640 ? "true" : "false");
      vpBtn1280.setAttribute("aria-pressed", state.vpW === 1280 ? "true" : "false");

      var leftPx = state.al * state.vpW + state.ol;
      var topPx = state.at * state.vpH + state.ot;
      var rightPx = state.ar * state.vpW + state.or;
      var bottomPx = state.ab * state.vpH + state.ob;

      var widthPx = Math.max(0, Math.round(rightPx - leftPx));
      var heightPx = Math.max(0, Math.round(bottomPx - topPx));

      var leftPct = (leftPx / state.vpW) * 100;
      var topPct = (topPx / state.vpH) * 100;
      var widthPct = (widthPx / state.vpW) * 100;
      var heightPct = (heightPx / state.vpH) * 100;

      anchorGuide.style.top = (state.at * 100).toFixed(2) + "%";
      guideLabel.textContent = "anchor_top = " + state.at.toFixed(2);

      previewBox.style.left = Math.max(0, leftPct).toFixed(2) + "%";
      previewBox.style.top = Math.max(0, Math.min(100, topPct)).toFixed(2) + "%";
      previewBox.style.width = Math.max(0, Math.min(100, widthPct)).toFixed(2) + "%";
      previewBox.style.height = Math.max(0, Math.min(100, heightPct)).toFixed(2) + "%";
      dimsLabel.textContent = widthPx + " × " + heightPx + " px";

      propVals.anchor_left.textContent = state.al.toFixed(2);
      propVals.anchor_top.textContent = state.at.toFixed(2);
      propVals.anchor_right.textContent = state.ar.toFixed(2);
      propVals.anchor_bottom.textContent = state.ab.toFixed(2);
      propVals.offset_left.textContent = String(state.ol);
      propVals.offset_top.textContent = String(state.ot);
      propVals.offset_right.textContent = String(state.or);
      propVals.offset_bottom.textContent = String(state.ob);
      propVals.position.textContent = "(" + Math.round(leftPx) + ", " + Math.round(topPx) + ")";
      propVals.size.textContent = widthPx + " × " + heightPx;

      if (
        state.al === 0 &&
        state.ar === 1 &&
        state.ab === 1 &&
        Math.abs(state.at - 0.75) < 0.001 &&
        state.ot === 0
      ) {
        banner.textContent =
          "DialogueBox Match! anchor_top = 0.75 with offset_top = 0 pins the panel to the bottom 25% (" +
          heightPx +
          "px tall at " +
          state.vpW +
          "×" +
          state.vpH +
          ").";
      } else if (state.ot !== 0) {
        banner.textContent =
          "Viewport " +
          state.vpW +
          "×" +
          state.vpH +
          ": anchor_top (" +
          state.at.toFixed(2) +
          ") scales with screen height (" +
          Math.round(state.at * state.vpH) +
          "px), while offset_top (" +
          state.ot +
          "px) stays fixed in pixels.";
      } else {
        banner.textContent =
          "Viewport " +
          state.vpW +
          "×" +
          state.vpH +
          ": PanelContainer spans " +
          widthPx +
          "×" +
          heightPx +
          " px (" +
          Math.round((heightPx / state.vpH) * 100) +
          "% height) with zeroed offsets.";
      }
    }

    render();
  }

  // ─── 3. Godot 4.6 5-Stage InputEvent Stepper (M11) ───────────────────────

  function mountInputPipeline(root) {
    var EVENTS = [
      { id: "ui_accept", label: "Enter (ui_accept)", isKey: true },
      { id: "interact", label: "Z (interact)", isKey: true },
      { id: "ui_cancel", label: "Esc (ui_cancel)", isKey: true },
      { id: "mouse_click", label: "Mouse Click", isKey: false },
    ];

    var STAGES = [
      { name: "1. _input(event)", desc: "Global capture before UI" },
      { name: "2. Control._gui_input(event)", desc: "Focused or hovered Controls" },
      { name: "3. _shortcut_input(event)", desc: "UI Shortcut resources" },
      { name: "4. _unhandled_key_input(event)", desc: "Unclaimed InputEventKey" },
      { name: "5. _unhandled_input(event)", desc: "Reverse-tree: DialogueBox → NPC → PauseMenu" },
    ];

    var state = {
      eventId: "ui_accept",
      dialogueOpen: true,
      choiceVisible: false,
      transitionStop: false,
      stepIndex: 0, // 0 = not started, 1..5 = stages inspected
    };

    root.appendChild(
      makeHeader(
        "Godot 4.6 5-Stage InputEvent Stepper",
        "Module 11",
        "Pick an input event and scene state, then Step or Run through Godot's 5-stage propagation pipeline."
      )
    );

    var eventRow = el("div", { className: "iw-controls-row" });
    var eventBtns = {};
    EVENTS.forEach(function (ev) {
      var btn = el("button", {
        type: "button",
        className: "iw-btn",
        "aria-pressed": ev.id === state.eventId ? "true" : "false",
        text: ev.label,
      });
      btn.addEventListener("click", function () {
        state.eventId = ev.id;
        state.stepIndex = 0;
        render();
      });
      eventBtns[ev.id] = btn;
      eventRow.appendChild(btn);
    });
    root.appendChild(eventRow);

    var togglesPanel = el("div", { className: "iw-panel", style: "margin-bottom: 0.875rem;" });
    var togglesRow = el("div", { className: "iw-controls-row", style: "margin-bottom: 0;" });

    var cbDialogue = makeCheckboxField({
      idPrefix: "ip-dlg",
      label: "DialogueBox open",
      checked: state.dialogueOpen,
      onChange: function (v) {
        state.dialogueOpen = v;
        state.stepIndex = 0;
        render();
      },
    });
    var cbChoice = makeCheckboxField({
      idPrefix: "ip-choice",
      label: "Choice visible",
      checked: state.choiceVisible,
      onChange: function (v) {
        state.choiceVisible = v;
        state.stepIndex = 0;
        render();
      },
    });
    var cbTrans = makeCheckboxField({
      idPrefix: "ip-trans",
      label: "TransitionLayer mouse_filter:",
      checked: state.transitionStop,
      onChange: function (v) {
        state.transitionStop = v;
        state.stepIndex = 0;
        render();
      },
    });
    var transOut = el("output", {
      className: "iw-pill iw-pill-emerald",
      for: cbTrans.input.id,
      text: "IGNORE",
    });

    togglesRow.appendChild(cbDialogue.label);
    togglesRow.appendChild(cbChoice.label);
    togglesRow.appendChild(cbTrans.label);
    togglesRow.appendChild(transOut);
    togglesPanel.appendChild(togglesRow);
    root.appendChild(togglesPanel);

    var playbackRow = el("div", { className: "iw-controls-row" });
    var btnStep = el("button", { type: "button", className: "iw-btn iw-btn-primary", text: "Step" });
    var btnRun = el("button", { type: "button", className: "iw-btn", text: "Run" });
    var btnReset = el("button", { type: "button", className: "iw-btn", text: "Reset" });

    playbackRow.appendChild(btnStep);
    playbackRow.appendChild(btnRun);
    playbackRow.appendChild(btnReset);
    root.appendChild(playbackRow);

    var pipelineList = el("div", { className: "iw-pipeline-list" });
    var stageCards = STAGES.map(function (st) {
      var pill = el("span", { className: "iw-pill iw-pill-slate", text: "Pending" });
      var card = el("div", { className: "iw-stage-card" }, [
        el("div", {}, [
          el("span", { className: "iw-stage-name", text: st.name }),
          el("span", { className: "iw-stage-desc", text: st.desc }),
        ]),
        pill,
      ]);
      pipelineList.appendChild(card);
      return { card: card, pill: pill };
    });
    root.appendChild(pipelineList);

    var banner = el("output", {
      className: "iw-banner",
      "aria-live": "polite",
    });
    root.appendChild(banner);

    function evaluatePipeline() {
      var activeChoices = state.dialogueOpen && state.choiceVisible;
      // Return { consumerStage (1..5 or 0 if unhandled), isBlockedBug, reason }
      if (state.eventId === "mouse_click") {
        if (state.transitionStop) {
          return {
            consumerStage: 2,
            isBlockedBug: true,
            reason:
              "BLOCKED in _gui_input(): TransitionLayer/ColorRect (CanvasLayer 100) has mouse_filter = STOP, so it swallows every mouse click even while transparent!",
          };
        }
        if (activeChoices) {
          return {
            consumerStage: 2,
            isBlockedBug: false,
            reason:
              "Consumed in _gui_input() by focused/hovered ChoiceContainer Button → emits pressed → _on_choice_pressed().",
          };
        }
        if (state.dialogueOpen) {
          return {
            consumerStage: 2,
            isBlockedBug: false,
            reason:
              "Consumed in _gui_input() by DialogueBox/PanelContainer (default mouse_filter = STOP) over the textbox.",
          };
        }
        return {
          consumerStage: 0,
          isBlockedBug: false,
          reason:
            "Passed all active stages (note: _unhandled_key_input is skipped for mouse events) and reached world / CollisionObject2D._input_event().",
        };
      }

      if (state.eventId === "ui_accept") {
        if (activeChoices) {
          return {
            consumerStage: 2,
            isBlockedBug: false,
            reason:
              "Consumed in _gui_input() by the focused ChoiceContainer Button (built-in Button handles ui_accept directly, stopping before DialogueBox._unhandled_input()).",
          };
        }
        if (state.dialogueOpen) {
          return {
            consumerStage: 5,
            isBlockedBug: false,
            reason:
              "Consumed in _unhandled_input() by DialogueBox (sits below YSortGroup in Willowbrook) → set_input_as_handled() skips typing or advances line; NPC never sees it.",
          };
        }
        return {
          consumerStage: 0,
          isBlockedBug: false,
          reason:
            "Passed all 5 stages: DialogueBox is hidden, and NPC._unhandled_input() only listens for custom action 'interact' (Z).",
        };
      }

      if (state.eventId === "interact") {
        if (activeChoices) {
          return {
            consumerStage: 5,
            isBlockedBug: false,
            reason:
              "Passed _gui_input() (built-in Button ignores custom 'interact' Z!), then DialogueBox._unhandled_input() forwards Z to gui_get_focus_owner() Button and calls set_input_as_handled().",
          };
        }
        if (state.dialogueOpen) {
          return {
            consumerStage: 5,
            isBlockedBug: false,
            reason:
              "Consumed in _unhandled_input() by DialogueBox (below YSortGroup in reverse tree order) → set_input_as_handled() stops Z from re-triggering NPC underneath.",
          };
        }
        return {
          consumerStage: 5,
          isBlockedBug: false,
          reason:
            "DialogueBox is closed and returns early; NPC._unhandled_input() consumes Z ('interact') via set_input_as_handled() and emits interacted(self).",
        };
      }

      // Esc (ui_cancel)
      return {
        consumerStage: 5,
        isBlockedBug: false,
        reason:
          "Consumed in _unhandled_input() by PauseMenu (autoload CanvasLayer 50): opens/closes pause overlay, toggles get_tree().paused, and calls set_input_as_handled().",
      };
    }

    btnStep.addEventListener("click", function () {
      var res = evaluatePipeline();
      var maxReachable = res.consumerStage > 0 ? res.consumerStage : 5;
      if (state.stepIndex < maxReachable) {
        state.stepIndex += 1;
        // Auto-skip stage 4 visually if mouse click steps onto 4
        if (state.eventId === "mouse_click" && state.stepIndex === 4) {
          state.stepIndex = 5;
        }
      }
      render();
    });

    btnRun.addEventListener("click", function () {
      var res = evaluatePipeline();
      state.stepIndex = res.consumerStage > 0 ? res.consumerStage : 5;
      render();
    });

    btnReset.addEventListener("click", function () {
      state.stepIndex = 0;
      render();
    });

    function render() {
      Object.keys(eventBtns).forEach(function (id) {
        eventBtns[id].setAttribute("aria-pressed", state.eventId === id ? "true" : "false");
      });

      transOut.textContent = state.transitionStop ? "STOP" : "IGNORE";
      transOut.className =
        "iw-pill " + (state.transitionStop ? "iw-pill-rose" : "iw-pill-emerald");

      var res = evaluatePipeline();
      var maxReachable = res.consumerStage > 0 ? res.consumerStage : 5;
      var isDone = state.stepIndex >= maxReachable && state.stepIndex > 0;
      btnStep.disabled = isDone;

      stageCards.forEach(function (sc, idx) {
        var stageNum = idx + 1;
        sc.card.className = "iw-stage-card";
        if (state.stepIndex === 0) {
          sc.pill.className = "iw-pill iw-pill-slate";
          sc.pill.textContent = "Pending";
          return;
        }

        if (stageNum === 4 && state.eventId === "mouse_click" && state.stepIndex >= 4) {
          sc.card.classList.add("is-skipped");
          sc.pill.className = "iw-pill iw-pill-slate";
          sc.pill.textContent = "Skipped (not key)";
          return;
        }

        if (stageNum < state.stepIndex) {
          sc.pill.className = "iw-pill iw-pill-slate";
          sc.pill.textContent = "Passed";
        } else if (stageNum === state.stepIndex) {
          if (res.consumerStage === stageNum) {
            sc.card.classList.add(res.isBlockedBug ? "is-blocked" : "is-consumed");
            sc.pill.className =
              "iw-pill " + (res.isBlockedBug ? "iw-pill-rose" : "iw-pill-emerald");
            sc.pill.textContent = res.isBlockedBug ? "Blocked (STOP)" : "Consumed!";
          } else {
            sc.card.classList.add("is-active");
            sc.pill.className = "iw-pill iw-pill-sky";
            sc.pill.textContent = stageNum === 5 ? "Unhandled" : "Passed";
          }
        } else {
          sc.card.classList.add("is-skipped");
          sc.pill.className = "iw-pill iw-pill-slate";
          sc.pill.textContent = isDone ? "Stopped (not reached)" : "Pending";
        }
      });

      if (state.stepIndex === 0) {
        var choiceNote =
          !state.dialogueOpen && state.choiceVisible
            ? " (Note: Choice visible only activates while DialogueBox is open.)"
            : "";
        banner.textContent =
          "Ready to trace " +
          EVENTS.find(function (e) {
            return e.id === state.eventId;
          }).label +
          ". Click Step or Run." +
          choiceNote;
      } else if (res.consumerStage > 0 && state.stepIndex === res.consumerStage) {
        banner.textContent = res.reason;
      } else if (state.stepIndex === 5 && res.consumerStage === 0) {
        banner.textContent = res.reason;
      } else {
        banner.textContent =
          "Stage " +
          state.stepIndex +
          " (" +
          STAGES[state.stepIndex - 1].name +
          ") did not consume the event — click Step to continue.";
      }
    }

    render();
  }

  // ─── 4. Battle Turn-Order & Damage/XP Sandbox (M15/M18) ──────────────────

  function mountBattleCalculator(root) {
    var DEFAULTS = [
      { id: "aiden", name: "Aiden", role: "Party", atk: 12, def: 8, spd: 10, defending: false },
      { id: "lira", name: "Lira", role: "Party", atk: 6, def: 5, spd: 9, defending: false },
      { id: "slime", name: "Crystal Slime", role: "Enemy", atk: 8, def: 5, spd: 4, defending: false },
      { id: "guardian", name: "Crystal Guardian", role: "Boss", atk: 15, def: 8, spd: 6, defending: false },
    ];

    var state = {
      battlers: DEFAULTS.map(function (b) {
        return Object.assign({}, b);
      }),
      attackerId: "aiden",
      targetId: "slime",
      level: 1,
      lastRoll: null,
    };

    root.appendChild(
      makeHeader(
        "Battle Turn-Order, Damage & XP Sandbox",
        "Modules 15 & 18",
        "Tune battler stats to inspect BattleManager.build_turn_queue(), BattlerData.calculate_damage(), and CharacterData.xp_for_level()."
      )
    );

    var resetBtn = el("button", {
      type: "button",
      className: "iw-btn",
      text: "Reset Crystal Saga Defaults",
    });
    root.appendChild(el("div", { className: "iw-controls-row" }, [resetBtn]));

    var battlerGrid = el("div", { className: "iw-grid-4" });
    var controlsMap = {};

    state.battlers.forEach(function (b) {
      var rolePill = el("span", {
        className:
          "iw-pill " +
          (b.role === "Party"
            ? "iw-pill-sky"
            : b.role === "Boss"
              ? "iw-pill-rose"
              : "iw-pill-amber"),
        text: b.role,
      });

      var atkCtrl = makeRangeField({
        idPrefix: "bc-atk-" + b.id,
        label: "ATK",
        min: 1,
        max: 40,
        step: 1,
        value: b.atk,
        onInput: function (v) {
          b.atk = v;
          state.lastRoll = null;
          render();
        },
      });
      var defCtrl = makeRangeField({
        idPrefix: "bc-def-" + b.id,
        label: "DEF",
        min: 0,
        max: 30,
        step: 1,
        value: b.def,
        onInput: function (v) {
          b.def = v;
          state.lastRoll = null;
          render();
        },
      });
      var spdCtrl = makeRangeField({
        idPrefix: "bc-spd-" + b.id,
        label: "SPD",
        min: 1,
        max: 30,
        step: 1,
        value: b.spd,
        onInput: function (v) {
          b.spd = v;
          render();
        },
      });
      var defCheck = makeCheckboxField({
        idPrefix: "bc-dfn-" + b.id,
        label: "Defending (DEF × 2)",
        checked: b.defending,
        onChange: function (v) {
          b.defending = v;
          state.lastRoll = null;
          render();
        },
      });

      var card = el("div", { className: "iw-battler-card" }, [
        el("div", { className: "iw-battler-head" }, [
          el("span", { className: "iw-battler-name", text: b.name }),
          rolePill,
        ]),
        atkCtrl.field,
        defCtrl.field,
        spdCtrl.field,
        defCheck.label,
      ]);
      battlerGrid.appendChild(card);
      controlsMap[b.id] = { atk: atkCtrl, def: defCtrl, spd: spdCtrl, defCheck: defCheck };
    });

    root.appendChild(battlerGrid);

    // Turn Queue panel
    var queuePanel = el("div", { className: "iw-panel", style: "margin-top: 0.875rem;" }, [
      el("div", {
        className: "iw-label",
        text: "Turn Queue (sorted descending by SPD)",
        style: "font-size: 0.82rem;",
      }),
    ]);
    var queueList = el("div", { className: "iw-queue-list" });
    queuePanel.appendChild(queueList);
    root.appendChild(queuePanel);

    // Damage + XP Grid
    var bottomGrid = el("div", { className: "iw-grid-2", style: "margin-top: 0.875rem;" });

    // Damage calculator card
    var atkSelectId = nextId("bc-attacker");
    var tgtSelectId = nextId("bc-target");
    var atkSelect = el("select", { className: "iw-select", id: atkSelectId });
    var tgtSelect = el("select", { className: "iw-select", id: tgtSelectId });
    state.battlers.forEach(function (b) {
      atkSelect.appendChild(
        el("option", { value: b.id, text: b.name, selected: b.id === state.attackerId })
      );
      tgtSelect.appendChild(
        el("option", { value: b.id, text: b.name, selected: b.id === state.targetId })
      );
    });
    atkSelect.addEventListener("change", function () {
      state.attackerId = atkSelect.value;
      state.lastRoll = null;
      render();
    });
    tgtSelect.addEventListener("change", function () {
      state.targetId = tgtSelect.value;
      state.lastRoll = null;
      render();
    });

    var rollBtn = el("button", {
      type: "button",
      className: "iw-btn iw-btn-primary",
      text: "Roll Sample Hit (±2)",
    });
    rollBtn.addEventListener("click", function () {
      state.lastRoll = Math.floor(Math.random() * 5) - 2; // randi_range(-2, 2)
      render();
    });

    var dmgFormulaOut = el("output", {
      className: "iw-banner",
      style: "margin-top: 0.5rem;",
      "aria-live": "polite",
    });

    var dmgPanel = el("div", { className: "iw-panel" }, [
      el("div", {
        className: "iw-label",
        text: "BattlerData.calculate_damage(attacker, target)",
        style: "margin-bottom: 0.5rem; font-size: 0.82rem;",
      }),
      el("div", { className: "iw-controls-row" }, [
        el("div", { className: "iw-field", style: "flex: 1 1 110px;" }, [
          el("label", { className: "iw-label", for: atkSelectId, text: "Attacker" }),
          atkSelect,
        ]),
        el("div", { className: "iw-field", style: "flex: 1 1 110px;" }, [
          el("label", { className: "iw-label", for: tgtSelectId, text: "Target" }),
          tgtSelect,
        ]),
      ]),
      rollBtn,
      dmgFormulaOut,
    ]);

    // XP Curve card
    var levelCtrl = makeRangeField({
      idPrefix: "bc-lvl",
      label: "Level (1..10)",
      min: 1,
      max: 10,
      step: 1,
      value: state.level,
      format: function (v) {
        return "Lv " + v;
      },
      onInput: function (v) {
        state.level = v;
        render();
      },
    });

    var xpSvg = svgEl("svg", {
      class: "iw-svg",
      viewBox: "0 0 320 120",
      role: "img",
      "aria-label": "Quadratic XP curve level squared times 10 for levels 1 through 10",
      style: "margin-top: 0.5rem;",
    });
    xpSvg.appendChild(
      svgEl("title", {}, [
        document.createTextNode("XP Required per Level (level² × 10)"),
      ])
    );

    var xpBars = [];
    for (var lv = 1; lv <= 10; lv += 1) {
      var xpVal = lv * lv * 10;
      var barH = Math.round((xpVal / 1000) * 82);
      var bx = 18 + (lv - 1) * 29;
      var by = 96 - barH;
      var rect = svgEl("rect", {
        x: bx,
        y: by,
        width: 20,
        height: barH,
        rx: 2,
        fill: "#334155",
      });
      var lbl = svgEl("text", {
        x: bx + 10,
        y: 110,
        "text-anchor": "middle",
        fill: "#94a3b8",
        "font-size": "9",
        "font-family": "JetBrains Mono, monospace",
        text: String(lv),
      });
      xpSvg.appendChild(rect);
      xpSvg.appendChild(lbl);
      xpBars.push({ lv: lv, rect: rect, lbl: lbl });
    }

    var xpOut = el("output", {
      className: "iw-banner",
      style: "margin-top: 0.5rem;",
      "aria-live": "polite",
    });

    var xpPanel = el("div", { className: "iw-panel" }, [
      el("div", {
        className: "iw-label",
        text: "CharacterData.xp_for_level(level) = level² × 10",
        style: "margin-bottom: 0.5rem; font-size: 0.82rem;",
      }),
      levelCtrl.field,
      xpSvg,
      xpOut,
    ]);

    bottomGrid.appendChild(dmgPanel);
    bottomGrid.appendChild(xpPanel);
    root.appendChild(bottomGrid);

    resetBtn.addEventListener("click", function () {
      state.battlers.forEach(function (b, i) {
        var d = DEFAULTS[i];
        b.atk = d.atk;
        b.def = d.def;
        b.spd = d.spd;
        b.defending = d.defending;
        controlsMap[b.id].atk.setValue(b.atk);
        controlsMap[b.id].def.setValue(b.def);
        controlsMap[b.id].spd.setValue(b.spd);
        controlsMap[b.id].defCheck.setChecked(b.defending);
      });
      state.attackerId = "aiden";
      state.targetId = "slime";
      atkSelect.value = "aiden";
      tgtSelect.value = "slime";
      state.level = 1;
      levelCtrl.setValue(1);
      state.lastRoll = null;
      render();
    });

    function findBattler(id) {
      return state.battlers.find(function (b) {
        return b.id === id;
      });
    }

    function render() {
      // Turn queue
      var sorted = state.battlers.slice().sort(function (a, b) {
        return b.spd - a.spd;
      });
      while (queueList.firstChild) queueList.removeChild(queueList.firstChild);
      sorted.forEach(function (b, idx) {
        var item = el("div", { className: "iw-queue-item" }, [
          el("span", { className: "iw-queue-rank", text: "#" + (idx + 1) }),
          el("span", { text: b.name }),
          el("span", { className: "iw-pill iw-pill-sky", text: "SPD " + b.spd }),
        ]);
        if (b.defending) {
          item.appendChild(
            el("span", { className: "iw-pill iw-pill-emerald", text: "DEF×2" })
          );
        }
        queueList.appendChild(item);
      });

      // Damage formula
      var attacker = findBattler(state.attackerId);
      var target = findBattler(state.targetId);
      var effDef = target.def + (target.defending ? target.def : 0);
      var raw = attacker.atk - effDef;
      var minDmg = Math.max(1, raw - 2);
      var maxDmg = Math.max(1, raw + 2);

      var rollText = "";
      if (state.lastRoll !== null) {
        var rolledDmg = Math.max(1, raw + state.lastRoll);
        var sign = state.lastRoll >= 0 ? "+" + state.lastRoll : String(state.lastRoll);
        rollText = " | Sample roll (" + sign + "): " + rolledDmg + " dmg";
      }

      dmgFormulaOut.textContent =
        "raw = " +
        attacker.atk +
        " - " +
        effDef +
        (target.defending ? " (DEF doubled)" : "") +
        " = " +
        raw +
        " → maxi(1, raw ± 2) = " +
        (minDmg === maxDmg ? minDmg + " dmg (floor)" : minDmg + "–" + maxDmg + " dmg") +
        rollText;

      // XP curve
      var nextXp = state.level * state.level * 10;
      var totalXp = 0;
      for (var i = 1; i <= state.level; i += 1) {
        totalXp += i * i * 10;
      }
      xpBars.forEach(function (item) {
        var active = item.lv === state.level;
        item.rect.setAttribute("fill", active ? "#38bdf8" : "#334155");
        item.lbl.setAttribute("fill", active ? "#7dd3fc" : "#94a3b8");
      });
      xpOut.textContent =
        "Lv " +
        state.level +
        " → " +
        (state.level + 1) +
        ": " +
        nextXp.toLocaleString("en-US") +
        " XP | Cumulative from Lv 1: " +
        totalXp.toLocaleString("en-US") +
        " XP";
    }

    render();
  }

  // ─── 5. Audio dB vs Linear Slider Comparison (M24) ───────────────────────

  function mountAudioDbSlider(root) {
    var state = {
      rawDb: -6.0,
      rawMuted: false,
      linearVal: 0.8,
    };

    root.appendChild(
      makeHeader(
        "Decibels vs. volume_linear Comparison",
        "Module 24",
        "Compare a raw -40..0 dB slider (where the lower 70% sounds nearly silent) against linear_to_db() over volume_linear (0.00..1.00)."
      )
    );

    var grid = el("div", { className: "iw-grid-2" });

    // Left: Raw dB Slider
    var rawDbCtrl = makeRangeField({
      idPrefix: "audio-db",
      label: "Raw dB Slider (-40..0 dB)",
      min: -40,
      max: 0,
      step: 0.5,
      value: state.rawDb,
      format: function (v) {
        return v.toFixed(1) + " dB";
      },
      onInput: function (v) {
        state.rawDb = v;
        state.rawMuted = false;
        rawMuteCheck.setChecked(false);
        render();
      },
    });
    var rawMuteCheck = makeCheckboxField({
      idPrefix: "audio-db-mute",
      label: "Mute bus (-inf dB)",
      checked: state.rawMuted,
      onChange: function (v) {
        state.rawMuted = v;
        render();
      },
    });
    var rawDbStat = makeStatCard("Bus dB", "-6.0 dB");
    var rawAmpStat = makeStatCard("Linear Amplitude %", "50.1%");
    var rawPanel = el("div", { className: "iw-panel" }, [
      rawDbCtrl.field,
      rawMuteCheck.label,
      el("div", { className: "iw-readout-grid" }, [rawDbStat.card, rawAmpStat.card]),
    ]);

    // Right: volume_linear Slider
    var linearCtrl = makeRangeField({
      idPrefix: "audio-lin",
      label: "volume_linear Slider (0.00..1.00)",
      min: 0,
      max: 1,
      step: 0.01,
      value: state.linearVal,
      format: function (v) {
        return v.toFixed(2);
      },
      onInput: function (v) {
        state.linearVal = v;
        render();
      },
    });
    var presetRow = el("div", {
      className: "iw-controls-row",
      style: "margin-top: 0.35rem; margin-bottom: 0;",
    });
    [
      { label: "0.00 (-inf)", val: 0 },
      { label: "0.50 (-6 dB)", val: 0.5 },
      { label: "0.80 (Default)", val: 0.8 },
      { label: "1.00 (0 dB)", val: 1 },
    ].forEach(function (p) {
      var b = el("button", { type: "button", className: "iw-btn", text: p.label });
      b.addEventListener("click", function () {
        state.linearVal = p.val;
        linearCtrl.setValue(p.val);
        render();
      });
      presetRow.appendChild(b);
    });
    var linDbStat = makeStatCard("linear_to_db()", "-1.94 dB");
    var linAmpStat = makeStatCard("Linear Amplitude %", "80.0%");
    var linPanel = el("div", { className: "iw-panel" }, [
      linearCtrl.field,
      presetRow,
      el("div", { className: "iw-readout-grid" }, [linDbStat.card, linAmpStat.card]),
    ]);

    grid.appendChild(rawPanel);
    grid.appendChild(linPanel);
    root.appendChild(grid);

    // Perceptual SVG Curve
    var svg = svgEl("svg", {
      class: "iw-svg",
      viewBox: "0 0 360 150",
      role: "img",
      "aria-label": "Perceptual curve comparing raw dB slider vs volume_linear amplitude",
      style: "margin-top: 0.875rem;",
    });
    svg.appendChild(
      svgEl("title", {}, [
        document.createTextNode("Slider Position vs Linear Amplitude Curve"),
      ])
    );

    // Plot area: x = 44..340 (width 296), y = 18..122 (height 104)
    svg.appendChild(
      svgEl("line", { x1: 44, y1: 18, x2: 44, y2: 122, stroke: "#475569", "stroke-width": 1 })
    );
    svg.appendChild(
      svgEl("line", { x1: 44, y1: 122, x2: 340, y2: 122, stroke: "#475569", "stroke-width": 1 })
    );
    svg.appendChild(
      svgEl("text", {
        x: 38,
        y: 22,
        "text-anchor": "end",
        fill: "#94a3b8",
        "font-size": "9",
        "font-family": "JetBrains Mono, monospace",
        text: "100%",
      })
    );
    svg.appendChild(
      svgEl("text", {
        x: 38,
        y: 72,
        "text-anchor": "end",
        fill: "#94a3b8",
        "font-size": "9",
        "font-family": "JetBrains Mono, monospace",
        text: "50%",
      })
    );
    svg.appendChild(
      svgEl("text", {
        x: 38,
        y: 124,
        "text-anchor": "end",
        fill: "#94a3b8",
        "font-size": "9",
        "font-family": "JetBrains Mono, monospace",
        text: "0%",
      })
    );
    svg.appendChild(
      svgEl("text", {
        x: 192,
        y: 140,
        "text-anchor": "middle",
        fill: "#94a3b8",
        "font-size": "9",
        "font-family": "JetBrains Mono, monospace",
        text: "Slider Position (0% → 100%)",
      })
    );

    // Linear diagonal (volume_linear)
    svg.appendChild(
      svgEl("line", {
        x1: 44,
        y1: 122,
        x2: 340,
        y2: 18,
        stroke: "#38bdf8",
        "stroke-width": 2,
      })
    );

    // Raw dB curve (-40..0 dB)
    var pts = [];
    for (var step = 0; step <= 40; step += 1) {
      var p = step / 40;
      var db = -40 + 40 * p;
      var amp = Math.pow(10, db / 20);
      var px = 44 + p * 296;
      var py = 122 - amp * 104;
      pts.push(px.toFixed(1) + "," + py.toFixed(1));
    }
    svg.appendChild(
      svgEl("polyline", {
        points: pts.join(" "),
        fill: "none",
        stroke: "#fbbf24",
        "stroke-width": 2,
        "stroke-dasharray": "5 3",
      })
    );

    // Legend
    svg.appendChild(
      svgEl("text", {
        x: 54,
        y: 28,
        fill: "#7dd3fc",
        "font-size": "9.5",
        "font-family": "JetBrains Mono, monospace",
        text: "— volume_linear (even perceptual feel)",
      })
    );
    svg.appendChild(
      svgEl("text", {
        x: 54,
        y: 41,
        fill: "#fcd34d",
        "font-size": "9.5",
        "font-family": "JetBrains Mono, monospace",
        text: "-- Raw dB (-40..0 dB drops off fast)",
      })
    );

    var rawMarker = svgEl("circle", {
      cx: 44,
      cy: 122,
      r: 5,
      fill: "#fbbf24",
      stroke: "#020617",
      "stroke-width": 1.5,
    });
    var linMarker = svgEl("circle", {
      cx: 44,
      cy: 122,
      r: 5,
      fill: "#38bdf8",
      stroke: "#020617",
      "stroke-width": 1.5,
    });
    svg.appendChild(rawMarker);
    svg.appendChild(linMarker);
    root.appendChild(svg);

    var banner = el("output", {
      className: "iw-banner",
      "aria-live": "polite",
    });
    root.appendChild(banner);

    function render() {
      // Raw dB side
      var rawAmp = state.rawMuted ? 0 : Math.pow(10, state.rawDb / 20);
      var rawPos = state.rawMuted ? 0 : (state.rawDb + 40) / 40;
      rawDbCtrl.output.textContent = state.rawMuted
        ? "-inf dB"
        : state.rawDb.toFixed(1) + " dB";
      rawDbStat.valueEl.textContent = state.rawMuted
        ? "-inf dB (MUTED)"
        : state.rawDb.toFixed(1) + " dB";
      rawDbStat.valueEl.style.color = state.rawMuted ? "#fda4af" : "#fcd34d";
      rawAmpStat.valueEl.textContent = (rawAmp * 100).toFixed(1) + "%";

      rawMarker.setAttribute("cx", (44 + rawPos * 296).toFixed(1));
      rawMarker.setAttribute("cy", (122 - rawAmp * 104).toFixed(1));

      // Linear side
      var linIsMuted = state.linearVal <= 0;
      var linDb = linIsMuted ? -Infinity : 20 * Math.log10(state.linearVal);
      linDbStat.valueEl.textContent = linIsMuted
        ? "-inf dB (MUTED)"
        : linDb.toFixed(2) + " dB";
      linDbStat.valueEl.style.color = linIsMuted ? "#fda4af" : "#7dd3fc";
      linAmpStat.valueEl.textContent = (state.linearVal * 100).toFixed(0) + "%";

      linMarker.setAttribute("cx", (44 + state.linearVal * 296).toFixed(1));
      linMarker.setAttribute("cy", (122 - state.linearVal * 104).toFixed(1));

      if (linIsMuted || state.rawMuted) {
        banner.textContent =
          "Mute state reached: linear_to_db(0.0) returns -inf dB in Godot (complete silence), avoiding -40 dB's lingering 1.0% amplitude.";
      } else {
        banner.textContent =
          "At " +
          state.linearVal.toFixed(2) +
          " volume_linear, linear_to_db(" +
          state.linearVal.toFixed(2) +
          ") = " +
          linDb.toFixed(2) +
          " dB (" +
          (state.linearVal * 100).toFixed(0) +
          "% amplitude), whereas Raw " +
          state.rawDb.toFixed(1) +
          " dB sits at " +
          (rawAmp * 100).toFixed(1) +
          "% amplitude.";
      }
    }

    render();
  }

  // ─── 6. SceneTree Pause Simulator (M25) ──────────────────────────────────

  function mountPauseTreeSim(root) {
    var MODES = ["INHERIT", "PAUSABLE", "WHEN_PAUSED", "ALWAYS"];

    var INITIAL_NODES = [
      { id: "Willowbrook", parent: null, role: "Scene Root (Area)", mode: "INHERIT" },
      { id: "Player", parent: "Willowbrook", role: "Child of Willowbrook", mode: "INHERIT" },
      { id: "DialogueBox", parent: "Willowbrook", role: "Child of Willowbrook", mode: "INHERIT" },
      { id: "PauseMenu", parent: null, role: "Autoload (CanvasLayer 50)", mode: "ALWAYS" },
      { id: "MusicManager", parent: null, role: "Autoload (BGM & SFX)", mode: "ALWAYS" },
      { id: "SceneManager", parent: null, role: "Autoload (Transitions)", mode: "ALWAYS" },
    ];

    var state = {
      paused: true,
      lastChanged: "",
      nodes: INITIAL_NODES.map(function (n) {
        return Object.assign({}, n);
      }),
    };

    root.appendChild(
      makeHeader(
        "SceneTree Pause & process_mode Simulator",
        "Module 25",
        "Toggle get_tree().paused and click any node to cycle INHERIT → PAUSABLE → WHEN_PAUSED → ALWAYS."
      )
    );

    var topRow = el("div", { className: "iw-controls-row" });
    var pauseCheck = makeCheckboxField({
      idPrefix: "pt-paused",
      label: "get_tree().paused",
      checked: state.paused,
      onChange: function (v) {
        state.paused = v;
        state.lastChanged = "get_tree().paused = " + String(v);
        render();
      },
    });
    var pauseOut = el("output", {
      className: "iw-pill iw-pill-amber",
      for: pauseCheck.input.id,
      text: "true (Paused)",
    });
    var resetBtn = el("button", {
      type: "button",
      className: "iw-btn",
      text: "Reset Crystal Saga Defaults",
      style: "margin-left: auto;",
    });

    topRow.appendChild(pauseCheck.label);
    topRow.appendChild(pauseOut);
    topRow.appendChild(resetBtn);
    root.appendChild(topRow);

    var treePanel = el("div", { className: "iw-panel" });
    var treeRoot = el("div", { className: "iw-tree-root" });
    treeRoot.appendChild(
      el("div", {
        className: "iw-label",
        text: "SceneTree (root fallback: PAUSABLE)",
        style: "font-family: JetBrains Mono, monospace; font-size: 0.8rem; color: #94a3b8;",
      })
    );

    var willowBranch = el("div", { className: "iw-tree-branch" });
    var nodeViews = {};

    function createNodeButton(node) {
      var modePill = el("span", { className: "iw-pill iw-pill-sky", text: node.mode });
      var statusPill = el("span", { className: "iw-pill iw-pill-emerald", text: "RUNNING" });
      var metaEl = el("span", { className: "iw-node-meta", text: node.role });

      var btn = el("button", { type: "button", className: "iw-node-btn" }, [
        el("div", { className: "iw-node-info" }, [
          el("span", { className: "iw-node-name", text: node.id }),
          metaEl,
        ]),
        el("div", { className: "iw-node-badges" }, [modePill, statusPill]),
      ]);

      btn.addEventListener("click", function () {
        var nextIdx = (MODES.indexOf(node.mode) + 1) % MODES.length;
        node.mode = MODES[nextIdx];
        state.lastChanged = node.id + " process_mode → " + node.mode;
        render();
      });

      nodeViews[node.id] = { btn: btn, modePill: modePill, statusPill: statusPill, metaEl: metaEl };
      return btn;
    }

    // Build tree DOM
    var willowNode = state.nodes[0];
    treeRoot.appendChild(createNodeButton(willowNode));
    willowBranch.appendChild(createNodeButton(state.nodes[1]));
    willowBranch.appendChild(createNodeButton(state.nodes[2]));
    treeRoot.appendChild(willowBranch);
    treeRoot.appendChild(createNodeButton(state.nodes[3]));
    treeRoot.appendChild(createNodeButton(state.nodes[4]));
    treeRoot.appendChild(createNodeButton(state.nodes[5]));

    treePanel.appendChild(treeRoot);
    root.appendChild(treePanel);

    var banner = el("output", {
      className: "iw-banner",
      "aria-live": "polite",
    });
    root.appendChild(banner);

    resetBtn.addEventListener("click", function () {
      state.paused = true;
      pauseCheck.setChecked(true);
      state.nodes.forEach(function (n, idx) {
        n.mode = INITIAL_NODES[idx].mode;
      });
      state.lastChanged = "Reset to Crystal Saga defaults (Willowbrook INHERIT, Autoloads ALWAYS).";
      render();
    });

    function resolveMode(node) {
      if (node.mode !== "INHERIT") {
        return { effective: node.mode, source: "own setting" };
      }
      if (node.parent) {
        var parentNode = state.nodes.find(function (n) {
          return n.id === node.parent;
        });
        if (parentNode && parentNode.mode !== "INHERIT") {
          return { effective: parentNode.mode, source: "inherited from " + parentNode.id };
        }
      }
      return { effective: "PAUSABLE", source: "inherited from SceneTree" };
    }

    function isRunning(effectiveMode, treePaused) {
      if (effectiveMode === "ALWAYS") return true;
      if (effectiveMode === "WHEN_PAUSED") return treePaused;
      return !treePaused; // PAUSABLE
    }

    function render() {
      pauseOut.textContent = state.paused ? "true (Paused)" : "false (Playing)";
      pauseOut.className = "iw-pill " + (state.paused ? "iw-pill-amber" : "iw-pill-emerald");

      var runningCount = 0;
      state.nodes.forEach(function (node) {
        var res = resolveMode(node);
        var running = isRunning(res.effective, state.paused);
        if (running) runningCount += 1;

        var view = nodeViews[node.id];
        view.modePill.textContent = node.mode;
        view.modePill.className =
          "iw-pill " +
          (node.mode === "ALWAYS"
            ? "iw-pill-sky"
            : node.mode === "WHEN_PAUSED"
              ? "iw-pill-amber"
              : node.mode === "PAUSABLE"
                ? "iw-pill-slate"
                : "iw-pill-slate");

        view.statusPill.textContent = running ? "RUNNING" : "PAUSED";
        view.statusPill.className =
          "iw-pill " + (running ? "iw-pill-emerald" : "iw-pill-rose");

        view.metaEl.textContent =
          node.role + " · Effective: " + res.effective + " (" + res.source + ")";
      });

      var summary = state.lastChanged ? state.lastChanged + " — " : "";
      banner.textContent =
        summary +
        runningCount +
        " of " +
        state.nodes.length +
        " nodes running while get_tree().paused = " +
        String(state.paused) +
        ".";
    }

    render();
  }

  // ─── Mount Registry ───────────────────────────────────────────────────────

  var WIDGETS = {
    "ysort-playground": mountYSortPlayground,
    "control-anchors": mountControlAnchors,
    "input-pipeline": mountInputPipeline,
    "battle-calculator": mountBattleCalculator,
    "audio-db-slider": mountAudioDbSlider,
    "pause-tree-sim": mountPauseTreeSim,
  };

  function initWidgets() {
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
    document.addEventListener("DOMContentLoaded", initWidgets);
  } else {
    initWidgets();
  }
})();
