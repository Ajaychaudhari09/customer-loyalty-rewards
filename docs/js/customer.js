const claimForm = document.getElementById("claimForm");
const custName = document.getElementById("custName");
const custContact = document.getElementById("custContact");
const boxCode = document.getElementById("boxCode");
const claimBtn = document.getElementById("claimBtn");
const claimMsg = document.getElementById("claimMsg");
const lookupBtn = document.getElementById("lookupBtn");
const balVal = document.getElementById("balVal");
const tierVal = document.getElementById("tierVal");
const tierFill = document.getElementById("tierFill");
const tierHint = document.getElementById("tierHint");
const ledgerList = document.getElementById("ledgerList");
const rewardList = document.getElementById("rewardList");
const redeemMsg = document.getElementById("redeemMsg");
const adminLink = document.getElementById("adminLink");
const rateForm = document.getElementById("rateForm");
const rateMsg = document.getElementById("rateMsg");

let hasBackend = true;

function showMsg(el, text, isErr) {
  el.textContent = text;
  el.className = `alert ${isErr ? "alert-err" : "alert-ok"}`;
  el.classList.remove("hidden");
}

function getDemoState() {
  return JSON.parse(localStorage.getItem("flr_demo_state") || JSON.stringify({
    balance: 100,
    lifetime: 100,
    usedCodes: [],
    ledger: [{ delta: 100, note: "Demo starter credit", created_at: new Date().toISOString() }],
    rewards: [
      { id: "r1", title: "Free Bonus Product Box", description: "Redeem for any standard factory product box shipped free.", points_cost: 300 },
      { id: "r2", title: "$10 Factory Store Voucher", description: "Digital discount code valid on direct factory orders.", points_cost: 500 },
    ],
  }));
}

function saveDemoState(st) {
  localStorage.setItem("flr_demo_state", JSON.stringify(st));
}

function renderLedger(items) {
  ledgerList.textContent = "";
  if (!items || !items.length) {
    ledgerList.textContent = "No point activity yet.";
    return;
  }
  items.slice(0, 6).forEach((entry) => {
    const row = document.createElement("div");
    row.style.cssText = "display:flex;justify-content:space-between;padding:0.35rem 0;border-bottom:1px solid var(--border-subtle);";
    const left = document.createElement("span");
    left.textContent = entry.note || entry.reason;
    const right = document.createElement("strong");
    right.className = "mono";
    right.textContent = `${entry.delta > 0 ? "+" : ""}${entry.delta} pts`;
    row.appendChild(left);
    row.appendChild(right);
    ledgerList.appendChild(row);
  });
}

function renderRewards(rewards) {
  rewardList.textContent = "";
  rewards.forEach((rw) => {
    const item = document.createElement("div");
    item.className = "reward-item";
    const info = document.createElement("div");
    const title = document.createElement("strong");
    title.textContent = rw.title;
    const desc = document.createElement("div");
    desc.style.cssText = "font-size:0.86rem;color:var(--text-secondary);";
    desc.textContent = rw.description;
    info.appendChild(title);
    info.appendChild(desc);

    const right = document.createElement("div");
    right.style.cssText = "display:flex;align-items:center;gap:0.75rem;flex-shrink:0;";
    const cost = document.createElement("span");
    cost.className = "badge";
    cost.textContent = `${rw.points_cost} pts`;
    const btn = document.createElement("button");
    btn.className = "btn";
    btn.type = "button";
    btn.textContent = "Redeem";
    btn.addEventListener("click", () => handleRedeem(rw.id, rw.points_cost, rw.title));
    right.appendChild(cost);
    right.appendChild(btn);

    item.appendChild(info);
    item.appendChild(right);
    rewardList.appendChild(item);
  });
}

function updateTierBar(lifetime) {
  if (!tierFill || !tierHint) return;
  const pts = Number(lifetime || 0);
  if (pts >= 1500) {
    tierFill.style.width = "100%";
    tierHint.textContent = "Gold Tier unlocked (1,500+ lifetime pts)";
  } else if (pts >= 500) {
    tierFill.style.width = `${Math.min(100, ((pts - 500) / 1000) * 100)}%`;
    tierHint.textContent = `${pts} / 1,500 pts to Gold`;
  } else {
    tierFill.style.width = `${Math.min(100, (pts / 500) * 100)}%`;
    tierHint.textContent = `${pts} / 500 pts to Silver`;
  }
}

