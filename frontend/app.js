let allKits = [];
let isAuthenticated = false;

document.addEventListener("DOMContentLoaded", async () => {
  const kitGrid = document.getElementById("kit-grid");
  const searchInput = document.getElementById("search-input");
  const manufacturerFilter = document.getElementById("manufacturer-filter");
  const toggleAddBtn = document.getElementById("toggle-add-btn");
  const addKitForm = document.getElementById("add-kit-form");
  const kitFormMsg = document.getElementById("kit-form-msg");

  await checkAuthSession();
  await loadKits();

  if (toggleAddBtn && addKitForm) {
    toggleAddBtn.addEventListener("click", () => {
      addKitForm.style.display = addKitForm.style.display === "none" ? "block" : "none";
    });

    addKitForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const token = localStorage.getItem("plamolog_token");
      const payload = {
        title: document.getElementById("kit-title").value.trim(),
        manufacturer: document.getElementById("kit-manufacturer").value,
        grade: document.getElementById("kit-grade").value.trim(),
        status: document.getElementById("kit-status").value
      };

      try {
        const res = await fetch("/api/kits", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${token}`
          },
          body: JSON.stringify(payload)
        });
        const data = await res.json();
        if (res.ok) {
          kitFormMsg.style.color = "#10b981";
          kitFormMsg.textContent = "Kit added to MongoDB catalog!";
          addKitForm.reset();
          await loadKits();
        } else {
          kitFormMsg.style.color = "#ef4444";
          kitFormMsg.textContent = data.error || "Failed to add kit.";
        }
      } catch (err) {
        kitFormMsg.style.color = "#ef4444";
        kitFormMsg.textContent = "Backend unreachable.";
      }
    });
  }

  function applyFilters() {
    const query = searchInput ? searchInput.value.toLowerCase() : "";
    const selectedManufacturer = manufacturerFilter ? manufacturerFilter.value : "";
    const filtered = allKits.filter(kit => {
      const matchesQuery =
        kit.title.toLowerCase().includes(query) ||
        kit.grade.toLowerCase().includes(query);
      const matchesBrand =
        selectedManufacturer === "" || kit.manufacturer === selectedManufacturer;
      return matchesQuery && matchesBrand;
    });
    renderKits(filtered);
  }

  if (searchInput) searchInput.addEventListener("input", applyFilters);
  if (manufacturerFilter) manufacturerFilter.addEventListener("change", applyFilters);

  async function loadKits() {
    try {
      const res = await fetch("/api/kits");
      if (res.ok) {
        allKits = await res.json();
        applyFilters();
      }
    } catch (err) {
      console.error("Failed to fetch kits:", err);
    }
  }

  function renderKits(kits) {
    if (!kitGrid) return;
    kitGrid.innerHTML = "";

    kits.forEach(kit => {
      const badgeClass =
        kit.manufacturer === "Bandai" ? "badge-bandai" :
        kit.manufacturer === "Good Smile" ? "badge-moderoid" :
        kit.manufacturer === "Kotobukiya" ? "badge-kotobukiya" : "";

      const card = document.createElement("div");
      card.className = "kit-card";

      const controlsHtml = isAuthenticated ? `
        <div style="margin-top: 0.75rem; display: flex; gap: 0.5rem; align-items: center;">
          <select class="status-select" data-id="${kit._id}" style="padding: 0.35rem; border-radius: 5px; background: #0f172a; color: #f8fafc; border: 1px solid #475569; font-size: 0.85rem;">
            <option value="Backlog" ${kit.status === "Backlog" ? "selected" : ""}>Backlog</option>
            <option value="In Progress" ${kit.status === "In Progress" ? "selected" : ""}>In Progress</option>
            <option value="Completed" ${kit.status === "Completed" ? "selected" : ""}>Completed</option>
          </select>
          <button type="button" class="delete-kit-btn" data-id="${kit._id}" style="padding: 0.35rem 0.65rem; border-radius: 5px; border: none; background: #ef4444; color: #fff; cursor: pointer; font-size: 0.85rem;">Delete</button>
        </div>
      ` : "";

      card.innerHTML = `
        <div class="kit-image-placeholder">[ Kit Image ]</div>
        <div class="kit-info">
          <span class="badge ${badgeClass}">${kit.manufacturer}</span>
          <h3 class="kit-title">${kit.title}</h3>
          <div class="kit-meta">
            <p><strong>Grade:</strong> ${kit.grade}</p>
            <p><strong>Status:</strong> ${kit.status}</p>
          </div>
          ${controlsHtml}
        </div>
      `;
      kitGrid.appendChild(card);
    });

    document.querySelectorAll(".status-select").forEach(select => {
      select.addEventListener("change", async (e) => {
        const token = localStorage.getItem("plamolog_token");
        await fetch(`/api/kits/${e.target.dataset.id}`, {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${token}`
          },
          body: JSON.stringify({ status: e.target.value })
        });
        await loadKits();
      });
    });

    document.querySelectorAll(".delete-kit-btn").forEach(btn => {
      btn.addEventListener("click", async (e) => {
        const token = localStorage.getItem("plamolog_token");
        await fetch(`/api/kits/${e.target.dataset.id}`, {
          method: "DELETE",
          headers: { "Authorization": `Bearer ${token}` }
        });
        await loadKits();
      });
    });
  }
});

async function checkAuthSession() {
  const token = localStorage.getItem("plamolog_token");
  const navLinks = document.querySelector(".nav-links");
  const toggleAddBtn = document.getElementById("toggle-add-btn");
  if (!token || !navLinks) return;

  try {
    const res = await fetch("/api/auth/me", {
      method: "GET",
      headers: { "Authorization": `Bearer ${token}` }
    });

    if (res.ok) {
      isAuthenticated = true;
      const data = await res.json();
      if (toggleAddBtn) toggleAddBtn.style.display = "inline-block";

      navLinks.innerHTML = `
        <a href="index.html" class="active">Catalog</a>
        <a href="journals.html">Build Journals</a>
        <a href="paints.html">Paints</a>
        <span style="color: #38bdf8; font-weight: 600;">Builder: ${data.user.username}</span>
        <a href="#" id="logout-btn" style="color: #f97316;">Logout</a>
      `;

      document.getElementById("logout-btn").addEventListener("click", (e) => {
        e.preventDefault();
        localStorage.removeItem("plamolog_token");
        window.location.href = "login.html";
      });
    } else {
      localStorage.removeItem("plamolog_token");
    }
  } catch (err) {
    console.error("Session check failed:", err);
  }
}
