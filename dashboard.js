(() => {
  "use strict";

  const CFG = window.INVITATION_CONFIG || {};
  const STORAGE_KEY = "ebenezer_aspirantes_v1";
  const SESSION_KEY = "ebenezer_admin_unlocked";

  let allRecords = [];
  let activeFilter = "all";
  let searchQuery = "";

  const pinScreen = document.getElementById("pin-screen");
  const dashApp = document.getElementById("dash-app");
  const pinForm = document.getElementById("pin-form");
  const pinInput = document.getElementById("pin-input");
  const pinError = document.getElementById("pin-error");
  const syncBadge = document.getElementById("sync-badge");
  const cloudNotice = document.getElementById("cloud-notice");
  const loadingState = document.getElementById("loading-state");
  const emptyState = document.getElementById("empty-state");
  const tableWrap = document.getElementById("table-wrap");
  const tbody = document.getElementById("aspirants-tbody");
  const toastEl = document.getElementById("toast");

  function hydrateBindings() {
    document.querySelectorAll("[data-bind]").forEach((el) => {
      const k = el.getAttribute("data-bind");
      if (CFG[k]) el.textContent = CFG[k];
    });
  }

  let toastTimer = null;
  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.remove("hidden");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.add("hidden"), 2600);
  }

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function formatDate(iso) {
    if (!iso) return "—";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleString("es-MX", {
      day: "2-digit",
      month: "short",
      hour: "2-digit",
      minute: "2-digit"
    });
  }

  function buildWhatsAppInvite(rec) {
    const cc = String(CFG.defaultCountryCode || "52").replace(/\D/g, "");
    let digits = String(rec.telefonoDigits || rec.telefono || "").replace(/\D/g, "");
    if (digits.length === 10 && cc) digits = cc + digits;
    const text =
      `¡Hola ${rec.nombre}! Qué alegría ver que aceptaste el desafío de entrar como Aspirante a Guía Mayor en el *${CFG.clubName || "Club Eben-Ezer"}* (${CFG.churchName || "Iglesia López Mateos"}). 🔥⭐\n\n` +
      `Te estamos agregando al grupo oficial del club para compartirte los detalles de nuestro inicio el *${CFG.eventDateText || "Domingo 17 de Enero, 2027"}* en *${CFG.eventLocationText || "Rancho Castillo"}*. ¡Bienvenido(a)!`;
    return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
  }

  function readLocalRecords() {
    try {
      const arr = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
      return Array.isArray(arr) ? arr : [];
    } catch (_) {
      return [];
    }
  }

  function writeLocalRecords(list) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
    } catch (_) {}
  }

  async function loadRecords() {
    const backend = (CFG.backendUrl || "").trim();
    loadingState.classList.remove("hidden");
    emptyState.classList.add("hidden");
    tableWrap.classList.add("hidden");

    if (backend) {
      syncBadge.textContent = "Conectado en la Nube";
      syncBadge.className = "sync-badge sync-cloud";
      cloudNotice.classList.add("hidden");

      try {
        const pin = encodeURIComponent(CFG.dashboardPin || "2027");
        const res = await fetch(`${backend}?action=list&pin=${pin}`);
        const data = await res.json();
        if (data && Array.isArray(data.records)) {
          allRecords = data.records;
          writeLocalRecords(allRecords);
        } else {
          allRecords = readLocalRecords();
          showToast("No se pudo leer la nube; mostrando respaldo local.");
        }
      } catch (_) {
        allRecords = readLocalRecords();
        showToast("Sin conexión a la nube; mostrando respaldo local.");
      }
    } else {
      syncBadge.textContent = "Modo Local";
      syncBadge.className = "sync-badge sync-local";
      cloudNotice.classList.remove("hidden");
      allRecords = readLocalRecords();
    }

    loadingState.classList.add("hidden");
    renderAll();
  }

  async function toggleGroupStatus(folio) {
    const target = allRecords.find((r) => r.folio === folio);
    if (!target) return;
    target.agregadoGrupo = !target.agregadoGrupo;
    writeLocalRecords(allRecords);
    renderAll();

    const backend = (CFG.backendUrl || "").trim();
    if (backend) {
      try {
        await fetch(backend, {
          method: "POST",
          headers: { "Content-Type": "text/plain;charset=utf-8" },
          body: JSON.stringify({
            action: "toggle",
            pin: CFG.dashboardPin || "2027",
            folio: target.folio,
            agregadoGrupo: target.agregadoGrupo
          })
        });
      } catch (_) {}
    }

    showToast(target.agregadoGrupo ? `${target.nombre} marcado en el grupo ✓` : `${target.nombre} vuelto a pendiente`);
  }

  function getFiltered() {
    const q = searchQuery.trim().toLowerCase();
    return allRecords.filter((rec) => {
      if (activeFilter === "pending" && rec.agregadoGrupo) return false;
      if (activeFilter === "added" && !rec.agregadoGrupo) return false;
      if (!q) return true;
      const hay = `${rec.nombre || ""} ${rec.telefono || ""} ${rec.folio || ""} ${rec.frase || ""}`.toLowerCase();
      return hay.includes(q);
    });
  }

  function renderAll() {
    const total = allRecords.length;
    const added = allRecords.filter((r) => r.agregadoGrupo).length;
    const pending = total - added;

    document.getElementById("kpi-total").textContent = String(total);
    document.getElementById("kpi-pending").textContent = String(pending);
    document.getElementById("kpi-added").textContent = String(added);

    if (total > 0) {
      const latest = allRecords[0];
      document.getElementById("kpi-last").textContent = latest.nombre || "—";
      document.getElementById("kpi-last-time").textContent = formatDate(latest.fechaRegistro);
    } else {
      document.getElementById("kpi-last").textContent = "—";
      document.getElementById("kpi-last-time").textContent = "Sin registros aún";
    }

    const list = getFiltered();
    if (list.length === 0) {
      tableWrap.classList.add("hidden");
      emptyState.classList.remove("hidden");
      tbody.innerHTML = "";
      return;
    }

    emptyState.classList.add("hidden");
    tableWrap.classList.remove("hidden");

    tbody.innerHTML = list
      .map((rec) => {
        const isAdded = Boolean(rec.agregadoGrupo);
        const statusCls = isAdded ? "status-added" : "status-pending";
        const statusTxt = isAdded ? "✓ En grupo" : "⏳ Pendiente";
        return `
          <tr>
            <td>
              <button type="button" class="status-btn ${statusCls}" data-toggle="${escapeHtml(rec.folio)}">
                ${statusTxt}
              </button>
            </td>
            <td class="asp-name">${escapeHtml(rec.nombre)}</td>
            <td class="asp-phone">${escapeHtml(rec.telefono || rec.telefonoDigits || "—")}</td>
            <td>
              <span class="asp-folio">${escapeHtml(rec.folio)}</span>
              <span class="asp-phrase">${escapeHtml(rec.frase || "")}</span>
            </td>
            <td class="asp-date">${escapeHtml(formatDate(rec.fechaRegistro))}</td>
            <td>
              <div class="row-actions">
                <a class="btn-wa-sm" href="${buildWhatsAppInvite(rec)}" target="_blank" rel="noopener noreferrer">WhatsApp</a>
                <button type="button" class="btn-copy-sm" data-copy="${escapeHtml(rec.telefono || rec.telefonoDigits || "")}">Copiar</button>
              </div>
            </td>
          </tr>
        `;
      })
      .join("");
  }

  function exportCSV() {
    if (allRecords.length === 0) {
      showToast("No hay aspirantes para exportar aún.");
      return;
    }
    const headers = ["Folio", "Nombre", "WhatsApp", "Estado", "Frase", "Fecha Registro"];
    const rows = allRecords.map((r) => [
      r.folio || "",
      r.nombre || "",
      r.telefono || r.telefonoDigits || "",
      r.agregadoGrupo ? "Agregado al grupo" : "Pendiente",
      r.frase || "",
      r.fechaRegistro || ""
    ]);
    const csv =
      "\uFEFF" +
      [headers, ...rows]
        .map((row) => row.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(","))
        .join("\r\n");

    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `Aspirantes_GuiasMayores_EbenEzer_${CFG.seasonYear || "2027"}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast("Archivo Excel (CSV) descargado ✓");
  }

  function unlockDashboard() {
    sessionStorage.setItem(SESSION_KEY, "1");
    pinScreen.classList.add("hidden");
    dashApp.classList.remove("hidden");
    loadRecords();
  }

  function setupEvents() {
    pinForm.addEventListener("submit", (e) => {
      e.preventDefault();
      const expected = String(CFG.dashboardPin || "2027").trim();
      const entered = (pinInput.value || "").trim();
      if (entered === expected) {
        pinError.textContent = "";
        unlockDashboard();
      } else {
        pinError.textContent = "PIN incorrecto. Intenta nuevamente.";
        pinInput.select();
      }
    });

    document.getElementById("logout-btn").addEventListener("click", () => {
      sessionStorage.removeItem(SESSION_KEY);
      dashApp.classList.add("hidden");
      pinScreen.classList.remove("hidden");
      pinInput.value = "";
      pinInput.focus();
    });

    document.getElementById("search-input").addEventListener("input", (e) => {
      searchQuery = e.target.value || "";
      renderAll();
    });

    document.querySelectorAll(".tab-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.querySelectorAll(".tab-btn").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        activeFilter = btn.getAttribute("data-filter") || "all";
        renderAll();
      });
    });

    document.getElementById("refresh-btn").addEventListener("click", () => {
      loadRecords();
      showToast("Lista actualizada");
    });

    document.getElementById("copy-all-btn").addEventListener("click", async () => {
      const list = getFiltered();
      if (list.length === 0) {
        showToast("No hay números en esta lista.");
        return;
      }
      const txt = list.map((r) => `${r.nombre} - ${r.telefono || r.telefonoDigits}`).join("\n");
      try {
        await navigator.clipboard.writeText(txt);
        showToast(`Copiados ${list.length} contactos al portapapeles ✓`);
      } catch (_) {
        showToast("No se pudo copiar automáticamente.");
      }
    });

    document.getElementById("export-csv-btn").addEventListener("click", exportCSV);

    tbody.addEventListener("click", async (e) => {
      const toggleBtn = e.target.closest("[data-toggle]");
      if (toggleBtn) {
        await toggleGroupStatus(toggleBtn.getAttribute("data-toggle"));
        return;
      }
      const copyBtn = e.target.closest("[data-copy]");
      if (copyBtn) {
        const val = copyBtn.getAttribute("data-copy");
        try {
          await navigator.clipboard.writeText(val);
          showToast(`Número ${val} copiado ✓`);
        } catch (_) {}
      }
    });
  }

  window.addEventListener("DOMContentLoaded", () => {
    hydrateBindings();
    setupEvents();
    if (sessionStorage.getItem(SESSION_KEY) === "1") {
      unlockDashboard();
    } else {
      pinInput.focus();
    }
  });
})();
