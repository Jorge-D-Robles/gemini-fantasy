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
    return "iw3-" + prefix + "-" + widgetCounter;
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

  function makeCodePanel(titleText, rightMetaText) {
    var headerRight = el("span", { text: rightMetaText || "" });
    var header = el("div", { className: "iw-code-header" }, [
      el("span", { text: titleText }),
      headerRight,
    ]);
    var body = el("div");
    var panel = el(
      "div",
      {
        className: "iw-code-panel",
        role: "region",
        "aria-label": titleText + " live trace",
      },
      [header, body]
    );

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
          body.appendChild(el("code", { className: cls, text: item.text }));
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
        var color = "#a7f3d0";
        if (entry.tone === "warn") color = "#fda4af";
        else if (entry.tone === "sky") color = "#7dd3fc";
        else if (entry.tone === "amber") color = "#fde68a";
        box.appendChild(
          el("div", {
            text: entry.text,
            style: "color: " + color + ";",
          })
        );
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

  function makeProgressBar(labelText, colorHex) {
    var fill = el("div", {
      style:
        "height: 100%; width: 100%; border-radius: 9999px; background-color: " +
        colorHex +
        "; transition: width 0.2s ease;",
    });
    var track = el(
      "div",
      {
        style:
          "width: 100%; height: 10px; background-color: #020617; border: 1px solid #334155; border-radius: 9999px; overflow: hidden;",
      },
      fill
    );
    var valueLabel = el("span", {
      className: "iw-output",
      style: "font-size: 0.76rem;",
      text: "",
    });
    var wrap = el("div", { style: "display: flex; flex-direction: column; gap: 0.25rem;" }, [
      el("div", { className: "iw-field-head" }, [
        el("span", { className: "iw-stat-label", text: labelText }),
        valueLabel,
      ]),
      track,
    ]);
    return {
      el: wrap,
      update: function (cur, max) {
        var pct = max > 0 ? Math.max(0, Math.min(100, (cur / max) * 100)) : 0;
        fill.style.width = pct.toFixed(1) + "%";
        valueLabel.textContent = cur + " / " + max;
      },
    };
  }

  // ─── 1. Magic & Status Effects Lab (Module 28) ────────────────────────────

  function mountMagicStatusLab(root) {
    root.textContent = "";

    var SPELLS = [
      {
        id: "fireball",
        label: "Fireball 8 MP",
        name: "Fireball",
        mpCost: 8,
        power: 24,
        element: "FIRE",
        targetScope: "SINGLE_ENEMY",
        status: null,
      },
      {
        id: "ice_shard",
        label: "Ice Shard 8 MP",
        name: "Ice Shard",
        mpCost: 8,
        power: 18,
        element: "ICE",
        targetScope: "SINGLE_ENEMY",
        status: { id: "stun", displayName: "Stun", kind: "STUN", magnitude: 0, duration: 1 },
      },
      {
        id: "venom_strike",
        label: "Venom Strike 6 MP",
        name: "Venom Strike",
        mpCost: 6,
        power: 12,
        element: "NONE",
        targetScope: "SINGLE_ENEMY",
        status: { id: "poison", displayName: "Poison", kind: "POISON", magnitude: 8, duration: 3 },
      },
      {
        id: "crystal_guard",
        label: "Crystal Guard 6 MP",
        name: "Crystal Guard",
        mpCost: 6,
        power: 0,
        element: "NONE",
        targetScope: "SELF",
        status: { id: "crystal_guard", displayName: "Crystal Guard", kind: "DEF_BUFF", magnitude: 6, duration: 3 },
      },
      {
        id: "heal",
        label: "Heal 10 MP",
        name: "Heal",
        mpCost: 10,
        power: 35,
        element: "HEAL",
        targetScope: "SELF",
        status: { id: "regen", displayName: "Regen", kind: "REGEN", magnitude: 6, duration: 2 },
      },
    ];

    var AFFINITIES = [
      { id: "weak", label: "Weak 2.0x", mult: 2.0, pillClass: "iw-pill iw-pill-emerald" },
      { id: "neutral", label: "Neutral 1.0x", mult: 1.0, pillClass: "iw-pill iw-pill-sky" },
      { id: "resist", label: "Resist 0.5x", mult: 0.5, pillClass: "iw-pill iw-pill-rose" },
    ];

    function initialState() {
      return {
        selectedSpellId: "fireball",
        affinityId: "weak",
        turn: 1,
        phase: "idle",
        lastMultiplier: 2.0,
        lastDamage: 0,
        lastStatusNote: "none",
        lastAffordabilityBlocked: false,
        aiden: {
          name: "Aiden",
          hp: 100,
          maxHp: 100,
          mp: 30,
          maxMp: 30,
          atk: 12,
          def: 8,
          statuses: [],
        },
        slime: {
          name: "Crystal Slime",
          hp: 100,
          maxHp: 100,
          atk: 12,
          def: 5,
          statuses: [],
        },
      };
    }

    var state = initialState();

    root.appendChild(
      makeHeader(
        "Magic, Elemental Affinity & Status Effect Lab",
        "Module 28",
        "Cast AbilityData spells, test 2.0x / 1.0x / 0.5x elemental multipliers, verify unique-ID status refresh vs distinct buff stacking, and tick Stun/Poison/Regen across turns."
      )
    );

    // Spell selector row
    var spellRow = el("div", {
      className: "iw-controls-row",
      role: "group",
      "aria-label": "Select AbilityData spell",
    });
    var spellBtns = {};
    SPELLS.forEach(function (sp) {
      var btn = el("button", {
        type: "button",
        className: "iw-btn",
        "aria-pressed": state.selectedSpellId === sp.id ? "true" : "false",
        text: sp.label,
      });
      btn.addEventListener("click", function () {
        state.selectedSpellId = sp.id;
        state.lastAffordabilityBlocked = state.aiden.mp < sp.mpCost;
        state.phase = "inspect";
        render();
      });
      spellBtns[sp.id] = btn;
      spellRow.appendChild(btn);
    });
    root.appendChild(spellRow);

    // Affinity + Action buttons row
    var actionRow = el("div", { className: "iw-controls-row" });
    var affGroup = el("div", {
      className: "iw-controls-row",
      style: "margin-bottom: 0;",
      role: "group",
      "aria-label": "Target elemental affinity",
    });
    var affBtns = {};
    AFFINITIES.forEach(function (aff) {
      var btn = el("button", {
        type: "button",
        className: "iw-btn",
        "aria-pressed": state.affinityId === aff.id ? "true" : "false",
        text: aff.label,
      });
      btn.addEventListener("click", function () {
        state.affinityId = aff.id;
        state.phase = "inspect";
        render();
      });
      affBtns[aff.id] = btn;
      affGroup.appendChild(btn);
    });

    var btnCast = el("button", {
      type: "button",
      className: "iw-btn iw-btn-primary",
      text: "Cast Spell",
    });
    var btnAdvance = el("button", {
      type: "button",
      className: "iw-btn",
      text: "Advance Turn",
    });
    var btnReset = el("button", {
      type: "button",
      className: "iw-btn",
      text: "Reset",
    });

    actionRow.appendChild(affGroup);
    actionRow.appendChild(btnCast);
    actionRow.appendChild(btnAdvance);
    actionRow.appendChild(btnReset);
    root.appendChild(actionRow);

    // Split view: left = combatants + console, right = GDScript trace
    var split = el("div", { className: "iw-split" });
    var leftCol = el("div", { style: "display: flex; flex-direction: column; gap: 0.75rem;" });

    var battlerGrid = el("div", { className: "iw-grid-2" });

    // Caster Card (Aiden)
    var aidenMpBadge = el("span", { className: "iw-pill iw-pill-sky", text: "30 MP" });
    var aidenHpBar = makeProgressBar("HP", "#34d399");
    var aidenMpBar = makeProgressBar("MP", "#38bdf8");
    var aidenStatsText = el("div", {
      style: "font-family: \"JetBrains Mono\", \"Fira Code\", monospace; font-size: 0.74rem; color: #94a3b8;",
      text: "ATK 12 | DEF 8",
    });
    var aidenStatusRow = el("div", {
      style: "display: flex; flex-wrap: wrap; gap: 0.35rem; min-height: 1.5rem;",
      "aria-label": "Aiden active status effects",
    });
    var aidenCard = el("div", { className: "iw-battler-card" }, [
      el("div", { className: "iw-battler-head" }, [
        el("span", { className: "iw-battler-name", text: "Aiden (Caster)" }),
        aidenMpBadge,
      ]),
      aidenHpBar.el,
      aidenMpBar.el,
      aidenStatsText,
      aidenStatusRow,
    ]);

    // Target Card (Crystal Slime)
    var slimeAffBadge = el("span", { className: "iw-pill iw-pill-emerald", text: "Weak 2.0x" });
    var slimeHpBar = makeProgressBar("HP", "#f43f5e");
    var slimeStatsText = el("div", {
      style: "font-family: \"JetBrains Mono\", \"Fira Code\", monospace; font-size: 0.74rem; color: #94a3b8;",
      text: "ATK 12 | DEF 5 | Turn 1",
    });
    var slimeStatusRow = el("div", {
      style: "display: flex; flex-wrap: wrap; gap: 0.35rem; min-height: 1.5rem;",
      "aria-label": "Crystal Slime active status effects",
    });
    var slimeCard = el("div", { className: "iw-battler-card" }, [
      el("div", { className: "iw-battler-head" }, [
        el("span", { className: "iw-battler-name", text: "Crystal Slime" }),
        slimeAffBadge,
      ]),
      slimeHpBar.el,
      slimeStatsText,
      slimeStatusRow,
    ]);

    battlerGrid.appendChild(aidenCard);
    battlerGrid.appendChild(slimeCard);
    leftCol.appendChild(battlerGrid);

    var consoleBox = makeConsole("Magic and status combat log");
    consoleBox.clear("Turn 1 ready. Select a spell and Target Affinity, then click Cast Spell.");
    leftCol.appendChild(consoleBox.el);

    var codePanel = makeCodePanel("action_execute_state.gd + battler_data.gd", "Module 28");

    split.appendChild(leftCol);
    split.appendChild(codePanel.panel);
    root.appendChild(split);

    var banner = el("output", {
      className: "iw-banner",
      "aria-live": "polite",
    });
    root.appendChild(banner);

    function getSelectedSpell() {
      for (var i = 0; i < SPELLS.length; i += 1) {
        if (SPELLS[i].id === state.selectedSpellId) return SPELLS[i];
      }
      return SPELLS[0];
    }

    function getSelectedAffinity() {
      for (var i = 0; i < AFFINITIES.length; i += 1) {
        if (AFFINITIES[i].id === state.affinityId) return AFFINITIES[i];
      }
      return AFFINITIES[1];
    }

    function getEffectiveDefense(battler) {
      var bonus = 0;
      battler.statuses.forEach(function (st) {
        if (st.kind === "DEF_BUFF") bonus += st.magnitude;
      });
      return battler.def + bonus;
    }

    function isStunned(battler) {
      return battler.statuses.some(function (st) {
        return st.kind === "STUN" && st.duration > 0;
      });
    }

    function applyStatus(battler, statusSpec) {
      if (!statusSpec) return "none";
      for (var i = 0; i < battler.statuses.length; i += 1) {
        if (battler.statuses[i].id === statusSpec.id) {
          battler.statuses[i].duration = statusSpec.duration;
          return "refreshed";
        }
      }
      battler.statuses.push({
        id: statusSpec.id,
        displayName: statusSpec.displayName,
        kind: statusSpec.kind,
        magnitude: statusSpec.magnitude,
        duration: statusSpec.duration,
      });
      return "added";
    }

    function tickStatuses(battler, label) {
      var remaining = [];
      battler.statuses.forEach(function (st) {
        if (st.kind === "POISON") {
          var dmg = Math.min(battler.hp, st.magnitude);
          battler.hp = Math.max(0, battler.hp - st.magnitude);
          consoleBox.log(
            "  tick_end_of_turn_statuses(): " + label + " takes " + dmg + " Poison dmg -> " + battler.hp + "/" + battler.maxHp + " HP.",
            "warn"
          );
        } else if (st.kind === "REGEN") {
          var before = battler.hp;
          battler.hp = Math.min(battler.maxHp, battler.hp + st.magnitude);
          var healed = battler.hp - before;
          consoleBox.log(
            "  tick_end_of_turn_statuses(): " + label + " heals +" + healed + " Regen HP -> " + battler.hp + "/" + battler.maxHp + " HP.",
            "ok"
          );
        }
        st.duration -= 1;
        if (st.duration > 0) {
          remaining.push(st);
        } else {
          consoleBox.log("  Status expired on " + label + ": " + st.id + ".", "sky");
        }
      });
      battler.statuses = remaining;
    }

    function renderStatusChips(container, statuses) {
      container.textContent = "";
      if (statuses.length === 0) {
        container.appendChild(
          el("span", { className: "iw-chip", text: "No active statuses" })
        );
        return;
      }
      statuses.forEach(function (st) {
        var cls = "iw-chip is-sky";
        if (st.kind === "POISON") cls = "iw-chip is-warn";
        else if (st.kind === "STUN") cls = "iw-chip is-amber";
        else if (st.kind === "REGEN" || st.kind === "DEF_BUFF") cls = "iw-chip is-ok";
        container.appendChild(
          el("span", {
            className: cls,
            text: st.id + " (" + st.duration + "t)",
          })
        );
      });
    }

    btnCast.addEventListener("click", function () {
      var spell = getSelectedSpell();
      var aff = getSelectedAffinity();
      if (state.aiden.mp < spell.mpCost) {
        state.lastAffordabilityBlocked = true;
        state.phase = "blocked";
        consoleBox.log(
          "MagicMenu blocked " + spell.name + ": current_mp (" + state.aiden.mp + ") < mp_cost (" + spell.mpCost + ").",
          "warn"
        );
        render();
        return;
      }
      if (state.aiden.hp <= 0 || (spell.targetScope === "SINGLE_ENEMY" && state.slime.hp <= 0)) {
        return;
      }

      state.lastAffordabilityBlocked = false;
      state.aiden.mp -= spell.mpCost;

      if (spell.targetScope === "SELF") {
        state.lastMultiplier = 1.0;
        var healText = "";
        if (spell.element === "HEAL" && spell.power > 0) {
          var prevHp = state.aiden.hp;
          state.aiden.hp = Math.min(state.aiden.maxHp, state.aiden.hp + spell.power);
          var gained = state.aiden.hp - prevHp;
          state.lastDamage = gained;
          healText = "Restored +" + gained + " HP";
        } else {
          state.lastDamage = 0;
          healText = "Buffed DEF +" + spell.status.magnitude;
        }
        var selfStatusRes = applyStatus(state.aiden, spell.status);
        state.lastStatusNote = selfStatusRes + ":" + spell.status.id;
        state.phase = "cast_self";
        consoleBox.log(
          "Aiden casts " + spell.name + " (-" + spell.mpCost + " MP): " + healText + "; apply_status('" + spell.status.id + "') -> " + selfStatusRes + " (" + spell.status.duration + "t).",
          "ok"
        );
      } else {
        var mult = spell.element === "NONE" ? 1.0 : aff.mult;
        var dmg = Math.max(1, Math.round(spell.power * mult));
        state.lastMultiplier = mult;
        state.lastDamage = dmg;
        state.slime.hp = Math.max(0, state.slime.hp - dmg);
        var targetRes = applyStatus(state.slime, spell.status);
        state.lastStatusNote = spell.status ? targetRes + ":" + spell.status.id : "none";
        state.phase = "cast_enemy";

        var msg =
          "Aiden casts " +
          spell.name +
          " (-" +
          spell.mpCost +
          " MP) -> " +
          dmg +
          " dmg (" +
          mult.toFixed(1) +
          "x).";
        if (spell.status) {
          msg +=
            " apply_status('" +
            spell.status.id +
            "') -> " +
            targetRes +
            " (" +
            spell.status.duration +
            "t).";
        }
        consoleBox.log(msg, mult >= 2.0 ? "ok" : mult <= 0.5 ? "warn" : "sky");
        if (state.slime.hp === 0) {
          consoleBox.log("Crystal Slime defeated! Battle won.", "ok");
        }
      }

      render();
    });

    btnAdvance.addEventListener("click", function () {
      if (state.aiden.hp <= 0 || state.slime.hp <= 0) return;

      state.phase = "turn";
      consoleBox.log("--- Advance Turn " + state.turn + " ---", "sky");

      if (isStunned(state.slime)) {
        consoleBox.log(
          "TurnStart: Crystal Slime is_stunned() == true -> enemy action SKIPPED!",
          "amber"
        );
      } else {
        var effDef = getEffectiveDefense(state.aiden);
        var raw = Math.max(1, state.slime.atk - Math.floor(effDef * 0.5));
        state.aiden.hp = Math.max(0, state.aiden.hp - raw);
        consoleBox.log(
          "Crystal Slime attacks Aiden (DEF " + effDef + ") for " + raw + " dmg -> " + state.aiden.hp + "/" + state.aiden.maxHp + " HP.",
          "warn"
        );
      }

      if (state.slime.hp > 0) {
        tickStatuses(state.slime, "Crystal Slime");
      }
      if (state.aiden.hp > 0) {
        tickStatuses(state.aiden, "Aiden");
      }

      if (state.slime.hp === 0) {
        consoleBox.log("Crystal Slime fell to end-of-turn status damage!", "ok");
      } else if (state.aiden.hp === 0) {
        consoleBox.log("Aiden fell in battle! Click Reset to retry.", "warn");
      } else {
        state.turn += 1;
      }

      render();
    });

    btnReset.addEventListener("click", function () {
      state = initialState();
      consoleBox.clear("Reset combat state. Turn 1 ready.");
      render();
    });

    function render() {
      var spell = getSelectedSpell();
      var aff = getSelectedAffinity();
      var affordable = state.aiden.mp >= spell.mpCost;
      var battleOver = state.aiden.hp <= 0 || state.slime.hp <= 0;

      SPELLS.forEach(function (sp) {
        spellBtns[sp.id].setAttribute("aria-pressed", sp.id === spell.id ? "true" : "false");
        spellBtns[sp.id].textContent =
          state.aiden.mp < sp.mpCost ? sp.label + " (Low MP)" : sp.label;
      });

      AFFINITIES.forEach(function (a) {
        affBtns[a.id].setAttribute("aria-pressed", a.id === aff.id ? "true" : "false");
      });

      btnCast.disabled =
        !affordable ||
        state.aiden.hp <= 0 ||
        (spell.targetScope === "SINGLE_ENEMY" && state.slime.hp <= 0);
      btnAdvance.disabled = battleOver;

      aidenHpBar.update(state.aiden.hp, state.aiden.maxHp);
      aidenMpBar.update(state.aiden.mp, state.aiden.maxMp);
      aidenMpBadge.textContent = state.aiden.mp + " MP";
      aidenMpBadge.className = affordable ? "iw-pill iw-pill-sky" : "iw-pill iw-pill-rose";

      var effDef = getEffectiveDefense(state.aiden);
      aidenStatsText.textContent =
        "ATK " +
        state.aiden.atk +
        " | DEF " +
        state.aiden.def +
        (effDef > state.aiden.def ? " (eff " + effDef + ")" : "");
      renderStatusChips(aidenStatusRow, state.aiden.statuses);

      slimeHpBar.update(state.slime.hp, state.slime.maxHp);
      slimeAffBadge.textContent = aff.label;
      slimeAffBadge.className = aff.pillClass;
      slimeStatsText.textContent =
        "ATK " + state.slime.atk + " | DEF " + state.slime.def + " | Turn " + state.turn;
      renderStatusChips(slimeStatusRow, state.slime.statuses);

      var multPreview = spell.element === "NONE" || spell.element === "HEAL" ? 1.0 : aff.mult;
      var multState = "";
      if (state.phase === "cast_enemy") {
        multState = multPreview >= 2.0 ? "ok" : multPreview <= 0.5 ? "warn" : "active";
      }

      var statusActionLine = "  # No status_to_apply on " + spell.name;
      var statusState = "";
      if (spell.status) {
        statusActionLine =
          "  target.apply_status(" +
          spell.status.id +
          ")  # refresh-by-id (" +
          spell.status.duration +
          "t)";
        if (state.lastStatusNote.indexOf("refreshed:") === 0) {
          statusState = "ok";
          statusActionLine =
            "  if s.id == \"" + spell.status.id + "\": s.turns_remaining = " + spell.status.duration + " # REFRESHED";
        } else if (state.phase === "cast_enemy" || state.phase === "cast_self") {
          statusState = "active";
        }
      }

      var stunActive = isStunned(state.slime);
      var hasDotOrHot =
        state.slime.statuses.some(function (s) {
          return s.kind === "POISON";
        }) ||
        state.aiden.statuses.some(function (s) {
          return s.kind === "REGEN";
        });

      codePanel.setMeta(spell.name + " | " + spell.mpCost + " MP");
      codePanel.setLines([
        {
          text:
            "if caster.current_mp < " +
            spell.mpCost +
            ": return  # MP=" +
            state.aiden.mp +
            (affordable ? " (OK)" : " (BLOCKED)"),
          state: !affordable ? "warn" : "",
        },
        {
          text:
            'match action: "magic":  # ' +
            spell.name +
            " (" +
            spell.element +
            ")",
          state: state.phase === "cast_enemy" || state.phase === "cast_self" ? "active" : "",
        },
        {
          text:
            spell.targetScope === "SELF"
              ? "  # Self-target spell (" + spell.element + ", 1.0x)"
              : "  var mult: float = enemy.get_element_multiplier(" +
                spell.element +
                ")  # " +
                multPreview.toFixed(1) +
                "x",
          state: multState,
        },
        {
          text:
            spell.element === "HEAL"
              ? "  caster.heal(" + spell.power + ")"
              : spell.power > 0
                ? "  target.take_damage(int(round(" +
                  spell.power +
                  " * " +
                  multPreview.toFixed(1) +
                  ")))  # " +
                  Math.max(1, Math.round(spell.power * multPreview)) +
                  " dmg"
                : "  # Pure defense buff (0 direct damage)",
          state: state.phase === "cast_enemy" || state.phase === "cast_self" ? "active" : "",
        },
        { text: statusActionLine, state: statusState },
        {
          text:
            "if battler.is_stunned(): skip_turn()  # " +
            (stunActive ? "STUN ACTIVE" : "false"),
          state: stunActive ? "warn" : "",
        },
        {
          text: "battler.tick_end_of_turn_statuses()  # Poison / Regen",
          state: state.phase === "turn" || hasDotOrHot ? "ok" : "",
        },
      ]);

      if (state.slime.hp <= 0) {
        banner.textContent = "Crystal Slime defeated! Click Reset to run another spell sequence.";
      } else if (state.aiden.hp <= 0) {
        banner.textContent = "Aiden was defeated. Click Reset to restart the encounter.";
      } else if (!affordable) {
        banner.textContent =
          "MagicMenu disabled Cast Spell for " +
          spell.name +
          " (" +
          state.aiden.mp +
          " MP < " +
          spell.mpCost +
          " MP cost). Choose a cheaper spell or Reset.";
      } else if (state.lastStatusNote.indexOf("refreshed:") === 0) {
        banner.textContent =
          "Unique-ID refresh: re-applying '" +
          state.lastStatusNote.split(":")[1] +
          "' reset its turns_remaining instead of creating a duplicate badge.";
      } else {
        banner.textContent =
          "Selected " +
          spell.name +
          " (" +
          spell.mpCost +
          " MP, " +
          spell.element +
          ") vs " +
          aff.label +
          " target.";
      }
    }

    render();
  }

  // ─── 2. 2D Shaders & GPU Particles Lab (Module 29) ────────────────────────

  function mountShaderParticleLab(root) {
    root.textContent = "";

    // Deterministic 6x5 noise threshold grid (0.05..0.95) for dissolve_progress
    var NOISE_CELLS = [
      [0.12, 0.45, 0.78, 0.34, 0.62, 0.18],
      [0.52, 0.88, 0.22, 0.91, 0.41, 0.73],
      [0.29, 0.67, 0.08, 0.56, 0.84, 0.37],
      [0.75, 0.15, 0.49, 0.69, 0.25, 0.94],
      [0.42, 0.81, 0.61, 0.11, 0.58, 0.31],
    ];

    var state = {
      mode: "shared", // "shared" | "instance"
      flashAmount: 0.0,
      dissolveProgress: 0.0,
      spreadDeg: 65,
      gravity: 140,
      lastAction: "init",
      particles: [],
      burstActive: false,
      reducedBurstStatic: false,
    };

    var flashRafId = null;
    var burstRafId = null;

    root.appendChild(
      makeHeader(
        "2D Shaders & GPUParticles2D Isolation Lab",
        "Module 29",
        "Compare the Shared ShaderMaterial bug against per-node instance uniform isolation on sibling enemies, test FastNoiseLite dissolve rim edges, and fire one_shot GPUParticles2D bursts."
      )
    );

    // Strategy toggle + Action buttons
    var topRow = el("div", { className: "iw-controls-row" });
    var modeGroup = el("div", {
      className: "iw-controls-row",
      style: "margin-bottom: 0;",
      role: "group",
      "aria-label": "Shader material strategy",
    });

    var btnShared = el("button", {
      type: "button",
      className: "iw-btn",
      "aria-pressed": "true",
      text: "Shared ShaderMaterial Bug",
    });
    var btnInstance = el("button", {
      type: "button",
      className: "iw-btn",
      "aria-pressed": "false",
      text: "instance uniform Isolated",
    });
    modeGroup.appendChild(btnShared);
    modeGroup.appendChild(btnInstance);

    var btnFlash = el("button", {
      type: "button",
      className: "iw-btn iw-btn-primary",
      text: "Hit Slime A (Flash)",
    });
    var btnBurst = el("button", {
      type: "button",
      className: "iw-btn",
      text: "Fire one_shot Particle Burst",
    });
    var btnReset = el("button", {
      type: "button",
      className: "iw-btn",
      text: "Reset",
    });

    topRow.appendChild(modeGroup);
    topRow.appendChild(btnFlash);
    topRow.appendChild(btnBurst);
    topRow.appendChild(btnReset);
    root.appendChild(topRow);

    // Sliders grid
    var sliderGrid = el("div", { className: "iw-grid-2", style: "margin-bottom: 0.875rem;" });

    var flashRange = makeRangeField({
      idPrefix: "shader-flash",
      label: "flash_amount",
      min: 0,
      max: 1,
      step: 0.05,
      value: state.flashAmount,
      format: function (v) {
        return v.toFixed(2);
      },
      onInput: function (v) {
        cancelFlashTween();
        state.flashAmount = v;
        state.lastAction = "flash_slider";
        render();
      },
    });

    var dissolveRange = makeRangeField({
      idPrefix: "shader-dissolve",
      label: "dissolve_amount",
      min: 0,
      max: 1,
      step: 0.05,
      value: state.dissolveProgress,
      format: function (v) {
        return v.toFixed(2);
      },
      onInput: function (v) {
        state.dissolveProgress = v;
        state.lastAction = "dissolve_slider";
        render();
      },
    });

    var spreadRange = makeRangeField({
      idPrefix: "particle-spread",
      label: "GPUParticles2D spread",
      min: 15,
      max: 180,
      step: 5,
      value: state.spreadDeg,
      format: function (v) {
        return Math.round(v) + " deg";
      },
      onInput: function (v) {
        state.spreadDeg = Math.round(v);
        state.lastAction = "particle_param";
        render();
      },
    });

    var gravityRange = makeRangeField({
      idPrefix: "particle-gravity",
      label: "GPUParticles2D gravity.y",
      min: -200,
      max: 300,
      step: 25,
      value: state.gravity,
      format: function (v) {
        return Math.round(v) + " px/s²";
      },
      onInput: function (v) {
        state.gravity = Math.round(v);
        state.lastAction = "particle_param";
        render();
      },
    });

    sliderGrid.appendChild(flashRange.field);
    sliderGrid.appendChild(dissolveRange.field);
    sliderGrid.appendChild(spreadRange.field);
    sliderGrid.appendChild(gravityRange.field);
    root.appendChild(sliderGrid);

    // Split: Stage SVG + Console | Live Shader & GDScript trace
    var split = el("div", { className: "iw-split" });
    var leftCol = el("div", { style: "display: flex; flex-direction: column; gap: 0.75rem;" });

    var svg = svgEl("svg", {
      className: "iw-svg",
      viewBox: "0 0 560 245",
      role: "img",
      "aria-label": "Two sibling Crystal Slime enemies demonstrating shader isolation and GPUParticles2D burst",
    });
    svg.appendChild(
      svgEl("title", {
        text: "Slime A and Slime B shader material sharing vs instance uniform isolation stage",
      })
    );

    var defs = svgEl("defs");
    svg.appendChild(defs);

    function buildSlimeNode(idPrefix, cx, cy, titleText) {
      var clipId = nextId(idPrefix + "-clip");
      var clipPath = svgEl("clipPath", { id: clipId });
      clipPath.appendChild(
        svgEl("path", {
          d:
            "M " +
            (cx - 52) +
            " " +
            (cy + 22) +
            " C " +
            (cx - 54) +
            " " +
            (cy - 28) +
            ", " +
            (cx - 18) +
            " " +
            (cy - 44) +
            ", " +
            cx +
            " " +
            (cy - 44) +
            " C " +
            (cx + 22) +
            " " +
            (cy - 44) +
            ", " +
            (cx + 54) +
            " " +
            (cy - 26) +
            ", " +
            (cx + 52) +
            " " +
            (cy + 22) +
            " C " +
            (cx + 50) +
            " " +
            (cy + 34) +
            ", " +
            (cx - 50) +
            " " +
            (cy + 34) +
            ", " +
            (cx - 52) +
            " " +
            (cy + 22) +
            " Z",
        })
      );
      defs.appendChild(clipPath);

      var group = svgEl("g");
      group.appendChild(
        svgEl("ellipse", {
          cx: cx,
          cy: cy + 36,
          rx: 50,
          ry: 9,
          fill: "rgba(2, 6, 23, 0.7)",
        })
      );

      var clippedBody = svgEl("g", { "clip-path": "url(#" + clipId + ")" });
      var cellRects = [];
      var startX = cx - 56;
      var startY = cy - 46;
      var cellW = 19;
      var cellH = 17;
      for (var r = 0; r < NOISE_CELLS.length; r += 1) {
        for (var c = 0; c < NOISE_CELLS[r].length; c += 1) {
          var rect = svgEl("rect", {
            x: startX + c * cellW,
            y: startY + r * cellH,
            width: cellW + 0.5,
            height: cellH + 0.5,
            fill: "#0284c7",
          });
          cellRects.push({ node: rect, threshold: NOISE_CELLS[r][c] });
          clippedBody.appendChild(rect);
        }
      }

      // Inner crystal highlight & eyes (fade out when mostly dissolved)
      var features = svgEl("g");
      features.appendChild(
        svgEl("polygon", {
          points:
            (cx - 18) + "," + (cy - 30) + " " +
            (cx - 6) + "," + (cy - 12) + " " +
            (cx - 24) + "," + (cy - 8),
          fill: "rgba(186, 230, 253, 0.35)",
        })
      );
      features.appendChild(
        svgEl("circle", { cx: cx - 16, cy: cy - 4, r: 5.5, fill: "#0f172a" })
      );
      features.appendChild(
        svgEl("circle", { cx: cx + 16, cy: cy - 4, r: 5.5, fill: "#0f172a" })
      );
      features.appendChild(
        svgEl("circle", { cx: cx - 17, cy: cy - 6, r: 2, fill: "#f8fafc" })
      );
      features.appendChild(
        svgEl("circle", { cx: cx + 15, cy: cy - 6, r: 2, fill: "#f8fafc" })
      );
      clippedBody.appendChild(features);

      // Hit-flash overlay
      var flashOverlay = svgEl("rect", {
        x: cx - 60,
        y: cy - 50,
        width: 120,
        height: 92,
        fill: "#f8fafc",
        opacity: "0",
      });
      clippedBody.appendChild(flashOverlay);

      group.appendChild(clippedBody);

      // Subtle slime outline
      var outline = svgEl("path", {
        d:
          "M " +
          (cx - 52) +
          " " +
          (cy + 22) +
          " C " +
          (cx - 54) +
          " " +
          (cy - 28) +
          ", " +
          (cx - 18) +
          " " +
          (cy - 44) +
          ", " +
          cx +
          " " +
          (cy - 44) +
          " C " +
          (cx + 22) +
          " " +
          (cy - 44) +
          ", " +
          (cx + 54) +
          " " +
          (cy - 26) +
          ", " +
          (cx + 52) +
          " " +
          (cy + 22) +
          " C " +
          (cx + 50) +
          " " +
          (cy + 34) +
          ", " +
          (cx - 50) +
          " " +
          (cy + 34) +
          ", " +
          (cx - 52) +
          " " +
          (cy + 22) +
          " Z",
        fill: "none",
        stroke: "#38bdf8",
        "stroke-width": "2",
      });
      group.appendChild(outline);

      var titleLabel = svgEl("text", {
        x: cx,
        y: cy - 58,
        "text-anchor": "middle",
        fill: "#f8fafc",
        "font-size": "13",
        "font-weight": "700",
        "font-family": "Inter, system-ui, sans-serif",
        text: titleText,
      });
      var badgeLabel = svgEl("text", {
        x: cx,
        y: cy + 58,
        "text-anchor": "middle",
        fill: "#94a3b8",
        "font-size": "11.5",
        "font-family": "\"JetBrains Mono\", \"Fira Code\", monospace",
        text: "",
      });

      group.appendChild(titleLabel);
      group.appendChild(badgeLabel);
      svg.appendChild(group);

      return {
        cells: cellRects,
        features: features,
        flashOverlay: flashOverlay,
        outline: outline,
        badgeLabel: badgeLabel,
      };
    }

    // Backdrop floor & separator
    svg.appendChild(
      svgEl("rect", { x: 0, y: 0, width: 560, height: 245, fill: "#020617" })
    );
    svg.appendChild(
      svgEl("line", {
        x1: 280,
        y1: 24,
        x2: 280,
        y2: 215,
        stroke: "#1e293b",
        "stroke-width": "1.5",
        "stroke-dasharray": "4 4",
      })
    );
    svg.appendChild(
      svgEl("text", {
        x: 280,
        y: 22,
        "text-anchor": "middle",
        fill: "#94a3b8",
        "font-size": "11.5",
        "font-family": "\"JetBrains Mono\", \"Fira Code\", monospace",
        text: "Battle Arena — Two Sibling BattlerSprite Nodes",
      })
    );

    var slimeA = buildSlimeNode("slime-a", 145, 130, "Slime A (Hit Target)");
    var slimeB = buildSlimeNode("slime-b", 415, 130, "Slime B (Sibling)");
    var particleLayer = svgEl("g");
    svg.appendChild(particleLayer);

    leftCol.appendChild(svg);

    var consoleBox = makeConsole("Shader and GPU particle log");
    consoleBox.clear("Mode: Shared ShaderMaterial Bug. Click Hit Slime A or drag sliders to observe sibling bleed.");
    leftCol.appendChild(consoleBox.el);

    var codePanel = makeCodePanel("hit_flash.gdshader + dissolve.gdshader + spell_burst.gd", "Module 29");
    split.appendChild(leftCol);
    split.appendChild(codePanel.panel);
    root.appendChild(split);

    var banner = el("output", {
      className: "iw-banner",
      "aria-live": "polite",
    });
    root.appendChild(banner);

    function cancelFlashTween() {
      if (flashRafId !== null) {
        cancelAnimationFrame(flashRafId);
        flashRafId = null;
      }
    }

    function cancelBurstLoop() {
      if (burstRafId !== null) {
        cancelAnimationFrame(burstRafId);
        burstRafId = null;
      }
    }

    function applySlimeVisual(slimeObj, flashVal, dissolveVal, badgeText, badgeColor) {
      slimeObj.flashOverlay.setAttribute("opacity", flashVal.toFixed(2));
      slimeObj.cells.forEach(function (cell) {
        if (cell.threshold < dissolveVal) {
          cell.node.setAttribute("opacity", "0");
        } else if (dissolveVal > 0 && cell.threshold < dissolveVal + 0.16) {
          cell.node.setAttribute("opacity", "1");
          cell.node.setAttribute("fill", "#fbbf24");
        } else {
          cell.node.setAttribute("opacity", "1");
          cell.node.setAttribute("fill", "#0284c7");
        }
      });
      var featOpacity = Math.max(0, 1 - dissolveVal * 1.4);
      slimeObj.features.setAttribute("opacity", featOpacity.toFixed(2));
      slimeObj.outline.setAttribute("opacity", Math.max(0.15, 1 - dissolveVal).toFixed(2));
      slimeObj.badgeLabel.textContent = badgeText;
      slimeObj.badgeLabel.setAttribute("fill", badgeColor);
    }

    function renderParticles() {
      particleLayer.textContent = "";
      state.particles.forEach(function (p) {
        var alpha = Math.max(0, 1 - p.age / p.life);
        if (alpha <= 0) return;
        particleLayer.appendChild(
          svgEl("polygon", {
            points:
              p.x.toFixed(1) + "," + (p.y - p.size).toFixed(1) + " " +
              (p.x + p.size).toFixed(1) + "," + p.y.toFixed(1) + " " +
              p.x.toFixed(1) + "," + (p.y + p.size).toFixed(1) + " " +
              (p.x - p.size).toFixed(1) + "," + p.y.toFixed(1),
            fill: p.color,
            opacity: alpha.toFixed(2),
          })
        );
      });
    }

    function spawnParticles() {
      var count = 18;
      var colors = ["#38bdf8", "#7dd3fc", "#fbbf24", "#e0f2fe"];
      var spreadRad = (state.spreadDeg * Math.PI) / 180;
      var list = [];
      for (var i = 0; i < count; i += 1) {
        var frac = count > 1 ? i / (count - 1) - 0.5 : 0;
        var jitter = (Math.random() - 0.5) * 0.18;
        var angle = -Math.PI / 2 + frac * spreadRad * 2 + jitter;
        var speed = 95 + Math.random() * 85;
        list.push({
          x: 145,
          y: 118,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          size: 4 + Math.random() * 3.5,
          age: 0,
          life: 0.65,
          color: colors[i % colors.length],
        });
      }
      return list;
    }

    btnShared.addEventListener("click", function () {
      state.mode = "shared";
      state.lastAction = "mode";
      consoleBox.log("Switched to Shared ShaderMaterial Bug (both sprites reference 1 .tres).", "warn");
      render();
    });

    btnInstance.addEventListener("click", function () {
      state.mode = "instance";
      state.lastAction = "mode";
      consoleBox.log("Switched to instance uniform Isolated (Slime A & Slime B have independent GPU instance slots).", "ok");
      render();
    });

    btnFlash.addEventListener("click", function () {
      cancelFlashTween();
      state.lastAction = "flash_btn";
      if (prefersReducedMotion()) {
        state.flashAmount = 0.75;
        flashRange.setValue(0.75);
        consoleBox.log(
          state.mode === "shared"
            ? "Hit Slime A (reduced motion): flash_amount = 0.75 leaked to Slime B via shared ShaderMaterial!"
            : "Hit Slime A (reduced motion): set_instance_shader_parameter('flash_amount', 0.75) isolated to Slime A.",
          state.mode === "shared" ? "warn" : "ok"
        );
        render();
        return;
      }

      state.flashAmount = 1.0;
      flashRange.setValue(1.0);
      consoleBox.log(
        state.mode === "shared"
          ? "Hit Slime A -> ShaderMaterial.set_shader_parameter() flashed BOTH Slime A & Slime B!"
          : "Hit Slime A -> set_instance_shader_parameter() flashed ONLY Slime A!",
        state.mode === "shared" ? "warn" : "ok"
      );
      render();

      var startTs = null;
      var durationMs = 450;
      function stepFlash(ts) {
        if (startTs === null) startTs = ts;
        var elapsed = ts - startTs;
        var t = Math.min(1, elapsed / durationMs);
        var val = Math.max(0, 1 - t);
        state.flashAmount = Math.round(val * 20) / 20;
        flashRange.setValue(state.flashAmount);
        render();
        if (t < 1) {
          flashRafId = requestAnimationFrame(stepFlash);
        } else {
          flashRafId = null;
        }
      }
      flashRafId = requestAnimationFrame(stepFlash);
    });

    btnBurst.addEventListener("click", function () {
      cancelBurstLoop();
      state.lastAction = "burst";
      state.particles = spawnParticles();

      if (prefersReducedMotion()) {
        // Advance particles to a clear single mid-flight snapshot without rAF loop
        var dtSnap = 0.22;
        state.particles.forEach(function (p) {
          p.x += p.vx * dtSnap;
          p.y += p.vy * dtSnap + 0.5 * state.gravity * dtSnap * dtSnap;
          p.age = dtSnap;
        });
        state.burstActive = false;
        state.reducedBurstStatic = true;
        consoleBox.log(
          "GPUParticles2D one_shot snapshot (reduced motion): spread=" +
            state.spreadDeg +
            " deg, gravity=" +
            state.gravity +
            " -> finished.connect(queue_free).",
          "sky"
        );
        renderParticles();
        render();
        return;
      }

      state.burstActive = true;
      state.reducedBurstStatic = false;
      consoleBox.log(
        "GPUParticles2D.restart() [one_shot=true]: spread=" +
          state.spreadDeg +
          " deg, gravity=" +
          state.gravity +
          " px/s².",
        "ok"
      );
      render();

      var lastTs = null;
      function stepBurst(ts) {
        if (lastTs === null) lastTs = ts;
        var dt = Math.min(0.05, (ts - lastTs) / 1000);
        lastTs = ts;
        var anyAlive = false;
        state.particles.forEach(function (p) {
          p.age += dt;
          if (p.age < p.life) {
            anyAlive = true;
            p.vy += state.gravity * dt;
            p.x += p.vx * dt;
            p.y += p.vy * dt;
          }
        });
        renderParticles();
        if (anyAlive) {
          burstRafId = requestAnimationFrame(stepBurst);
        } else {
          burstRafId = null;
          state.burstActive = false;
          state.particles = [];
          renderParticles();
          consoleBox.log("GPUParticles2D.finished emitted -> queue_free() freed emitter cleanly.", "sky");
          render();
        }
      }
      burstRafId = requestAnimationFrame(stepBurst);
    });

    btnReset.addEventListener("click", function () {
      cancelFlashTween();
      cancelBurstLoop();
      state.mode = "shared";
      state.flashAmount = 0.0;
      state.dissolveProgress = 0.0;
      state.spreadDeg = 65;
      state.gravity = 140;
      state.particles = [];
      state.burstActive = false;
      state.reducedBurstStatic = false;
      state.lastAction = "init";
      flashRange.setValue(0.0);
      dissolveRange.setValue(0.0);
      spreadRange.setValue(65);
      gravityRange.setValue(140);
      renderParticles();
      consoleBox.clear("Reset shader parameters and cleared particles.");
      render();
    });

    function render() {
      var isShared = state.mode === "shared";
      btnShared.setAttribute("aria-pressed", isShared ? "true" : "false");
      btnInstance.setAttribute("aria-pressed", !isShared ? "true" : "false");

      var bFlash = isShared ? state.flashAmount : 0.0;
      var bDissolve = isShared ? state.dissolveProgress : 0.0;

      applySlimeVisual(
        slimeA,
        state.flashAmount,
        state.dissolveProgress,
        "flash=" + state.flashAmount.toFixed(2) + " dissolve=" + state.dissolveProgress.toFixed(2),
        isShared ? "#fda4af" : "#6ee7b7"
      );
      applySlimeVisual(
        slimeB,
        bFlash,
        bDissolve,
        isShared
          ? "LEAKED flash=" + bFlash.toFixed(2) + " dissolve=" + bDissolve.toFixed(2)
          : "ISOLATED flash=0.00 dissolve=0.00",
        isShared && (bFlash > 0 || bDissolve > 0) ? "#fda4af" : "#94a3b8"
      );

      codePanel.setMeta(isShared ? "Shared .tres BUG" : "instance uniform OK");
      codePanel.setLines([
        { text: "shader_type canvas_item;", state: "" },
        {
          text: isShared
            ? "uniform float flash_amount = " + state.flashAmount.toFixed(2) + "  // SHARED .tres!"
            : "instance uniform float flash_amount = " + state.flashAmount.toFixed(2),
          state: isShared ? "warn" : "ok",
        },
        {
          text: isShared
            ? "mat.set_shader_parameter(\"flash_amount\", " + state.flashAmount.toFixed(2) + ")  # Mutates A & B!"
            : "sprite_a.set_instance_shader_parameter(\"flash_amount\", " + state.flashAmount.toFixed(2) + ")",
          state: isShared ? "warn" : "ok",
        },
        {
          text:
            "if (noise < " +
            state.dissolveProgress.toFixed(2) +
            ") discard;  // + smoothstep crystal rim" +
            (isShared ? "" : " (local_to_scene)"),
          state: state.dissolveProgress > 0 ? (isShared ? "warn" : "active") : "",
        },
        {
          text:
            "particles.one_shot = true; spread = " +
            state.spreadDeg +
            "; gravity.y = " +
            state.gravity,
          state: state.burstActive || state.reducedBurstStatic || state.lastAction === "particle_param" ? "active" : "",
        },
        {
          text: "particles.finished.connect(particles.queue_free)",
          state: state.burstActive ? "ok" : "",
        },
      ]);

      if (isShared) {
        banner.textContent =
          "Shared ShaderMaterial Bug: editing Slime A's flash_amount (" +
          state.flashAmount.toFixed(2) +
          ") or dissolve (" +
          state.dissolveProgress.toFixed(2) +
          ") mutates Slime B too! Switch to instance uniform Isolated.";
      } else {
        banner.textContent =
          "Isolated: set_instance_shader_parameter() updates only Slime A (Slime B stays 0.00). sampler2D dissolve noise uses resource_local_to_scene / duplicate().";
      }
    }

    render();
  }

  // ─── 3. AnimationPlayer Cutscene Timeline Lab (Module 30) ─────────────────

  function mountCutsceneTimelineLab(root) {
    root.textContent = "";

    var DURATION = 5.0;
    var KEYFRAMES = [0.0, 0.6, 0.8, 1.2, 2.0, 2.6, 2.8, 3.6, 4.2, 4.4, 5.0];
    var TRACKS = [
      { id: "cam", name: "Camera2D", color: "#38bdf8", keys: [0.0, 1.2, 4.2, 5.0] },
      { id: "box", name: "Letterbox", color: "#a78bfa", keys: [0.0, 0.6, 4.4, 5.0] },
      { id: "boss", name: "BossSprite", color: "#34d399", keys: [0.8, 2.6, 3.6] },
      { id: "sfx", name: "SFX", color: "#fbbf24", keys: [0.8, 2.8] },
      { id: "call", name: "Call Method", color: "#f43f5e", keys: [2.0] },
    ];

    var state = {
      time: 0.0,
      isPlaying: false, // WCAG 2.2.2: MUST start PAUSED on load
      pausedAtDialogue: false,
      dialogueDone: false,
      finished: false,
      battleStartCount: 0,
      lastEvent: "init",
    };

    var playRafId = null;

    root.appendChild(
      makeHeader(
        "AnimationPlayer Cutscene & Call Method Track Lab",
        "Module 30",
        "Scrub or opt in to play guardian_awakening across 5 AnimationPlayer tracks, pause at the 2.0s Call Method Track to await dialogue_finished, and skip safely via seek(len, true)."
      )
    );

    // Controls row
    var ctrlRow = el("div", { className: "iw-controls-row" });

    var btnPlayPause = el("button", {
      type: "button",
      className: "iw-btn iw-btn-primary",
      text: "Play",
    });
    var playStatus = el("output", {
      className: "iw-pill iw-pill-slate",
      "aria-live": "polite",
      text: "Paused (0.0s)",
    });
    var btnStepKf = el("button", {
      type: "button",
      className: "iw-btn",
      text: "Step Keyframe",
    });
    var btnDialogue = el("button", {
      type: "button",
      className: "iw-btn",
      text: "Advance Dialogue",
      disabled: true,
    });
    var btnSkip = el("button", {
      type: "button",
      className: "iw-btn",
      text: "Skip Cutscene (ui_cancel)",
    });
    var btnReset = el("button", {
      type: "button",
      className: "iw-btn",
      text: "Reset",
    });

    ctrlRow.appendChild(btnPlayPause);
    ctrlRow.appendChild(playStatus);
    ctrlRow.appendChild(btnStepKf);
    ctrlRow.appendChild(btnDialogue);
    ctrlRow.appendChild(btnSkip);
    ctrlRow.appendChild(btnReset);
    root.appendChild(ctrlRow);

    // Scrubber range
    var timeRange = makeRangeField({
      idPrefix: "cutscene-time",
      label: "AnimationPlayer Timeline Scrubber",
      min: 0,
      max: DURATION,
      step: 0.1,
      value: state.time,
      format: function (v) {
        return v.toFixed(1) + "s / 5.0s";
      },
      onInput: function (v) {
        stopPlayback();
        state.time = Math.round(v * 10) / 10;
        if (state.time < 2.0) {
          state.dialogueDone = false;
          state.pausedAtDialogue = false;
        } else if (Math.abs(state.time - 2.0) < 0.05 && !state.dialogueDone) {
          state.time = 2.0;
          state.pausedAtDialogue = true;
          state.lastEvent = "dialogue_pause";
        } else {
          state.pausedAtDialogue = false;
        }
        if (state.time < DURATION) {
          state.finished = false;
        } else if (!state.finished) {
          completeCutscene("scrub");
        }
        render();
      },
    });
    timeRange.field.style.marginBottom = "0.875rem";
    root.appendChild(timeRange.field);

    // Split: Stage + Timeline + Console | Live GDScript trace
    var split = el("div", { className: "iw-split" });
    var leftCol = el("div", { style: "display: flex; flex-direction: column; gap: 0.75rem;" });

    // Mini Crystal Cavern Stage SVG
    var stageSvg = svgEl("svg", {
      className: "iw-svg",
      viewBox: "0 0 560 190",
      role: "img",
      "aria-label": "Crystal Cavern cutscene stage showing Letterbox bars, Camera2D framing, Crystal Guardian, and DialogueBox overlay",
    });
    stageSvg.appendChild(
      svgEl("title", { text: "Crystal Cavern guardian_awakening stage preview" })
    );

    stageSvg.appendChild(svgEl("rect", { x: 0, y: 0, width: 560, height: 190, fill: "#020617" }));
    // Cavern background pillars
    stageSvg.appendChild(svgEl("polygon", { points: "30,170 55,40 85,170", fill: "#0f172a" }));
    stageSvg.appendChild(svgEl("polygon", { points: "470,170 500,32 535,170", fill: "#0f172a" }));
    stageSvg.appendChild(svgEl("line", { x1: 0, y1: 158, x2: 560, y2: 158, stroke: "#1e293b", "stroke-width": "2" }));

    // Aiden sprite (left)
    var aidenGroup = svgEl("g");
    aidenGroup.appendChild(svgEl("rect", { x: 102, y: 122, width: 22, height: 34, rx: 5, fill: "#38bdf8" }));
    aidenGroup.appendChild(svgEl("circle", { cx: 113, cy: 112, r: 9, fill: "#bae6fd" }));
    aidenGroup.appendChild(
      svgEl("text", {
        x: 113,
        y: 174,
        "text-anchor": "middle",
        fill: "#94a3b8",
        "font-size": "11",
        "font-family": "Inter, system-ui, sans-serif",
        text: "Aiden",
      })
    );
    stageSvg.appendChild(aidenGroup);

    // Crystal Guardian (right)
    var guardianGlow = svgEl("circle", {
      cx: 392,
      cy: 102,
      r: 44,
      fill: "rgba(167, 139, 250, 0.15)",
    });
    var guardianGroup = svgEl("g");
    guardianGroup.appendChild(guardianGlow);
    guardianGroup.appendChild(
      svgEl("polygon", {
        points: "392,50 426,95 414,154 370,154 358,95",
        fill: "#7c3aed",
        stroke: "#c4b5fd",
        "stroke-width": "2",
      })
    );
    guardianGroup.appendChild(
      svgEl("polygon", {
        points: "392,66 408,96 392,132 376,96",
        fill: "#38bdf8",
      })
    );
    guardianGroup.appendChild(svgEl("circle", { cx: 382, cy: 96, r: 3.5, fill: "#f8fafc" }));
    guardianGroup.appendChild(svgEl("circle", { cx: 402, cy: 96, r: 3.5, fill: "#f8fafc" }));
    guardianGroup.appendChild(
      svgEl("text", {
        x: 392,
        y: 174,
        "text-anchor": "middle",
        fill: "#e2e8f0",
        "font-size": "11.5",
        "font-weight": "600",
        "font-family": "Inter, system-ui, sans-serif",
        text: "Crystal Guardian",
      })
    );
    stageSvg.appendChild(guardianGroup);

    // Camera2D framing rectangle
    var camRect = svgEl("rect", {
      x: 14,
      y: 10,
      width: 532,
      height: 170,
      rx: 6,
      fill: "none",
      stroke: "#38bdf8",
      "stroke-width": "2",
      "stroke-dasharray": "6 4",
    });
    var camLabel = svgEl("text", {
      x: 22,
      y: 26,
      fill: "#7dd3fc",
      "font-size": "11",
      "font-family": "\"JetBrains Mono\", \"Fira Code\", monospace",
      text: "Camera2D (1.00x)",
    });
    stageSvg.appendChild(camRect);
    stageSvg.appendChild(camLabel);

    // CutsceneLayer Letterbox bars (CanvasLayer 12)
    var letterTop = svgEl("rect", { x: 0, y: 0, width: 560, height: 0, fill: "#000000" });
    var letterBot = svgEl("rect", { x: 0, y: 190, width: 560, height: 0, fill: "#000000" });
    stageSvg.appendChild(letterTop);
    stageSvg.appendChild(letterBot);

    // DialogueBox overlay (shown only while paused at 2.0s Call Method Track)
    var dialogueOverlay = svgEl("g", { opacity: "0" });
    dialogueOverlay.appendChild(
      svgEl("rect", {
        x: 42,
        y: 112,
        width: 476,
        height: 60,
        rx: 7,
        fill: "rgba(15, 23, 42, 0.95)",
        stroke: "#f43f5e",
        "stroke-width": "2",
      })
    );
    dialogueOverlay.appendChild(
      svgEl("text", {
        x: 56,
        y: 132,
        fill: "#fda4af",
        "font-size": "11.5",
        "font-weight": "700",
        "font-family": "Inter, system-ui, sans-serif",
        text: "Crystal Guardian  [await dialogue_finished]",
      })
    );
    dialogueOverlay.appendChild(
      svgEl("text", {
        x: 56,
        y: 153,
        fill: "#f8fafc",
        "font-size": "12",
        "font-family": "Inter, system-ui, sans-serif",
        text: "\"You dare disturb the crystals? Prepare yourself!\"",
      })
    );
    stageSvg.appendChild(dialogueOverlay);

    leftCol.appendChild(stageSvg);

    // 5-Track AnimationPlayer Timeline SVG
    var tlSvg = svgEl("svg", {
      className: "iw-svg",
      viewBox: "0 0 560 154",
      role: "img",
      "aria-label": "5-track AnimationPlayer timeline for guardian_awakening from 0.0s to 5.0s",
    });
    tlSvg.appendChild(
      svgEl("title", { text: "AnimationPlayer 5-track timeline with Call Method Track at 2.0s" })
    );
    tlSvg.appendChild(svgEl("rect", { x: 0, y: 0, width: 560, height: 154, fill: "#020617" }));

    var TL_LEFT = 112;
    var TL_RIGHT = 540;
    var TL_WIDTH = TL_RIGHT - TL_LEFT;

    function timeToX(t) {
      return TL_LEFT + (Math.max(0, Math.min(DURATION, t)) / DURATION) * TL_WIDTH;
    }

    // Time ruler
    for (var sec = 0; sec <= 5; sec += 1) {
      var rx = timeToX(sec);
      tlSvg.appendChild(
        svgEl("line", {
          x1: rx,
          y1: 20,
          x2: rx,
          y2: 146,
          stroke: sec === 2 ? "rgba(244, 63, 94, 0.35)" : "#1e293b",
          "stroke-width": sec === 2 ? "1.5" : "1",
        })
      );
      tlSvg.appendChild(
        svgEl("text", {
          x: rx,
          y: 14,
          "text-anchor": "middle",
          fill: sec === 2 ? "#fda4af" : "#94a3b8",
          "font-size": "10.5",
          "font-family": "\"JetBrains Mono\", \"Fira Code\", monospace",
          text: sec + ".0s",
        })
      );
    }

    TRACKS.forEach(function (tr, idx) {
      var ry = 34 + idx * 24;
      tlSvg.appendChild(
        svgEl("rect", {
          x: 8,
          y: ry - 10,
          width: 544,
          height: 20,
          rx: 4,
          fill: idx % 2 === 0 ? "#0f172a" : "rgba(15, 23, 42, 0.55)",
        })
      );
      tlSvg.appendChild(
        svgEl("text", {
          x: 16,
          y: ry + 4,
          fill: tr.color,
          "font-size": "11",
          "font-weight": "600",
          "font-family": "\"JetBrains Mono\", \"Fira Code\", monospace",
          text: tr.name,
        })
      );
      tlSvg.appendChild(
        svgEl("line", {
          x1: TL_LEFT,
          y1: ry,
          x2: TL_RIGHT,
          y2: ry,
          stroke: "#334155",
          "stroke-width": "1.5",
        })
      );
      tr.keys.forEach(function (kt) {
        var kx = timeToX(kt);
        tlSvg.appendChild(
          svgEl("polygon", {
            points: kx + "," + (ry - 5) + " " + (kx + 5) + "," + ry + " " + kx + "," + (ry + 5) + " " + (kx - 5) + "," + ry,
            fill: tr.color,
            stroke: "#020617",
            "stroke-width": "1",
          })
        );
      });
    });

    // Playhead needle
    var playhead = svgEl("line", {
      x1: TL_LEFT,
      y1: 18,
      x2: TL_LEFT,
      y2: 148,
      stroke: "#38bdf8",
      "stroke-width": "2.5",
    });
    tlSvg.appendChild(playhead);
    leftCol.appendChild(tlSvg);

    var consoleBox = makeConsole("AnimationPlayer cutscene execution log");
    consoleBox.clear("Cutscene paused at 0.0s (WCAG 2.2.2). Click Play or Step Keyframe to begin guardian_awakening.");
    leftCol.appendChild(consoleBox.el);

    var codePanel = makeCodePanel("cutscene_player.gd + boss_trigger.gd", "Module 30");
    split.appendChild(leftCol);
    split.appendChild(codePanel.panel);
    root.appendChild(split);

    // Readouts + banner
    var statRow = el("div", { className: "iw-readout-grid" });
    var statTime = makeStatCard("Playhead", "0.0s / 5.0s", true);
    var statZoom = makeStatCard("Camera2D Zoom", "1.00x", false);
    var statBattleStarts = makeStatCard("start_battle() Calls", "0", true);
    statRow.appendChild(statTime.card);
    statRow.appendChild(statZoom.card);
    statRow.appendChild(statBattleStarts.card);
    root.appendChild(statRow);

    var banner = el("output", {
      className: "iw-banner",
      "aria-live": "polite",
    });
    root.appendChild(banner);

    function stopPlayback() {
      if (playRafId !== null) {
        cancelAnimationFrame(playRafId);
        playRafId = null;
      }
      state.isPlaying = false;
    }

    function completeCutscene(source) {
      if (state.finished) {
        consoleBox.log(
          "Guard prevented duplicate SceneManager.start_battle() (already finished = true).",
          "amber"
        );
        state.lastEvent = "guarded";
        return;
      }
      state.finished = true;
      state.battleStartCount += 1;
      state.lastEvent = source === "skip" ? "skipped" : "completed";
      consoleBox.log(
        source === "skip"
          ? "ui_cancel -> _anim.seek(5.0, true) -> SceneManager.start_battle() (call #" + state.battleStartCount + ")."
          : "Cutscene reached 5.0s -> SceneManager.start_battle() (call #" + state.battleStartCount + ").",
        "ok"
      );
    }

    function startPlaybackLoop() {
      if (playRafId !== null) return;
      state.isPlaying = true;
      var lastTs = null;

      function tick(ts) {
        if (!state.isPlaying) {
          playRafId = null;
          return;
        }
        if (lastTs === null) lastTs = ts;
        var dt = Math.min(0.05, (ts - lastTs) / 1000);
        lastTs = ts;

        var prev = state.time;
        var next = Math.min(DURATION, prev + dt);

        if (prev < 2.0 && next >= 2.0 && !state.dialogueDone) {
          state.time = 2.0;
          state.pausedAtDialogue = true;
          state.lastEvent = "dialogue_pause";
          stopPlayback();
          timeRange.setValue(2.0);
          consoleBox.log(
            "Call Method Track @ 2.0s: pause_for_dialogue() -> _anim.pause(); awaiting dialogue_finished.",
            "amber"
          );
          render();
          return;
        }

        state.time = Math.round(next * 20) / 20;
        timeRange.setValue(state.time);

        if (next >= DURATION) {
          state.time = DURATION;
          timeRange.setValue(DURATION);
          stopPlayback();
          completeCutscene("play");
          render();
          return;
        }

        render();
        playRafId = requestAnimationFrame(tick);
      }

      playRafId = requestAnimationFrame(tick);
    }

    btnPlayPause.addEventListener("click", function () {
      if (state.pausedAtDialogue) {
        consoleBox.log("Waiting on await dialogue_box.dialogue_finished — click Advance Dialogue to resume.", "amber");
        return;
      }
      if (state.isPlaying) {
        stopPlayback();
        state.lastEvent = "manual_pause";
        consoleBox.log("Paused AnimationPlayer at " + state.time.toFixed(1) + "s.", "sky");
        render();
        return;
      }
      if (state.time >= DURATION) {
        state.time = 0.0;
        state.dialogueDone = false;
        state.pausedAtDialogue = false;
        state.finished = false;
        timeRange.setValue(0.0);
      }
      state.lastEvent = "play";
      consoleBox.log("_anim.play(\"guardian_awakening\") started from " + state.time.toFixed(1) + "s.", "ok");
      startPlaybackLoop();
      render();
    });

    btnStepKf.addEventListener("click", function () {
      stopPlayback();
      var nextKf = DURATION;
      for (var i = 0; i < KEYFRAMES.length; i += 1) {
        if (KEYFRAMES[i] > state.time + 0.01) {
          nextKf = KEYFRAMES[i];
          break;
        }
      }
      if (state.time < 2.0 && nextKf >= 2.0 && !state.dialogueDone) {
        state.time = 2.0;
        state.pausedAtDialogue = true;
        state.lastEvent = "dialogue_pause";
        consoleBox.log("Stepped to Call Method Track @ 2.0s: _anim.pause() + DialogueBox active.", "amber");
      } else if (state.pausedAtDialogue) {
        consoleBox.log("Paused at 2.0s Call Method Track — click Advance Dialogue before stepping past.", "amber");
        render();
        return;
      } else {
        state.time = nextKf;
        state.lastEvent = "step";
        consoleBox.log("Stepped to keyframe " + state.time.toFixed(1) + "s.", "sky");
        if (state.time >= DURATION) {
          completeCutscene("step");
        }
      }
      timeRange.setValue(state.time);
      render();
    });

    btnDialogue.addEventListener("click", function () {
      if (!state.pausedAtDialogue) return;
      state.pausedAtDialogue = false;
      state.dialogueDone = true;
      state.time = 2.1;
      timeRange.setValue(state.time);
      state.lastEvent = "dialogue_resume";
      consoleBox.log("dialogue_box.dialogue_finished emitted -> _anim.play() resuming from 2.0s.", "ok");
      if (!prefersReducedMotion()) {
        startPlaybackLoop();
      }
      render();
    });

    btnSkip.addEventListener("click", function () {
      stopPlayback();
      state.time = DURATION;
      state.pausedAtDialogue = false;
      state.dialogueDone = true;
      timeRange.setValue(DURATION);
      completeCutscene("skip");
      render();
    });

    btnReset.addEventListener("click", function () {
      stopPlayback();
      state.time = 0.0;
      state.pausedAtDialogue = false;
      state.dialogueDone = false;
      state.finished = false;
      state.battleStartCount = 0;
      state.lastEvent = "init";
      timeRange.setValue(0.0);
      consoleBox.clear("Reset AnimationPlayer to RESET track (0.0s, paused).");
      render();
    });

    function computeStageValues(t) {
      // Letterbox height (0..22px): ramps in 0.0-0.6s, out 4.4-5.0s
      var boxFrac = 1.0;
      if (t < 0.6) boxFrac = t / 0.6;
      else if (t > 4.4) boxFrac = Math.max(0, (5.0 - t) / 0.6);
      var barH = boxFrac * 22;

      // Camera zoom (1.0x..1.5x): pans 0.0-1.2s, holds 1.2-4.2s, eases 4.2-5.0s
      var camFrac = 1.0;
      if (t < 1.2) camFrac = t / 1.2;
      else if (t > 4.2) camFrac = Math.max(0, (5.0 - t) / 0.8);
      var zoom = 1.0 + camFrac * 0.5;

      // Boss aura pulse during 0.8s..4.2s
      var glowR = 44;
      var tremorX = 0;
      if (t >= 0.8 && t <= 4.2) {
        var pulse = 0.5 + 0.5 * Math.sin(t * 5.5);
        glowR = 46 + pulse * 14;
        if (!prefersReducedMotion() && !state.pausedAtDialogue && t >= 2.6 && t <= 3.8) {
          tremorX = Math.sin(t * 24) * 2.5;
        }
      }

      return { barH: barH, camFrac: camFrac, zoom: zoom, glowR: glowR, tremorX: tremorX };
    }

    function render() {
      var v = computeStageValues(state.time);

      btnPlayPause.textContent = state.isPlaying ? "Pause" : "Play";
      btnPlayPause.disabled = state.pausedAtDialogue;
      btnDialogue.disabled = !state.pausedAtDialogue;

      if (state.pausedAtDialogue) {
        playStatus.textContent = "Paused @ Dialogue (2.0s)";
        playStatus.className = "iw-pill iw-pill-rose";
      } else if (state.isPlaying) {
        playStatus.textContent = "Playing (" + state.time.toFixed(1) + "s)";
        playStatus.className = "iw-pill iw-pill-emerald";
      } else if (state.finished) {
        playStatus.textContent = "Finished (5.0s)";
        playStatus.className = "iw-pill iw-pill-sky";
      } else {
        playStatus.textContent = "Paused (" + state.time.toFixed(1) + "s)";
        playStatus.className = "iw-pill iw-pill-slate";
      }

      // Stage updates
      letterTop.setAttribute("height", v.barH.toFixed(1));
      letterBot.setAttribute("y", (190 - v.barH).toFixed(1));
      letterBot.setAttribute("height", v.barH.toFixed(1));

      var camX = 14 + v.camFrac * 244;
      var camY = 10 + v.camFrac * 18;
      var camW = 532 - v.camFrac * 282;
      var camH = 170 - v.camFrac * 34;
      camRect.setAttribute("x", camX.toFixed(1));
      camRect.setAttribute("y", camY.toFixed(1));
      camRect.setAttribute("width", camW.toFixed(1));
      camRect.setAttribute("height", camH.toFixed(1));
      camLabel.setAttribute("x", (camX + 8).toFixed(1));
      camLabel.setAttribute("y", (camY + 16).toFixed(1));
      camLabel.textContent = "Camera2D (" + v.zoom.toFixed(2) + "x)";

      guardianGlow.setAttribute("r", v.glowR.toFixed(1));
      guardianGroup.setAttribute("transform", "translate(" + v.tremorX.toFixed(1) + ", 0)");
      dialogueOverlay.setAttribute("opacity", state.pausedAtDialogue ? "1" : "0");

      // Timeline playhead
      var px = timeToX(state.time);
      playhead.setAttribute("x1", px.toFixed(1));
      playhead.setAttribute("x2", px.toFixed(1));

      statTime.valueEl.textContent = state.time.toFixed(1) + "s / 5.0s";
      statZoom.valueEl.textContent = v.zoom.toFixed(2) + "x";
      statBattleStarts.valueEl.textContent = String(state.battleStartCount);

      codePanel.setMeta("t=" + state.time.toFixed(1) + "s | starts=" + state.battleStartCount);
      codePanel.setLines([
        {
          text: "player.set_disabled(true)",
          state: state.time > 0 && !state.finished ? "active" : "",
        },
        {
          text: '_anim.play("guardian_awakening")',
          state: state.isPlaying ? "ok" : "",
        },
        {
          text: "func pause_for_dialogue(speaker, text): _anim.pause()",
          state: state.pausedAtDialogue ? "warn" : "",
        },
        {
          text: "  await dialogue_box.dialogue_finished",
          state: state.pausedAtDialogue ? "warn" : state.lastEvent === "dialogue_resume" ? "ok" : "",
        },
        {
          text: "  _anim.play()  # Resume from 2.0s",
          state: state.lastEvent === "dialogue_resume" ? "ok" : "",
        },
        {
          text: 'if event.is_action_pressed("ui_cancel"): _anim.seek(len, true)',
          state: state.lastEvent === "skipped" ? "active" : "",
        },
        {
          text: "if not _is_playing: return  # Guard against double start_battle()",
          state: state.lastEvent === "guarded" ? "warn" : state.finished ? "ok" : "",
        },
        {
          text: "SceneManager.start_battle(...)  # calls=" + state.battleStartCount,
          state: state.finished ? "ok" : "",
        },
      ]);

      if (state.pausedAtDialogue) {
        banner.textContent =
          "Paused at Call Method Track (2.0s): _anim.pause() is active while DialogueBox awaits dialogue_finished. Click Advance Dialogue to resume.";
      } else if (state.lastEvent === "guarded") {
        banner.textContent =
          "Guarded! _is_playing is already false, so pressing Skip again does NOT double-trigger SceneManager.start_battle().";
      } else if (state.finished) {
        banner.textContent =
          "Cutscene completed at 5.0s -> SceneManager.start_battle() triggered cleanly (" +
          state.battleStartCount +
          " time).";
      } else {
        banner.textContent =
          "Timeline at " +
          state.time.toFixed(1) +
          "s (Camera2D " +
          v.zoom.toFixed(2) +
          "x). Use Play, Step Keyframe, or the scrubber to inspect the 2.0s dialogue pause.";
      }
    }

    render();
  }

  // ─── Mount Registry ───────────────────────────────────────────────────────

  var WIDGETS = {
    "magic-status-lab": mountMagicStatusLab,
    "shader-particle-lab": mountShaderParticleLab,
    "cutscene-timeline-lab": mountCutsceneTimelineLab,
  };

  function initLabsPart3() {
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
    document.addEventListener("DOMContentLoaded", initLabsPart3);
  } else {
    initLabsPart3();
  }
})();
