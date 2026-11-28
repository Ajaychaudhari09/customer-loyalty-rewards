/* Pure HTML/CSS/JS Owner Console Demo (localStorage for GitHub Pages) */
(function () {
  "use strict";

  const adminTokenInput = document.getElementById("adminToken");
  const loginBtn = document.getElementById("loginBtn");
  const authMsg = document.getElementById("authMsg");
  const dashBody = document.getElementById("dashBody");
  const kpiGrid = document.getElementById("kpiGrid");
  const batchForm = document.getElementById("batchForm");
  const batchResult = document.getElementById("batchResult");
  const batchRows = document.getElementById("batchRows");
  const redemptionRows = document.getElementById("redemptionRows");
  const fraudRows = document.getElementById("fraudRows");

  function getStore() {
    try {
      const s = JSON.parse(localStorage.getItem("bm_demo_store") || "null");
      if (s && s.users && s.codes) return s;
    } catch {}
    const init = {
      users: [],
      codes: {
        "BOX-DEMO-2026": { product: "WIDGET-100 · Precision Box", points: 250, used: false },
        "BOX-MINT-7788": { product: "PACK-250 · Industrial Kit", points: 500, used: false },
        "BOX-GOLD-9900": { product: "PRO-500 · Flagship Crate", points: 1000, used: false },
      },
      batches: [],
    };
    localStorage.setItem("bm_demo_store", JSON.stringify(init));
    return init;
  }

  function saveStore(s) {
    localStorage.setItem("bm_demo_store", JSON.stringify(s));
  }

  function renderDashboard() {
    const store = getStore();
    const codeEntries = Object.entries(store.codes || {});
    const totalCodes = codeEntries.length;
    const redeemed = codeEntries.filter(([, v]) => v.used).length;
    const rate = totalCodes ? ((redeemed / totalCodes) * 100).toFixed(1) : "0.0";

    if (kpiGrid) {
      kpiGrid.innerHTML = [
        ["Boxes Issued", totalCodes],
        ["Codes Redeemed", redeemed],
        ["Redemption Rate", `${rate}%`],
        ["Active Customers", store.users.length],
      ]
        .map(([k, v]) => `<div class="stat"><span>${k}</span><strong>${v}</strong></div>`)
        .join("");
    }

    if (batchRows) {
      batchRows.innerHTML = codeEntries
        .slice(0, 20)
        .map(
          ([code, info]) => `<tr>
            <td><code>${code}</code></td>
            <td>${info.product}</td>
            <td>${info.points} pts</td>
            <td>${info.used ? "Redeemed" : "Unused"}</td>
          </tr>`
        )
        .join("");
    }

    if (redemptionRows) {
      redemptionRows.innerHTML = '<tr><td colspan="5" style="color:var(--muted);">Demo mode: customer redemptions are credited instantly in Customer Portal.</td></tr>';
    }
    if (fraudRows) {
      fraudRows.innerHTML = '<tr><td colspan="5" style="color:var(--muted);">No suspicious duplicate attempts recorded in this browser session.</td></tr>';
    }
  }

  if (loginBtn) {
    loginBtn.addEventListener("click", () => {
      const tok = (adminTokenInput && adminTokenInput.value.trim()) || "factory-owner-dev-token";
      if (!tok) return;
      if (authMsg) {
        authMsg.textContent = "Owner Console unlocked (GitHub Pages Pure-JS Demo Mode).";
        authMsg.className = "msg ok";
        authMsg.classList.remove("hidden");
      }
      if (dashBody) dashBody.classList.remove("hidden");
      renderDashboard();
    });
  }

  if (batchForm) {
    batchForm.addEventListener("submit", (e) => {
      e.preventDefault();
      const sku = (document.getElementById("sku")?.value || "WIDGET-100").trim();
      const name = (document.getElementById("prodName")?.value || "Precision Box").trim();
      const pts = Number(document.getElementById("pts")?.value || 100);
      const qty = Math.min(20, Math.max(1, Number(document.getElementById("qty")?.value || 5)));

      const store = getStore();
      const created = [];
      const alpha = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
      for (let i = 0; i < qty; i++) {
        let p1 = "", p2 = "";
        for (let j = 0; j < 4; j++) {
          p1 += alpha[Math.floor(Math.random() * alpha.length)];
          p2 += alpha[Math.floor(Math.random() * alpha.length)];
        }
        const code = `BOX-${p1}-${p2}`;
        store.codes[code] = { product: `${sku} · ${name}`, points: pts, used: false };
        created.push(code);
      }
      saveStore(store);
      if (batchResult) {
        batchResult.textContent = `Minted ${qty} codes (ready to claim in Customer Portal): ${created.join(", ")}`;
        batchResult.className = "msg ok";
        batchResult.classList.remove("hidden");
      }
      renderDashboard();
    });
  }
})();
