// js/ads-center.js - LUDO ADDA PRO Verified Ads Center & Reward Controller
import { auth, db } from "./firebase-config.js";
import {
  ref,
  get,
  runTransaction
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js";

const TRUSTED_GAME_URL = "https://babujana689-pixel.github.io/ludo-kingdom-pro/";
const TARGET_ADS = 20;
const MILESTONE_10_ADS = 10;
const MILESTONE_10_GOLD = 1500;
const MILESTONE_20_GOLD = 3000;
const MILESTONE_20_DIAMONDS = 50;
const AD_UI_TIMEOUT_MS = 16000;
const MAX_AUTO_RETRIES = 1;

let latestAdsState = {
  dayKey: "",
  completedAds: 0,
  claimedMilestones: []
};

let activeSession = null; // { uid, sessionId, earnedBySdk, startedAt }
let isShowingAdLock = false;
let currentAdUiPhase = "idle"; // idle | loading | showing | completed | failed | unavailable
let adLoadingTimerId = null;
let autoRetryCount = 0;

function clearAdLoadingTimer() {
  if (adLoadingTimerId !== null) {
    clearTimeout(adLoadingTimerId);
    adLoadingTimerId = null;
  }
}

function isTrustedGameHost() {
  try {
    const href = String(window.location?.href || "");
    return href.startsWith(TRUSTED_GAME_URL);
  } catch (_) {
    return false;
  }
}

function resetAdLockAndSession(phase = "idle") {
  clearAdLoadingTimer();
  activeSession = null;
  isShowingAdLock = false;
  currentAdUiPhase = phase;
}

function armAdLoadingTimer(uid, sessionId) {
  clearAdLoadingTimer();
  adLoadingTimerId = setTimeout(() => {
    if (!isShowingAdLock || currentAdUiPhase !== "loading") return;
    if (autoRetryCount < MAX_AUTO_RETRIES && isTrustedGameHost() && typeof window.LudoAdBridge?.preloadRewardedAd === "function") {
      autoRetryCount += 1;
      try {
        window.LudoAdBridge.preloadRewardedAd(uid, sessionId);
      } catch (_) {}
      armAdLoadingTimer(uid, sessionId);
      return;
    }
    autoRetryCount = 0;
    resetAdLockAndSession("failed");
    updateAdsCenterUiInPlace("Ad Not Available (Loading Timed Out)");
  }, AD_UI_TIMEOUT_MS);
}

function resolveUid() {
  if (auth?.currentUser?.uid) return String(auth.currentUser.uid).trim();
  if (window.currentRoyalUser?.uid) return String(window.currentRoyalUser.uid).trim();
  if (window.currentRoyalProfile?.uid) return String(window.currentRoyalProfile.uid).trim();
  return "";
}

export function preloadRewardedAdSafely(uidOverride = "", customData = "") {
  try {
    const bridge = window.LudoAdBridge;
    if (!isTrustedGameHost() || !bridge || typeof bridge.preloadRewardedAd !== "function") {
      return false;
    }
    const uid = String(uidOverride || resolveUid() || "").trim();
    bridge.preloadRewardedAd(uid, customData);
    return true;
  } catch (_) {
    return false;
  }
}

function getServerNowMs() {
  const offset = Number(window.__LUDO_SERVER_TIME_OFFSET_MS__ || 0);
  return Date.now() + (Number.isFinite(offset) ? offset : 0);
}

function getCurrentDayKey(nowMs = getServerNowMs()) {
  const d = new Date(nowMs);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function syncWalletDomAndEvent(uid, coins, gems) {
  const safeCoins = Math.max(0, Math.floor(Number(coins) || 0));
  const safeGems = Math.max(0, Math.floor(Number(gems) || 0));

  if (window.currentRoyalProfile) {
    window.currentRoyalProfile.coins = safeCoins;
    window.currentRoyalProfile.gems = safeGems;
    window.currentRoyalProfile.diamonds = safeGems;
  }

  const coinEl = document.getElementById("coin-balance");
  if (coinEl) coinEl.textContent = safeCoins.toLocaleString();

  const gemEl = document.getElementById("gem-balance");
  if (gemEl) gemEl.textContent = safeGems.toLocaleString();

  window.dispatchEvent(new CustomEvent("ludo-wallet-updated", {
    detail: { uid, coins: safeCoins, gems: safeGems }
  }));
}

export async function refreshAdsProgressFromFirebase(uidOverride = "") {
  const uid = String(uidOverride || resolveUid()).trim();
  const todayKey = getCurrentDayKey();
  if (!uid || !db) {
    latestAdsState = { dayKey: todayKey, completedAds: 0, claimedMilestones: [] };
    return latestAdsState;
  }

  try {
    const snap = await get(ref(db, `users/${uid}`));
    if (!snap.exists()) {
      latestAdsState = { dayKey: todayKey, completedAds: 0, claimedMilestones: [] };
      return latestAdsState;
    }

    const data = snap.val() || {};
    const adObj = data.adRewards && typeof data.adRewards === "object" ? data.adRewards : {};
    const isSameDay = adObj.dayKey === todayKey;

    const completedAds = isSameDay
      ? Math.min(TARGET_ADS, Math.max(0, Math.floor(Number(adObj.completedAds) || 0)))
      : 0;

    const claimedMilestones = isSameDay && Array.isArray(adObj.claimedMilestones)
      ? Array.from(new Set(adObj.claimedMilestones.map(String)))
      : [];

    latestAdsState = {
      dayKey: todayKey,
      completedAds,
      claimedMilestones
    };

    if (window.currentRoyalProfile) {
      window.currentRoyalProfile.adRewards = {
        ...adObj,
        dayKey: todayKey,
        completedAds,
        claimedMilestones
      };
      window.currentRoyalProfile.completedAds = completedAds;
    }

    const coinsVal = Math.max(0, Math.floor(Number(data.wallet?.coins ?? data.coins ?? window.currentRoyalProfile?.coins ?? 0) || 0));
    const gemsVal = Math.max(0, Math.floor(Number(data.wallet?.gems ?? data.gems ?? data.diamonds ?? window.currentRoyalProfile?.gems ?? 0) || 0));
    syncWalletDomAndEvent(uid, coinsVal, gemsVal);

    preloadRewardedAdSafely(uid, "");
    return latestAdsState;
  } catch (_) {
    return latestAdsState;
  }
}

function getStatusBannerText(state) {
  const count = Math.min(TARGET_ADS, Math.max(0, Number(state.completedAds) || 0));
  const m10Claimed = state.claimedMilestones.includes("ads_10");
  const m20Claimed = state.claimedMilestones.includes("ads_20");

  if (count >= TARGET_ADS && m20Claimed) {
    return "All daily ad rewards claimed! Resets tomorrow.";
  }
  if (count >= MILESTONE_10_ADS && m10Claimed && !m20Claimed) {
    return `10 Ads Reward Claimed! ${TARGET_ADS - count} more completed ads for 3,000 Gold + 50 Diamonds.`;
  }
  if (count < MILESTONE_10_ADS) {
    return `Watch ${MILESTONE_10_ADS - count} more completed ad(s) to unlock 1,500 Gold.`;
  }
  return `Watch ${TARGET_ADS - count} more completed ad(s) to unlock 3,000 Gold + 50 Diamonds.`;
}

function getPhaseBadgeText(limitReached) {
  if (limitReached) return "CLAIMED";
  if (currentAdUiPhase === "loading") return "AD LOADING";
  if (currentAdUiPhase === "showing") return "WATCHING AD";
  if (currentAdUiPhase === "completed") return "AD COMPLETED";
  if (currentAdUiPhase === "failed") return "AD FAILED";
  if (currentAdUiPhase === "unavailable") return "AD NOT AVAILABLE";
  return "AVAILABLE";
}

export function buildAdsCenterHtml(state = latestAdsState, customStatusMsg = "") {
  preloadRewardedAdSafely(resolveUid(), "");

  const todayKey = getCurrentDayKey();
  const sameDay = state.dayKey === todayKey;
  const count = sameDay ? Math.min(TARGET_ADS, Math.max(0, Number(state.completedAds) || 0)) : 0;
  const claimed = sameDay && Array.isArray(state.claimedMilestones) ? state.claimedMilestones : [];

  const m10Claimed = claimed.includes("ads_10");
  const m20Claimed = claimed.includes("ads_20");
  const pct = Math.round((count / TARGET_ADS) * 100);
  const limitReached = count >= TARGET_ADS && m20Claimed;

  const overallBadgeClass = limitReached || currentAdUiPhase === "completed" ? "is-claimed" : "is-available";
  const overallBadgeText = getPhaseBadgeText(limitReached);

  return `
    <div class="ac-wrap" id="royal-ads-center-panel" data-ad-phase="${escapeHtml(currentAdUiPhase)}">
      <div class="ac-hero-card">
        <div class="ac-top-row">
          <div class="ac-title-group">
            <span class="ac-badge-icon">🎬</span>
            <div>
              <div class="ac-heading">DAILY ADS CENTER</div>
              <div class="ac-sub">Daily Limit: ${TARGET_ADS} Ads • Auto Daily Reset</div>
            </div>
          </div>
          <span class="ac-status-pill ${overallBadgeClass}" id="ac-overall-status-pill">${escapeHtml(overallBadgeText)}</span>
        </div>

        <div class="ac-progress-box">
          <div class="ac-progress-labels">
            <span>DAILY AD PROGRESS</span>
            <span class="ac-progress-count" id="reward-progress-count">${count}/${TARGET_ADS}</span>
          </div>
          <div class="ac-progress-track">
            <div class="ac-progress-fill" id="reward-progress-bar" style="width:${pct}%;"></div>
          </div>
        </div>
      </div>

      <div class="ac-milestones-grid">
        <div class="ac-milestone-card ${m10Claimed ? "is-claimed" : ""}">
          <div class="ac-milestone-head">
            <span>10 Ads Milestone</span>
            <span class="ac-tag ${m10Claimed ? "claimed" : "available"}">${m10Claimed ? "CLAIMED" : "AVAILABLE"}</span>
          </div>
          <div class="ac-reward-text">🟡 +1,500 Gold</div>
          <div class="ac-sub">${Math.min(count, MILESTONE_10_ADS)}/${MILESTONE_10_ADS} completed</div>
        </div>

        <div class="ac-milestone-card ${m20Claimed ? "is-claimed" : ""}">
          <div class="ac-milestone-head">
            <span>20 Ads Milestone</span>
            <span class="ac-tag ${m20Claimed ? "claimed" : "available"}">${m20Claimed ? "CLAIMED" : "AVAILABLE"}</span>
          </div>
          <div class="ac-reward-text">🟡 +3,000 Gold • 💎 +50</div>
          <div class="ac-sub">${count}/${TARGET_ADS} completed</div>
        </div>
      </div>

      <div class="ac-status-msg" id="reward-status-text">
        ${escapeHtml(customStatusMsg || getStatusBannerText({ ...state, completedAds: count, claimedMilestones: claimed }))}
      </div>

      <button
        type="button"
        class="ac-watch-btn"
        id="watch-rewarded-ad-btn"
        ${limitReached || isShowingAdLock ? "disabled" : ""}
      >
        <span>${limitReached ? "✓" : "▶️"}</span>
        <span id="watch-rewarded-ad-btn-label">${
          limitReached
            ? "DAILY LIMIT REACHED"
            : (currentAdUiPhase === "loading"
              ? "AD LOADING..."
              : (isShowingAdLock ? "AD IN PROGRESS..." : "WATCH AD"))
        }</span>
      </button>
    </div>
  `;
}

function updateAdsCenterUiInPlace(statusMsg = "") {
  const container = document.getElementById("royal-ads-center-panel")?.parentElement;
  if (container) {
    container.innerHTML = buildAdsCenterHtml(latestAdsState, statusMsg);
    bindAdsCenterButton();
  }
  const earnSlot = document.getElementById("earn-rewards-slot");
  if (earnSlot) {
    earnSlot.innerHTML = buildAdsCenterHtml(latestAdsState, statusMsg);
    bindAdsCenterButton();
  }
}

export function startRewardedAdFlow() {
  const uid = resolveUid() || "guest_user";
  const statusEl = document.getElementById("reward-status-text");

  if (isShowingAdLock) {
    if (statusEl) statusEl.textContent = "Ad Loading... Please wait.";
    return;
  }

  const todayKey = getCurrentDayKey();
  if (
    latestAdsState.dayKey === todayKey &&
    latestAdsState.completedAds >= TARGET_ADS &&
    latestAdsState.claimedMilestones.includes("ads_20")
  ) {
    if (statusEl) statusEl.textContent = "Daily limit reached (20/20). Resets tomorrow.";
    return;
  }

  const bridge = window.LudoAdBridge;
  if (!isTrustedGameHost() || !bridge || typeof bridge.showRewardedAd !== "function") {
    resetAdLockAndSession("unavailable");
    updateAdsCenterUiInPlace("Ad Not Available (Bridge Unavailable)");
    return;
  }

  const sessionId = `${uid}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  activeSession = {
    uid,
    sessionId,
    earnedBySdk: false,
    startedAt: getServerNowMs()
  };
  isShowingAdLock = true;
  currentAdUiPhase = "loading";
  autoRetryCount = 0;
  updateAdsCenterUiInPlace("Ad Loading...");
  armAdLoadingTimer(uid, sessionId);

  try {
    if (typeof bridge.preloadRewardedAd === "function") {
      bridge.preloadRewardedAd(uid, sessionId);
    }
    bridge.showRewardedAd(uid, sessionId);
  } catch (err) {
    resetAdLockAndSession("failed");
    const errText = err?.message ? `Ad Not Available (${err.message})` : "Ad Not Available";
    updateAdsCenterUiInPlace(errText);
  }
}

async function verifyAndSaveAdRewardInFirebase(session) {
  const uid = session?.uid || resolveUid();
  if (!uid || !db || !session?.sessionId || session.earnedBySdk !== true) {
    return { ok: false, error: "Reward not earned." };
  }

  // Note: Client-side Firebase transaction is a fallback; use dedicated backend AdMob SSV endpoint for production verification.
  if (typeof window.__LUDO_AD_REWARD_VERIFY_ENDPOINT__ === "string" && window.__LUDO_AD_REWARD_VERIFY_ENDPOINT__.trim()) {
    try {
      const idToken = auth?.currentUser?.getIdToken ? await auth.currentUser.getIdToken() : "";
      const resp = await fetch(window.__LUDO_AD_REWARD_VERIFY_ENDPOINT__.trim(), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(idToken ? { Authorization: `Bearer ${idToken}` } : {})
        },
        body: JSON.stringify({
          uid,
          sessionId: session.sessionId,
          dayKey: getCurrentDayKey()
        })
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok || !data?.ok) {
        return { ok: false, error: data?.error || "Server reward verification failed." };
      }
      await refreshAdsProgressFromFirebase(uid);
      return {
        ok: true,
        completedAds: Number(data.completedAds ?? latestAdsState.completedAds ?? 0),
        newlyClaimedGold: Number(data.newlyClaimedGold ?? 0),
        newlyClaimedGems: Number(data.newlyClaimedGems ?? 0),
        coins: Number(data.coins ?? window.currentRoyalProfile?.coins ?? 0),
        gems: Number(data.gems ?? window.currentRoyalProfile?.gems ?? 0)
      };
    } catch (_) {
      return { ok: false, error: "Server verification unreachable." };
    }
  }

  const nowMs = getServerNowMs();
  const todayKey = getCurrentDayKey(nowMs);
  const userRef = ref(db, `users/${uid}`);

  let newlyClaimedGold = 0;
  let newlyClaimedGems = 0;
  let finalCount = 0;
  let finalMilestones = [];
  let finalCoins = 0;
  let finalGems = 0;
  let blockedDuplicate = false;

  const txResult = await runTransaction(userRef, (currUser) => {
    const base = currUser && typeof currUser === "object" ? currUser : {};
    const prevAd = base.adRewards && typeof base.adRewards === "object" ? base.adRewards : {};
    const sameDay = prevAd.dayKey === todayKey;

    const prevCount = sameDay
      ? Math.min(TARGET_ADS, Math.max(0, Math.floor(Number(prevAd.completedAds) || 0)))
      : 0;

    if (prevCount >= TARGET_ADS) {
      blockedDuplicate = true;
      return;
    }

    const sessionClaims = base.adSessionClaims && typeof base.adSessionClaims === "object"
      ? base.adSessionClaims
      : {};
    if (sessionClaims[session.sessionId]) {
      blockedDuplicate = true;
      return;
    }

    const nextCount = Math.min(TARGET_ADS, prevCount + 1);
    const milestones = sameDay && Array.isArray(prevAd.claimedMilestones)
      ? Array.from(new Set(prevAd.claimedMilestones.map(String)))
      : [];

    let bonusGold = 0;
    let bonusGems = 0;

    if (nextCount >= MILESTONE_10_ADS && !milestones.includes("ads_10")) {
      milestones.push("ads_10");
      bonusGold += MILESTONE_10_GOLD;
    }

    if (nextCount >= TARGET_ADS && !milestones.includes("ads_20")) {
      milestones.push("ads_20");
      bonusGold += MILESTONE_20_GOLD;
      bonusGems += MILESTONE_20_DIAMONDS;
    }

    const walletObj = base.wallet && typeof base.wallet === "object" ? base.wallet : {};
    const currCoins = Math.max(0, Math.floor(Number(walletObj.coins ?? base.coins ?? 0) || 0));
    const currGems = Math.max(0, Math.floor(Number(walletObj.gems ?? base.gems ?? base.diamonds ?? 0) || 0));

    const nextCoins = currCoins + bonusGold;
    const nextGems = currGems + bonusGems;

    newlyClaimedGold = bonusGold;
    newlyClaimedGems = bonusGems;
    finalCount = nextCount;
    finalMilestones = milestones;
    finalCoins = nextCoins;
    finalGems = nextGems;

    const historyObj = base.adClaimHistory && typeof base.adClaimHistory === "object"
      ? { ...base.adClaimHistory }
      : {};
    const txObj = base.transactions && typeof base.transactions === "object"
      ? { ...base.transactions }
      : {};

    if (bonusGold > 0 || bonusGems > 0) {
      const claimKey = `ad_claim_${todayKey}_${nextCount}_${nowMs}`;
      historyObj[claimKey] = {
        dayKey: todayKey,
        completedAds: nextCount,
        goldReward: bonusGold,
        diamondReward: bonusGems,
        claimedAt: nowMs
      };

      if (bonusGold > 0) {
        txObj[`tx_${claimKey}_gold`] = {
          type: "earn",
          currency: "coins",
          amount: bonusGold,
          reason: `Ads Center Milestone (${nextCount} Ads)`,
          claimId: claimKey,
          createdAt: nowMs
        };
      }
      if (bonusGems > 0) {
        txObj[`tx_${claimKey}_gems`] = {
          type: "earn",
          currency: "gems",
          amount: bonusGems,
          reason: `Ads Center Bonus (${nextCount} Ads)`,
          claimId: claimKey,
          createdAt: nowMs
        };
      }
    }

    return {
      ...base,
      coins: nextCoins,
      gems: nextGems,
      diamonds: nextGems,
      completedAds: nextCount,
      wallet: {
        ...walletObj,
        coins: nextCoins,
        gems: nextGems,
        updatedAt: nowMs
      },
      adRewards: {
        dayKey: todayKey,
        completedAds: nextCount,
        claimedMilestones: milestones,
        updatedAt: nowMs
      },
      adSessionClaims: {
        ...sessionClaims,
        [session.sessionId]: nowMs
      },
      adClaimHistory: historyObj,
      transactions: txObj
    };
  });

  if (blockedDuplicate || !txResult.committed) {
    return { ok: false, duplicate: true, error: "Reward already claimed for this ad." };
  }

  latestAdsState = {
    dayKey: todayKey,
    completedAds: finalCount,
    claimedMilestones: finalMilestones
  };

  if (window.currentRoyalProfile) {
    window.currentRoyalProfile.adRewards = {
      ...latestAdsState,
      updatedAt: nowMs
    };
    window.currentRoyalProfile.completedAds = finalCount;
  }

  syncWalletDomAndEvent(uid, finalCoins, finalGems);

  if (newlyClaimedGold > 0 || newlyClaimedGems > 0) {
    window.dispatchEvent(new CustomEvent("ludo-reward-claimed", {
      detail: { gold: newlyClaimedGold, diamonds: newlyClaimedGems, completedAds: finalCount }
    }));
  }

  return {
    ok: true,
    completedAds: finalCount,
    newlyClaimedGold,
    newlyClaimedGems,
    coins: finalCoins,
    gems: finalGems
  };
}

function bindAdsCenterButton() {
  const btn = document.getElementById("watch-rewarded-ad-btn");
  if (!btn || btn.dataset.acBound === "1") return;
  btn.dataset.acBound = "1";
  btn.addEventListener("click", () => {
    window.LudoSound?.click?.();
    startRewardedAdFlow();
  });
}

// Native Android WebView bridge callbacks
window.onRewardedAdLoaded = function () {
  if (!isTrustedGameHost()) return;
  clearAdLoadingTimer();
  autoRetryCount = 0;
  if (!isShowingAdLock && currentAdUiPhase === "loading") {
    currentAdUiPhase = "idle";
    updateAdsCenterUiInPlace();
  }
};

window.onRewardedAdFailed = function (payload) {
  if (!isTrustedGameHost()) return;
  autoRetryCount = 0;
  resetAdLockAndSession("failed");
  preloadRewardedAdSafely(resolveUid(), "");
  const msg = (payload && typeof payload === "object" && payload.message)
    ? String(payload.message)
    : "Ad Not Available";
  updateAdsCenterUiInPlace(msg);
};

window.onNativeRewardedAdStatus = function (status) {
  if (!isTrustedGameHost()) {
    resetAdLockAndSession("unavailable");
    return;
  }
  if (status === "loading") {
    isShowingAdLock = true;
    currentAdUiPhase = "loading";
    updateAdsCenterUiInPlace("Ad Loading...");
  } else if (status === "showing") {
    clearAdLoadingTimer();
    autoRetryCount = 0;
    isShowingAdLock = true;
    currentAdUiPhase = "showing";
    updateAdsCenterUiInPlace("Watch full ad to earn progress...");
  } else if (status === "idle") {
    if (!activeSession) {
      autoRetryCount = 0;
      resetAdLockAndSession("idle");
      updateAdsCenterUiInPlace();
    }
  }
};

window.onNativeRewardedAdEarned = function () {
  if (!isTrustedGameHost() || !activeSession) {
    resetAdLockAndSession("failed");
    return;
  }
  clearAdLoadingTimer();
  autoRetryCount = 0;
  activeSession.earnedBySdk = true;
  currentAdUiPhase = "completed";
  updateAdsCenterUiInPlace("Ad Completed! Verifying reward...");
};

window.onNativeRewardedAdClosed = async function (earnedReward) {
  const session = activeSession;
  const verifiedComplete = Boolean(
    isTrustedGameHost() &&
    earnedReward === true &&
    session &&
    session.earnedBySdk === true
  );

  autoRetryCount = 0;
  resetAdLockAndSession(verifiedComplete ? "completed" : "failed");
  preloadRewardedAdSafely(resolveUid(), "");

  if (!verifiedComplete) {
    updateAdsCenterUiInPlace("Ad Closed Without Reward — no Gold or Diamond added.");
    return;
  }

  const res = await verifyAndSaveAdRewardInFirebase(session);
  if (res.ok) {
    currentAdUiPhase = "completed";
    const rewardMsg = (res.newlyClaimedGold > 0 || res.newlyClaimedGems > 0)
      ? `Ad Completed! Claimed +${res.newlyClaimedGold.toLocaleString()} Gold${res.newlyClaimedGems > 0 ? ` + ${res.newlyClaimedGems} Diamonds` : ""}!`
      : `Ad Completed! Progress: ${res.completedAds}/${TARGET_ADS} today.`;
    updateAdsCenterUiInPlace(rewardMsg);
  } else {
    currentAdUiPhase = "unavailable";
    updateAdsCenterUiInPlace(res.error || "Ad Not Available");
  }
};

window.onNativeRewardedAdError = function (errMsg) {
  autoRetryCount = 0;
  resetAdLockAndSession("failed");
  preloadRewardedAdSafely(resolveUid(), "");
  const finalMsg = typeof errMsg === "string" && errMsg.trim()
    ? errMsg.trim()
    : "Ad Not Available";
  updateAdsCenterUiInPlace(finalMsg);
};

window.LudoAdsCenter = {
  buildAdsCenterHtml,
  refreshAdsProgressFromFirebase,
  startRewardedAdFlow,
  bindAdsCenterButton,
  preloadRewardedAdSafely
};

window.addEventListener("ludo-profile-updated", () => {
  preloadRewardedAdSafely(resolveUid(), "");
  refreshAdsProgressFromFirebase().then(() => {
    if (document.getElementById("royal-ads-center-panel")) {
      updateAdsCenterUiInPlace();
    }
  }).catch(() => {});
});
