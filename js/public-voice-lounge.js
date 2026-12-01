// js/public-voice-lounge.js - LUDO ADDA PRO Public Voice Lounge (Firebase RTDB + WebRTC Audio)
import { auth } from "./firebase-config.js";
import { getApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getDatabase,
  ref,
  get,
  set,
  push,
  update,
  remove,
  onValue,
  onChildAdded,
  onDisconnect
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js";

let db = null;
let dbErrorMessage = "";
try {
  db = getDatabase(getApp());
} catch (err) {
  try {
    db = getDatabase();
  } catch (err2) {
    dbErrorMessage = err2?.message || err?.message || "Firebase Realtime Database connection failed.";
  }
}

const RTC_CONFIG = {
  iceServers: [
    { urls: "stun:stun.l.google.com:19302" },
    { urls: "stun:stun1.l.google.com:19302" }
  ]
};

const MAX_LOUNGE_MEMBERS = 15;
const LOUNGE_EMOJIS = ["🎙️", "🔥", "👑", "😂", "🎲", "👏", "🎧", "⚡"];

const state = {
  currentRoomId: "",
  currentRoomMeta: null,
  creatingRoom: false,
  micOn: false,
  speakerOn: true,
  localStream: null,
  peerConnections: {},
  remoteAudios: {},
  roomUnsubs: [],
  chatUnsubs: [],
  roomsListUnsubs: [],
  roomListeners: new Set(),
  chatListeners: new Set(),
  roomsListListeners: new Set(),
  blockedByMe: new Set()
};

function getUid() {
  if (auth?.currentUser?.uid) return String(auth.currentUser.uid).trim();
  if (window.currentRoyalUser?.uid) return String(window.currentRoyalUser.uid).trim();
  return "";
}

async function fetchLiveUserProfile(uid) {
  const cleanUid = String(uid || "").trim();
  const fallbackProf = window.currentRoyalProfile || {};
  const base = {
    uid: cleanUid,
    name: String(
      fallbackProf.name ||
      auth?.currentUser?.displayName ||
      document.getElementById("display-name")?.textContent ||
      "Player"
    ).trim() || "Player",
    avatar: String(fallbackProf.avatar || auth?.currentUser?.photoURL || "👑").trim() || "👑",
    online: true
  };

  if (!db || !cleanUid) return base;

  try {
    const [userSnap, presSnap] = await Promise.all([
      get(ref(db, `users/${cleanUid}`)).catch(() => null),
      get(ref(db, `presence/${cleanUid}`)).catch(() => null)
    ]);

    const uVal = userSnap && userSnap.exists() ? (userSnap.val() || {}) : {};
    const pVal = presSnap && presSnap.exists() ? (presSnap.val() || {}) : {};
    const isOnline =
      pVal.online === true ||
      pVal.state === "online" ||
      uVal.online === true ||
      cleanUid === getUid();

    return {
      uid: cleanUid,
      name: String(uVal.name || uVal.displayName || base.name).trim() || base.name,
      avatar: String(uVal.avatar || uVal.photoURL || base.avatar).trim() || base.avatar,
      online: Boolean(isOnline)
    };
  } catch (_) {
    return base;
  }
}

function withTimeout(promise, ms = 12000, label = "Firebase request timed out.") {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(label)), ms);
    promise
      .then((val) => {
        clearTimeout(timer);
        resolve(val);
      })
      .catch((err) => {
        clearTimeout(timer);
        reject(err);
      });
  });
}

function formatFirebaseError(err, fallback = "Firebase operation failed.") {
  const raw = String(err?.code || err?.message || fallback).trim();
  const lower = raw.toLowerCase();
  if (lower.includes("permission_denied") || lower.includes("permission denied")) {
    return "Permission denied by Firebase Realtime Database Rules.";
  }
  if (lower.includes("network") || lower.includes("unavailable") || lower.includes("disconnected")) {
    return "Firebase connection error. Check your internet connection.";
  }
  return raw || fallback;
}

function notifyRoomState(payload) {
  state.roomListeners.forEach((cb) => {
    try { cb(payload); } catch (_) {}
  });
}

function notifyChatMessage(msg) {
  state.chatListeners.forEach((cb) => {
    try { cb(msg); } catch (_) {}
  });
}

