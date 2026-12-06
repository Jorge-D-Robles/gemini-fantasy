// Restore sidebar scroll position across page navigations
(function () {
  var sidebar = document.getElementById("sidebar");
  if (!sidebar) return;

  var saved = sessionStorage.getItem("sidebar-scroll");
  if (saved) sidebar.scrollTop = parseInt(saved, 10);

  window.addEventListener("beforeunload", function () {
    sessionStorage.setItem("sidebar-scroll", sidebar.scrollTop);
  });
})();

// Mobile navigation toggle
(function () {
  var toggle = document.getElementById("menu-toggle");
  var sidebar = document.getElementById("sidebar");
  var overlay = document.getElementById("sidebar-overlay");

  if (!toggle || !sidebar || !overlay) return;

  function openMenu() {
    sidebar.classList.remove("-translate-x-full");
    overlay.classList.remove("hidden");
    document.body.style.overflow = "hidden";
  }

  function closeMenu() {
    sidebar.classList.add("-translate-x-full");
    overlay.classList.add("hidden");
    document.body.style.overflow = "";
  }

  toggle.addEventListener("click", function () {
    var isOpen = !sidebar.classList.contains("-translate-x-full");
    if (isOpen) {
      closeMenu();
    } else {
      openMenu();
    }
  });

  overlay.addEventListener("click", closeMenu);
})();

// Scroll to top button
(function () {
  var btn = document.getElementById("scroll-top");
  if (!btn) return;

  window.addEventListener("scroll", function () {
    if (window.scrollY > 400) {
      btn.classList.add("visible");
    } else {
      btn.classList.remove("visible");
    }
  });

  btn.addEventListener("click", function () {
    window.scrollTo({ top: 0, behavior: "smooth" });
  });
})();

