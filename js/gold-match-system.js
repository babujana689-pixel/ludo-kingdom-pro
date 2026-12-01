// js/gold-match-system.js - LUDO ADDA PRO Gold Match System (Loser Gold Deduction + Winner Bonus)
import { auth } from "./firebase-config.js";
import { getApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getDatabase,
  ref,
  get,
  runTransaction
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js";

let db = null;
try {
  db = getDatabase(getApp());
} catch (_) {
  try {
    db = getDatabase();
  } catch (_) {}
}

export const GOLD_MATCH_LEVELS = Object.freeze([
  100,
  500,
  1000,
  5000,
  10000,
  25000,
  50000
]);

function resolveUid() {
  if (auth?.currentUser?.uid) return String(auth.currentUser.uid).trim();
  if (window.currentRoyalUser?.uid) return String(window.currentRoyalUser.uid).trim();
  if (window.currentRoyalProfile?.uid) return String(window.currentRoyalProfile.uid).trim();
  return "";
}

export function normalizeGoldLevel(rawLevel) {
  const num = Math.floor(Number(rawLevel) || 0);
  return GOLD_MATCH_LEVELS.includes(num) ? num : 100;
}

export function calculateWinnerBonus(goldLevel, maxPlayers = 2) {
  const level = normalizeGoldLevel(goldLevel);
  const multiplier = Number(maxPlayers) === 4 ? 4 : 2;
  return level * multiplier;
}

export function calculateMatchRewardBreakdown(goldLevel, maxPlayers = 2, isWinner = false, completed = true) {
  const level = normalizeGoldLevel(goldLevel);
  if (!completed) {
    return {
      goldLevel: level,
      winnerBonus: 0,
      loserLoss: level,
      netDelta: -level
    };
  }
  const winnerBonus = isWinner ? calculateWinnerBonus(level, maxPlayers) : 0;
  return {
    goldLevel: level,
    winnerBonus,
    loserLoss: isWinner ? 0 : level,
    netDelta: isWinner ? winnerBonus : -level
  };
}

export async function fetchVerifiedFirebaseGoldBalance(uidOverride = "") {
  const uid = String(uidOverride || resolveUid()).trim();
  if (!uid) {
    return { ok: false, coins: 0, error: "Sign in required." };
  }

  if (db) {
    try {
      const walletSnap = await get(ref(db, `users/${uid}/wallet/coins`));
      if (walletSnap.exists()) {
        const dbCoins = Math.max(0, Math.floor(Number(walletSnap.val()) || 0));
        if (window.currentRoyalProfile) {
          window.currentRoyalProfile.coins = dbCoins;
        }
        const coinEl = document.getElementById("coin-balance");
        if (coinEl) coinEl.textContent = dbCoins.toLocaleString();
        return { ok: true, coins: dbCoins };
      }

      const legacySnap = await get(ref(db, `users/${uid}/coins`));
      const fallbackCoins = legacySnap.exists()
        ? Math.max(0, Math.floor(Number(legacySnap.val()) || 0))
        : Math.max(0, Math.floor(Number(window.currentRoyalProfile?.coins ?? 0) || 0));
      return { ok: true, coins: fallbackCoins };
    } catch (_) {}
  }

  const cachedCoins = Math.max(0, Math.floor(Number(window.currentRoyalProfile?.coins ?? 0) || 0));
  return { ok: true, coins: cachedCoins };
}

export async function verifyGoldLevelEligibility(goldLevel, uidOverride = "") {
  const level = normalizeGoldLevel(goldLevel);
  const balRes = await fetchVerifiedFirebaseGoldBalance(uidOverride);
  if (!balRes.ok) {
    return {
      eligible: false,
      coins: 0,
      requiredGold: level,
      error: balRes.error || "Sign in required."
    };
  }
  const eligible = balRes.coins >= level;
  return {
    eligible,
    coins: balRes.coins,
    requiredGold: level,
    error: eligible ? "" : "Insufficient Gold Balance!"
  };
}

export async function settleGoldMatchOutcome({
  matchId,
  roomId = "",
  matchMode = "2P",
  maxPlayers = 2,
  goldLevel = 100,
  winnerUid = "",
  completed = false,
  abandonedByUid = ""
}) {
  const uid = resolveUid();
  if (!uid) {
    return { ok: false, error: "Sign in required." };
  }

  const cleanMatchId = String(matchId || "").trim();
  if (!cleanMatchId) {
    return { ok: false, error: "Missing Match ID." };
  }

  let verifiedWinnerUid = String(winnerUid || "").trim();
  let verifiedGoldLevel = normalizeGoldLevel(goldLevel);
  let verifiedPlayersCount = Number(maxPlayers) === 4 || String(matchMode).includes("4") ? 4 : 2;
  const didLeaveMidMatch = !completed || (abandonedByUid && String(abandonedByUid).trim() === uid);

  if (db && roomId) {
    try {
      const roomSnap = await get(ref(db, `rooms/${String(roomId).trim()}`));
      if (roomSnap.exists()) {
        const roomVal = roomSnap.val() || {};
        if (roomVal.goldLevel && GOLD_MATCH_LEVELS.includes(Number(roomVal.goldLevel))) {
          verifiedGoldLevel = Number(roomVal.goldLevel);
        }
        if (Number(roomVal.maxPlayers) === 4 || Number(roomVal.maxPlayers) === 2) {
          verifiedPlayersCount = Number(roomVal.maxPlayers);
        }
        if (roomVal.winnerUid) {
          verifiedWinnerUid = String(roomVal.winnerUid).trim();
        }
      }
    } catch (_) {}
  }

  const isWinner = !didLeaveMidMatch && Boolean(verifiedWinnerUid && verifiedWinnerUid === uid);
  const winnerBonus = isWinner ? calculateWinnerBonus(verifiedGoldLevel, verifiedPlayersCount) : 0;
  const modeLabel = verifiedPlayersCount === 4 ? "4 Player" : "2 Player";

  if (!db) {
    return { ok: false, error: "Database unavailable." };
  }

  let duplicateHit = false;
  let finalCoins = 0;
  let appliedDelta = 0;
  const nowTs = Date.now();

  const userRootRef = ref(db, `users/${uid}`);
  const txResult = await runTransaction(userRootRef, (currUser) => {
    const baseUser = currUser && typeof currUser === "object" ? currUser : {};
    const claims = baseUser.goldMatchClaims && typeof baseUser.goldMatchClaims === "object"
      ? baseUser.goldMatchClaims
      : {};

    if (claims[cleanMatchId]) {
      duplicateHit = true;
      return;
    }

    const wallet = baseUser.wallet && typeof baseUser.wallet === "object" ? baseUser.wallet : {};
    const currentCoins = Math.max(0, Math.floor(Number(wallet.coins ?? baseUser.coins ?? 0) || 0));

    // Winner gets Winner Bonus; Loser or mid-match leaver loses selected Gold Level (floored at 0)
    appliedDelta = isWinner ? winnerBonus : -verifiedGoldLevel;
    const nextCoins = Math.max(0, currentCoins + appliedDelta);
    finalCoins = nextCoins;

    const historyObj = baseUser.goldMatchHistory && typeof baseUser.goldMatchHistory === "object"
      ? { ...baseUser.goldMatchHistory }
      : {};
    historyObj[`gm_${cleanMatchId}_${nowTs}`] = {
      matchId: cleanMatchId,
      roomId: String(roomId || ""),
      matchMode: verifiedPlayersCount === 4 ? "4P" : "2P",
      selectedGoldLevel: verifiedGoldLevel,
      isWinner,
      abandoned: didLeaveMidMatch,
      winnerBonus,
      goldChange: appliedDelta,
      rewardAmount: isWinner ? winnerBonus : 0,
      date: nowTs
    };

    const txObj = baseUser.transactions && typeof baseUser.transactions === "object"
      ? { ...baseUser.transactions }
      : {};
    txObj[`tx_${cleanMatchId}_${nowTs}`] = {
      type: isWinner ? "earn" : "spend",
      currency: "coins",
      amount: Math.abs(appliedDelta),
      reason: isWinner
        ? `${modeLabel} Gold Match Win (${verifiedGoldLevel.toLocaleString()} Level Bonus)`
        : `${modeLabel} Gold Match Loss (${verifiedGoldLevel.toLocaleString()} Level Deducted)`,
      claimId: `gold_match_${cleanMatchId}`,
      createdAt: nowTs
    };

    return {
      ...baseUser,
      wallet: {
        ...wallet,
        coins: nextCoins,
        updatedAt: nowTs
      },
      goldMatchClaims: {
        ...claims,
        [cleanMatchId]: {
          matchId: cleanMatchId,
          goldChange: appliedDelta,
          claimedAt: nowTs
        }
      },
      goldMatchHistory: historyObj,
      transactions: txObj
    };
  });

  if (duplicateHit || !txResult.committed) {
    return {
      ok: false,
      duplicate: true,
      error: "Duplicate settlement blocked for this match."
    };
  }

  if (window.currentRoyalProfile) {
    window.currentRoyalProfile.coins = finalCoins;
  }
  const coinEl = document.getElementById("coin-balance");
  if (coinEl) coinEl.textContent = finalCoins.toLocaleString();

  window.dispatchEvent(new CustomEvent("ludo-wallet-updated", {
    detail: {
      uid,
      coins: finalCoins,
      gems: Number(window.currentRoyalProfile?.gems ?? 0)
    }
  }));

  return {
    ok: true,
    isWinner,
    coins: finalCoins,
    goldLevel: verifiedGoldLevel,
    winnerBonus,
    goldChange: appliedDelta,
    totalReward: isWinner ? winnerBonus : 0
  };
}

export async function getGoldMatchHistory(uidOverride = "") {
  const uid = String(uidOverride || resolveUid()).trim();
  if (!uid || !db) return [];
  try {
    const snap = await get(ref(db, `users/${uid}/goldMatchHistory`));
    if (!snap.exists()) return [];
    const raw = snap.val() || {};
    const list = Object.entries(raw).map(([id, item]) => ({
      id,
      ...(item || {})
    }));
    list.sort((a, b) => Number(b.date || 0) - Number(a.date || 0));
    return list;
  } catch (_) {
    return [];
  }
}

const LudoGoldMatch = {
  GOLD_MATCH_LEVELS,
  normalizeGoldLevel,
  calculateWinnerBonus,
  calculateMatchRewardBreakdown,
  fetchVerifiedFirebaseGoldBalance,
  verifyGoldLevelEligibility,
  settleGoldMatchOutcome,
  getGoldMatchHistory
};

window.LudoGoldMatch = LudoGoldMatch;
export default LudoGoldMatch;