function notifyRoomsList(payload) {
  state.roomsListListeners.forEach((cb) => {
    try { cb(payload); } catch (_) {}
  });
}

function normalizeMembersArray(membersObj) {
  const obj = membersObj && typeof membersObj === "object" ? membersObj : {};
  return Object.entries(obj)
    .map(([keyUid, m]) => {
      if (!m || typeof m !== "object") return null;
      const uid = String(m.uid || keyUid || "").trim();
      if (!uid || m.kicked === true) return null;
      return {
        uid,
        name: String(m.name || "Player").trim() || "Player",
        avatar: String(m.avatar || "👑").trim() || "👑",
        online: m.online !== false,
        micOn: Boolean(m.micOn),
        joinedAt: Number(m.joinedAt || 0) || 0
      };
    })
    .filter(Boolean)
    .slice(0, MAX_LOUNGE_MEMBERS);
}

function subscribeRoomMembers(roomId, cb) {
  const cleanRoomId = String(roomId || state.currentRoomId || "").trim();
  if (!db || !cleanRoomId || typeof cb !== "function") return () => {};

  const membersRef = ref(db, `publicVoiceRooms/${cleanRoomId}/members`);
  const unsub = onValue(
    membersRef,
    (snap) => {
      const rawMembers = snap.exists() ? snap.val() : {};
      const list = normalizeMembersArray(rawMembers);
      cb({ members: list, memberCount: list.length, maxMembers: MAX_LOUNGE_MEMBERS });
    },
    (err) => {
      cb({ members: [], memberCount: 0, maxMembers: MAX_LOUNGE_MEMBERS, error: formatFirebaseError(err) });
    }
  );

  return () => {
    try { unsub(); } catch (_) {}
  };
}

function subscribePublicRoomsList(cb) {
  if (typeof cb === "function") state.roomsListListeners.add(cb);

  if (!db) {
    notifyRoomsList({
      loading: false,
      rooms: [],
      error: dbErrorMessage || "Firebase Realtime Database is not connected."
    });
    return () => state.roomsListListeners.delete(cb);
  }

  notifyRoomsList({ loading: true, rooms: [] });

  const roomsRef = ref(db, "publicVoiceRooms");
  const unsub = onValue(
    roomsRef,
    (snap) => {
      const raw = snap.val() || {};
      const list = Object.entries(raw)
        .map(([id, data]) => {
          const onlineMembers = normalizeMembersArray(data?.members);
          const count = Math.min(MAX_LOUNGE_MEMBERS, onlineMembers.length);
          const voiceActive = onlineMembers.some((m) => Boolean(m.micOn));
          const ownerUid = String(data?.ownerUid || "").trim();
          const ownerMember = onlineMembers.find((m) => String(m.uid) === ownerUid);

          return {
            id,
            title: String(data?.title || "Gaming Adda").trim(),
            ownerUid,
            ownerName: String(ownerMember?.name || data?.ownerName || "Owner").trim(),
            admins: data?.admins && typeof data.admins === "object" ? data.admins : {},
            memberCount: count,
            maxMembers: MAX_LOUNGE_MEMBERS,
            isFull: count >= MAX_LOUNGE_MEMBERS,
            voiceActive,
            createdAt: Number(data?.createdAt || 0) || 0
          };
        })
        .filter((r) => r.memberCount > 0)
        .sort((a, b) => b.memberCount - a.memberCount);

      notifyRoomsList({ loading: false, rooms: list });
    },
    (err) => {
      notifyRoomsList({ loading: false, rooms: [], error: formatFirebaseError(err, "Failed to load rooms.") });
    }
  );

  state.roomsListUnsubs.push(unsub);
  return () => {
    state.roomsListListeners.delete(cb);
    try { unsub(); } catch (_) {}
  };
}