// Unified "On This Page" scroll spy, desktop landscape rail sync, and portrait/mobile floating sheet
(function () {
  var SVG_NS = "http://www.w3.org/2000/svg";
  var sourceLinks = document.querySelectorAll(".toc-rail .toc-link");
  if (sourceLinks.length === 0) sourceLinks = document.querySelectorAll(".toc .toc-link");
  if (sourceLinks.length === 0) return;

  var sections = [];
  var seenIds = {};
  sourceLinks.forEach(function (link) {
    var href = link.getAttribute("href") || "";
    var id = href.slice(1);
    if (!id || seenIds[id]) return;
    var headingEl = document.getElementById(id);
    if (headingEl) {
      seenIds[id] = true;
      sections.push({ id: id, text: link.textContent.trim(), el: headingEl });
    }
  });
  if (sections.length === 0) return;

  // Build floating portrait/mobile pill + native <dialog> bottom sheet
  var fab = document.createElement("button");
  fab.id = "toc-fab";
  fab.type = "button";
  fab.className = "toc-fab";
  fab.setAttribute("aria-haspopup", "dialog");
  fab.setAttribute("aria-controls", "toc-sheet");
  fab.setAttribute("aria-expanded", "false");

  var icon = document.createElementNS(SVG_NS, "svg");
  icon.setAttribute("width", "16");
  icon.setAttribute("height", "16");
  icon.setAttribute("viewBox", "0 0 24 24");
  icon.setAttribute("fill", "none");
  icon.setAttribute("stroke", "currentColor");
  icon.setAttribute("stroke-width", "2");
  icon.setAttribute("aria-hidden", "true");
  var iconPath = document.createElementNS(SVG_NS, "path");
  iconPath.setAttribute("stroke-linecap", "round");
  iconPath.setAttribute("stroke-linejoin", "round");
  iconPath.setAttribute("d", "M4 6h16M4 12h12M4 18h8");
  icon.appendChild(iconPath);

  var fabLabel = document.createElement("span");
  fabLabel.className = "toc-fab-label";
  fabLabel.textContent = "On This Page";

  var fabSep = document.createElement("span");
  fabSep.className = "toc-fab-sep";
  fabSep.setAttribute("aria-hidden", "true");
  fabSep.textContent = "·";

  var fabCurrent = document.createElement("span");
  fabCurrent.className = "toc-fab-current";
  fabCurrent.textContent = sections[0].text;

  fab.appendChild(icon);
  fab.appendChild(fabLabel);
  fab.appendChild(fabSep);
  fab.appendChild(fabCurrent);

  var sheet = document.createElement("dialog");
  sheet.id = "toc-sheet";
  sheet.className = "toc-sheet";
  sheet.setAttribute("closedby", "any");
  sheet.setAttribute("aria-labelledby", "toc-sheet-title");

  var sheetHeader = document.createElement("div");
  sheetHeader.className = "toc-sheet-header";

  var sheetTitle = document.createElement("h2");
  sheetTitle.id = "toc-sheet-title";
  sheetTitle.className = "toc-sheet-title";
  sheetTitle.textContent = "On This Page";

  var closeForm = document.createElement("form");
  closeForm.setAttribute("method", "dialog");
  var closeBtn = document.createElement("button");
  closeBtn.type = "submit";
  closeBtn.className = "lightbox-close";
  closeBtn.textContent = "Close";
  closeForm.appendChild(closeBtn);

  sheetHeader.appendChild(sheetTitle);
  sheetHeader.appendChild(closeForm);

  var sheetList = document.createElement("ul");
  sheetList.className = "toc-sheet-list";

  sections.forEach(function (sec) {
    var li = document.createElement("li");
    var a = document.createElement("a");
    a.className = "toc-link";
    a.href = "#" + sec.id;
    a.textContent = sec.text;
    a.addEventListener("click", function () {
      if (sheet.open) sheet.close();
    });
    li.appendChild(a);
    sheetList.appendChild(li);
  });

  sheet.appendChild(sheetHeader);
  sheet.appendChild(sheetList);
  document.body.appendChild(fab);
  document.body.appendChild(sheet);

  // Fallback for browsers without <dialog closedby="any"> support (e.g. Safari)
  if (!("closedBy" in HTMLDialogElement.prototype)) {
    sheet.addEventListener("click", function (event) {
      if (event.target !== sheet) return;
      var rect = sheet.getBoundingClientRect();
      var isDialogContent = (
        rect.top <= event.clientY &&
        event.clientY <= rect.top + rect.height &&
        rect.left <= event.clientX &&
        event.clientX <= rect.left + rect.width
      );
      if (isDialogContent) return;
      sheet.close();
    });
  }

  fab.addEventListener("click", function () {
    sheet.showModal();
    fab.setAttribute("aria-expanded", "true");
    var activeSheetLink = sheetList.querySelector(".toc-link.active");
    if (activeSheetLink) {
      activeSheetLink.scrollIntoView({ block: "nearest" });
    }
  });

  sheet.addEventListener("close", function () {
    fab.setAttribute("aria-expanded", "false");
  });

  var allLinks = document.querySelectorAll(".toc-link");
  var railEl = document.querySelector(".toc-rail");
  var activeId = null;

  function setActive(id) {
    if (!id || id === activeId) return;
    activeId = id;
    var activeText = "";

    allLinks.forEach(function (link) {
      var match = link.getAttribute("href") === "#" + id;
      if (match) {
        link.classList.add("active");
        link.setAttribute("aria-current", "location");
        if (!activeText) activeText = link.textContent.trim();
      } else {
        link.classList.remove("active");
        link.removeAttribute("aria-current");
      }
    });

    if (activeText) fabCurrent.textContent = activeText;

    if (railEl && railEl.offsetParent !== null) {
      var activeRailLink = railEl.querySelector(".toc-link.active");
      if (activeRailLink) {
        var rTop = activeRailLink.offsetTop;
        var rBottom = rTop + activeRailLink.offsetHeight;
        if (rTop < railEl.scrollTop || rBottom > railEl.scrollTop + railEl.clientHeight) {
          railEl.scrollTop = Math.max(0, rTop - railEl.clientHeight / 2);
        }
      }
    }
  }

  function updateActiveFromScroll() {
    var picked = sections[0].id;
    var atBottom = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4;
    if (atBottom) {
      picked = sections[sections.length - 1].id;
    } else {
      for (var i = 0; i < sections.length; i += 1) {
        if (sections[i].el.getBoundingClientRect().top <= 120) {
          picked = sections[i].id;
        } else {
          break;
        }
      }
    }
    setActive(picked);
  }

  var ticking = false;
  window.addEventListener(
    "scroll",
    function () {
      if (ticking) return;
      ticking = true;
      window.requestAnimationFrame(function () {
        ticking = false;
        updateActiveFromScroll();
      });
    },
    { passive: true }
  );

  updateActiveFromScroll();
})();

