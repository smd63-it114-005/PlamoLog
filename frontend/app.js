let isAuthenticated = false;
let activeReviewKitId = null;

function compressImageToDataURL(file, maxWidth = 600, quality = 0.8) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxWidth / img.width);
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/jpeg", quality));
      };
      img.onerror = reject;
      img.src = event.target.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

document.addEventListener("DOMContentLoaded", async () => {
  const kitGrid = document.getElementById("kit-grid");
  const searchInput = document.getElementById("search-input");
  const manufacturerFilter = document.getElementById("manufacturer-filter");
  const sortFilter = document.getElementById("sort-filter");
  const toggleAddBtn = document.getElementById("toggle-add-btn");
  const addKitForm = document.getElementById("add-kit-form");
  const kitFormMsg = document.getElementById("kit-form-msg");

  const reviewsModal = document.getElementById("reviews-modal");
  const closeReviewsBtn = document.getElementById("close-reviews-btn");
  const addReviewForm = document.getElementById("add-review-form");
  const reviewMsg = document.getElementById("review-msg");

  await checkAuthSession();
  await loadKits();

  let searchTimer = null;
  if (searchInput) {
    searchInput.addEventListener("input", () => {
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => loadKits(), 220);
    });
  }
  if (manufacturerFilter) manufacturerFilter.addEventListener("change", () => loadKits());
  if (sortFilter) sortFilter.addEventListener("change", () => loadKits());

  if (closeReviewsBtn) {
    closeReviewsBtn.addEventListener("click", () => {
      reviewsModal.style.display = "none";
      activeReviewKitId = null;
    });
  }

  if (addReviewForm) {
    addReviewForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (!activeReviewKitId) return;
      const token = localStorage.getItem("plamolog_token");
      const payload = {
        rating: document.getElementById("review-rating").value,
        comment: document.getElementById("review-comment").value.trim()
      };
      try {
        const res = await fetch(`/api/kits/${activeReviewKitId}/reviews`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${token}`
          },
          body: JSON.stringify(payload)
        });
        const data = await res.json();
        if (res.ok) {
          reviewMsg.style.color = "#10b981";
          reviewMsg.textContent = "Review posted!";
          document.getElementById("review-comment").value = "";
          await fetchAndRenderReviews(activeReviewKitId);
        } else {
          reviewMsg.style.color = "#ef4444";
          reviewMsg.textContent = data.error || "Failed to post review.";
        }
      } catch (err) {
        reviewMsg.style.color = "#ef4444";
        reviewMsg.textContent = "Backend unreachable.";
      }
    });
  }

  if (toggleAddBtn && addKitForm) {
    toggleAddBtn.addEventListener("click", () => {
      addKitForm.style.display = addKitForm.style.display === "none" ? "block" : "none";
    });

    addKitForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const token = localStorage.getItem("plamolog_token");
      const fileInput = document.getElementById("kit-image-file");
      let imageUrl = "";

      if (fileInput && fileInput.files && fileInput.files[0]) {
        kitFormMsg.style.color = "#38bdf8";
        kitFormMsg.textContent = "Processing box art...";
        imageUrl = await compressImageToDataURL(fileInput.files[0]);
      }

      const payload = {
        title: document.getElementById("kit-title").value.trim(),
        manufacturer: document.getElementById("kit-manufacturer").value,
        grade: document.getElementById("kit-grade").value.trim(),
        status: document.getElementById("kit-status").value,
        imageUrl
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
          kitFormMsg.textContent = "Kit & box art saved to MongoDB!";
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

  async function loadKits() {
    try {
      const params = new URLSearchParams();
      if (searchInput && searchInput.value.trim()) params.set("search", searchInput.value.trim());
      if (manufacturerFilter && manufacturerFilter.value) params.set("manufacturer", manufacturerFilter.value);
      if (sortFilter && sortFilter.value) params.set("sort", sortFilter.value);

      const queryString = params.toString();
      const url = queryString ? `/api/kits?${queryString}` : "/api/kits";
      const res = await fetch(url);
      if (res.ok) {
        const kits = await res.json();
        renderKits(kits);
      }
    } catch (err) {
      console.error("Failed to fetch kits:", err);
    }
  }

  async function openReviewsModal(kitId, kitTitle) {
    activeReviewKitId = kitId;
    document.getElementById("modal-kit-title").textContent = `${kitTitle} — Reviews & Comments`;
    reviewMsg.textContent = "";
    addReviewForm.style.display = isAuthenticated ? "block" : "none";
    reviewsModal.style.display = "flex";
    await fetchAndRenderReviews(kitId);
  }

  async function fetchAndRenderReviews(kitId) {
    const listEl = document.getElementById("reviews-list");
    const avgEl = document.getElementById("modal-avg-rating");
    listEl.innerHTML = `<p style="color: #94a3b8;">Loading reviews...</p>`;
    try {
      const res = await fetch(`/api/kits/${kitId}/reviews`);
      const reviews = res.ok ? await res.json() : [];
      if (reviews.length === 0) {
        avgEl.textContent = "No ratings yet";
        listEl.innerHTML = `<p style="color: #94a3b8; text-align: center; padding: 1rem;">No reviews yet. Be the first builder to review this kit!</p>`;
        return;
      }
      const avg = (reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length).toFixed(1);
      avgEl.textContent = `Average Rating: ${avg} / 5 (${reviews.length} review${reviews.length > 1 ? "s" : ""})`;
      listEl.innerHTML = "";

      reviews.forEach(rev => {
        const stars = "★".repeat(rev.rating) + "☆".repeat(5 - rev.rating);
        const deleteBtn = isAuthenticated
          ? `<button type="button" class="delete-review-btn" data-id="${rev._id}" style="padding: 0.2rem 0.5rem; border-radius: 4px; border: none; background: #ef4444; color: #fff; cursor: pointer; font-size: 0.75rem;">Delete</button>`
          : "";
        const item = document.createElement("div");
        item.style.cssText = "background: #0f172a; padding: 0.9rem; border-radius: 8px; border: 1px solid #334155;";
        item.innerHTML = `
          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.4rem;">
            <div>
              <strong style="color: #38bdf8;">${rev.authorUsername}</strong>
              <span style="color: #f59e0b; margin-left: 0.5rem;">${stars}</span>
            </div>
            <div style="display: flex; gap: 0.5rem; align-items: center;">
              <span style="font-size: 0.75rem; color: #94a3b8;">${new Date(rev.createdAt).toLocaleDateString()}</span>
              ${deleteBtn}
            </div>
          </div>
          <p style="color: #e2e8f0; font-size: 0.92rem; line-height: 1.45;">${rev.comment}</p>
        `;
        listEl.appendChild(item);
      });

      document.querySelectorAll(".delete-review-btn").forEach(btn => {
        btn.addEventListener("click", async (e) => {
          const token = localStorage.getItem("plamolog_token");
          await fetch(`/api/reviews/${e.target.dataset.id}`, {
            method: "DELETE",
            headers: { "Authorization": `Bearer ${token}` }
          });
          await fetchAndRenderReviews(kitId);
        });
      });
    } catch (err) {
      listEl.innerHTML = `<p style="color: #ef4444;">Failed to load reviews.</p>`;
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

      const imageHtml = kit.imageUrl
        ? `<div class="kit-image-placeholder" style="padding: 0; overflow: hidden; background: #0f172a;"><img src="${kit.imageUrl}" alt="${kit.title}" style="width: 100%; height: 100%; object-fit: cover; display: block;"></div>`
        : `<div class="kit-image-placeholder">[ Kit Image ]</div>`;

      const authControls = isAuthenticated ? `
        <select class="status-select" data-id="${kit._id}" style="padding: 0.35rem; border-radius: 5px; background: #0f172a; color: #f8fafc; border: 1px solid #475569; font-size: 0.85rem;">
          <option value="Backlog" ${kit.status === "Backlog" ? "selected" : ""}>Backlog</option>
          <option value="In Progress" ${kit.status === "In Progress" ? "selected" : ""}>In Progress</option>
          <option value="Completed" ${kit.status === "Completed" ? "selected" : ""}>Completed</option>
        </select>
        <label style="padding: 0.35rem 0.65rem; border-radius: 5px; background: #0284c7; color: #fff; cursor: pointer; font-size: 0.85rem;">
          Upload Art
          <input type="file" accept="image/*" class="card-art-input" data-id="${kit._id}" style="display: none;">
        </label>
        <button type="button" class="delete-kit-btn" data-id="${kit._id}" style="padding: 0.35rem 0.65rem; border-radius: 5px; border: none; background: #ef4444; color: #fff; cursor: pointer; font-size: 0.85rem;">Delete</button>
      ` : "";

      card.innerHTML = `
        ${imageHtml}
        <div class="kit-info">
          <span class="badge ${badgeClass}">${kit.manufacturer}</span>
          <h3 class="kit-title">${kit.title}</h3>
          <div class="kit-meta">
            <p><strong>Grade:</strong> ${kit.grade}</p>
            <p><strong>Status:</strong> ${kit.status}</p>
          </div>
          <div style="margin-top: 0.75rem; display: flex; gap: 0.45rem; align-items: center; flex-wrap: wrap;">
            <button type="button" class="open-reviews-btn" data-id="${kit._id}" data-title="${kit.title.replace(/"/g, '&quot;')}" style="padding: 0.35rem 0.65rem; border-radius: 5px; border: 1px solid #38bdf8; background: #0f172a; color: #38bdf8; cursor: pointer; font-size: 0.85rem; font-weight: 600;">Reviews</button>
            ${authControls}
          </div>
        </div>
      `;
      kitGrid.appendChild(card);
    });

    document.querySelectorAll(".open-reviews-btn").forEach(btn => {
      btn.addEventListener("click", (e) => {
        openReviewsModal(e.target.dataset.id, e.target.dataset.title);
      });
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

    document.querySelectorAll(".card-art-input").forEach(input => {
      input.addEventListener("change", async (e) => {
        const file = e.target.files[0];
        if (!file) return;
        const token = localStorage.getItem("plamolog_token");
        const imageUrl = await compressImageToDataURL(file);
        await fetch(`/api/kits/${e.target.dataset.id}`, {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${token}`
          },
          body: JSON.stringify({ imageUrl })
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
        <a href="profile.html">My Profile</a>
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