async function createPublicVoiceRoom(titleInput = "") {
  if (state.creatingRoom) {
    return { ok: false, error: "Room creation is already in progress." };
  }

  const authUid = auth?.currentUser?.uid ? String(auth.currentUser.uid).trim() : "";
  if (!authUid) {
    return { ok: false, error: "Please sign in first (Guest / Google / Facebook)" };
  }

  if (!db) {
    return { ok: false, error: dbErrorMessage || "Firebase Realtime Database is not connected." };
  }

  state.creatingRoom = true;
  try {
    const me = await fetchLiveUserProfile(authUid);
    const cleanTitle = String(titleInput || "").trim().slice(0, 32) || `${me.name}'s Lounge`;

    const existingSnap = await withTimeout(
      get(ref(db, "publicVoiceRooms")),
      12000,
      "Firebase connection timed out while checking rooms."
    );
    if (existingSnap.exists()) {
      const allRooms = existingSnap.val() || {};
      const ownActive = Object.entries(allRooms).find(([, rData]) => {
        if (!rData || String(rData.ownerUid || "") !== me.uid) return false;
        return normalizeMembersArray(rData.members).length > 0;
      });
      if (ownActive && ownActive[0]) {
        const joinRes = await joinPublicVoiceRoom(ownActive[0]);
        if (joinRes?.ok) {
          return { ok: true, roomId: ownActive[0], reused: true };
        }
      }
    }

    const newRoomRef = push(ref(db, "publicVoiceRooms"));
    const roomId = newRoomRef.key;
    if (!roomId) {
      return { ok: false, error: "Could not generate Room ID." };
    }

    await withTimeout(
      set(newRoomRef, {
        id: roomId,
        title: cleanTitle,
        ownerUid: me.uid,
        ownerName: me.name,
        maxMembers: MAX_LOUNGE_MEMBERS,
        admins: { [me.uid]: true },
        createdAt: Date.now()
      }),
      12000,
      "Firebase connection timed out while creating room."
    );

    const joinRes = await joinPublicVoiceRoom(roomId);
    if (!joinRes?.ok) {
      await remove(newRoomRef).catch(() => {});
      return { ok: false, error: joinRes?.error || "Failed to join room." };
    }

    return { ok: true, roomId };
  } catch (err) {
    return { ok: false, error: formatFirebaseError(err, "Failed to create room.") };
  } finally {
    state.creatingRoom = false;
  }
}

async function requestMicStream() {
  if (state.localStream) return state.localStream;

  const isLocalhost = ["localhost", "127.0.0.1"].includes(location.hostname);
  if (!window.isSecureContext && !isLocalhost) {
    throw new Error("Secure HTTPS context required for microphone access.");
  }
  if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== "function") {
    throw new Error("Microphone not supported in this browser/WebView.");
  }

  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true
      },
      video: false
    });
    stream.getAudioTracks().forEach((t) => {
      t.enabled = Boolean(state.micOn);
    });
    state.localStream = stream;
    return stream;
  } catch (err) {
    if (err?.name === "NotAllowedError" || err?.name === "PermissionDeniedError") {
      throw new Error("Microphone permission denied. Allow mic in browser or Android app settings.");
    }
    if (err?.name === "NotFoundError") {
      throw new Error("No microphone hardware detected on this device.");
    }
    throw new Error(err?.message || "Unable to access microphone.");
  }
}

function applySpeakerStateToRemotes() {
  Object.values(state.remoteAudios).forEach((audioEl) => {
    if (audioEl) {
      audioEl.muted = !state.speakerOn;
      if (state.speakerOn) {
        audioEl.play().catch(() => {});
      }
    }
  });
}