// Code block copy buttons
(function () {
  var blocks = document.querySelectorAll("pre");

  blocks.forEach(function (pre) {
    var wrapper = document.createElement("div");
    wrapper.className = "code-block-wrapper";
    pre.parentNode.insertBefore(wrapper, pre);
    wrapper.appendChild(pre);

    var btn = document.createElement("button");
    btn.className = "copy-btn";
    btn.textContent = "Copy";
    btn.setAttribute("aria-label", "Copy code to clipboard");
    wrapper.appendChild(btn);

    btn.addEventListener("click", function () {
      var code = pre.querySelector("code");
      var text = code ? code.textContent : pre.textContent;

      navigator.clipboard.writeText(text).then(function () {
        btn.textContent = "Copied!";
        btn.classList.add("copied");
        setTimeout(function () {
          btn.textContent = "Copy";
          btn.classList.remove("copied");
        }, 2000);
      });
    });
  });
})();

// Search modal — full-text search across all tutorial sections
(function () {
  var modal = document.getElementById("search-modal");
  var input = document.getElementById("search-input");
  var results = document.getElementById("search-results");
  var trigger = document.getElementById("search-trigger");
  var data = window.__SEARCH_DATA__ || [];

  if (!modal || !input || !results) return;

  // Build unique module list for empty-query display
  var modules = [];
  var seen = {};
  data.forEach(function (entry) {
    if (!seen[entry.m]) {
      seen[entry.m] = true;
      modules.push({ num: entry.m, title: entry.t, slug: entry.s });
    }
  });

  var activeIndex = -1;
  var resultEls = [];
  var resultData = [];

  function esc(str) {
    return str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  function open() {
    modal.classList.remove("hidden");
    input.value = "";
    activeIndex = -1;
    renderModules();
    setTimeout(function () { input.focus(); }, 50);
    document.body.style.overflow = "hidden";
  }

  function close() {
    modal.classList.add("hidden");
    document.body.style.overflow = "";
  }

  function navigate(url) {
    window.location.href = url;
  }

  // Render module list when query is empty
  function renderModules() {
    resultEls = [];
    resultData = [];
    results.innerHTML = "";
    modules.forEach(function (m, i) {
      var url = m.slug + ".html";
      var a = document.createElement("a");
      a.href = url;
      a.className = "search-result" + (i === activeIndex ? " active" : "");
      a.innerHTML =
        '<span class="search-result-num">' + String(m.num).padStart(2, "0") + "</span>" +
        '<span class="search-result-title">' + esc(m.title) + "</span>";
      a.addEventListener("mouseenter", function () { activeIndex = i; updateActive(); });
      a.addEventListener("click", function (e) { e.preventDefault(); navigate(url); });
      resultEls.push(a);
      resultData.push({ url: url });
      results.appendChild(a);
    });
  }

  // Extract a context snippet around the match
  function snippet(text, query, matchIndex) {
    var pad = 40;
    var start = Math.max(0, matchIndex - pad);
    var end = Math.min(text.length, matchIndex + query.length + pad);
    var s = "";
    if (start > 0) s += "\u2026";
    s += text.slice(start, end);
    if (end < text.length) s += "\u2026";
    return highlight(s, query);
  }

  // Highlight first occurrence of query in text
  function highlight(text, query) {
    var lower = text.toLowerCase();
    var idx = lower.indexOf(query);
    if (idx < 0) return esc(text);
    return esc(text.slice(0, idx)) +
      "<mark>" + esc(text.slice(idx, idx + query.length)) + "</mark>" +
      esc(text.slice(idx + query.length));
  }

  // Full-text search
  function search(query) {
    if (!query) { renderModules(); return; }
    var q = query.toLowerCase();
    var matches = [];

    data.forEach(function (entry) {
      var hIdx = entry.h.toLowerCase().indexOf(q);
      var xIdx = entry.x.toLowerCase().indexOf(q);
      if (hIdx < 0 && xIdx < 0) return;

      var score = 0;
      var snip = "";
      if (hIdx >= 0) {
        score = 10;
        snip = highlight(entry.h, q);
      }
      if (xIdx >= 0) {
        if (hIdx < 0) score = 1;
        snip = snippet(entry.x, q, xIdx);
      }

      matches.push({
        m: entry.m, t: entry.t, s: entry.s,
        h: entry.h, a: entry.a,
        url: entry.s + ".html" + (entry.a ? "#" + entry.a : ""),
        snip: snip, score: score,
      });
    });

    matches.sort(function (a, b) {
      if (b.score !== a.score) return b.score - a.score;
      return a.m - b.m;
    });
    matches = matches.slice(0, 50);
    renderSections(matches, q);
  }

  function renderSections(matches, query) {
    resultEls = [];
    resultData = [];
    results.innerHTML = "";

    if (matches.length === 0) {
      var empty = document.createElement("div");
      empty.className = "search-empty";
      empty.textContent = "No results for \u201c" + query + "\u201d";
      results.appendChild(empty);
      return;
    }

    var lastMod = -1;
    matches.forEach(function (match, i) {
      if (match.m !== lastMod) {
        var header = document.createElement("div");
        header.className = "search-module-header";
        header.textContent = "Module " + String(match.m).padStart(2, "0") + ": " + match.t;
        results.appendChild(header);
        lastMod = match.m;
      }

      var a = document.createElement("a");
      a.href = match.url;
      a.className = "search-section-result" + (i === activeIndex ? " active" : "");
      a.innerHTML =
        '<span class="search-section-heading">' + esc(match.h) + "</span>" +
        '<span class="search-section-snippet">' + match.snip + "</span>";
      a.addEventListener("mouseenter", function () { activeIndex = i; updateActive(); });
      a.addEventListener("click", function (e) { e.preventDefault(); navigate(match.url); });
      resultEls.push(a);
      resultData.push({ url: match.url });
      results.appendChild(a);
    });

    activeIndex = 0;
    updateActive();
  }

  function updateActive() {
    resultEls.forEach(function (el, i) {
      if (i === activeIndex) {
        el.classList.add("active");
        el.scrollIntoView({ block: "nearest" });
      } else {
        el.classList.remove("active");
      }
    });
  }

  input.addEventListener("input", function () {
    search(input.value.trim());
  });

  input.addEventListener("keydown", function (e) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      activeIndex = Math.min(activeIndex + 1, resultEls.length - 1);
      updateActive();
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      activeIndex = Math.max(activeIndex - 1, 0);
      updateActive();
    } else if (e.key === "Enter" && activeIndex >= 0 && resultData[activeIndex]) {
      e.preventDefault();
      navigate(resultData[activeIndex].url);
    } else if (e.key === "Escape") {
      close();
    }
  });

  modal.querySelector(".search-backdrop").addEventListener("click", close);

  if (trigger) {
    trigger.addEventListener("click", open);
  }

  document.addEventListener("keydown", function (e) {
    if ((e.metaKey || e.ctrlKey) && e.key === "k") {
      e.preventDefault();
      if (modal.classList.contains("hidden")) { open(); } else { close(); }
    }
  });
})();

