let allPaints = [];
let isAuthenticated = false;

document.addEventListener("DOMContentLoaded", async () => {
  const paintGrid = document.getElementById("paint-grid");
  const searchInput = document.getElementById("paint-search");
  const typeFilter = document.getElementById("paint-type-filter");
  const toggleBtn = document.getElementById("toggle-paint-btn");
  const addForm = document.getElementById("add-paint-form");
  const formMsg = document.getElementById("paint-form-msg");

  await checkPaintAuth();
  await loadPaints();

  toggleBtn.addEventListener("click", () => {
    addForm.style.display = addForm.style.display === "none" ? "block" : "none";
  });

  addForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const token = localStorage.getItem("plamolog_token");
    const payload = {
      brand: document.getElementById("paint-brand").value.trim(),
      code: document.getElementById("paint-code").value.trim(),
      name: document.getElementById("paint-name").value.trim(),
      type: document.getElementById("paint-type").value,
      hexColor: document.getElementById("paint-color").value,
      stockStatus: document.getElementById("paint-stock").value
    };

    try {
      const res = await fetch("/api/paints", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${token}`
        },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (res.ok) {
        formMsg.style.color = "#10b981";
        formMsg.textContent = "Paint saved to MongoDB inventory!";
        addForm.reset();
        document.getElementById("paint-color").value = "#38bdf8";
        await loadPaints();
      } else {
        formMsg.style.color = "#ef4444";
        formMsg.textContent = data.error || "Failed to save paint.";
      }
    } catch (err) {
      formMsg.style.color = "#ef4444";
      formMsg.textContent = "Backend unreachable.";
    }
  });

  function applyFilters() {
    const query = searchInput.value.toLowerCase();
    const selectedType = typeFilter.value;
    const filtered = allPaints.filter(p => {
      const matchesQuery =
        p.name.toLowerCase().includes(query) ||
        p.code.toLowerCase().includes(query) ||
        p.brand.toLowerCase().includes(query);
      const matchesType = selectedType === "" || p.type === selectedType;
      return matchesQuery && matchesType;
    });
    renderPaints(filtered);
  }

  searchInput.addEventListener("input", applyFilters);
  typeFilter.addEventListener("change", applyFilters);

  async function loadPaints() {
    try {
      const res = await fetch("/api/paints");
      if (res.ok) {
        allPaints = await res.json();
        applyFilters();
      }
    } catch (err) {
      console.error("Failed to fetch paints:", err);
    }
  }

  function renderPaints(paints) {
    paintGrid.innerHTML = "";
    paints.forEach(paint => {
      const stockColor =
        paint.stockStatus === "In Stock" ? "#10b981" :
        paint.stockStatus === "Low" ? "#f59e0b" : "#ef4444";

      const controlsHtml = isAuthenticated ? `
        <div style="margin-top: 0.75rem; display: flex; gap: 0.5rem; align-items: center;">
          <select class="stock-select" data-id="${paint._id}" style="padding: 0.35rem; border-radius: 5px; background: #0f172a; color: #f8fafc; border: 1px solid #475569; font-size: 0.85rem;">
            <option value="In Stock" ${paint.stockStatus === "In Stock" ? "selected" : ""}>In Stock</option>
            <option value="Low" ${paint.stockStatus === "Low" ? "selected" : ""}>Low</option>
            <option value="Out of Stock" ${paint.stockStatus === "Out of Stock" ? "selected" : ""}>Out of Stock</option>
          </select>
          <button type="button" class="delete-paint-btn" data-id="${paint._id}" style="padding: 0.35rem 0.65rem; border-radius: 5px; border: none; background: #ef4444; color: #fff; cursor: pointer; font-size: 0.85rem;">Delete</button>
        </div>
      ` : "";

      const card = document.createElement("div");
      card.className = "kit-card";
      card.innerHTML = `
        <div style="height: 90px; background: ${paint.hexColor}; border-bottom: 1px solid #334155; display: flex; align-items: flex-end; justify-content: flex-end; padding: 0.5rem;">
          <span style="background: rgba(15, 23, 42, 0.8); color: #f8fafc; padding: 0.15rem 0.5rem; border-radius: 4px; font-size: 0.75rem; font-family: monospace;">${paint.code}</span>
        </div>
        <div class="kit-info">
          <span class="badge badge-bandai">${paint.brand}</span>
          <h3 class="kit-title">${paint.code} — ${paint.name}</h3>
          <div class="kit-meta">
            <p><strong>Type:</strong> ${paint.type}</p>
            <p><strong>Stock:</strong> <span style="color: ${stockColor}; font-weight: 600;">${paint.stockStatus}</span></p>
          </div>
          ${controlsHtml}
        </div>
      `;
      paintGrid.appendChild(card);
    });

    document.querySelectorAll(".stock-select").forEach(select => {
      select.addEventListener("change", async (e) => {
        const token = localStorage.getItem("plamolog_token");
        await fetch(`/api/paints/${e.target.dataset.id}`, {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${token}`
          },
          body: JSON.stringify({ stockStatus: e.target.value })
        });
        await loadPaints();
      });
    });

    document.querySelectorAll(".delete-paint-btn").forEach(btn => {
      btn.addEventListener("click", async (e) => {
        const token = localStorage.getItem("plamolog_token");
        await fetch(`/api/paints/${e.target.dataset.id}`, {
          method: "DELETE",
          headers: { "Authorization": `Bearer ${token}` }
        });
        await loadPaints();
      });
    });
  }
});

async function checkPaintAuth() {
  const token = localStorage.getItem("plamolog_token");
  const navLinks = document.querySelector(".nav-links");
  const toggleBtn = document.getElementById("toggle-paint-btn");
  if (!token || !navLinks) return;

  try {
    const res = await fetch("/api/auth/me", {
      headers: { "Authorization": `Bearer ${token}` }
    });
    if (res.ok) {
      isAuthenticated = true;
      const data = await res.json();
      if (toggleBtn) toggleBtn.style.display = "inline-block";
      navLinks.innerHTML = `
        <a href="index.html">Catalog</a>
        <a href="journals.html">Build Journals</a>
        <a href="paints.html" class="active">Paints</a>
        <span style="color: #38bdf8; font-weight: 600;">Builder: ${data.user.username}</span>
        <a href="#" id="logout-btn" style="color: #f97316;">Logout</a>
      `;
      document.getElementById("logout-btn").addEventListener("click", (e) => {
        e.preventDefault();
        localStorage.removeItem("plamolog_token");
        window.location.href = "login.html";
      });
    }
  } catch (err) {
    console.error("Auth check failed:", err);
  }
}