async function createPeerConnection(roomId, remoteUid, isCaller) {
  if (!db || !remoteUid) return null;
  const meUid = getUid();
  if (!meUid || meUid === remoteUid) return null;

  if (state.peerConnections[remoteUid]) {
    return state.peerConnections[remoteUid];
  }

  const pc = new RTCPeerConnection(RTC_CONFIG);
  state.peerConnections[remoteUid] = pc;

  if (state.localStream) {
    state.localStream.getTracks().forEach((track) => {
      pc.addTrack(track, state.localStream);
    });
  }

  pc.ontrack = (event) => {
    const stream = event.streams && event.streams[0];
    if (!stream) return;
    let audioEl = state.remoteAudios[remoteUid];
    if (!audioEl) {
      audioEl = document.createElement("audio");
      audioEl.autoplay = true;
      audioEl.playsInline = true;
      audioEl.dataset.voiceTrack = "true";
      document.body.appendChild(audioEl);
      state.remoteAudios[remoteUid] = audioEl;
    }
    audioEl.srcObject = stream;
    audioEl.muted = !state.speakerOn;
    audioEl.play().catch(() => {});
  };

  const pairKey = [meUid, remoteUid].sort().join("__");
  const signalRef = ref(db, `publicVoiceRooms/${roomId}/webrtc/${pairKey}`);

  pc.onicecandidate = async (event) => {
    if (event.candidate) {
      const iceRef = push(ref(db, `publicVoiceRooms/${roomId}/webrtc/${pairKey}/ice/${meUid}`));
      await set(iceRef, event.candidate.toJSON()).catch(() => {});
    }
  };

  const iceUnsub = onChildAdded(ref(db, `publicVoiceRooms/${roomId}/webrtc/${pairKey}/ice/${remoteUid}`), async (snap) => {
    const cand = snap.val();
    if (cand && pc.remoteDescription) {
      try {
        await pc.addIceCandidate(new RTCIceCandidate(cand));
      } catch (_) {}
    }
  });
  state.roomUnsubs.push(iceUnsub);

  if (isCaller) {
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    await update(signalRef, {
      callerUid: meUid,
      calleeUid: remoteUid,
      offer: { type: offer.type, sdp: offer.sdp }
    }).catch(() => {});
  }

  const sigUnsub = onValue(signalRef, async (snap) => {
    const sig = snap.val();
    if (!sig) return;
    if (!isCaller && sig.offer && !pc.currentRemoteDescription) {
      await pc.setRemoteDescription(new RTCSessionDescription(sig.offer)).catch(() => {});
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      await update(signalRef, {
        answer: { type: answer.type, sdp: answer.sdp }
      }).catch(() => {});
    } else if (isCaller && sig.answer && !pc.currentRemoteDescription) {
      await pc.setRemoteDescription(new RTCSessionDescription(sig.answer)).catch(() => {});
    }
  });
  state.roomUnsubs.push(sigUnsub);

  return pc;
}

function closeAllPeerConnections() {
  Object.values(state.peerConnections).forEach((pc) => {
    try { pc.close(); } catch (_) {}
  });
  state.peerConnections = {};

  Object.values(state.remoteAudios).forEach((el) => {
    try {
      el.srcObject = null;
      el.remove();
    } catch (_) {}
  });
  state.remoteAudios = {};
}

function stopLocalMic() {
  state.micOn = false;
  if (state.localStream) {
    state.localStream.getTracks().forEach((t) => {
      try { t.stop(); } catch (_) {}
    });
    state.localStream = null;
  }
}