// Native <dialog> Lightbox for standalone figure images
(function () {
  var imgs = document.querySelectorAll(".prose figure img");
  var standalone = [];
  imgs.forEach(function (img) {
    if (!img.closest("a")) standalone.push(img);
  });
  if (standalone.length === 0) return;

  var dialog = document.createElement("dialog");
  dialog.id = "image-lightbox";
  dialog.className = "lightbox-dialog";
  dialog.setAttribute("closedby", "any");
  dialog.setAttribute("aria-labelledby", "lightbox-caption");

  var header = document.createElement("div");
  header.className = "lightbox-header";

  var captionEl = document.createElement("p");
  captionEl.id = "lightbox-caption";
  captionEl.className = "lightbox-caption";

  var form = document.createElement("form");
  form.setAttribute("method", "dialog");

  var closeBtn = document.createElement("button");
  closeBtn.type = "submit";
  closeBtn.className = "lightbox-close";
  closeBtn.textContent = "Close";
  form.appendChild(closeBtn);

  header.appendChild(captionEl);
  header.appendChild(form);

  var fullImg = document.createElement("img");
  fullImg.className = "lightbox-img";
  fullImg.alt = "";

  dialog.appendChild(header);
  dialog.appendChild(fullImg);
  document.body.appendChild(dialog);

  // Fallback for browsers without <dialog closedby="any"> support (e.g. Safari)
  if (!("closedBy" in HTMLDialogElement.prototype)) {
    dialog.addEventListener("click", function (event) {
      if (event.target !== dialog) return;
      var rect = dialog.getBoundingClientRect();
      var isDialogContent = (
        rect.top <= event.clientY &&
        event.clientY <= rect.top + rect.height &&
        rect.left <= event.clientX &&
        event.clientX <= rect.left + rect.width
      );
      if (isDialogContent) return;
      dialog.close();
    });
  }

  function openLightbox(sourceImg) {
    var fig = sourceImg.closest("figure");
    var figCap = fig ? fig.querySelector("figcaption") : null;
    var labelText = (figCap && figCap.textContent.trim()) || sourceImg.alt || "Enlarged diagram";
    fullImg.src = sourceImg.currentSrc || sourceImg.src;
    fullImg.alt = sourceImg.alt || labelText;
    captionEl.textContent = labelText;
    dialog.showModal();
  }

  standalone.forEach(function (img) {
    img.tabIndex = 0;
    img.setAttribute("role", "button");
    img.setAttribute("aria-label", "Enlarge image: " + (img.alt || "illustration"));
    img.addEventListener("click", function () { openLightbox(img); });
    img.addEventListener("keydown", function (e) {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        openLightbox(img);
      }
    });
  });
})();

