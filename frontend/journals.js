let isAuthenticated = false;

document.addEventListener("DOMContentLoaded", async () => {
  const kitFilter = document.getElementById("journal-kit-filter");
  const entryKitSelect = document.getElementById("entry-kit");
  const toggleBtn = document.getElementById("toggle-journal-btn");
  const addForm = document.getElementById("add-journal-form");
  const formMsg = document.getElementById("journal-form-msg");
  const feed = document.getElementById("journal-feed");

  await checkJournalAuth();
  await populateKitDropdowns();
  await loadJournals();

  toggleBtn.addEventListener("click", () => {
    addForm.style.display = addForm.style.display === "none" ? "block" : "none";
  });

  kitFilter.addEventListener("change", () => loadJournals(kitFilter.value));

  addForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const token = localStorage.getItem("plamolog_token");
    const payload = {
      kitId: entryKitSelect.value,
      milestone: document.getElementById("entry-milestone").value,
      hoursSpent: document.getElementById("entry-hours").value,
      notes: document.getElementById("entry-notes").value.trim()
    };

    try {
      const res = await fetch("/api/journals", {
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
        formMsg.textContent = "Build log saved to MongoDB!";
        document.getElementById("entry-notes").value = "";
        await loadJournals(kitFilter.value);
      } else {
        formMsg.style.color = "#ef4444";
        formMsg.textContent = data.error || "Failed to save entry.";
      }
    } catch (err) {
      formMsg.style.color = "#ef4444";
      formMsg.textContent = "Backend unreachable.";
    }
  });

  async function populateKitDropdowns() {
    try {
      const res = await fetch("/api/kits");
      if (!res.ok) return;
      const kits = await res.json();
      kits.forEach(kit => {
        const label = `${kit.title} (${kit.manufacturer})`;
        kitFilter.add(new Option(label, kit._id));
        entryKitSelect.add(new Option(label, kit._id));
      });
    } catch (err) {
      console.error("Failed to load kits:", err);
    }
  }

  async function loadJournals(kitId = "") {
    try {
      const url = kitId ? `/api/journals?kitId=${encodeURIComponent(kitId)}` : "/api/journals";
      const res = await fetch(url);
      if (!res.ok) return;
      const entries = await res.json();
      renderFeed(entries);
    } catch (err) {
      console.error("Failed to load journals:", err);
    }
  }

  function renderFeed(entries) {
    feed.innerHTML = "";
    if (entries.length === 0) {
      feed.innerHTML = `<div style="background: #1e293b; padding: 1.5rem; border-radius: 10px; border: 1px solid #334155; color: #94a3b8; text-align: center;">No build journal entries logged yet. Click <strong>+ Log Build Session</strong> to post your first progress update!</div>`;
      return;
    }

    entries.forEach(entry => {
      const kitTitle = entry.kit ? entry.kit.title : "Deleted Kit";
      const manufacturer = entry.kit ? entry.kit.manufacturer : "Unknown";
      const dateStr = new Date(entry.createdAt).toLocaleString();

      const card = document.createElement("div");
      card.style.cssText = "background: #1e293b; padding: 1.25rem; border-radius: 10px; border: 1px solid #334155;";

      const deleteBtn = isAuthenticated
        ? `<button type="button" class="delete-journal-btn" data-id="${entry._id}" style="padding: 0.3rem 0.65rem; border-radius: 5px; border: none; background: #ef4444; color: #fff; cursor: pointer; font-size: 0.8rem;">Delete</button>`
        : "";

      card.innerHTML = `
        <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 1rem; flex-wrap: wrap; margin-bottom: 0.65rem;">
          <div>
            <span class="badge badge-bandai" style="margin-right: 0.4rem;">${manufacturer}</span>
            <span style="background: #0f172a; color: #38bdf8; border: 1px solid #38bdf8; padding: 0.2rem 0.55rem; border-radius: 999px; font-size: 0.75rem; font-weight: 600;">${entry.milestone}</span>
            <h3 style="margin-top: 0.5rem; font-size: 1.15rem;">${kitTitle}</h3>
          </div>
          <div style="text-align: right; font-size: 0.85rem; color: #94a3b8;">
            <div><strong>Builder:</strong> ${entry.authorUsername} • <strong>${entry.hoursSpent} hrs</strong></div>
            <div style="margin-bottom: 0.4rem;">${dateStr}</div>
            ${deleteBtn}
          </div>
        </div>
        <p style="color: #e2e8f0; line-height: 1.55; white-space: pre-wrap;">${entry.notes}</p>
      `;
      feed.appendChild(card);
    });

    document.querySelectorAll(".delete-journal-btn").forEach(btn => {
      btn.addEventListener("click", async (e) => {
        const token = localStorage.getItem("plamolog_token");
        await fetch(`/api/journals/${e.target.dataset.id}`, {
          method: "DELETE",
          headers: { "Authorization": `Bearer ${token}` }
        });
        await loadJournals(kitFilter.value);
      });
    });
  }
});

async function checkJournalAuth() {
  const token = localStorage.getItem("plamolog_token");
  const navLinks = document.querySelector(".nav-links");
  const toggleBtn = document.getElementById("toggle-journal-btn");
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
        <a href="journals.html" class="active">Build Journals</a>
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
    }
  } catch (err) {
    console.error("Auth check failed:", err);
  }
}