async function joinPublicVoiceRoom(roomId) {
  const cleanRoomId = String(roomId || "").trim();
  const authUid = auth?.currentUser?.uid ? String(auth.currentUser.uid).trim() : "";
  if (!authUid) {
    return { ok: false, error: "Please sign in first (Guest / Google / Facebook)" };
  }
  if (!db) {
    return { ok: false, error: dbErrorMessage || "Firebase Realtime Database is not connected." };
  }
  if (!cleanRoomId) {
    return { ok: false, error: "Invalid room ID." };
  }

  try {
    const me = await fetchLiveUserProfile(authUid);
    const roomSnap = await withTimeout(
      get(ref(db, `publicVoiceRooms/${cleanRoomId}`)),
      12000,
      "Firebase connection timed out while loading room."
    );
    if (!roomSnap.exists()) {
      return { ok: false, error: "Room does not exist." };
    }
    const roomData = roomSnap.val() || {};
    if (roomData.banned && roomData.banned[me.uid]) {
      return { ok: false, error: "You are blocked from this room." };
    }

    const existingMembers = normalizeMembersArray(roomData.members);
    const activeOthers = existingMembers.filter((m) => String(m.uid) !== me.uid);
    const alreadyIn = existingMembers.some((m) => String(m.uid) === me.uid);

    if (!alreadyIn && activeOthers.length >= MAX_LOUNGE_MEMBERS) {
      return { ok: false, error: "Room Full", roomFull: true };
    }

    await leavePublicVoiceRoom(false);
    state.currentRoomId = cleanRoomId;
    state.micOn = false;
    state.speakerOn = true;

    const memberRef = ref(db, `publicVoiceRooms/${cleanRoomId}/members/${me.uid}`);
    const myMemberData = {
      uid: me.uid,
      name: me.name,
      avatar: me.avatar,
      online: true,
      micOn: false,
      kicked: false,
      joinedAt: Date.now()
    };

    await withTimeout(
      set(memberRef, myMemberData),
      12000,
      "Firebase connection timed out while joining room."
    );

    try {
      await onDisconnect(memberRef).remove();
    } catch (_) {}

    const blocksSnap = await get(ref(db, `users/${me.uid}/blockedUsers`)).catch(() => null);
    state.blockedByMe = new Set();
    if (blocksSnap && blocksSnap.exists()) {
      const bVal = blocksSnap.val() || {};
      Object.entries(bVal).forEach(([k, v]) => {
        if (v === true || (v && typeof v === "object" && v.blocked !== false)) {
          state.blockedByMe.add(String(k));
        }
      });
    }

    const initialList = [myMemberData, ...activeOthers.filter((m) => !state.blockedByMe.has(String(m.uid)))].slice(0, MAX_LOUNGE_MEMBERS);
    const initialPayload = {
      roomId: cleanRoomId,
      title: String(roomData.title || "Gaming Adda"),
      ownerUid: String(roomData.ownerUid || ""),
      ownerName: String(roomData.ownerName || "Owner"),
      admins: roomData.admins && typeof roomData.admins === "object" ? roomData.admins : {},
      members: initialList,
      memberCount: initialList.length,
      maxMembers: MAX_LOUNGE_MEMBERS,
      voiceActive: initialList.some((m) => Boolean(m.micOn)),
      micOn: state.micOn,
      speakerOn: state.speakerOn
    };
    state.currentRoomMeta = initialPayload;
    notifyRoomState(initialPayload);

    const roomUnsub = onValue(
      ref(db, `publicVoiceRooms/${cleanRoomId}`),
      async (snap) => {
        if (state.currentRoomId !== cleanRoomId) return;
        if (!snap.exists()) {
          state.currentRoomMeta = null;
          notifyRoomState({ closed: true });
          await leavePublicVoiceRoom(false);
          return;
        }

        const currRoom = snap.val() || {};
        const membersObj = currRoom.members && typeof currRoom.members === "object" ? currRoom.members : {};
        const myMember = membersObj[me.uid];

        if (!myMember || myMember.kicked === true) {
          if (myMember && myMember.kicked === true) {
            await remove(memberRef).catch(() => {});
          }
          state.currentRoomMeta = null;
          notifyRoomState({ kickedOrRemoved: true });
          await leavePublicVoiceRoom(false);
          return;
        }

        const activeMembers = normalizeMembersArray(membersObj)
          .filter((m) => !state.blockedByMe.has(String(m.uid)));

        for (const peer of activeMembers) {
          if (String(peer.uid) !== me.uid && !state.peerConnections[String(peer.uid)]) {
            const shouldInitiate = me.uid < String(peer.uid);
            await createPeerConnection(cleanRoomId, String(peer.uid), shouldInitiate).catch(() => {});
          }
        }

        const roomVoiceActive = activeMembers.some((m) => Boolean(m.micOn));

        const nextPayload = {
          roomId: cleanRoomId,
          title: String(currRoom.title || "Gaming Adda"),
          ownerUid: String(currRoom.ownerUid || ""),
          ownerName: String(currRoom.ownerName || "Owner"),
          admins: currRoom.admins && typeof currRoom.admins === "object" ? currRoom.admins : {},
          members: activeMembers,
          memberCount: activeMembers.length,
          maxMembers: MAX_LOUNGE_MEMBERS,
          voiceActive: roomVoiceActive,
          micOn: state.micOn,
          speakerOn: state.speakerOn
        };
        state.currentRoomMeta = nextPayload;
        notifyRoomState(nextPayload);
      },
      (err) => {
        notifyRoomState({ error: formatFirebaseError(err, "Realtime room sync error.") });
      }
    );
    state.roomUnsubs.push(roomUnsub);

    const chatUnsub = onChildAdded(ref(db, `publicVoiceRooms/${cleanRoomId}/chat`), (snap) => {
      if (state.currentRoomId !== cleanRoomId) return;
      const m = snap.val();
      if (!m || typeof m !== "object") return;
      if (state.blockedByMe.has(String(m.senderUid || ""))) return;
      notifyChatMessage({
        id: snap.key,
        roomId: cleanRoomId,
        senderUid: String(m.senderUid || ""),
        senderName: String(m.senderName || "Player"),
        senderAvatar: String(m.senderAvatar || "👑"),
        senderOnline: m.senderOnline !== false,
        text: String(m.text || ""),
        createdAt: Number(m.createdAt || 0) || Date.now()
      });
    });
    state.chatUnsubs.push(chatUnsub);

    return { ok: true, roomId: cleanRoomId };
  } catch (err) {
    state.currentRoomId = "";
    state.currentRoomMeta = null;
    return { ok: false, error: formatFirebaseError(err, "Unable to join voice room.") };
  }
}