// Client-side article font size switcher (persisted via localStorage)
(function () {
  var decBtn = document.getElementById("font-decrease");
  var incBtn = document.getElementById("font-increase");
  var resetBtn = document.getElementById("font-reset");
  var liveEl = document.getElementById("font-size-live");
  if (!decBtn || !incBtn || !resetBtn) return;

  var STORAGE_KEY = "tutorial-font-scale";
  var STEPS = [0.85, 0.925, 1, 1.075, 1.15, 1.25, 1.35];
  var DEFAULT_INDEX = 2;

  function nearestStepIndex(val) {
    if (!Number.isFinite(val)) return DEFAULT_INDEX;
    var bestIdx = DEFAULT_INDEX;
    var bestDiff = Infinity;
    STEPS.forEach(function (step, i) {
      var diff = Math.abs(step - val);
      if (diff < bestDiff) {
        bestDiff = diff;
        bestIdx = i;
      }
    });
    return bestIdx;
  }

  var currentIndex = DEFAULT_INDEX;
  try {
    var saved = parseFloat(localStorage.getItem(STORAGE_KEY) || "");
    currentIndex = nearestStepIndex(saved);
  } catch (e) {}

  function applyScale(index, announce) {
    currentIndex = Math.max(0, Math.min(STEPS.length - 1, index));
    var scale = STEPS[currentIndex];
    var pct = Math.round(scale * 100);

    if (scale === 1) {
      document.documentElement.style.removeProperty("--prose-scale");
    } else {
      document.documentElement.style.setProperty("--prose-scale", String(scale));
    }

    try {
      if (scale === 1) {
        localStorage.removeItem(STORAGE_KEY);
      } else {
        localStorage.setItem(STORAGE_KEY, String(scale));
      }
    } catch (e) {}

    resetBtn.textContent = pct + "%";
    resetBtn.setAttribute("aria-pressed", scale === 1 ? "true" : "false");
    resetBtn.setAttribute("aria-label", "Text size " + pct + "%, click to reset to 100%");
    decBtn.disabled = currentIndex <= 0;
    incBtn.disabled = currentIndex >= STEPS.length - 1;

    if (announce && liveEl) {
      liveEl.textContent = "Article text size " + pct + "%";
    }
  }

  decBtn.addEventListener("click", function () {
    applyScale(currentIndex - 1, true);
  });

  incBtn.addEventListener("click", function () {
    applyScale(currentIndex + 1, true);
  });

  resetBtn.addEventListener("click", function () {
    applyScale(DEFAULT_INDEX, true);
  });

  applyScale(currentIndex, false);
})();
