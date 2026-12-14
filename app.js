(() => {
  const COMPANIES = window.CES2027_COMPANIES || [];
  const STATS = window.CES2027_STATS || {};
  const PAGE_SIZE = 60;
  const STORAGE_KEY_SAVED = "ces2027_saved_ids_v1";
  const STORAGE_KEY_THEME = "ces2027_theme_v1";

  const state = {
    query: "",
    region: "all",       // all | domestic | international
    cat: "all",          // all | both | Robotics | Artificial Intelligence
    campus: "all",
    country: "all",
    sector: "all",
    spotlightOnly: false,
    savedOnly: false,
    sort: "recommended",
    view: "grid",        // grid | list
    limit: PAGE_SIZE,
    savedIds: new Set(JSON.parse(localStorage.getItem(STORAGE_KEY_SAVED) || "[]")),
  };

  // Precompute searchable string for blazing-fast filtering across 1,743 companies
  const INDEXED = COMPANIES.map((c) => {
    const searchBlob = [
      c.name,
      c.zhName,
      c.country,
      c.campus,
      c.location,
      ...(c.booths || []),
      ...(c.halls || []),
      ...(c.categories || []),
      ...(c.sectors || []),
      ...(c.products || []),
      c.zhSummary,
      c.desc,
      c.website,
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();
    return { ...c, _blob: searchBlob };
  });

  // DOM refs
  const els = {
    statsGrid: document.getElementById("statsGrid"),
    searchInput: document.getElementById("searchInput"),
    btnClearSearch: document.getElementById("btnClearSearch"),
    toggleSpotlight: document.getElementById("toggleSpotlight"),
    spotlightCount: document.getElementById("spotlightCount"),
    toggleSavedOnly: document.getElementById("toggleSavedOnly"),
    campusSelect: document.getElementById("campusSelect"),
    countrySelect: document.getElementById("countrySelect"),
    sortSelect: document.getElementById("sortSelect"),
    sectorBar: document.getElementById("sectorBar"),
    viewGrid: document.getElementById("viewGrid"),
    viewList: document.getElementById("viewList"),
    resultsSummary: document.getElementById("resultsSummary"),
    btnResetFilters: document.getElementById("btnResetFilters"),
    btnEmptyReset: document.getElementById("btnEmptyReset"),
    companyGrid: document.getElementById("companyGrid"),
    emptyState: document.getElementById("emptyState"),
    loadMoreWrap: document.getElementById("loadMoreWrap"),
    btnLoadMore: document.getElementById("btnLoadMore"),
    loadMoreInfo: document.getElementById("loadMoreInfo"),
    detailModal: document.getElementById("detailModal"),
    modalBody: document.getElementById("modalBody"),
    btnCloseModal: document.getElementById("btnCloseModal"),
    savedDrawer: document.getElementById("savedDrawer"),
    savedDrawerBody: document.getElementById("savedDrawerBody"),
    btnSavedDrawer: document.getElementById("btnSavedDrawer"),
    btnCloseDrawer: document.getElementById("btnCloseDrawer"),
    savedCountBadge: document.getElementById("savedCountBadge"),
    btnExportCsv: document.getElementById("btnExportCsv"),
    btnExportSavedCsv: document.getElementById("btnExportSavedCsv"),
    btnClearSaved: document.getElementById("btnClearSaved"),
    btnTheme: document.getElementById("btnTheme"),
  };

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function highlightText(text, tokens) {
    const safe = escapeHtml(text);
    if (!tokens || !tokens.length || !safe) return safe;
    let out = safe;
    for (const tok of tokens) {
      if (tok.length < 1) continue;
      const esc = tok.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      out = out.replace(new RegExp(`(${esc})`, "gi"), "<mark>$1</mark>");
    }
    return out;
  }

  function hashColor(str) {
    const palette = ["#2563eb", "#7c3aed", "#059669", "#d97706", "#dc2626", "#0891b2", "#4f46e5", "#be185d"];
    let h = 0;
    for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) >>> 0;
    return palette[h % palette.length];
  }

  function getInitials(name) {
    const parts = String(name || "?").trim().split(/\s+/);
    if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
    return String(name || "?").slice(0, 2).toUpperCase();
  }

  function renderLogo(c, large = false) {
    const cls = large ? "modal-logo" : "logo-box";
    const bg = hashColor(c.name);
    const initials = escapeHtml(getInitials(c.name));
    if (c.logo) {
      return `
        <div class="${cls}">
          <img src="${escapeHtml(c.logo)}" alt="${escapeHtml(c.name)} logo" loading="lazy"
               onerror="this.style.display='none';this.nextElementSibling.style.display='flex';" />
          <div class="logo-fallback" style="display:none;background:${bg}">${initials}</div>
        </div>`;
    }
    return `
      <div class="${cls}">
        <div class="logo-fallback" style="background:${bg}">${initials}</div>
      </div>`;
  }

  function persistSaved() {
    localStorage.setItem(STORAGE_KEY_SAVED, JSON.stringify([...state.savedIds]));
    els.savedCountBadge.textContent = state.savedIds.size;
  }

  function toggleSave(id) {
    if (state.savedIds.has(id)) {
      state.savedIds.delete(id);
    } else {
      state.savedIds.add(id);
    }
    persistSaved();
    render();
    if (!els.savedDrawer.classList.contains("hidden")) renderDrawer();
  }

  // Init Hero Stats
  function initStats() {
    const cards = [
      { label: "Robotics & AI 总计", num: STATS.total, action: () => resetAll() },
      { label: "Robotics 机器人", num: STATS.robotics, action: () => { resetAll(); setCat("Robotics"); } },
      { label: "Artificial Intelligence", num: STATS.ai, action: () => { resetAll(); setCat("Artificial Intelligence"); } },
      { label: "Robotics + AI 双标签", num: STATS.both, action: () => { resetAll(); setCat("both"); } },
      { label: "🇨🇳 国内 / 华企", num: STATS.domestic, action: () => { resetAll(); setRegion("domestic"); } },
      { label: "🌍 海外公司", num: STATS.international, action: () => { resetAll(); setRegion("international"); } },
      { label: "✨ 重点深度整理", num: STATS.spotlight, action: () => { resetAll(); state.spotlightOnly = true; els.toggleSpotlight.classList.add("active"); render(); } },
    ];
    els.statsGrid.innerHTML = cards
      .map(
        (c, idx) => `
      <div class="stat-card" data-stat-idx="${idx}">
        <div class="stat-num">${Number(c.num || 0).toLocaleString()}</div>
        <div class="stat-label">${escapeHtml(c.label)}</div>
      </div>`
      )
      .join("");
    els.statsGrid.querySelectorAll(".stat-card").forEach((el) => {
      el.addEventListener("click", () => cards[Number(el.dataset.statIdx)].action());
    });
    els.spotlightCount.textContent = STATS.spotlight || 0;
  }

  // Init Dropdowns & Sector Pills
  function initFacets() {
    const campusCounts = new Map();
    const countryCounts = new Map();
    const sectorCounts = new Map();

    for (const c of INDEXED) {
      campusCounts.set(c.campus, (campusCounts.get(c.campus) || 0) + 1);
      countryCounts.set(c.country, (countryCounts.get(c.country) || 0) + 1);
      for (const s of c.sectors || []) {
        sectorCounts.set(s, (sectorCounts.get(s) || 0) + 1);
      }
    }

    const campuses = [...campusCounts.entries()].sort((a, b) => b[1] - a[1]);
    for (const [name, cnt] of campuses) {
      const opt = document.createElement("option");
      opt.value = name;
      opt.textContent = `${name} (${cnt})`;
      els.campusSelect.appendChild(opt);
    }

    const countries = [...countryCounts.entries()].sort((a, b) => b[1] - a[1]);
    for (const [name, cnt] of countries) {
      const opt = document.createElement("option");
      opt.value = name;
      opt.textContent = `${name} (${cnt})`;
      els.countrySelect.appendChild(opt);
    }

    const sectorOrder = [
      "人形机器人",
      "具身智能",
      "灵巧手/核心部件",
      "四足/移动机器人",
      "服务/家用机器人",
      "工业/特种机器人",
      "自动驾驶/激光雷达",
      "AI芯片/算力",
      "AI硬件/XR/穿戴",
      "大模型/AI软件",
      "医疗/康复机器人",
    ];
    const pills = [
      { key: "all", label: "全部细分赛道" },
      ...sectorOrder
        .filter((s) => sectorCounts.has(s))
        .map((s) => ({ key: s, label: `${s} (${sectorCounts.get(s)})` })),
    ];
    els.sectorBar.innerHTML = pills
      .map(
        (p) =>
          `<button class="sector-pill ${p.key === "all" ? "active" : ""}" data-sector="${escapeHtml(p.key)}" type="button">${escapeHtml(p.label)}</button>`
      )
      .join("");
    els.sectorBar.querySelectorAll(".sector-pill").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.sector = btn.dataset.sector;
        state.limit = PAGE_SIZE;
        els.sectorBar.querySelectorAll(".sector-pill").forEach((b) => b.classList.toggle("active", b === btn));
        render();
      });
    });
  }

  function getFiltered() {
    const tokens = state.query
      .trim()
      .toLowerCase()
      .split(/\s+/)
      .filter(Boolean);

    let list = INDEXED.filter((c) => {
      if (state.region !== "all" && c.region !== state.region) return false;
      if (state.cat === "both" && c.categories.length < 2) return false;
      if ((state.cat === "Robotics" || state.cat === "Artificial Intelligence") && !c.categories.includes(state.cat)) return false;
      if (state.campus !== "all" && c.campus !== state.campus) return false;
      if (state.country !== "all" && c.country !== state.country) return false;
      if (state.sector !== "all" && !(c.sectors || []).includes(state.sector)) return false;
      if (state.spotlightOnly && !c.spotlight) return false;
      if (state.savedOnly && !state.savedIds.has(c.id)) return false;
      if (tokens.length) {
        for (const t of tokens) {
          if (!c._blob.includes(t)) return false;
        }
      }
      return true;
    });

    if (state.sort === "name_asc") {
      list = [...list].sort((a, b) => a.name.localeCompare(b.name));
    } else if (state.sort === "name_desc") {
      list = [...list].sort((a, b) => b.name.localeCompare(a.name));
    } else if (state.sort === "booth") {
      list = [...list].sort((a, b) => (a.location || "").localeCompare(b.location || "", undefined, { numeric: true }));
    }
    return { list, tokens };
  }

  function hasActiveFilters() {
    return (
      state.query.trim() !== "" ||
      state.region !== "all" ||
      state.cat !== "all" ||
      state.campus !== "all" ||
      state.country !== "all" ||
      state.sector !== "all" ||
      state.spotlightOnly ||
      state.savedOnly
    );
  }

  function renderCard(c, tokens) {
    const isSaved = state.savedIds.has(c.id);
    const catBadges = c.categories
      .map((cat) =>
        cat === "Robotics"
          ? `<span class="badge badge-robotics">Robotics</span>`
          : `<span class="badge badge-ai">AI</span>`
      )
      .join("");

    const regionBadge =
      c.region === "domestic"
        ? `<span class="badge badge-domestic">🇨🇳 ${escapeHtml(c.country)}</span>`
        : `<span class="badge badge-country">🌍 ${escapeHtml(c.country)}</span>`;

    const sectorBadges = (c.sectors || [])
      .slice(0, 2)
      .map((s) => `<span class="badge badge-sector">${escapeHtml(s)}</span>`)
      .join("");

    const spotlightBadge = c.spotlight ? `<span class="badge badge-spotlight">✨ 重点</span>` : "";

    const summaryText = c.zhSummary || c.desc || "暂无官方简介，可点击 CES 官方页查看详情。";
    const productsHtml =
      c.products && c.products.length
        ? `<div class="products-row">${c.products
            .slice(0, 4)
            .map((p) => `<span class="product-tag">🔹 ${highlightText(p, tokens)}</span>`)
            .join("")}</div>`
        : "";

    const webLink = c.website
      ? `<a class="card-link" href="${escapeHtml(c.website)}" target="_blank" rel="noopener noreferrer" onclick="event.stopPropagation()">🌐 公司官网 ↗</a>`
      : "";

    return `
      <article class="card ${c.spotlight ? "spotlight" : ""}" data-id="${escapeHtml(c.id)}">
        <div class="card-head">
          ${renderLogo(c)}
          <div class="title-col">
            <div class="name-row">
              <div>
                <div class="company-en">${highlightText(c.name, tokens)}</div>
                ${c.zhName ? `<div class="company-zh">${highlightText(c.zhName, tokens)}</div>` : ""}
              </div>
              <button class="star-btn ${isSaved ? "saved" : ""}" data-star-id="${escapeHtml(c.id)}" type="button" title="${isSaved ? "移出逛展清单" : "加入逛展清单"}" onclick="event.stopPropagation()">
                ${isSaved ? "★" : "☆"}
              </button>
            </div>
          </div>
        </div>

        <div class="location-line" title="${escapeHtml(c.location)}">
          <span>📍</span>
          <span>${highlightText(c.location, tokens)}</span>
        </div>

        <div class="badges-row">
          ${spotlightBadge}
          ${regionBadge}
          ${catBadges}
          ${sectorBadges}
        </div>

        <p class="card-desc">${highlightText(summaryText, tokens)}</p>
        ${productsHtml}

        <div class="card-foot">
          <div class="card-links">
            ${webLink}
            <a class="card-link secondary" href="${escapeHtml(c.cesUrl)}" target="_blank" rel="noopener noreferrer" onclick="event.stopPropagation()">🏛️ CES 官方页 ↗</a>
          </div>
          <span class="detail-hint">点击查看详情 →</span>
        </div>
      </article>`;
  }

  let currentFiltered = [];

  function render() {
    const { list, tokens } = getFiltered();
    currentFiltered = list;

    els.btnResetFilters.classList.toggle("hidden", !hasActiveFilters());
    els.btnClearSearch.classList.toggle("hidden", !state.query);

    els.resultsSummary.innerHTML = `共找到 <strong>${list.length.toLocaleString()}</strong> 家参展公司（总库 ${INDEXED.length.toLocaleString()} 家）`;

    if (list.length === 0) {
      els.companyGrid.innerHTML = "";
      els.emptyState.classList.remove("hidden");
      els.loadMoreWrap.classList.add("hidden");
      return;
    }

    els.emptyState.classList.add("hidden");
    const slice = list.slice(0, state.limit);
    els.companyGrid.classList.toggle("list-view", state.view === "list");
    els.companyGrid.innerHTML = slice.map((c) => renderCard(c, tokens)).join("");

    // Bind card clicks & star clicks
    els.companyGrid.querySelectorAll(".card").forEach((cardEl) => {
      cardEl.addEventListener("click", () => openModal(cardEl.dataset.id));
    });
    els.companyGrid.querySelectorAll(".star-btn").forEach((btn) => {
      btn.addEventListener("click", () => toggleSave(btn.dataset.starId));
    });

    if (list.length > slice.length) {
      els.loadMoreWrap.classList.remove("hidden");
      els.loadMoreInfo.textContent = `已显示 ${slice.length} / ${list.length} 家`;
    } else {
      els.loadMoreWrap.classList.add("hidden");
    }
  }

  function openModal(id) {
    const c = INDEXED.find((x) => x.id === id);
    if (!c) return;
    const isSaved = state.savedIds.has(c.id);
    const boothsFull = c.booths && c.booths.length ? c.booths.join(", ") : "待定 / 见官方页";
    const hallsFull = c.halls && c.halls.length ? c.halls.join(" · ") : "待定";

    els.modalBody.innerHTML = `
      <div class="modal-header">
        ${renderLogo(c, true)}
        <div>
          <h2 id="modalTitle" style="margin:0;font-size:20px;line-height:1.3;">${escapeHtml(c.name)}</h2>
          ${c.zhName ? `<div class="company-zh" style="font-size:15px;margin-top:4px;">${escapeHtml(c.zhName)}</div>` : ""}
          <div class="badges-row" style="margin-top:8px;">
            ${c.spotlight ? `<span class="badge badge-spotlight">✨ 重点整理</span>` : ""}
            ${c.featured ? `<span class="badge badge-spotlight">🏆 CES 官方 Featured</span>` : ""}
            <span class="badge ${c.region === "domestic" ? "badge-domestic" : "badge-country"}">${c.region === "domestic" ? "🇨🇳" : "🌍"} ${escapeHtml(c.country)}</span>
            ${c.categories.map((cat) => `<span class="badge ${cat === "Robotics" ? "badge-robotics" : "badge-ai"}">${escapeHtml(cat)}</span>`).join("")}
            ${(c.sectors || []).map((s) => `<span class="badge badge-sector">${escapeHtml(s)}</span>`).join("")}
          </div>
        </div>
      </div>

      <div class="modal-section">
        <h4>📍 CES 2027 展会位置</h4>
        <div style="font-size:14.5px;font-weight:600;">${escapeHtml(hallsFull)}</div>
        <div style="font-size:13.5px;color:var(--text-secondary);margin-top:4px;">展位号：<strong>${escapeHtml(boothsFull)}</strong></div>
      </div>

      ${
        c.zhSummary
          ? `<div class="modal-section">
              <h4>🇨🇳 中文公司简介</h4>
              <p style="margin:0;font-size:14px;">${escapeHtml(c.zhSummary)}</p>
            </div>`
          : ""
      }

      ${
        c.products && c.products.length
          ? `<div class="modal-section">
              <h4>🚀 代表产品与技术</h4>
              <div class="products-row">
                ${c.products.map((p) => `<span class="product-tag" style="font-size:13px;padding:4px 10px;">🔹 ${escapeHtml(p)}</span>`).join("")}
              </div>
            </div>`
          : ""
      }

      <div class="modal-section">
        <h4>📄 CES 2027 官方英文简介</h4>
        <p style="margin:0;font-size:13.5px;color:var(--text-secondary);white-space:pre-line;">${escapeHtml(c.desc || "官方目录暂未填写英文简介，可点击下方「CES 官方展商页」查看最新更新。")}</p>
      </div>

      <div class="modal-actions">
        ${
          c.website
            ? `<a class="btn btn-primary" href="${escapeHtml(c.website)}" target="_blank" rel="noopener noreferrer">🌐 访问公司官网 ↗</a>`
            : ""
        }
        <a class="btn btn-outline" href="${escapeHtml(c.cesUrl)}" target="_blank" rel="noopener noreferrer">🏛️ 打开 CES 2027 官方展商页 ↗</a>
        <button id="modalStarBtn" class="btn btn-outline" type="button">${isSaved ? "★ 已在逛展清单" : "☆ 加入逛展清单"}</button>
        <button id="modalCopyBtn" class="btn btn-outline" type="button">📋 复制展位信息</button>
      </div>
    `;

    document.getElementById("modalStarBtn").addEventListener("click", () => {
      toggleSave(c.id);
      openModal(c.id);
    });
    document.getElementById("modalCopyBtn").addEventListener("click", () => {
      const txt = `${c.name}${c.zhName ? " / " + c.zhName : ""} | ${c.location} | ${c.website || c.cesUrl}`;
      navigator.clipboard?.writeText(txt).then(() => {
        const b = document.getElementById("modalCopyBtn");
        if (b) b.textContent = "✅ 已复制";
      });
    });

    els.detailModal.classList.remove("hidden");
  }

  function closeModal() {
    els.detailModal.classList.add("hidden");
  }

  function renderDrawer() {
    const saved = INDEXED.filter((c) => state.savedIds.has(c.id));
    if (!saved.length) {
      els.savedDrawerBody.innerHTML = `
        <div style="text-align:center;padding:40px 16px;color:var(--text-muted);">
          <div style="font-size:32px;margin-bottom:8px;">☆</div>
          <div>逛展清单还是空的</div>
          <div style="font-size:12.5px;margin-top:6px;">点击任意公司卡片右上角的「☆」即可收藏，系统会自动按展馆帮你分组！</div>
        </div>`;
      return;
    }

    const groups = new Map();
    for (const c of saved) {
      if (!groups.has(c.campus)) groups.set(c.campus, []);
      groups.get(c.campus).push(c);
    }

    let html = "";
    for (const [campus, items] of groups.entries()) {
      items.sort((a, b) => a.location.localeCompare(b.location, undefined, { numeric: true }));
      html += `
        <div class="drawer-group">
          <div class="drawer-group-title">📍 ${escapeHtml(campus)} (${items.length})</div>
          ${items
            .map(
              (c) => `
            <div class="drawer-item" data-open-id="${escapeHtml(c.id)}">
              <div style="min-width:0;">
                <div style="font-weight:600;font-size:13.5px;">${escapeHtml(c.name)}</div>
                ${c.zhName ? `<div style="font-size:12px;color:var(--primary);">${escapeHtml(c.zhName)}</div>` : ""}
                <div style="font-size:11.5px;color:var(--text-muted);">${escapeHtml(c.location)}</div>
              </div>
              <button class="star-btn saved" data-rm-id="${escapeHtml(c.id)}" type="button" onclick="event.stopPropagation()" title="移除">✕</button>
            </div>`
            )
            .join("")}
        </div>`;
    }
    els.savedDrawerBody.innerHTML = html;

    els.savedDrawerBody.querySelectorAll(".drawer-item").forEach((el) => {
      el.addEventListener("click", () => {
        els.savedDrawer.classList.add("hidden");
        openModal(el.dataset.openId);
      });
    });
    els.savedDrawerBody.querySelectorAll("[data-rm-id]").forEach((btn) => {
      btn.addEventListener("click", () => toggleSave(btn.dataset.rmId));
    });
  }

  function exportCsv(list, filename) {
    const headers = ["英文名", "中文名", "地区", "国家/地区", "类别", "细分赛道", "展馆区域", "展会位置", "公司官网", "CES官方页", "代表产品", "中文简介", "英文简介"];
    const esc = (v) => `"${String(v || "").replace(/"/g, '""')}"`;
    const rows = [
      headers.map(esc).join(","),
      ...list.map((c) =>
        [
          c.name,
          c.zhName,
          c.region === "domestic" ? "国内/华企" : "海外",
          c.country,
          (c.categories || []).join(" / "),
          (c.sectors || []).join(" / "),
          c.campus,
          c.location,
          c.website,
          c.cesUrl,
          (c.products || []).join("; "),
          c.zhSummary,
          c.desc,
        ]
          .map(esc)
          .join(",")
      ),
    ];
    const blob = new Blob(["\uFEFF" + rows.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  function setRegion(r) {
    state.region = r;
    state.limit = PAGE_SIZE;
    document.querySelectorAll("[data-region]").forEach((b) => b.classList.toggle("active", b.dataset.region === r));
    render();
  }

  function setCat(cat) {
    state.cat = cat;
    state.limit = PAGE_SIZE;
    document.querySelectorAll("[data-cat]").forEach((b) => b.classList.toggle("active", b.dataset.cat === cat));
    render();
  }

  function resetAll() {
    state.query = "";
    state.region = "all";
    state.cat = "all";
    state.campus = "all";
    state.country = "all";
    state.sector = "all";
    state.spotlightOnly = false;
    state.savedOnly = false;
    state.sort = "recommended";
    state.limit = PAGE_SIZE;

    els.searchInput.value = "";
    els.campusSelect.value = "all";
    els.countrySelect.value = "all";
    els.sortSelect.value = "recommended";
    els.toggleSpotlight.classList.remove("active");
    els.toggleSavedOnly.classList.remove("active");
    document.querySelectorAll("[data-region]").forEach((b) => b.classList.toggle("active", b.dataset.region === "all"));
    document.querySelectorAll("[data-cat]").forEach((b) => b.classList.toggle("active", b.dataset.cat === "all"));
    els.sectorBar.querySelectorAll(".sector-pill").forEach((b) => b.classList.toggle("active", b.dataset.sector === "all"));
    render();
  }

  // Theme
  function initTheme() {
    const saved = localStorage.getItem(STORAGE_KEY_THEME);
    if (saved === "dark") {
      document.documentElement.setAttribute("data-theme", "dark");
      els.btnTheme.textContent = "☀️";
    }
    els.btnTheme.addEventListener("click", () => {
      const isDark = document.documentElement.getAttribute("data-theme") === "dark";
      document.documentElement.setAttribute("data-theme", isDark ? "light" : "dark");
      localStorage.setItem(STORAGE_KEY_THEME, isDark ? "light" : "dark");
      els.btnTheme.textContent = isDark ? "🌙" : "☀️";
    });
  }

  // Event bindings
  function bindEvents() {
    let timer = null;
    els.searchInput.addEventListener("input", () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        state.query = els.searchInput.value;
        state.limit = PAGE_SIZE;
        render();
      }, 120);
    });

    els.btnClearSearch.addEventListener("click", () => {
      state.query = "";
      els.searchInput.value = "";
      els.searchInput.focus();
      render();
    });

    document.querySelectorAll("[data-region]").forEach((b) => {
      b.addEventListener("click", () => setRegion(b.dataset.region));
    });
    document.querySelectorAll("[data-cat]").forEach((b) => {
      b.addEventListener("click", () => setCat(b.dataset.cat));
    });

    els.campusSelect.addEventListener("change", () => {
      state.campus = els.campusSelect.value;
      state.limit = PAGE_SIZE;
      render();
    });
    els.countrySelect.addEventListener("change", () => {
      state.country = els.countrySelect.value;
      state.limit = PAGE_SIZE;
      render();
    });
    els.sortSelect.addEventListener("change", () => {
      state.sort = els.sortSelect.value;
      render();
    });

    els.toggleSpotlight.addEventListener("click", () => {
      state.spotlightOnly = !state.spotlightOnly;
      state.limit = PAGE_SIZE;
      els.toggleSpotlight.classList.toggle("active", state.spotlightOnly);
      render();
    });
    els.toggleSavedOnly.addEventListener("click", () => {
      state.savedOnly = !state.savedOnly;
      state.limit = PAGE_SIZE;
      els.toggleSavedOnly.classList.toggle("active", state.savedOnly);
      render();
    });

    els.viewGrid.addEventListener("click", () => {
      state.view = "grid";
      els.viewGrid.classList.add("active");
      els.viewList.classList.remove("active");
      render();
    });
    els.viewList.addEventListener("click", () => {
      state.view = "list";
      els.viewList.classList.add("active");
      els.viewGrid.classList.remove("active");
      render();
    });

    els.btnLoadMore.addEventListener("click", () => {
      state.limit += PAGE_SIZE;
      render();
    });

    els.btnResetFilters.addEventListener("click", resetAll);
    els.btnEmptyReset.addEventListener("click", resetAll);

    els.btnCloseModal.addEventListener("click", closeModal);
    els.detailModal.addEventListener("click", (e) => {
      if (e.target === els.detailModal) closeModal();
    });

    els.btnSavedDrawer.addEventListener("click", () => {
      renderDrawer();
      els.savedDrawer.classList.remove("hidden");
    });
    els.btnCloseDrawer.addEventListener("click", () => els.savedDrawer.classList.add("hidden"));
    els.savedDrawer.addEventListener("click", (e) => {
      if (e.target === els.savedDrawer) els.savedDrawer.classList.add("hidden");
    });

    els.btnExportCsv.addEventListener("click", () => {
      exportCsv(currentFiltered, "CES2027_Robotics_AI_Filtered.csv");
    });
    els.btnExportSavedCsv.addEventListener("click", () => {
      const saved = INDEXED.filter((c) => state.savedIds.has(c.id));
      if (!saved.length) return alert("逛展清单为空，请先收藏想去的公司！");
      exportCsv(saved, "CES2027_My_Trip_List.csv");
    });
    els.btnClearSaved.addEventListener("click", () => {
      if (state.savedIds.size && confirm("确定清空全部已收藏的逛展清单吗？")) {
        state.savedIds.clear();
        persistSaved();
        render();
        renderDrawer();
      }
    });

    document.addEventListener("keydown", (e) => {
      if (e.key === "/" && document.activeElement !== els.searchInput) {
        e.preventDefault();
        els.searchInput.focus();
      } else if (e.key === "Escape") {
        closeModal();
        els.savedDrawer.classList.add("hidden");
      }
    });
  }

  // Boot
  initTheme();
  initStats();
  initFacets();
  persistSaved();
  bindEvents();
  render();
})();