async function toggleMic() {
  const meUid = getUid();
  const roomId = state.currentRoomId;
  if (!roomId || !meUid || !db) return false;

  if (!state.micOn) {
    await requestMicStream();
    state.micOn = true;
    state.localStream.getAudioTracks().forEach((t) => { t.enabled = true; });
    Object.values(state.peerConnections).forEach((pc) => {
      const sender = pc.getSenders().find((s) => s.track && s.track.kind === "audio");
      if (sender && state.localStream.getAudioTracks()[0]) {
        sender.replaceTrack(state.localStream.getAudioTracks()[0]).catch(() => {});
      }
    });
  } else {
    state.micOn = false;
    if (state.localStream) {
      state.localStream.getAudioTracks().forEach((t) => { t.enabled = false; });
    }
  }

  await update(ref(db, `publicVoiceRooms/${roomId}/members/${meUid}`), {
    micOn: state.micOn
  }).catch(() => {});

  return state.micOn;
}

function toggleSpeaker() {
  state.speakerOn = !state.speakerOn;
  applySpeakerStateToRemotes();
  return state.speakerOn;
}

async function sendRoomChatMessage(rawText) {
  const roomId = state.currentRoomId;
  const uid = getUid();
  const text = String(rawText || "").trim().slice(0, 240);
  if (!roomId || !uid || !text || !db) {
    return { ok: false, error: "Cannot send message." };
  }

  const me = await fetchLiveUserProfile(uid);
  const msgRef = push(ref(db, `publicVoiceRooms/${roomId}/chat`));
  await set(msgRef, {
    senderUid: me.uid,
    senderName: me.name,
    senderAvatar: me.avatar,
    senderOnline: me.online !== false,
    text,
    createdAt: Date.now()
  });
  return { ok: true };
}

async function setMemberAdmin(targetUid, makeAdmin) {
  const roomId = state.currentRoomId;
  const meUid = getUid();
  const cleanTarget = String(targetUid || "").trim();
  if (!roomId || !meUid || !cleanTarget || !db) return { ok: false };

  const roomSnap = await get(ref(db, `publicVoiceRooms/${roomId}`));
  const room = roomSnap.val() || {};
  if (String(room.ownerUid || "") !== meUid) {
    return { ok: false, error: "Only Room Owner can change Admin status." };
  }

  if (makeAdmin) {
    await set(ref(db, `publicVoiceRooms/${roomId}/admins/${cleanTarget}`), true);
  } else {
    await remove(ref(db, `publicVoiceRooms/${roomId}/admins/${cleanTarget}`));
  }
  return { ok: true };
}

async function kickMemberFromRoom(targetUid) {
  const roomId = state.currentRoomId;
  const meUid = getUid();
  const cleanTarget = String(targetUid || "").trim();
  if (!roomId || !meUid || !cleanTarget || meUid === cleanTarget || !db) {
    return { ok: false, error: "Action not allowed." };
  }

  const roomSnap = await get(ref(db, `publicVoiceRooms/${roomId}`));
  const room = roomSnap.val() || {};
  const isOwner = String(room.ownerUid || "") === meUid;
  const isAdmin = Boolean(room.admins && room.admins[meUid]);
  if (!isOwner && !isAdmin) {
    return { ok: false, error: "Only Owner or Admin can kick members." };
  }
  if (String(room.ownerUid || "") === cleanTarget) {
    return { ok: false, error: "Cannot kick Room Owner." };
  }

  await update(ref(db, `publicVoiceRooms/${roomId}/members/${cleanTarget}`), { kicked: true }).catch(() => {});
  await remove(ref(db, `publicVoiceRooms/${roomId}/members/${cleanTarget}`)).catch(() => {});
  return { ok: true };
}

