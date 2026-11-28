(function () {
  "use strict";

  const $ = (id) => document.getElementById(id);

  const el = {
    loading: $("bm-loading"),
    authGate: $("auth-gate-section"),
    tabLogin: $("tab-login"),
    tabSignup: $("tab-signup"),
    loginForm: $("gate-login-form"),
    loginIdentifier: $("gate-login-identifier"),
    loginPass: $("gate-login-pass"),
    loginMsg: $("gate-login-msg"),
    signupForm: $("gate-signup-form"),
    signupName: $("gate-signup-name"),
    signupContact: $("gate-signup-contact"),
    signupPass: $("gate-signup-pass"),
    signupMsg: $("gate-signup-msg"),
    portal: $("customer-portal"),
    welcomeTitle: $("welcome-title"),
    welcomeSub: $("welcome-sub"),
    signOutBtn: $("signout-btn"),
    claimForm: $("claimForm"),
    claimCode: $("claimCode"),
    claimMsg: $("claimMsg"),
    statBalance: $("statBalance"),
    statLifetime: $("statLifetime"),
    statTier: $("statTier"),
    tierBar: $("tierBar"),
    tierHint: $("tierHint"),
    rewardsList: $("rewardsList"),
    redeemMsg: $("redeemMsg"),
    ledgerBody: $("ledgerBody"),
    rateForm: $("rateForm"),
    rateSku: $("rateSku"),
    rateStars: $("rateStars"),
    rateReview: $("rateReview"),
    rateMsg: $("rateMsg"),
  };

  let currentCustomer = null;

  function showStatus(node, msg, isErr) {
    if (!node) return;
    node.textContent = msg;
    node.className = isErr ? "msg err" : "msg ok";
    node.classList.remove("hidden");
  }

  function hideStatus(node) {
    if (!node) return;
    node.classList.add("hidden");
    node.textContent = "";
  }

  function switchAuthTab(mode) {
    const isLogin = mode === "login";
    if (el.tabLogin) el.tabLogin.classList.toggle("is-active", isLogin);
    if (el.tabSignup) el.tabSignup.classList.toggle("is-active", !isLogin);
    if (el.loginForm) el.loginForm.hidden = !isLogin;
    if (el.signupForm) el.signupForm.hidden = isLogin;
    hideStatus(el.loginMsg);
    hideStatus(el.signupMsg);
  }

  function showAuthGate(tab = "login") {
    if (el.portal) el.portal.hidden = true;
    if (el.authGate) el.authGate.hidden = false;
    switchAuthTab(tab);
  }

  function renderCustomer(c) {
    currentCustomer = c;
    if (el.authGate) el.authGate.hidden = true;
    if (el.portal) el.portal.hidden = false;
    if (el.welcomeTitle) el.welcomeTitle.textContent = `Welcome, ${c.display_name}`;
    if (el.welcomeSub) el.welcomeSub.textContent = `Account: ${c.contact} · ${c.tier} Tier Member`;

    const bal = Number(c.points_balance || 0);
    const life = Number(c.lifetime_points || 0);
    if (el.statBalance) el.statBalance.textContent = `${bal} pts`;
    if (el.statLifetime) el.statLifetime.textContent = `${life} pts`;
    if (el.statTier) el.statTier.textContent = c.tier || "Bronze";

    let pct = 100;
    let hint = "Gold Tier unlocked! Maximum factory perks active.";
    if (life < 500) {
      pct = Math.min(100, Math.round((life / 500) * 100));
      hint = `${500 - life} more lifetime points to reach Silver Tier`;
    } else if (life < 1500) {
      pct = Math.min(100, Math.round(((life - 500) / 1000) * 100));
      hint = `${1500 - life} more lifetime points to reach Gold Tier`;
    }
    if (el.tierBar) el.tierBar.style.width = `${pct}%`;
    if (el.tierHint) el.tierHint.textContent = hint;

    if (el.ledgerBody) {
      const rows = c.ledger || [];
      if (!rows.length) {
        el.ledgerBody.innerHTML = '<tr><td colspan="4" style="color:var(--muted);">No transactions yet. Claim a box code above to earn points!</td></tr>';
      } else {
        el.ledgerBody.innerHTML = rows
          .map(
            (r) => `<tr>
              <td>${new Date(r.created_at).toLocaleString()}</td>
              <td>${r.reason}</td>
              <td>${r.note || ""}</td>
              <td style="font-weight:700;color:${r.delta >= 0 ? "var(--accent-glow)" : "#f87171"}">${r.delta >= 0 ? "+" : ""}${r.delta}</td>
            </tr>`
          )
          .join("");
      }
    }
  }

  async function loadRewards() {
    try {
      const res = await fetch("api/rewards.php", { cache: "no-store" });
      const data = await res.json();
      const rewards = data.rewards || [];
      if (!el.rewardsList) return;
      el.rewardsList.innerHTML = rewards
        .map(
          (rw) => `<div class="reward-item">
            <div>
              <strong>${rw.title}</strong>
              <p style="margin:.2rem 0 0;color:var(--muted);font-size:.88rem;">${rw.description}</p>
            </div>
            <div style="display:flex;align-items:center;gap:.75rem;">
              <span class="pill">${rw.points_cost} pts</span>
              <button class="btn small" type="button" data-redeem="${rw.id}">Redeem</button>
            </div>
          </div>`
        )
        .join("");

      el.rewardsList.querySelectorAll("[data-redeem]").forEach((btn) => {
        btn.addEventListener("click", () => redeemReward(btn.getAttribute("data-redeem")));
      });
    } catch {}
  }

  async function refreshSession() {
    try {
      const res = await fetch("api/auth.php", { cache: "no-store" });
      const data = await res.json();
      if (el.loading) el.loading.hidden = true;
      if (data.customer) {
        renderCustomer(data.customer);
        await loadRewards();
      } else {
        showAuthGate("login");
      }
    } catch {
      if (el.loading) el.loading.hidden = true;
      showAuthGate("login");
    }
  }

  async function redeemReward(rewardId) {
    hideStatus(el.redeemMsg);
    try {
      const res = await fetch("api/redeem.php", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reward_id: rewardId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Redemption failed.");
      showStatus(el.redeemMsg, `Redeemed "${data.reward_title}" for ${data.points_spent} pts! Status: ${data.status}.`, false);
      await refreshSession();
    } catch (err) {
      showStatus(el.redeemMsg, err.message, true);
    }
  }

  if (el.tabLogin) el.tabLogin.addEventListener("click", () => switchAuthTab("login"));
  if (el.tabSignup) el.tabSignup.addEventListener("click", () => switchAuthTab("signup"));

  if (el.loginForm) {
    el.loginForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      hideStatus(el.loginMsg);
      try {
        const res = await fetch("api/auth.php", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "login",
            identifier: el.loginIdentifier.value.trim(),
            password: el.loginPass.value,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.detail || "Sign in failed.");
        renderCustomer(data.customer);
        await loadRewards();
      } catch (err) {
        showStatus(el.loginMsg, err.message, true);
      }
    });
  }

  if (el.signupForm) {
    el.signupForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      hideStatus(el.signupMsg);
      try {
        const res = await fetch("api/auth.php", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "signup",
            name: el.signupName.value.trim(),
            contact: el.signupContact.value.trim(),
            password: el.signupPass.value,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.detail || "Sign up failed.");
        renderCustomer(data.customer);
        await loadRewards();
      } catch (err) {
        showStatus(el.signupMsg, err.message, true);
      }
    });
  }

  if (el.signOutBtn) {
    el.signOutBtn.addEventListener("click", async () => {
      await fetch("api/auth.php", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "logout" }),
      });
      currentCustomer = null;
      showAuthGate("login");
    });
  }

  if (el.claimForm) {
    el.claimForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      hideStatus(el.claimMsg);
      try {
        const res = await fetch("api/claim.php", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ code: el.claimCode.value.trim() }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.detail || "Could not claim box code.");
        if (window.Loyalty3D) window.Loyalty3D.pulseClaim();
        showStatus(el.claimMsg, `Verified! +${data.points_earned} pts from ${data.product_name}. New balance: ${data.points_balance} pts.`, false);
        el.claimCode.value = "";
        await refreshSession();
      } catch (err) {
        showStatus(el.claimMsg, err.message, true);
      }
    });
  }

  if (el.rateForm) {
    el.rateForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      hideStatus(el.rateMsg);
      try {
        const res = await fetch("api/rate.php", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            product_sku: el.rateSku.value,
            stars: Number(el.rateStars.value),
            review: el.rateReview.value.trim(),
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.detail || "Could not submit rating.");
        showStatus(el.rateMsg, `Thank you! ${data.product_sku} average is now ${data.avg_stars}★ (${data.rating_count} ratings).`, false);
        el.rateReview.value = "";
      } catch (err) {
        showStatus(el.rateMsg, err.message, true);
      }
    });
  }

  refreshSession();
})();