async function loadSummary() {
  const contact = custContact.value.trim();
  if (!contact) return;
  if (!hasBackend) {
    const st = getDemoState();
    balVal.textContent = st.balance;
    tierVal.textContent = st.lifetime >= 1500 ? "Gold" : st.lifetime >= 500 ? "Silver" : "Bronze";
    updateTierBar(st.lifetime);
    renderLedger(st.ledger);
    return;
  }
  const res = await fetch(`api/customer.php?contact=${encodeURIComponent(contact)}`);
  if (!res.ok) return;
  const data = await res.json();
  balVal.textContent = data.points_balance;
  tierVal.textContent = data.tier;
  updateTierBar(data.lifetime_points);
  renderLedger(data.ledger);
}

async function handleRedeem(rewardId, cost, title) {
  redeemMsg.classList.add("hidden");
  const contact = custContact.value.trim();
  if (!contact) {
    return showMsg(redeemMsg, "Enter your email or phone above before redeeming a reward.", true);
  }
  if (!hasBackend) {
    const st = getDemoState();
    if (st.balance < cost) return showMsg(redeemMsg, "Insufficient points balance.", true);
    st.balance -= cost;
    st.ledger.unshift({ delta: -cost, note: `Redeemed: ${title}`, created_at: new Date().toISOString() });
    saveDemoState(st);
    await loadSummary();
    return showMsg(redeemMsg, `Redeemed "${title}" (demo mode).`, false);
  }
  const res = await fetch("api/redeem.php", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ contact, reward_id: rewardId }),
  });
  const data = await res.json();
  if (!res.ok) return showMsg(redeemMsg, data.detail || "Redemption failed.", true);
  showMsg(redeemMsg, `Reward requested: ${data.reward_title} (Remaining balance: ${data.points_balance} pts).`, false);
  await loadSummary();
}

claimForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  claimMsg.classList.add("hidden");
  claimBtn.disabled = true;
  try {
    const name = custName.value.trim();
    const contact = custContact.value.trim();
    const code = boxCode.value.trim();
    localStorage.setItem("flr_name", name);
    localStorage.setItem("flr_contact", contact);

    if (!hasBackend) {
      const st = getDemoState();
      if (st.usedCodes.includes(code.toUpperCase())) throw new Error("This box code has already been redeemed.");
      st.usedCodes.push(code.toUpperCase());
      st.balance += 100;
      st.lifetime += 100;
      st.ledger.unshift({ delta: 100, note: `Box claim (${code.toUpperCase()})`, created_at: new Date().toISOString() });
      saveDemoState(st);
      await loadSummary();
      showMsg(claimMsg, "Demo Mode: Claimed +100 pts! Generate real batches on the FastAPI server.", false);
      boxCode.value = "";
      return;
    }

    const res = await fetch("api/claim.php", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, contact, code }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.detail || "Claim failed.");
    if (window.Loyalty3D) window.Loyalty3D.pulseClaim();
    showMsg(claimMsg, `Verified! +${data.points_earned} pts from ${data.product_name}. Balance: ${data.points_balance} pts (${data.tier}).`, false);
    boxCode.value = "";
    await loadSummary();
  } catch (err) {
    showMsg(claimMsg, err.message, true);
  } finally {
    claimBtn.disabled = false;
  }
});

lookupBtn.addEventListener("click", loadSummary);

if (rateForm) {
  rateForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    rateMsg.classList.add("hidden");
    const contact = custContact.value.trim();
    const sku = document.getElementById("rateSku").value.trim();
    const stars = Number(document.getElementById("rateStars").value);
    const review = document.getElementById("rateReview").value.trim();
    if (!contact) return showMsg(rateMsg, "Enter your email or phone above first.", true);
    if (!hasBackend) {
      return showMsg(rateMsg, `Thanks! Saved ${stars}★ rating for ${sku} (demo mode).`, false);
    }
    const res = await fetch("api/rate.php", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ contact, product_sku: sku, stars, review }),
    });
    const data = await res.json();
    if (!res.ok) return showMsg(rateMsg, data.detail || "Could not submit rating.", true);
    showMsg(rateMsg, `Rated ${data.product_sku}: ${data.avg_stars}★ average (${data.rating_count} review(s)).`, false);
    document.getElementById("rateReview").value = "";
  });
}

async function init() {
  const params = new URLSearchParams(window.location.search);
  if (params.get("code")) boxCode.value = params.get("code");
  custName.value = localStorage.getItem("flr_name") || "";
  custContact.value = localStorage.getItem("flr_contact") || "";

  try {
    const res = await fetch("api/rewards.php", { cache: "no-store" });
    if (res.ok) {
      hasBackend = true;
      const data = await res.json();
      renderRewards(data.rewards);
      await loadSummary();
      return;
    }
  } catch {
    // Static GitHub Pages fallback
  }
  hasBackend = false;
  if (adminLink) adminLink.setAttribute("href", "admin.html");
  const st = getDemoState();
  renderRewards(st.rewards);
  await loadSummary();
}

init();