async function blockAndKickUser(targetUid) {
  const meUid = getUid();
  const cleanTarget = String(targetUid || "").trim();
  if (!meUid || !cleanTarget || meUid === cleanTarget || !db) return { ok: false };

  await set(ref(db, `users/${meUid}/blockedUsers/${cleanTarget}`), {
    blocked: true,
    blockedAt: Date.now()
  });
  state.blockedByMe.add(cleanTarget);

  if (state.peerConnections[cleanTarget]) {
    try { state.peerConnections[cleanTarget].close(); } catch (_) {}
    delete state.peerConnections[cleanTarget];
  }
  if (state.remoteAudios[cleanTarget]) {
    try {
      state.remoteAudios[cleanTarget].srcObject = null;
      state.remoteAudios[cleanTarget].remove();
    } catch (_) {}
    delete state.remoteAudios[cleanTarget];
  }

  return { ok: true };
}

async function reportRoomUser(targetUid, reason = "") {
  const meUid = getUid();
  const cleanTarget = String(targetUid || "").trim();
  const roomId = state.currentRoomId || "lounge";
  if (!meUid || !cleanTarget || !db) return { ok: false };

  const repRef = push(ref(db, `moderationReports/publicVoiceRooms/${roomId}/${cleanTarget}`));
  await set(repRef, {
    reportedUid: cleanTarget,
    reporterUid: meUid,
    reason: String(reason || "Reported in Public Voice Lounge").slice(0, 200),
    createdAt: Date.now()
  });
  return { ok: true };
}

async function leavePublicVoiceRoom(notifyServer = true) {
  const roomId = state.currentRoomId;
  const meUid = getUid();

  state.roomUnsubs.forEach((fn) => {
    try { fn(); } catch (_) {}
  });
  state.roomUnsubs = [];

  state.chatUnsubs.forEach((fn) => {
    try { fn(); } catch (_) {}
  });
  state.chatUnsubs = [];

  closeAllPeerConnections();
  stopLocalMic();
  state.currentRoomId = "";
  state.currentRoomMeta = null;

  if (notifyServer && db && roomId && meUid) {
    await remove(ref(db, `publicVoiceRooms/${roomId}/members/${meUid}`)).catch(() => {});
    const snap = await get(ref(db, `publicVoiceRooms/${roomId}/members`)).catch(() => null);
    if (!snap || !snap.exists()) {
      await remove(ref(db, `publicVoiceRooms/${roomId}`)).catch(() => {});
    }
  }
  return { ok: true };
}

const LudoPublicVoiceLounge = {
  getUid,
  maxMembers: MAX_LOUNGE_MEMBERS,
  getEmojis: () => [...LOUNGE_EMOJIS],
  subscribePublicRoomsList,
  subscribeRoomMembers,
  getCurrentRoomSnapshot: () => state.currentRoomMeta,
  createPublicVoiceRoom,
  joinPublicVoiceRoom,
  leavePublicVoiceRoom,
  toggleMic,
  toggleSpeaker,
  isMicOn: () => state.micOn,
  isSpeakerOn: () => state.speakerOn,
  getActiveRoomId: () => state.currentRoomId,
  sendRoomChatMessage,
  setMemberAdmin,
  kickMemberFromRoom,
  blockAndKickUser,
  reportRoomUser,
  onRoomChange: (cb) => {
    if (typeof cb === "function") state.roomListeners.add(cb);
    return () => state.roomListeners.delete(cb);
  },
  onChatMessage: (cb) => {
    if (typeof cb === "function") state.chatListeners.add(cb);
    return () => state.chatListeners.delete(cb);
  }
};

window.LudoPublicVoiceLounge = LudoPublicVoiceLounge;
export default LudoPublicVoiceLounge;
