(function () {
  const data = window.RADAR_DATA || { meta: {}, rows: [] };
  const rows = data.rows || [];
  let selectedSlug = rows[0] ? rows[0].slug : null;
  let watchOnly = false;

  const fmtUsd = (n) => {
    if (n >= 1e9) return "$" + (n / 1e9).toFixed(2) + "B";
    if (n >= 1e6) return "$" + (n / 1e6).toFixed(2) + "M";
    if (n >= 1e3) return "$" + (n / 1e3).toFixed(1) + "K";
    return "$" + Math.round(n);
  };

  document.getElementById("meta-line").textContent =
    `Snapshot ${data.meta.as_of || "latest"} \u00b7 ${data.meta.total_scanned || rows.length} protocols scanned \u00b7 ${rows.length} pre-token ranked`;
  document.getElementById("kpi-count").textContent = String(rows.length);
  document.getElementById("kpi-watch").textContent = `${data.meta.watchlist_covered || 0}/${data.meta.watchlist_total || 0}`;
  document.getElementById("kpi-top").textContent = rows[0] ? fmtUsd(rows[0].implied_value_usd) : "\u2014";
  const tvls = rows.map((r) => r.tvl_usd).sort((a, b) => a - b);
  document.getElementById("kpi-med").textContent = tvls.length ? fmtUsd(tvls[Math.floor(tvls.length / 2)]) : "\u2014";

  const catSelect = document.getElementById("cat-select");
  const cats = Array.from(new Set(rows.map((r) => r.category || "Other"))).sort();
  cats.forEach((c) => {
    const opt = document.createElement("option");
    opt.value = c;
    opt.textContent = c;
    catSelect.appendChild(opt);
  });

  function renderDetail(item) {
    const empty = document.getElementById("detail-empty");
    const content = document.getElementById("detail-content");
    if (!item) {
      empty.classList.remove("hidden");
      content.classList.add("hidden");
      return;
    }
    empty.classList.add("hidden");
    content.classList.remove("hidden");
    document.getElementById("d-rank").textContent = "#" + item.rank;
    document.getElementById("d-watch").classList.toggle("hidden", !item.in_watchlist);
    document.getElementById("d-name").textContent = item.name;
    document.getElementById("d-sub").textContent = `${item.slug} \u00b7 ${item.category || "DeFi"}`;
    document.getElementById("d-value").textContent = fmtUsd(item.implied_value_usd);
    document.getElementById("d-tvl").textContent = fmtUsd(item.tvl_usd);
    const chgEl = document.getElementById("d-chg");
    const chg = item.change_7d;
    chgEl.textContent = chg == null ? "N/A" : `${chg >= 0 ? "+" : ""}${chg.toFixed(1)}%`;
    chgEl.className = chg == null ? "" : chg >= 0 ? "pos" : "neg";
    document.getElementById("d-pool").textContent = fmtUsd(item.est_airdrop_pool_usd);
    document.getElementById("d-score").textContent = `${item.signal_score} / 100`;
    document.getElementById("d-formula").textContent = item.valuation_formula;
    const chainsEl = document.getElementById("d-chains");
    chainsEl.innerHTML = "";
    (item.chains || []).slice(0, 6).forEach((ch) => {
      const s = document.createElement("span");
      s.className = "pill";
      s.textContent = ch;
      chainsEl.appendChild(s);
    });
    const stepsEl = document.getElementById("d-steps");
    stepsEl.innerHTML = "";
    (item.farm_steps || []).forEach((st) => {
      const li = document.createElement("li");
      li.textContent = st;
      stepsEl.appendChild(li);
    });
  }

  function renderTable() {
    const q = document.getElementById("search-input").value.trim().toLowerCase();
    const cat = catSelect.value;
    const sortBy = document.getElementById("sort-select").value;

    let filtered = rows.filter((r) => {
      if (watchOnly && !r.in_watchlist) return false;
      if (cat !== "ALL" && (r.category || "Other") !== cat) return false;
      if (q) {
        const hay = `${r.name} ${r.slug} ${r.category || ""} ${(r.chains || []).join(" ")}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    filtered.sort((a, b) => {
      if (sortBy === "tvl") return b.tvl_usd - a.tvl_usd;
      if (sortBy === "change") return (b.change_7d ?? -999) - (a.change_7d ?? -999);
      if (sortBy === "score") return b.signal_score - a.signal_score;
      return a.rank - b.rank;
    });

    const tbody = document.getElementById("board-body");
    tbody.innerHTML = "";
    filtered.slice(0, 120).forEach((r) => {
      const tr = document.createElement("tr");
      if (r.slug === selectedSlug) tr.classList.add("selected");
      const chg = r.change_7d == null ? "\u2014" : `${r.change_7d >= 0 ? "+" : ""}${r.change_7d.toFixed(1)}%`;
      const chgCls = r.change_7d == null ? "" : r.change_7d >= 0 ? "pos" : "neg";
      tr.innerHTML = `
        <td>${r.rank}</td>
        <td><span class="proto-name">${r.name}${r.in_watchlist ? '<span class="pill pill-watch">WL</span>' : ""}</span><span class="proto-slug">${r.slug}</span></td>
        <td><span class="pill">${r.category || "DeFi"}</span></td>
        <td class="num">${fmtUsd(r.tvl_usd)}</td>
        <td class="num ${chgCls}">${chg}</td>
        <td class="num"><strong>${fmtUsd(r.implied_value_usd)}</strong></td>
        <td class="num">${r.signal_score}</td>
      `;
      tr.addEventListener("click", () => {
        selectedSlug = r.slug;
        renderTable();
        renderDetail(r);
      });
      tbody.appendChild(tr);
    });
    const active = filtered.find((r) => r.slug === selectedSlug) || filtered[0] || null;
    if (active) selectedSlug = active.slug;
    renderDetail(active);
  }

  document.getElementById("search-input").addEventListener("input", renderTable);
  catSelect.addEventListener("change", renderTable);
  document.getElementById("sort-select").addEventListener("change", renderTable);
  document.getElementById("watch-toggle").addEventListener("click", (e) => {
    watchOnly = !watchOnly;
    e.currentTarget.classList.toggle("active", watchOnly);
    renderTable();
  });

  if (window.__RADAR_INIT__) {
    if (window.__RADAR_INIT__.watchOnly) {
      watchOnly = true;
      document.getElementById("watch-toggle").classList.add("active");
    }
    if (window.__RADAR_INIT__.selectedIndex != null && rows[window.__RADAR_INIT__.selectedIndex]) {
      selectedSlug = rows[window.__RADAR_INIT__.selectedIndex].slug;
    }
  }
  renderTable();
})();
