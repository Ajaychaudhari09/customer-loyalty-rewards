const adminTokenInput = document.getElementById("adminToken");
const loginBtn = document.getElementById("loginBtn");
const authMsg = document.getElementById("authMsg");
const dashBody = document.getElementById("dashBody");
const kpiGrid = document.getElementById("kpiGrid");
const batchForm = document.getElementById("batchForm");
const batchResult = document.getElementById("batchResult");
const rewardForm = document.getElementById("rewardForm");
const rwMsg = document.getElementById("rwMsg");
const batchRows = document.getElementById("batchRows");
const redemptionRows = document.getElementById("redemptionRows");
const fraudRows = document.getElementById("fraudRows");
const custLink = document.getElementById("custLink");

function getToken() {
  return adminTokenInput.value.trim();
}

async function apiAdmin(path, options = {}) {
  const res = await fetch(path, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      "X-Admin-Token": getToken(),
      ...(options.headers || {}),
    },
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.detail || "Admin request failed.");
  return data;
}

function renderKpis(m) {
  kpiGrid.textContent = "";
  const items = [
    ["Boxes Issued", m.total_codes],
    ["Codes Redeemed", m.redeemed_codes],
    ["Redemption Rate", `${m.redemption_rate_pct}%`],
    ["Active Customers", m.total_customers],
    ["Pending Rewards", m.pending_redemptions],
    ["Fraud Alerts", m.fraud_alert_count],
  ];
  items.forEach(([label, val]) => {
    const box = document.createElement("div");
    box.className = "kpi";
    const l = document.createElement("div");
    l.className = "kpi-label";
    l.textContent = label;
    const v = document.createElement("div");
    v.className = "kpi-val";
    v.textContent = val;
    box.appendChild(l);
    box.appendChild(v);
    kpiGrid.appendChild(box);
  });
}

async function refreshDashboard() {
  const data = await apiAdmin("api/admin.php?action=overview");
  dashBody.classList.remove("hidden");
  renderKpis(data.metrics);

  batchRows.textContent = "";
  data.batches.forEach((b) => {
    const tr = document.createElement("tr");
    [b.product_sku, b.product_name, b.points_value, `${b.redeemed_count || 0} / ${b.quantity}`, b.revoked_count || 0].forEach((val) => {
      const td = document.createElement("td");
      td.textContent = val;
      tr.appendChild(td);
    });
    const actTd = document.createElement("td");
    const btn = document.createElement("button");
    btn.className = "btn btn-outline";
    btn.type = "button";
    btn.textContent = "Revoke Unused";
    btn.addEventListener("click", async () => {
      await apiAdmin("api/admin.php?action=revoke", { method: "POST", body: JSON.stringify({ batch_id: b.id }) });
      await refreshDashboard();
    });
    actTd.appendChild(btn);
    tr.appendChild(actTd);
    batchRows.appendChild(tr);
  });

  redemptionRows.textContent = "";
  data.redemptions.forEach((r) => {
    const tr = document.createElement("tr");
    [`${r.display_name} (${r.contact_key})`, r.reward_title, r.points_spent, r.status].forEach((val) => {
      const td = document.createElement("td");
      td.textContent = val;
      tr.appendChild(td);
    });
    const actTd = document.createElement("td");
    if (r.status === "pending") {
      const okBtn = document.createElement("button");
      okBtn.className = "btn";
      okBtn.type = "button";
      okBtn.textContent = "Fulfill";
      okBtn.style.marginRight = "0.35rem";
      okBtn.addEventListener("click", async () => {
        await apiAdmin("api/admin.php?action=redemption", {
          method: "POST",
          body: JSON.stringify({ redemption_id: r.id, status: "fulfilled" }),
        });
        await refreshDashboard();
      });
      const rejBtn = document.createElement("button");
      rejBtn.className = "btn btn-danger";
      rejBtn.type = "button";
      rejBtn.textContent = "Reject";
      rejBtn.addEventListener("click", async () => {
        await apiAdmin("api/admin.php?action=redemption", {
          method: "POST",
          body: JSON.stringify({ redemption_id: r.id, status: "rejected" }),
        });
        await refreshDashboard();
      });
      actTd.appendChild(okBtn);
      actTd.appendChild(rejBtn);
    } else {
      actTd.textContent = "—";
    }
    tr.appendChild(actTd);
    redemptionRows.appendChild(tr);
  });

  fraudRows.textContent = "";
  data.fraud_alerts.forEach((f) => {
    const tr = document.createElement("tr");
    [f.ip_hash, f.contact_key || "—", f.reason, f.attempt_count, new Date(f.created_at).toLocaleString()].forEach((val) => {
      const td = document.createElement("td");
      td.textContent = val;
      tr.appendChild(td);
    });
    fraudRows.appendChild(tr);
  });
}

loginBtn.addEventListener("click", async () => {
  authMsg.classList.add("hidden");
  try {
    await refreshDashboard();
    sessionStorage.setItem("flr_admin_token", getToken());
    authMsg.textContent = "Owner console unlocked.";
    authMsg.className = "alert alert-ok";
    authMsg.classList.remove("hidden");
  } catch (err) {
    authMsg.textContent = err.message;
    authMsg.className = "alert alert-err";
    authMsg.classList.remove("hidden");
  }
});

batchForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const data = await apiAdmin("api/admin.php?action=batch", {
    method: "POST",
    body: JSON.stringify({
      product_sku: document.getElementById("skuInput").value.trim(),
      product_name: document.getElementById("prodInput").value.trim(),
      points_value: Number(document.getElementById("ptsInput").value),
      quantity: Number(document.getElementById("qtyInput").value),
    }),
  });
  batchResult.className = "alert alert-ok";
  batchResult.textContent = "";
  const hdr = document.createElement("div");
  hdr.textContent = `Generated ${data.quantity} single-use codes for ${data.product_name}:`;
  const list = document.createElement("pre");
  list.className = "mono";
  list.style.cssText = "margin-top:0.5rem;max-height:130px;overflow:auto;font-size:0.8rem;";
  list.textContent = data.codes.join("\n");
  const dl = document.createElement("a");
  dl.className = "nav-btn";
  dl.style.marginTop = "0.5rem";
  dl.textContent = "Download CSV for Packaging Line";
  const csv = "product_sku,product_name,points_value,claim_code\n" +
    data.codes.map((c) => `${data.product_sku},${data.product_name},${data.points_value},${c}`).join("\n");
  dl.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
  dl.download = `${data.product_sku}-codes.csv`;
  batchResult.appendChild(hdr);
  batchResult.appendChild(list);
  batchResult.appendChild(dl);
  batchResult.classList.remove("hidden");
  await refreshDashboard();
});

rewardForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  await apiAdmin("api/admin.php?action=reward", {
    method: "POST",
    body: JSON.stringify({
      title: document.getElementById("rwTitle").value.trim(),
      description: document.getElementById("rwDesc").value.trim(),
      points_cost: Number(document.getElementById("rwCost").value),
    }),
  });
  rwMsg.textContent = "Reward added to catalog.";
  rwMsg.className = "alert alert-ok";
  rwMsg.classList.remove("hidden");
  rewardForm.reset();
  await refreshDashboard();
});

(async () => {
  const saved = sessionStorage.getItem("flr_admin_token");
  if (saved) {
    adminTokenInput.value = saved;
    try { await refreshDashboard(); } catch {}
  }
  try {
    const h = await fetch("/api/health");
    if (!h.ok && custLink) custLink.setAttribute("href", "index.html");
  } catch {
    if (custLink) custLink.setAttribute("href", "index.html");
  }
})();
