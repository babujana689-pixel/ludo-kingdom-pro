// Online Matchmaking & Private Room Controller for LUDO ADDA
import { auth, db } from "./firebase-config.js";
import {
  ref,
  get,
  set,
  update,
  remove,
  onValue,
  off,
  push
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js";

const COLOR_ORDER_2P = ["red", "yellow"];
const COLOR_ORDER_4P = ["red", "green", "yellow", "blue"];

let activeRoomId = null;
let activeRoomRef = null;
let activeMatchListener = null;
let activeQueueRef = null;
let activeQueueKey = null;
let activeQueuePath = null;
const roomListeners = new Map();

// ৬-অক্ষরের প্রাইভেট রুম কোড জেনারেটর
function generateRoomCode() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

// বর্তমান ইউজারের তথ্য সংগ্রহ (শুধুমাত্র সত্যিকারের প্রোফাইল তথ্য)
function getCurrentPlayerInfo() {
  const user = auth?.currentUser || window.auth?.currentUser;
  const profile = window.currentRoyalProfile;
  if (!user) return null;
  return {
    uid: user.uid,
    name: profile?.name || user.displayName || `Player_${user.uid.slice(0, 5)}`,
    avatar: profile?.avatar || user.photoURL || "",
    level: typeof profile?.level === "number" ? profile.level : null,
    tier: typeof profile?.tier === "string" && profile.tier.trim() ? profile.tier.trim() : null,
    ready: false,
    joinedAt: Date.now()
  };
}

// রুমের প্লেয়ারদের সাজানো তালিকা তৈরি
function getMatchedPlayersList(roomData) {
  const playersObj = roomData?.players || {};
  const list = Object.values(playersObj).filter((p) => p && p.uid);
  list.sort((a, b) => (a.joinedAt || 0) - (b.joinedAt || 0));
  return list;
}

// নতুন রুম অবজেক্ট তৈরি
function buildRoomPayload(roomId, hostPlayer, maxPlayers, isPrivate) {
  const colors = maxPlayers === 2 ? COLOR_ORDER_2P : COLOR_ORDER_4P;
  const players = {};
  players[hostPlayer.uid] = {
    ...hostPlayer,
    color: colors[0],
    ready: false,
    isHost: true
  };

  return {
    roomId,
    isPrivate,
    maxPlayers,
    status: "waiting", // waiting | matched | playing | finished
    hostUid: hostPlayer.uid,
    turnColor: colors[0],
    lastDice: 0,
    lastMove: null,
    createdAt: Date.now(),
    players
  };
}

// প্রাইভেট রুম তৈরি করা
export async function createPrivateRoom(maxPlayers = 4) {
  const me = getCurrentPlayerInfo();
  if (!me) throw new Error("Please sign in first (Google, Facebook, or Guest).");

  const targetCount = maxPlayers === 2 ? 2 : 4;
  const roomCode = generateRoomCode();
  const roomRef = ref(db, `rooms/${roomCode}`);
  const payload = buildRoomPayload(roomCode, me, targetCount, true);
  await set(roomRef, payload);

  activeRoomId = roomCode;
  activeRoomRef = roomRef;
  window.activeOnlineRoom = payload;
  return payload;
}

// কোড দিয়ে প্রাইভেট রুমে জয়েন করা
export async function joinPrivateRoom(roomCodeInput) {
  const me = getCurrentPlayerInfo();
  if (!me) throw new Error("Please sign in first (Google, Facebook, or Guest).");

  const roomCode = String(roomCodeInput || "").trim().toUpperCase();
  if (roomCode.length < 4) throw new Error("Enter a valid room code.");

  const roomRef = ref(db, `rooms/${roomCode}`);
  const snap = await get(roomRef);
  if (!snap.exists()) throw new Error("Room not found! Check the code.");

  const room = snap.val();
  const players = room.players || {};
  const currentCount = Object.keys(players).length;

  if (!players[me.uid]) {
    if ((room.status !== "waiting" && room.status !== "matched") || currentCount >= room.maxPlayers) {
      throw new Error("This room is already full or in progress.");
    }
    const colors = room.maxPlayers === 2 ? COLOR_ORDER_2P : COLOR_ORDER_4P;
    const usedColors = new Set(Object.values(players).map((p) => p?.color).filter(Boolean));
    const assignedColor = colors.find((c) => !usedColors.has(c)) || colors[currentCount] || "blue";

    await update(ref(db, `rooms/${roomCode}/players/${me.uid}`), {
      ...me,
      color: assignedColor,
      ready: false,
      isHost: false
    });
  }

  activeRoomId = roomCode;
  activeRoomRef = roomRef;
  const updatedSnap = await get(roomRef);
  const updatedRoom = updatedSnap.val();
  window.activeOnlineRoom = updatedRoom;
  return updatedRoom;
}

// প্রাইভেট রুমের Ready স্ট্যাটাস টগল করা
export async function togglePrivateRoomReady(roomCodeInput) {
  const user = auth?.currentUser || window.auth?.currentUser;
  const code = String(roomCodeInput || activeRoomId || "").trim().toUpperCase();
  if (!user || !code) throw new Error("Room or sign-in missing.");

  const playerRef = ref(db, `rooms/${code}/players/${user.uid}`);
  const snap = await get(playerRef);
  if (!snap.exists()) throw new Error("You are not in this room.");

  const nextReady = !Boolean(snap.val()?.ready);
  await update(playerRef, {
    ready: nextReady,
    readyAt: Date.now()
  });
  return nextReady;
}

// প্লেয়ার প্রাইভেট রুম থেকে বের হলে স্লট পরিষ্কার ও Host Transfer / Room Cleanup
export async function leavePrivateRoom(roomCodeInput) {
  const user = auth?.currentUser || window.auth?.currentUser;
  const code = String(roomCodeInput || activeRoomId || "").trim().toUpperCase();

  if (code) {
    const listenerEntry = roomListeners.get(code);
    if (listenerEntry) {
      off(listenerEntry.roomRef, "value", listenerEntry.listener);
      roomListeners.delete(code);
    }

    if (user?.uid) {
      const roomRef = ref(db, `rooms/${code}`);
      const snap = await get(roomRef).catch(() => null);
      if (snap && snap.exists()) {
        const roomData = snap.val();
        const playersObj = { ...(roomData.players || {}) };
        const wasHost = roomData.hostUid === user.uid || playersObj[user.uid]?.isHost;
        delete playersObj[user.uid];

        const remainingList = Object.values(playersObj)
          .filter((p) => p && p.uid)
          .sort((a, b) => (a.joinedAt || 0) - (b.joinedAt || 0));

        if (remainingList.length === 0) {
          await remove(roomRef).catch(() => {});
        } else if (wasHost) {
          const nextHost = remainingList[0];
          playersObj[nextHost.uid] = {
            ...nextHost,
            isHost: true
          };
          const updates = {
            players: playersObj,
            hostUid: nextHost.uid,
            updatedAt: Date.now()
          };
          if (roomData.turnColor && !Object.values(playersObj).some((p) => p.color === roomData.turnColor)) {
            updates.turnColor = nextHost.color || "red";
          }
          await update(roomRef, updates).catch(() => {});
        } else {
          await remove(ref(db, `rooms/${code}/players/${user.uid}`)).catch(() => {});
        }
      }
    }
  }

  if (activeRoomId === code) {
    activeRoomId = null;
    activeRoomRef = null;
    window.activeOnlineRoom = null;
  }
}

// Host সব প্লেয়ার জয়েন ও Ready থাকলে প্রাইভেট রুমের গেম শুরু করবে
export async function startPrivateRoomGame(roomCodeInput) {
  const user = auth?.currentUser || window.auth?.currentUser;
  const code = String(roomCodeInput || activeRoomId || "").trim().toUpperCase();
  if (!user || !code) throw new Error("Room not found.");

  const roomRef = ref(db, `rooms/${code}`);
  const snap = await get(roomRef);
  if (!snap.exists()) throw new Error("Room no longer exists.");

  const roomData = snap.val();
  if (roomData.hostUid !== user.uid) {
    throw new Error("Only the Room Host can start the game.");
  }

  const requiredCount = roomData.maxPlayers === 2 ? 2 : 4;
  const playersList = getMatchedPlayersList(roomData);
  if (playersList.length < requiredCount) {
    throw new Error(`Waiting for players (${playersList.length}/${requiredCount} joined).`);
  }

  const notReadyPlayers = playersList.filter((p) => !p.isHost && !p.ready);
  if (notReadyPlayers.length > 0) {
    throw new Error("All players must press READY before starting.");
  }

  await update(roomRef, {
    status: "playing",
    startedAt: Date.now(),
    turnColor: roomData.turnColor || playersList[0]?.color || "red"
  });

  const freshSnap = await get(roomRef);
  return freshSnap.val();
}

// ম্যাচমেকিং কিউ বা রুম বাতিল করা
export async function cancelMatchmaking() {
  await leaveOnlineRoom();
}

// পাবলিক অনলাইন ম্যাচমেকিং (2P বা 4P — শুধুমাত্র সত্যিকারের প্লেয়ার ও State অনুযায়ী)
export async function findOnlineMatch(maxPlayers = 2, callbacks = {}) {
  if (!db) {
    throw new Error("Firebase database is not connected.");
  }

  const me = getCurrentPlayerInfo();
  if (!me) {
    throw new Error("Please sign in first (Google, Facebook, or Guest).");
  }

  const targetCount = maxPlayers === 4 ? 4 : 2;
  let hasEmittedMatchFound = false;

  await leaveOnlineRoom();

  const queuePath = `matchmaking/${targetCount}p`;
  const queueRef = ref(db, queuePath);
  const snap = await get(queueRef);

  const emitMatchFoundIfReady = async (roomData) => {
    if (hasEmittedMatchFound || !roomData) return;
    const matchedPlayers = getMatchedPlayersList(roomData);
    if (matchedPlayers.length < targetCount) return;

    hasEmittedMatchFound = true;

    if (roomData.status === "waiting") {
      await update(ref(db, `rooms/${roomData.roomId}`), {
        status: "matched",
        matchedAt: Date.now()
      }).catch(() => {});
    }

    const matchPayload = {
      ...roomData,
      maxPlayers: targetCount,
      matchedPlayers
    };
    window.activeOnlineRoom = matchPayload;

    if (typeof callbacks.onStatusChange === "function") {
      callbacks.onStatusChange("matched", matchPayload);
    }
    if (typeof callbacks.onMatchFound === "function") {
      callbacks.onMatchFound(matchPayload);
    } else if (typeof callbacks.onMatched === "function") {
      callbacks.onMatched(matchPayload);
    }
  };

  if (snap.exists()) {
    const entries = snap.val();
    const openKeys = Object.keys(entries).filter(
      (k) =>
        entries[k] &&
        entries[k].uid !== me.uid &&
        entries[k].status === "searching" &&
        entries[k].roomId
    );

    for (const openKey of openKeys) {
      const target = entries[openKey];
      const roomCode = target.roomId;

      try {
        const joinedRoom = await joinPrivateRoom(roomCode);
        const currentPlayers = getMatchedPlayersList(joinedRoom);

        if (currentPlayers.length >= targetCount) {
          await update(ref(db, `${queuePath}/${openKey}`), {
            status: "matched",
            matchedBy: me.uid
          }).catch(() => {});

          await update(ref(db, `rooms/${roomCode}`), {
            status: "matched",
            matchedAt: Date.now()
          });

          await emitMatchFoundIfReady({ ...joinedRoom, status: "matched" });
          return {
            ...joinedRoom,
            maxPlayers: targetCount,
            matchedPlayers: currentPlayers
          };
        } else {
          if (typeof callbacks.onStatusChange === "function") {
            callbacks.onStatusChange("searching", {
              ...joinedRoom,
              matchedPlayers: currentPlayers
            });
          }

          const handleRoomUpdate = async (roomSnap) => {
            if (!roomSnap.exists()) return;
            const roomData = roomSnap.val();
            const matchedPlayers = getMatchedPlayersList(roomData);

            if (matchedPlayers.length < targetCount && typeof callbacks.onStatusChange === "function") {
              callbacks.onStatusChange("searching", {
                ...roomData,
                matchedPlayers
              });
            }

            if (matchedPlayers.length >= targetCount) {
              await emitMatchFoundIfReady(roomData);
            }
          };

          const roomRef = ref(db, `rooms/${roomCode}`);
          activeRoomId = roomCode;
          activeRoomRef = roomRef;
          activeMatchListener = handleRoomUpdate;
          onValue(roomRef, handleRoomUpdate);
          return joinedRoom;
        }
      } catch (_) {}
    }
  }

  const roomCode = generateRoomCode();
  const roomRef = ref(db, `rooms/${roomCode}`);
  const payload = buildRoomPayload(roomCode, me, targetCount, false);
  await set(roomRef, payload);

  const myQueueNode = push(queueRef);
  activeQueueRef = myQueueNode;
  activeQueueKey = myQueueNode.key;
  activeQueuePath = queuePath;

  await set(myQueueNode, {
    uid: me.uid,
    name: me.name,
    roomId: roomCode,
    status: "searching",
    createdAt: Date.now()
  });

  activeRoomId = roomCode;
  activeRoomRef = roomRef;
  window.activeOnlineRoom = payload;

  if (typeof callbacks.onStatusChange === "function") {
    callbacks.onStatusChange("searching", {
      ...payload,
      matchedPlayers: getMatchedPlayersList(payload)
    });
  }

  const handleRoomUpdate = async (roomSnap) => {
    if (!roomSnap.exists()) return;
    const roomData = roomSnap.val();
    const matchedPlayers = getMatchedPlayersList(roomData);

    if (matchedPlayers.length < targetCount && typeof callbacks.onStatusChange === "function") {
      callbacks.onStatusChange("searching", {
        ...roomData,
        matchedPlayers
      });
    }

    if (matchedPlayers.length >= targetCount) {
      if (activeQueueRef) {
        await remove(activeQueueRef).catch(() => {});
        activeQueueRef = null;
      }
      await emitMatchFoundIfReady(roomData);
    }
  };

  activeMatchListener = handleRoomUpdate;
  onValue(roomRef, handleRoomUpdate);
  return payload;
}

// প্লেয়ারের READY স্ট্যাটাস সার্ভারে আপডেট করা
export async function setPlayerReady(roomId, isReady = true) {
  const user = auth?.currentUser || window.auth?.currentUser;
  const targetRoomId = roomId || activeRoomId;
  if (!user || !targetRoomId) return;

  await update(ref(db, `rooms/${targetRoomId}/players/${user.uid}`), {
    ready: Boolean(isReady),
    readyAt: Date.now()
  });
}

// রুমের রিয়েল-টাইম আপডেট শোনা
export function subscribeToRoom(roomId, callback) {
  if (!roomId || typeof callback !== "function") return () => {};
  const roomRef = ref(db, `rooms/${roomId}`);
  activeRoomId = roomId;
  activeRoomRef = roomRef;

  const listener = (snap) => {
    if (snap.exists()) {
      const val = snap.val();
      const enriched = {
        ...val,
        matchedPlayers: getMatchedPlayersList(val)
      };
      window.activeOnlineRoom = enriched;
      callback(enriched);
    } else {
      window.activeOnlineRoom = null;
      callback(null);
    }
  };

  onValue(roomRef, listener);
  roomListeners.set(roomId, { roomRef, listener });

  return () => {
    off(roomRef, "value", listener);
    roomListeners.delete(roomId);
  };
}

// ম্যাচ শুরু করা (সব প্লেয়ার Ready ও কাউন্টডাউন শেষে)
export async function startOnlineRoomMatch(roomId) {
  const targetRoomId = roomId || activeRoomId;
  if (!targetRoomId) return;
  const roomRef = ref(db, `rooms/${targetRoomId}`);
  const snap = await get(roomRef);
  if (!snap.exists()) return;

  const roomData = snap.val();
  const required = roomData.maxPlayers === 4 ? 4 : 2;
  const playersList = getMatchedPlayersList(roomData);
  if (playersList.length < required) return;

  const allReady = playersList.every((p) => Boolean(p.ready));
  if (!allReady) return;

  await update(roomRef, {
    status: "playing",
    startedAt: Date.now()
  });
}

// ছক্কা ও চালের তথ্য সার্ভারে পাঠানো
export async function pushRoomMove(roomId, moveData) {
  const targetRoomId = roomId || activeRoomId;
  if (!targetRoomId || !moveData) return;

  await update(ref(db, `rooms/${targetRoomId}`), {
    ...moveData,
    updatedAt: Date.now()
  });
}

// রুম বা ম্যাচমেকিং ছেড়ে বের হওয়া
export async function leaveOnlineRoom() {
  if (activeQueueRef) {
    await remove(activeQueueRef).catch(() => {});
    activeQueueRef = null;
  } else if (activeQueuePath && activeQueueKey) {
    await remove(ref(db, `${activeQueuePath}/${activeQueueKey}`)).catch(() => {});
  }
  activeQueueKey = null;
  activeQueuePath = null;

  roomListeners.forEach(({ roomRef, listener }) => {
    off(roomRef, "value", listener);
  });
  roomListeners.clear();

  if (activeRoomRef && activeMatchListener) {
    off(activeRoomRef, "value", activeMatchListener);
  }
  activeMatchListener = null;
  activeRoomRef = null;
  activeRoomId = null;
  window.activeOnlineRoom = null;
}

window.LudoOnlineRoom = {
  ...(window.LudoOnlineRoom || {}),
  createPrivateRoom,
  joinPrivateRoom,
  togglePrivateRoomReady,
  leavePrivateRoom,
  startPrivateRoomGame,
  findOnlineMatch,
  cancelMatchmaking,
  leaveOnlineRoom,
  setPlayerReady,
  subscribeToRoom,
  startOnlineRoomMatch,
  pushRoomMove
};
