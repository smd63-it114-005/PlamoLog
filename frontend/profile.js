document.addEventListener("DOMContentLoaded", async () => {
  const token = localStorage.getItem("plamolog_token");
  if (!token) {
    window.location.href = "login.html";
    return;
  }

  const toggleBtn = document.getElementById("toggle-recipe-btn");
  const addForm = document.getElementById("add-recipe-form");
  const recipeMsg = document.getElementById("recipe-msg");

  toggleBtn.addEventListener("click", () => {
    addForm.style.display = addForm.style.display === "none" ? "block" : "none";
  });

  addForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const payload = {
      title: document.getElementById("recipe-title").value.trim(),
      targetKit: document.getElementById("recipe-kit").value.trim(),
      thinnerRatio: document.getElementById("recipe-ratio").value.trim(),
      swatchHex: document.getElementById("recipe-color").value,
      ingredients: document.getElementById("recipe-ingredients").value.trim(),
      notes: document.getElementById("recipe-notes").value.trim()
    };
    try {
      const res = await fetch("/api/recipes", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${token}`
        },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (res.ok) {
        recipeMsg.style.color = "#10b981";
        recipeMsg.textContent = "Custom recipe saved to your profile!";
        addForm.reset();
        document.getElementById("recipe-color").value = "#38bdf8";
        await loadProfile();
      } else {
        recipeMsg.style.color = "#ef4444";
        recipeMsg.textContent = data.error || "Failed to save recipe.";
      }
    } catch (err) {
      recipeMsg.style.color = "#ef4444";
      recipeMsg.textContent = "Backend unreachable.";
    }
  });

  await loadProfile();

  async function loadProfile() {
    try {
      const res = await fetch("/api/profile", {
        headers: { "Authorization": `Bearer ${token}` }
      });
      if (!res.ok) {
        localStorage.removeItem("plamolog_token");
        window.location.href = "login.html";
        return;
      }
      const data = await res.json();
      const navLinks = document.querySelector(".nav-links");
      navLinks.innerHTML = `
        <a href="index.html">Catalog</a>
        <a href="journals.html">Build Journals</a>
        <a href="paints.html">Paints</a>
        <a href="profile.html" class="active">My Profile</a>
        <span style="color: #38bdf8; font-weight: 600;">Builder: ${data.user.username}</span>
        <a href="#" id="logout-btn" style="color: #f97316;">Logout</a>
      `;
      document.getElementById("logout-btn").addEventListener("click", (e) => {
        e.preventDefault();
        localStorage.removeItem("plamolog_token");
        window.location.href = "login.html";
      });

      document.getElementById("profile-username").textContent = `Builder: ${data.user.username}`;
      document.getElementById("profile-stats").textContent =
        `${data.recipes.length} Custom Paint Recipe(s) • ${data.builds.length} Saved Build Log(s) • ${data.reviews.length} Model Review(s)`;

      renderRecipes(data.recipes);
      renderBuilds(data.builds);
    } catch (err) {
      console.error("Failed to load profile:", err);
    }
  }

  function renderRecipes(recipes) {
    const grid = document.getElementById("recipes-grid");
    grid.innerHTML = "";
    if (recipes.length === 0) {
      grid.innerHTML = `<div style="background: #1e293b; padding: 1.25rem; border-radius: 10px; border: 1px solid #334155; color: #94a3b8;">No custom paint recipes stored yet. Click <strong>+ New Custom Paint Recipe</strong> to save your first color mix!</div>`;
      return;
    }
    recipes.forEach(r => {
      const card = document.createElement("div");
      card.className = "kit-card";
      card.innerHTML = `
        <div style="height: 75px; background: ${r.swatchHex}; border-bottom: 1px solid #334155; display: flex; align-items: flex-end; justify-content: flex-end; padding: 0.45rem;">
          <span style="background: rgba(15, 23, 42, 0.85); color: #f8fafc; padding: 0.15rem 0.5rem; border-radius: 4px; font-size: 0.75rem;">Ratio: ${r.thinnerRatio}</span>
        </div>
        <div class="kit-info">
          <span class="badge badge-moderoid">${r.targetKit}</span>
          <h3 class="kit-title">${r.title}</h3>
          <div class="kit-meta">
            <p><strong>Mix:</strong> ${r.ingredients}</p>
            ${r.notes ? `<p style="margin-top: 0.35rem; color: #94a3b8;">${r.notes}</p>` : ""}
          </div>
          <button type="button" class="delete-recipe-btn" data-id="${r._id}" style="margin-top: 0.75rem; padding: 0.35rem 0.65rem; border-radius: 5px; border: none; background: #ef4444; color: #fff; cursor: pointer; font-size: 0.8rem;">Delete Recipe</button>
        </div>
      `;
      grid.appendChild(card);
    });

    document.querySelectorAll(".delete-recipe-btn").forEach(btn => {
      btn.addEventListener("click", async (e) => {
        await fetch(`/api/recipes/${e.target.dataset.id}`, {
          method: "DELETE",
          headers: { "Authorization": `Bearer ${token}` }
        });
        await loadProfile();
      });
    });
  }

  function renderBuilds(builds) {
    const list = document.getElementById("profile-builds-list");
    list.innerHTML = "";
    if (builds.length === 0) {
      list.innerHTML = `<div style="background: #1e293b; padding: 1.25rem; border-radius: 10px; border: 1px solid #334155; color: #94a3b8;">No build sessions logged under your profile yet.</div>`;
      return;
    }
    builds.forEach(b => {
      const kitName = b.kit ? `${b.kit.title} (${b.kit.manufacturer})` : "Model Kit";
      const item = document.createElement("div");
      item.style.cssText = "background: #1e293b; padding: 1rem 1.25rem; border-radius: 10px; border: 1px solid #334155;";
      item.innerHTML = `
        <div style="display: flex; justify-content: space-between; margin-bottom: 0.4rem;">
          <strong style="color: #38bdf8;">${kitName} — ${b.milestone}</strong>
          <span style="font-size: 0.85rem; color: #94a3b8;">${b.hoursSpent} hrs • ${new Date(b.createdAt).toLocaleDateString()}</span>
        </div>
        <p style="color: #e2e8f0; font-size: 0.92rem;">${b.notes}</p>
      `;
      list.appendChild(item);
    });
  }
});
