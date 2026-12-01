// js/text-chat.js - Accepted Friends Lobby Chat + Room-Scoped Chat + Real Firebase Room Invites
import { auth } from "./firebase-config.js";
import { getApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getDatabase,
  ref,
  set,
  push,
  onValue,
  onChildAdded,
  get,
  update,
  remove,
  onDisconnect
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js";

let db = null;
try {
  db = getDatabase(getApp());
} catch (_) {
  try {
    db = getDatabase();
  } catch (_) {}
}

const QUICK_EMOJIS = ["😀", "😂", "😍", "🔥", "👑", "🎲", "👏", "❤️"];

const chatState = {
  currentUid: "",
  activePeerUid: "",
  activeThreadId: "",
  activeRoomChatId: "",
  acceptedFriendUids: new Set(),
  acceptedFriendsList: [],
  blockedUids: new Set(),
  onlineByUid: {},
  unreadByPeer: {},
  totalUnread: 0,
  messageListeners: new Set(),
  presenceListeners: new Set(),
  unreadListeners: new Set(),
  friendsSyncListeners: new Set(),
  unsubs: [],
  threadUnsubs: [],
  roomChatUnsubs: []
};

function resolveUid() {
  if (auth?.currentUser?.uid) return String(auth.currentUser.uid).trim();
  if (window.currentRoyalUser?.uid) return String(window.currentRoyalUser.uid).trim();
  if (window.currentRoyalProfile?.uid) return String(window.currentRoyalProfile.uid).trim();
  return "";
}

function getDirectThreadId(uidA, uidB) {
  const pair = [String(uidA || "").trim(), String(uidB || "").trim()].filter(Boolean).sort();
  if (pair.length < 2) return "";
  return `${pair[0]}__${pair[1]}`;
}

function emitMessage(msg) {
  chatState.messageListeners.forEach((cb) => {
    try { cb(msg); } catch (_) {}
  });
}

function emitPresence(info) {
  chatState.presenceListeners.forEach((cb) => {
    try { cb(info); } catch (_) {}
  });
}

function recalculateTotalUnread() {
  let sum = 0;
  chatState.acceptedFriendUids.forEach((fUid) => {
    if (!chatState.blockedUids.has(fUid)) {
      sum += Math.max(0, Number(chatState.unreadByPeer[fUid] || 0) || 0);
    }
  });
  chatState.totalUnread = sum;
  chatState.unreadListeners.forEach((cb) => {
    try {
      cb({
        total: chatState.totalUnread,
        byPeer: { ...chatState.unreadByPeer }
      });
    } catch (_) {}
  });
}

function emitFriendsSync() {
  const snapshotList = chatState.acceptedFriendsList.map((f) => ({
    ...f,
    online: Boolean(chatState.onlineByUid[f.uid]),
    unread: Math.max(0, Number(chatState.unreadByPeer[f.uid] || 0) || 0),
    blocked: chatState.blockedUids.has(f.uid)
  }));
  chatState.friendsSyncListeners.forEach((cb) => {
    try { cb(snapshotList); } catch (_) {}
  });
}

function isAcceptedFriend(peerUid) {
  const cleanPeer = String(peerUid || "").trim();
  const me = resolveUid();
  if (!me || !cleanPeer || me === cleanPeer) return false;
  return chatState.acceptedFriendUids.has(cleanPeer);
}

function isUserBlocked(peerUid) {
  return chatState.blockedUids.has(String(peerUid || "").trim());
}

function clearThreadListeners() {
  chatState.threadUnsubs.forEach((fn) => {
    try { fn(); } catch (_) {}
  });
  chatState.threadUnsubs = [];
}

function clearRoomChatListeners() {
  chatState.roomChatUnsubs.forEach((fn) => {
    try { fn(); } catch (_) {}
  });
  chatState.roomChatUnsubs = [];
  chatState.activeRoomChatId = "";
}

function clearAllSubscriptions() {
  clearThreadListeners();
  clearRoomChatListeners();
  chatState.unsubs.forEach((fn) => {
    try { fn(); } catch (_) {}
  });
  chatState.unsubs = [];
}

async function setupSelfPresence(uid) {
  if (!db || !uid) return;
  const statusRef = ref(db, `presence/${uid}`);
  await set(statusRef, {
    online: true,
    lastSeen: Date.now()
  }).catch(() => {});

  try {
    await onDisconnect(statusRef).set({
      online: false,
      lastSeen: Date.now()
    });
  } catch (_) {}
}

function parseAcceptedFriends(rawFriends, rawProfiles = {}) {
  const list = [];
  const uidSet = new Set();

  const pushFriendEntry = (uidRaw, entryRaw) => {
    const cleanUid = String(uidRaw || "").trim();
    if (!cleanUid || cleanUid === chatState.currentUid) return;

    if (entryRaw && typeof entryRaw === "object") {
      const statusStr = String(entryRaw.status || "accepted").toLowerCase().trim();
      if (statusStr && statusStr !== "accepted" && statusStr !== "friend" && statusStr !== "friends") {
        return;
      }
      if (entryRaw.accepted === false || entryRaw.isFriend === false) {
        return;
      }
    } else if (entryRaw === false || entryRaw === null || entryRaw === undefined) {
      return;
    }

    if (uidSet.has(cleanUid)) return;
    uidSet.add(cleanUid);

    const prof = rawProfiles[cleanUid] || {};
    const nameVal =
      (typeof entryRaw === "object" && (entryRaw.name || entryRaw.displayName)) ||
      prof.name ||
      prof.displayName ||
      `Friend ${list.length + 1}`;
    const avatarVal =
      (typeof entryRaw === "object" && entryRaw.avatar) ||
      prof.avatar ||
      "👑";

    list.push({
      uid: cleanUid,
      name: String(nameVal),
      avatar: String(avatarVal)
    });
  };

  if (Array.isArray(rawFriends)) {
    rawFriends.forEach((item, idx) => {
      if (typeof item === "string") {
        pushFriendEntry(item, { status: "accepted", name: `Friend ${idx + 1}` });
      } else if (item && typeof item === "object" && item.uid) {
        pushFriendEntry(item.uid, item);
      }
    });
  } else if (rawFriends && typeof rawFriends === "object") {
    Object.entries(rawFriends).forEach(([k, v]) => {
      if (v && typeof v === "object" && v.uid) {
        pushFriendEntry(v.uid, v);
      } else {
        pushFriendEntry(k, v);
      }
    });
  }

  return { uidSet, list };
}

function attachPresenceWatchers(friendUids) {
  if (!db) return;
  friendUids.forEach((fUid) => {
    const pRef = ref(db, `presence/${fUid}`);
    const unsub = onValue(pRef, (snap) => {
      const val = snap.val() || {};
      const online = Boolean(val.online);
      chatState.onlineByUid[fUid] = online;
      emitPresence({ peerUid: fUid, online, lastSeen: val.lastSeen || 0 });
      emitFriendsSync();
    });
    chatState.unsubs.push(unsub);
  });
}

function attachUnreadWatchers(me, friendUids) {
  if (!db || !me) return;
  friendUids.forEach((fUid) => {
    const uRef = ref(db, `lobbyFriendChatsUnread/${me}/${fUid}`);
    const unsub = onValue(uRef, (snap) => {
      const count = Math.max(0, Math.floor(Number(snap.val() ?? 0) || 0));
      chatState.unreadByPeer[fUid] = count;
      recalculateTotalUnread();
      emitFriendsSync();
    });
    chatState.unsubs.push(unsub);
  });
}

async function initUserChatSync(uidOverride = "") {
  const uid = String(uidOverride || resolveUid()).trim();
  if (!uid || !db) return;
  if (chatState.currentUid === uid && chatState.unsubs.length > 0) return;

  clearAllSubscriptions();
  chatState.currentUid = uid;
  await setupSelfPresence(uid);

  let publicUsersMap = {};
  try {
    const usersSnap = await get(ref(db, "publicUsers"));
    if (usersSnap.exists()) publicUsersMap = usersSnap.val() || {};
  } catch (_) {}

  const unsubUsers = onValue(ref(db, "publicUsers"), (snap) => {
    publicUsersMap = snap.val() || {};
    chatState.acceptedFriendsList = chatState.acceptedFriendsList.map((f) => {
      const uInfo = publicUsersMap[f.uid] || {};
      return {
        ...f,
        name: uInfo.name || uInfo.displayName || f.name,
        avatar: uInfo.avatar || f.avatar
      };
    });
    emitFriendsSync();
  });
  chatState.unsubs.push(unsubUsers);

  const unsubBlocks = onValue(ref(db, `users/${uid}/blockedUsers`), (snap) => {
    const raw = snap.val() || {};
    const nextBlocks = new Set();
    if (Array.isArray(raw)) {
      raw.forEach((x) => {
        if (x && typeof x === "string") nextBlocks.add(x.trim());
        else if (x && typeof x === "object" && x.uid && x.blocked !== false) nextBlocks.add(String(x.uid).trim());
      });
    } else if (raw && typeof raw === "object") {
      Object.entries(raw).forEach(([k, v]) => {
        if (v === true || (v && typeof v === "object" && v.blocked !== false)) {
          nextBlocks.add(String(k).trim());
        }
      });
    }
    chatState.blockedUids = nextBlocks;
    recalculateTotalUnread();
    emitFriendsSync();
  });
  chatState.unsubs.push(unsubBlocks);

  const unsubFriends = onValue(ref(db, `users/${uid}/friends`), (snap) => {
    const rawFriends = snap.exists() ? snap.val() : window.currentRoyalProfile?.friends;
    const { uidSet, list } = parseAcceptedFriends(rawFriends, publicUsersMap);
    chatState.acceptedFriendUids = uidSet;
    chatState.acceptedFriendsList = list;

    if (chatState.activePeerUid && !uidSet.has(chatState.activePeerUid)) {
      unmountDirectChat();
    }

    attachPresenceWatchers(Array.from(uidSet));
    attachUnreadWatchers(uid, Array.from(uidSet));
    recalculateTotalUnread();
    emitFriendsSync();
  });
  chatState.unsubs.push(unsubFriends);
}

async function clearUnread(threadKeyOrPeerUid) {
  const me = resolveUid();
  if (!me || !db) return;
  let peerUid = String(threadKeyOrPeerUid || "").trim();
  if (peerUid.startsWith("dm:")) {
    const parts = peerUid.slice(3).split("__");
    peerUid = parts.find((p) => p && p !== me) || "";
  }
  if (!peerUid || !isAcceptedFriend(peerUid)) return;
  chatState.unreadByPeer[peerUid] = 0;
  await set(ref(db, `lobbyFriendChatsUnread/${me}/${peerUid}`), 0).catch(() => {});
  recalculateTotalUnread();
  emitFriendsSync();
}

async function mountDirectChat(peerUid) {
  const me = resolveUid();
  const cleanPeer = String(peerUid || "").trim();
  await initUserChatSync(me);

  clearThreadListeners();
  chatState.activePeerUid = "";
  chatState.activeThreadId = "";

  if (!me || !cleanPeer || !db) {
    return { ok: false, error: "Sign in required." };
  }

  if (!isAcceptedFriend(cleanPeer)) {
    return { ok: false, error: "Only accepted friends can chat here." };
  }

  if (isUserBlocked(cleanPeer)) {
    return { ok: false, error: "Chat access is blocked for this user." };
  }

  const threadId = getDirectThreadId(me, cleanPeer);
  if (!threadId) {
    return { ok: false, error: "Invalid friend chat thread." };
  }

  chatState.activePeerUid = cleanPeer;
  chatState.activeThreadId = threadId;
  await clearUnread(cleanPeer);

  const msgsRef = ref(db, `lobbyFriendChats/${threadId}/messages`);
  const unsubMsgs = onChildAdded(msgsRef, (snap) => {
    const val = snap.val();
    if (!val || typeof val !== "object") return;
    if (chatState.activeThreadId !== threadId) return;
    if (!isAcceptedFriend(cleanPeer) || isUserBlocked(cleanPeer)) return;

    const senderUid = String(val.senderUid || "");
    if (senderUid !== me && senderUid !== cleanPeer) return;

    emitMessage({
      id: snap.key,
      channel: "direct",
      scope: "lobby_friends",
      threadId,
      peerUid: cleanPeer,
      senderUid,
      senderName: val.senderName || "Friend",
      text: String(val.text || ""),
      createdAt: Number(val.createdAt || 0) || Date.now()
    });
  });

  chatState.threadUnsubs.push(unsubMsgs);
  return { ok: true, threadId };
}

function unmountDirectChat() {
  clearThreadListeners();
  chatState.activePeerUid = "";
  chatState.activeThreadId = "";
}

async function sendDirectMessage(rawText, recipientUidOverride = "", senderNameOverride = "") {
  const me = resolveUid();
  const peerUid = String(recipientUidOverride || chatState.activePeerUid || "").trim();
  const cleanText = String(rawText || "").trim().slice(0, 300);

  if (!me || !db) {
    return { ok: false, error: "Please sign in first." };
  }
  if (!cleanText) {
    return { ok: false, error: "Message cannot be empty." };
  }
  if (!peerUid || !isAcceptedFriend(peerUid)) {
    return { ok: false, error: "You can only message accepted friends." };
  }
  if (isUserBlocked(peerUid)) {
    return { ok: false, error: "Cannot send message while blocked." };
  }

  try {
    const [myFriendSnap, theirFriendSnap, myBlockSnap, theirBlockSnap] = await Promise.all([
      get(ref(db, `users/${me}/friends/${peerUid}`)),
      get(ref(db, `users/${peerUid}/friends/${me}`)),
      get(ref(db, `users/${me}/blockedUsers/${peerUid}`)),
      get(ref(db, `users/${peerUid}/blockedUsers/${me}`))
    ]);

    const acceptedBothSides = Boolean(myFriendSnap.exists() && theirFriendSnap.exists());
    const blockedEitherSide = Boolean(myBlockSnap.exists() || theirBlockSnap.exists());

    if (!acceptedBothSides) {
      chatState.acceptedFriendUids.delete(peerUid);
      chatState.acceptedFriendsList = chatState.acceptedFriendsList.filter((f) => f.uid !== peerUid);
      emitFriendsSync();
      return { ok: false, error: "Only accepted friends can exchange messages." };
    }
    if (blockedEitherSide) {
      return { ok: false, error: "Chat access is unavailable between blocked users." };
    }
  } catch (_) {}

  const threadId = getDirectThreadId(me, peerUid);
  const senderName =
    String(
      senderNameOverride ||
      window.currentRoyalProfile?.name ||
      document.getElementById("display-name")?.textContent ||
      "Player"
    ).trim() || "Player";

  const nowTs = Date.now();
  const msgRef = push(ref(db, `lobbyFriendChats/${threadId}/messages`));
  await set(msgRef, {
    senderUid: me,
    recipientUid: peerUid,
    senderName,
    text: cleanText,
    createdAt: nowTs
  });

  try {
    const peerActiveRef = ref(db, `lobbyFriendChatsActiveThread/${peerUid}`);
    const activeSnap = await get(peerActiveRef);
    const peerViewingThisThread = activeSnap.exists() && String(activeSnap.val() || "") === threadId;
    if (!peerViewingThisThread) {
      const unreadRef = ref(db, `lobbyFriendChatsUnread/${peerUid}/${me}`);
      const currUnreadSnap = await get(unreadRef);
      const currCount = Math.max(0, Math.floor(Number(currUnreadSnap.val() ?? 0) || 0));
      await set(unreadRef, currCount + 1);
    }
  } catch (_) {}

  return { ok: true, id: msgRef.key, threadId };
}

// Room-Scoped Private Room Lobby Chat (Strictly isolated from Lobby Friends Chat)
async function mountRoomChat(roomId) {
  const cleanRoom = String(roomId || "").trim().toUpperCase();
  clearRoomChatListeners();
  if (!cleanRoom || !db) return { ok: false };

  chatState.activeRoomChatId = cleanRoom;
  const msgsRef = ref(db, `rooms/${cleanRoom}/lobbyChat`);
  const unsub = onChildAdded(msgsRef, (snap) => {
    if (chatState.activeRoomChatId !== cleanRoom) return;
    const val = snap.val();
    if (!val || typeof val !== "object") return;
    emitMessage({
      id: snap.key,
      channel: "room",
      scope: "private_room",
      roomId: cleanRoom,
      senderUid: String(val.senderUid || ""),
      senderName: String(val.senderName || "Player"),
      text: String(val.text || ""),
      createdAt: Number(val.createdAt || 0) || Date.now()
    });
  });
  chatState.roomChatUnsubs.push(unsub);
  return { ok: true, roomId: cleanRoom };
}

function unmountRoomChat() {
  clearRoomChatListeners();
}

async function sendRoomMessage(roomId, rawText, senderNameOverride = "") {
  const cleanRoom = String(roomId || chatState.activeRoomChatId || "").trim().toUpperCase();
  const me = resolveUid();
  const cleanText = String(rawText || "").trim().slice(0, 240);

  if (!cleanRoom || !me || !db) {
    return { ok: false, error: "Room not connected." };
  }
  if (!cleanText) {
    return { ok: false, error: "Message cannot be empty." };
  }

  const senderName =
    String(
      senderNameOverride ||
      window.currentRoyalProfile?.name ||
      document.getElementById("display-name")?.textContent ||
      "Player"
    ).trim() || "Player";

  const msgRef = push(ref(db, `rooms/${cleanRoom}/lobbyChat`));
  await set(msgRef, {
    senderUid: me,
    senderName,
    text: cleanText,
    createdAt: Date.now()
  });
  return { ok: true, id: msgRef.key };
}

// Real Firebase Private Room Invitations
async function sendRoomInvite(roomId, targetUid, hostName = "", maxPlayers = 4) {
  const cleanRoom = String(roomId || "").trim().toUpperCase();
  const cleanTarget = String(targetUid || "").trim();
  const me = resolveUid();

  if (!cleanRoom || !cleanTarget || !me || !db) {
    return { ok: false, error: "Unable to send invite." };
  }
  if (!isAcceptedFriend(cleanTarget) || isUserBlocked(cleanTarget)) {
    return { ok: false, error: "You can only invite accepted friends." };
  }

  const inviteObj = {
    roomId: cleanRoom,
    hostUid: me,
    hostName: String(hostName || window.currentRoyalProfile?.name || "Room Host"),
    targetUid: cleanTarget,
    maxPlayers: maxPlayers === 2 ? 2 : 4,
    status: "invited",
    updatedAt: Date.now()
  };

  await set(ref(db, `roomInvites/${cleanTarget}/${cleanRoom}`), inviteObj);
  await set(ref(db, `rooms/${cleanRoom}/invites/${cleanTarget}`), inviteObj);
  return { ok: true, invite: inviteObj };
}

function subscribeToRoomInvitesForRoom(roomId, cb) {
  const cleanRoom = String(roomId || "").trim().toUpperCase();
  if (!cleanRoom || !db || typeof cb !== "function") return () => {};
  const rRef = ref(db, `rooms/${cleanRoom}/invites`);
  return onValue(rRef, (snap) => {
    cb(snap.val() || {});
  });
}

function subscribeToMyIncomingInvites(cb) {
  const me = resolveUid();
  if (!me || !db || typeof cb !== "function") return () => {};
  const iRef = ref(db, `roomInvites/${me}`);
  return onValue(iRef, (snap) => {
    cb(snap.val() || {});
  });
}

async function respondToRoomInvite(roomId, status) {
  const cleanRoom = String(roomId || "").trim().toUpperCase();
  const me = resolveUid();
  const cleanStatus = status === "accepted" ? "accepted" : "declined";
  if (!cleanRoom || !me || !db) return { ok: false };

  await update(ref(db, `roomInvites/${me}/${cleanRoom}`), {
    status: cleanStatus,
    respondedAt: Date.now()
  }).catch(() => {});

  await update(ref(db, `rooms/${cleanRoom}/invites/${me}`), {
    status: cleanStatus,
    respondedAt: Date.now()
  }).catch(() => {});

  return { ok: true, status: cleanStatus };
}

async function getPeerOnlineStatus(peerUid) {
  const cleanPeer = String(peerUid || "").trim();
  if (!cleanPeer) return { online: false, lastSeen: 0 };
  if (typeof chatState.onlineByUid[cleanPeer] === "boolean") {
    return { online: chatState.onlineByUid[cleanPeer], lastSeen: 0 };
  }
  if (!db) return { online: false, lastSeen: 0 };
  try {
    const snap = await get(ref(db, `presence/${cleanPeer}`));
    const val = snap.val() || {};
    const online = Boolean(val.online);
    chatState.onlineByUid[cleanPeer] = online;
    return { online, lastSeen: Number(val.lastSeen || 0) || 0 };
  } catch (_) {
    return { online: false, lastSeen: 0 };
  }
}

async function blockUser(targetUid) {
  const me = resolveUid();
  const cleanTarget = String(targetUid || "").trim();
  if (!me || !cleanTarget || me === cleanTarget || !db) {
    return { ok: false, error: "Invalid user." };
  }
  await set(ref(db, `users/${me}/blockedUsers/${cleanTarget}`), {
    blocked: true,
    blockedAt: Date.now()
  });
  chatState.blockedUids.add(cleanTarget);
  if (chatState.activePeerUid === cleanTarget) {
    unmountDirectChat();
  }
  recalculateTotalUnread();
  emitFriendsSync();
  return { ok: true };
}

async function unblockUser(targetUid) {
  const me = resolveUid();
  const cleanTarget = String(targetUid || "").trim();
  if (!me || !cleanTarget || !db) {
    return { ok: false, error: "Invalid user." };
  }
  await remove(ref(db, `users/${me}/blockedUsers/${cleanTarget}`));
  chatState.blockedUids.delete(cleanTarget);
  recalculateTotalUnread();
  emitFriendsSync();
  return { ok: true };
}

async function removeFriend(targetUid) {
  const me = resolveUid();
  const cleanTarget = String(targetUid || "").trim();
  if (!me || !cleanTarget || !db) {
    return { ok: false, error: "Invalid friend." };
  }
  await remove(ref(db, `users/${me}/friends/${cleanTarget}`));
  await remove(ref(db, `lobbyFriendChatsUnread/${me}/${cleanTarget}`));
  chatState.acceptedFriendUids.delete(cleanTarget);
  chatState.acceptedFriendsList = chatState.acceptedFriendsList.filter((f) => f.uid !== cleanTarget);
  if (chatState.activePeerUid === cleanTarget) {
    unmountDirectChat();
  }
  recalculateTotalUnread();
  emitFriendsSync();
  return { ok: true };
}

async function reportUser(targetUid, reason = "") {
  const me = resolveUid();
  const cleanTarget = String(targetUid || "").trim();
  if (!me || !cleanTarget || !db) {
    return { ok: false, error: "Unable to report user." };
  }
  const repRef = push(ref(db, `moderationReports/lobbyFriendChats/${cleanTarget}`));
  await set(repRef, {
    reportedUid: cleanTarget,
    reporterUid: me,
    reason: String(reason || "Reported from Lobby Friends Chat").slice(0, 200),
    createdAt: Date.now()
  });
  return { ok: true };
}

const LudoTextChat = {
  resolveUid,
  initUserChatSync,
  getAcceptedFriends: () =>
    chatState.acceptedFriendsList.map((f) => ({
      ...f,
      online: Boolean(chatState.onlineByUid[f.uid]),
      unread: Math.max(0, Number(chatState.unreadByPeer[f.uid] || 0) || 0),
      blocked: chatState.blockedUids.has(f.uid)
    })),
  isAcceptedFriend,
  isUserBlocked,
  getPeerOnlineStatus,
  mountDirectChat,
  unmountDirectChat,
  sendDirectMessage,
  mountRoomChat,
  unmountRoomChat,
  sendRoomMessage,
  sendRoomInvite,
  subscribeToRoomInvitesForRoom,
  subscribeToMyIncomingInvites,
  respondToRoomInvite,
  clearUnread,
  blockUser,
  unblockUser,
  removeFriend,
  reportUser,
  getQuickEmojis: () => [...QUICK_EMOJIS],
  getTotalUnread: () => chatState.totalUnread,
  onMessage: (cb) => {
    if (typeof cb === "function") chatState.messageListeners.add(cb);
    return () => chatState.messageListeners.delete(cb);
  },
  onPresenceChange: (cb) => {
    if (typeof cb === "function") chatState.presenceListeners.add(cb);
    return () => chatState.presenceListeners.delete(cb);
  },
  onUnreadChange: (cb) => {
    if (typeof cb === "function") chatState.unreadListeners.add(cb);
    return () => chatState.unreadListeners.delete(cb);
  },
  onFriendsSync: (cb) => {
    if (typeof cb === "function") chatState.friendsSyncListeners.add(cb);
    return () => chatState.friendsSyncListeners.delete(cb);
  }
};

window.LudoTextChat = LudoTextChat;

if (auth && typeof auth.onAuthStateChanged === "function") {
  auth.onAuthStateChanged((user) => {
    if (user?.uid) {
      initUserChatSync(user.uid).catch(() => {});
    } else {
      clearAllSubscriptions();
      chatState.currentUid = "";
      chatState.acceptedFriendUids.clear();
      chatState.acceptedFriendsList = [];
      chatState.unreadByPeer = {};
      chatState.totalUnread = 0;
      recalculateTotalUnread();
      emitFriendsSync();
    }
  });
}

export default LudoTextChat;
