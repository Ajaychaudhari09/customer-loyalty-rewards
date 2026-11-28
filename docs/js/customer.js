/* Pure HTML/CSS/JS Customer Loyalty Demo (localStorage + Auth Gate for GitHub Pages) */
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

  const DEFAULT_CODES = {
    "BOX-DEMO-2026": { product: "WIDGET-100 · Precision Box", points: 250, used: false },
    "BOX-MINT-7788": { product: "PACK-250 · Industrial Kit", points: 500, used: false },
    "BOX-GOLD-9900": { product: "PRO-500 · Flagship Crate", points: 1000, used: false },
  };
  const REWARDS = [
    { id: "r1", title: "Free Bonus Product Box", description: "Redeem for any standard factory product box shipped free.", points_cost: 300 },
    { id: "r2", title: "$10 Factory Store Voucher", description: "Digital discount code valid on direct factory orders.", points_cost: 500 },
    { id: "r3", title: "Limited Edition Merch Kit", description: "Factory-branded insulated bottle and tote bag.", points_cost: 1000 },
  ];

  function getStore() {
    try {
      const s = JSON.parse(localStorage.getItem("bm_demo_store") || "null");
      if (s && s.users && s.codes) return s;
    } catch {}
    const init = { users: [], codes: { ...DEFAULT_CODES } };
    localStorage.setItem("bm_demo_store", JSON.stringify(init));
    return init;
  }
  function saveStore(s) {
    localStorage.setItem("bm_demo_store", JSON.stringify(s));
  }
  function computeTier(life) {
    if (life >= 1500) return "Gold";
    if (life >= 500) return "Silver";
    return "Bronze";
  }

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

  function renderCustomer(u) {
    if (el.authGate) el.authGate.hidden = true;
    if (el.portal) el.portal.hidden = false;
    const tier = computeTier(u.lifetime_points);
    if (el.welcomeTitle) el.welcomeTitle.textContent = `Welcome, ${u.display_name}`;
    if (el.welcomeSub) el.welcomeSub.textContent = `Demo Mode (GitHub Pages) · Try codes: BOX-DEMO-2026, BOX-MINT-7788, BOX-GOLD-9900`;
    if (el.statBalance) el.statBalance.textContent = `${u.points_balance} pts`;
    if (el.statLifetime) el.statLifetime.textContent = `${u.lifetime_points} pts`;
    if (el.statTier) el.statTier.textContent = tier;

    let pct = 100;
    let hint = "Gold Tier unlocked!";
    if (u.lifetime_points < 500) {
      pct = Math.round((u.lifetime_points / 500) * 100);
      hint = `${500 - u.lifetime_points} more lifetime points to reach Silver Tier`;
    } else if (u.lifetime_points < 1500) {
      pct = Math.round(((u.lifetime_points - 500) / 1000) * 100);
      hint = `${1500 - u.lifetime_points} more lifetime points to reach Gold Tier`;
    }
    if (el.tierBar) el.tierBar.style.width = `${pct}%`;
    if (el.tierHint) el.tierHint.textContent = hint;

    if (el.ledgerBody) {
      el.ledgerBody.innerHTML = u.ledger.length
        ? u.ledger.map((r) => `<tr><td>${new Date(r.created_at).toLocaleString()}</td><td>${r.reason}</td><td>${r.note}</td><td style="font-weight:700;color:${r.delta >= 0 ? "var(--accent-glow)" : "#f87171"}">${r.delta >= 0 ? "+" : ""}${r.delta}</td></tr>`).join("")
        : '<tr><td colspan="4" style="color:var(--muted);">No transactions yet. Try claiming BOX-DEMO-2026!</td></tr>';
    }

    if (el.rewardsList) {
      el.rewardsList.innerHTML = REWARDS.map(
        (rw) => `<div class="reward-item"><div><strong>${rw.title}</strong><p style="margin:.2rem 0 0;color:var(--muted);font-size:.88rem;">${rw.description}</p></div><div style="display:flex;align-items:center;gap:.75rem;"><span class="pill">${rw.points_cost} pts</span><button class="btn small" type="button" data-redeem="${rw.id}">Redeem</button></div></div>`
      ).join("");
      el.rewardsList.querySelectorAll("[data-redeem]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const rw = REWARDS.find((x) => x.id === btn.getAttribute("data-redeem"));
          const store = getStore();
          const me = store.users.find((x) => x.id === localStorage.getItem("bm_demo_uid"));
          if (!me || !rw) return;
          if (me.points_balance < rw.points_cost) {
            return showStatus(el.redeemMsg, "Insufficient points balance for this reward.", true);
          }
          me.points_balance -= rw.points_cost;
          me.ledger.unshift({ created_at: new Date().toISOString(), reason: "redeem", note: `Redeemed: ${rw.title}`, delta: -rw.points_cost });
          saveStore(store);
          showStatus(el.redeemMsg, `Redeemed "${rw.title}" for ${rw.points_cost} pts!`, false);
          renderCustomer(me);
        });
      });
    }
  }

  if (el.tabLogin) el.tabLogin.addEventListener("click", () => switchAuthTab("login"));
  if (el.tabSignup) el.tabSignup.addEventListener("click", () => switchAuthTab("signup"));

  if (el.loginForm) {
    el.loginForm.addEventListener("submit", (e) => {
      e.preventDefault();
      hideStatus(el.loginMsg);
      const iden = el.loginIdentifier.value.trim().toLowerCase();
      const pass = el.loginPass.value;
      const store = getStore();
      const user = store.users.find((u) => (u.display_name.toLowerCase() === iden || u.contact.toLowerCase() === iden) && u.password === pass);
      if (!user) return showStatus(el.loginMsg, "Invalid name/contact or password. (First-time visitors: use Sign Up)", true);
      localStorage.setItem("bm_demo_uid", user.id);
      renderCustomer(user);
    });
  }

  if (el.signupForm) {
    el.signupForm.addEventListener("submit", (e) => {
      e.preventDefault();
      hideStatus(el.signupMsg);
      const name = el.signupName.value.trim();
      const contact = el.signupContact.value.trim().toLowerCase() || `member:${name.toLowerCase()}`;
      const password = el.signupPass.value;
      if (name.length < 2) return showStatus(el.signupMsg, "Name must be at least 2 characters.", true);
      if (password.length < 6) return showStatus(el.signupMsg, "Password must be at least 6 characters.", true);
      const store = getStore();
      if (store.users.some((u) => u.display_name.toLowerCase() === name.toLowerCase())) {
        return showStatus(el.signupMsg, "That customer name is already registered. Please Sign In.", true);
      }
      const user = { id: String(Date.now()), display_name: name, contact, password, points_balance: 0, lifetime_points: 0, ledger: [] };
      store.users.push(user);
      saveStore(store);
      localStorage.setItem("bm_demo_uid", user.id);
      renderCustomer(user);
    });
  }

  if (el.signOutBtn) {
    el.signOutBtn.addEventListener("click", () => {
      localStorage.removeItem("bm_demo_uid");
      showAuthGate("login");
    });
  }

  if (el.claimForm) {
    el.claimForm.addEventListener("submit", (e) => {
      e.preventDefault();
      hideStatus(el.claimMsg);
      const code = el.claimCode.value.trim().toUpperCase();
      const store = getStore();
      const me = store.users.find((x) => x.id === localStorage.getItem("bm_demo_uid"));
      if (!me) return showAuthGate("login");
      const entry = store.codes[code];
      if (!entry) return showStatus(el.claimMsg, "Invalid box claim code. Try BOX-DEMO-2026.", true);
      if (entry.used) return showStatus(el.claimMsg, "This box code has already been redeemed.", true);
      entry.used = true;
      me.points_balance += entry.points;
      me.lifetime_points += entry.points;
      me.ledger.unshift({ created_at: new Date().toISOString(), reason: "claim", note: `Box claim: ${entry.product}`, delta: entry.points });
      saveStore(store);
      if (window.Loyalty3D) window.Loyalty3D.pulseClaim();
      showStatus(el.claimMsg, `Verified! +${entry.points} pts from ${entry.product}.`, false);
      el.claimCode.value = "";
      renderCustomer(me);
    });
  }

  if (el.rateForm) {
    el.rateForm.addEventListener("submit", (e) => {
      e.preventDefault();
      showStatus(el.rateMsg, `Thank you! Recorded ${el.rateStars.value}★ rating for ${el.rateSku.value}.`, false);
      el.rateReview.value = "";
    });
  }

  (function init() {
    if (el.loading) el.loading.hidden = true;
    const uid = localStorage.getItem("bm_demo_uid");
    const user = getStore().users.find((u) => u.id === uid);
    if (user) renderCustomer(user);
    else showAuthGate("login");
  })();
})();
