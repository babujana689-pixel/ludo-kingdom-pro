// js/voice-chat.js - Room-Scoped WebRTC + Firebase RTDB Voice Chat for Online & Private Rooms
import { auth } from "./firebase-config.js";
import { getApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getDatabase,
  ref,
  set,
  push,
  onValue,
  onChildAdded,
  onChildChanged,
  onChildRemoved,
  remove
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js";

let db = null;
try {
  db = getDatabase(getApp());
} catch (_) {
  try {
    db = getDatabase();
  } catch (_) {}
}

const RTC_CONFIG = {
  iceServers: [
    { urls: "stun:stun.l.google.com:19302" },
    { urls: "stun:stun1.l.google.com:19302" }
  ],
  iceCandidatePoolSize: 4
};

const state = {
  roomId: "",
  mode: "",
  localUid: "",
  micOn: false,
  speakerMuted: false,
  speakerVolume: 0.85,
  localStream: null,
  peers: new Map(), // peerUid -> { pc, audioEl, analyser, dataArray, pendingCandidates, isSpeaking }
  roomCleanups: [],
  speakingTimer: null,
  speakingByUid: {},
  micStateByUid: {},
  micListeners: new Set(),
  speakingListeners: new Set()
};

function resolveCurrentUid() {
  if (auth?.currentUser?.uid) return String(auth.currentUser.uid);
  if (window.currentRoyalUser?.uid) return String(window.currentRoyalUser.uid);
  if (window.currentRoyalProfile?.uid) return String(window.currentRoyalProfile.uid);
  return "";
}

function isAllowedVoiceSession(roomId, modeHint = "") {
  const cleanRoom = String(roomId || "").trim();
  if (!cleanRoom || cleanRoom === "offline" || cleanRoom === "ai") return false;

  const cleanMode = String(modeHint || window.activeOnlineRoom?.mode || "").toLowerCase();
  if (cleanMode.includes("offline") || cleanMode.includes("solo") || cleanMode.includes("ai")) {
    return false;
  }

  const engineTurn =
    window.LudoEngine && typeof window.LudoEngine.getTurnState === "function"
      ? window.LudoEngine.getTurnState()
      : null;

  if (engineTurn && engineTurn.online === false && !window.activeOnlineRoom?.roomId) {
    return false;
  }

  return true;
}

function notifyMicState() {
  const payload = {
    roomId: state.roomId,
    micOn: Boolean(state.micOn),
    uid: state.localUid,
    micStateByUid: { ...state.micStateByUid }
  };
  window.dispatchEvent(new CustomEvent("ludo-voice-mic-changed", { detail: payload }));
  state.micListeners.forEach((fn) => {
    try { fn(payload); } catch (_) {}
  });
}

function notifySpeakingState() {
  const payload = {
    roomId: state.roomId,
    speakingByUid: { ...state.speakingByUid }
  };
  window.dispatchEvent(new CustomEvent("ludo-voice-speaking-changed", { detail: payload }));
  state.speakingListeners.forEach((fn) => {
    try { fn(payload); } catch (_) {}
  });
}

function getOrCreateRemoteAudioElement(peerUid) {
  let audioEl = document.getElementById(`ludo-voice-audio-${peerUid}`);
  if (!audioEl) {
    audioEl = document.createElement("audio");
    audioEl.id = `ludo-voice-audio-${peerUid}`;
    audioEl.autoplay = true;
    audioEl.playsInline = true;
    audioEl.dataset.voiceTrack = "true";
    audioEl.style.display = "none";
    document.body.appendChild(audioEl);
  }
  audioEl.muted = Boolean(state.speakerMuted);
  audioEl.volume = Math.min(1, Math.max(0, Number(state.speakerVolume ?? 0.85)));
  return audioEl;
}

function setupRemoteAnalyser(peerUid, stream) {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx || !stream || stream.getAudioTracks().length === 0) return null;
    const ctx = new AudioCtx();
    const source = ctx.createMediaStreamSource(stream);
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 256;
    analyser.smoothingTimeConstant = 0.65;
    source.connect(analyser);
    return {
      ctx,
      analyser,
      dataArray: new Uint8Array(analyser.frequencyBinCount)
    };
  } catch (_) {
    return null;
  }
}

function startSpeakingMonitor() {
  if (state.speakingTimer) {
    clearInterval(state.speakingTimer);
    state.speakingTimer = null;
  }

  state.speakingTimer = setInterval(() => {
    if (!state.roomId) return;
    let changed = false;
    const nextMap = {};

    // Local speaking check when Mic ON
    if (state.localUid) {
      nextMap[state.localUid] = Boolean(state.micOn);
      if (Boolean(state.speakingByUid[state.localUid]) !== Boolean(nextMap[state.localUid])) {
        changed = true;
      }
    }

    // Remote speaking check via WebRTC audio level
    state.peers.forEach((entry, peerUid) => {
      let talking = false;
      const remoteMicOn = state.micStateByUid[peerUid] !== false;
      if (remoteMicOn && entry.analyser && entry.dataArray) {
        entry.analyser.getByteFrequencyData(entry.dataArray);
        let sum = 0;
        for (let i = 0; i < entry.dataArray.length; i++) {
          sum += entry.dataArray[i];
        }
        const avg = sum / entry.dataArray.length;
        talking = avg > 14;
      }
      nextMap[peerUid] = talking;
      if (Boolean(state.speakingByUid[peerUid]) !== Boolean(talking)) {
        changed = true;
      }
    });

    state.speakingByUid = nextMap;
    if (changed) {
      notifySpeakingState();
    }
  }, 140);
}

function shouldInitiateOffer(localUid, remoteUid) {
  return String(localUid) < String(remoteUid);
}

function signalingPath(roomId, targetUid, fromUid) {
  return `voiceRooms/${roomId}/signals/${targetUid}/${fromUid}`;
}

function peerMicPath(roomId, uid) {
  return `voiceRooms/${roomId}/mics/${uid}`;
}

async function flushQueuedCandidates(peerUid, pc) {
  const entry = state.peers.get(peerUid);
  if (!entry || !Array.isArray(entry.pendingCandidates) || entry.pendingCandidates.length === 0) return;
  if (!pc.remoteDescription) return;

  const queue = [...entry.pendingCandidates];
  entry.pendingCandidates = [];
  for (const cand of queue) {
    try {
      await pc.addIceCandidate(new RTCIceCandidate(cand));
    } catch (_) {}
  }
}

async function createPeerConnection(peerUid, initiator) {
  if (!state.roomId || !state.localUid || !peerUid || peerUid === state.localUid || !db) return null;
  if (state.peers.has(peerUid)) {
    return state.peers.get(peerUid).pc;
  }

  const pc = new RTCPeerConnection(RTC_CONFIG);
  const audioEl = getOrCreateRemoteAudioElement(peerUid);

  const entry = {
    pc,
    audioEl,
    analyserObj: null,
    analyser: null,
    dataArray: null,
    pendingCandidates: [],
    makingOffer: false
  };
  state.peers.set(peerUid, entry);

  if (state.localStream) {
    state.localStream.getTracks().forEach((track) => {
      try {
        pc.addTrack(track, state.localStream);
      } catch (_) {}
    });
  }

  pc.ontrack = (event) => {
    const [remoteStream] = event.streams || [];
    if (!remoteStream) return;
    audioEl.srcObject = remoteStream;
    audioEl.muted = Boolean(state.speakerMuted);
    audioEl.volume = Math.min(1, Math.max(0, Number(state.speakerVolume ?? 0.85)));
    audioEl.play().catch(() => {});

    const analyserObj = setupRemoteAnalyser(peerUid, remoteStream);
    if (analyserObj) {
      entry.analyserObj = analyserObj;
      entry.analyser = analyserObj.analyser;
      entry.dataArray = analyserObj.dataArray;
    }
  };

  pc.onicecandidate = (event) => {
    if (!event.candidate || !state.roomId || !state.localUid) return;
    const candRef = push(ref(db, `${signalingPath(state.roomId, peerUid, state.localUid)}/candidates`));
    set(candRef, event.candidate.toJSON()).catch(() => {});
  };

  pc.onconnectionstatechange = () => {
    if (pc.connectionState === "failed" || pc.connectionState === "closed") {
      closePeerConnection(peerUid);
    }
  };

  if (initiator) {
    try {
      entry.makingOffer = true;
      const offer = await pc.createOffer({ offerToReceiveAudio: true });
      await pc.setLocalDescription(offer);
      await set(ref(db, `${signalingPath(state.roomId, peerUid, state.localUid)}/offer`), {
        type: offer.type,
        sdp: offer.sdp,
        from: state.localUid,
        ts: Date.now()
      });
    } catch (_) {} finally {
      entry.makingOffer = false;
    }
  }

  return pc;
}

function closePeerConnection(peerUid) {
  const entry = state.peers.get(peerUid);
  if (!entry) return;
  try {
    if (entry.pc) {
      entry.pc.ontrack = null;
      entry.pc.onicecandidate = null;
      entry.pc.onconnectionstatechange = null;
      entry.pc.close();
    }
  } catch (_) {}
  try {
    if (entry.analyserObj?.ctx) {
      entry.analyserObj.ctx.close().catch(() => {});
    }
  } catch (_) {}
  if (entry.audioEl) {
    try {
      entry.audioEl.srcObject = null;
      entry.audioEl.remove();
    } catch (_) {}
  }
  state.peers.delete(peerUid);
  delete state.speakingByUid[peerUid];
  notifySpeakingState();
}

async function handleIncomingSignal(fromUid, signalData) {
  if (!state.roomId || !state.localUid || !fromUid || fromUid === state.localUid || !signalData) return;

  let pc = state.peers.get(fromUid)?.pc;
  if (!pc && signalData.offer) {
    pc = await createPeerConnection(fromUid, false);
  }
  const entry = state.peers.get(fromUid);
  if (!pc || !entry) return;

  if (signalData.offer) {
    const offerDesc = new RTCSessionDescription(signalData.offer);
    if (pc.signalingState !== "stable") {
      try {
        await pc.setLocalDescription({ type: "rollback" });
      } catch (_) {}
    }
    await pc.setRemoteDescription(offerDesc);
    await flushQueuedCandidates(fromUid, pc);

    const answer = await pc.createAnswer();
    await pc.setLocalDescription(answer);
    await set(ref(db, `${signalingPath(state.roomId, fromUid, state.localUid)}/answer`), {
      type: answer.type,
      sdp: answer.sdp,
      from: state.localUid,
      ts: Date.now()
    });
  }

  if (signalData.answer && pc.signalingState === "have-local-offer") {
    await pc.setRemoteDescription(new RTCSessionDescription(signalData.answer));
    await flushQueuedCandidates(fromUid, pc);
  }

  if (signalData.candidates && typeof signalData.candidates === "object") {
    for (const cand of Object.values(signalData.candidates)) {
      if (!cand) continue;
      if (pc.remoteDescription) {
        try {
          await pc.addIceCandidate(new RTCIceCandidate(cand));
        } catch (_) {}
      } else {
        entry.pendingCandidates.push(cand);
      }
    }
  }
}

async function syncRoomPeers(playersMap) {
  if (!state.roomId || !state.localUid) return;
  const activeUids = new Set();

  if (playersMap && typeof playersMap === "object") {
    Object.values(playersMap).forEach((p) => {
      if (p && p.uid && String(p.uid) !== state.localUid) {
        activeUids.add(String(p.uid));
      }
    });
  }

  // Disconnect peers who left the room
  Array.from(state.peers.keys()).forEach((existingPeerUid) => {
    if (!activeUids.has(existingPeerUid)) {
      closePeerConnection(existingPeerUid);
    }
  });

  // Connect or update newly joined peers
  for (const peerUid of activeUids) {
    if (!state.peers.has(peerUid)) {
      const initiator = shouldInitiateOffer(state.localUid, peerUid);
      await createPeerConnection(peerUid, initiator);
    } else if (state.localStream) {
      const entry = state.peers.get(peerUid);
      const senders = entry?.pc?.getSenders?.() || [];
      const hasAudioSender = senders.some((s) => s.track && s.track.kind === "audio");
      if (!hasAudioSender) {
        state.localStream.getAudioTracks().forEach((track) => {
          try {
            entry.pc.addTrack(track, state.localStream);
          } catch (_) {}
        });
      }
    }
  }
}

async function ensureLocalMicrophoneStream() {
  if (state.localStream && state.localStream.getAudioTracks().length > 0) {
    return state.localStream;
  }
  if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== "function") {
    throw new Error("Microphone not supported on this device");
  }
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: {
      echoCancellation: true,
      noiseSuppression: true,
      autoGainControl: true
    },
    video: false
  });
  stream.getAudioTracks().forEach((t) => {
    t.enabled = false;
  });
  state.localStream = stream;
  return stream;
}

async function publishLocalMicState(isOn) {
  if (!db || !state.roomId || !state.localUid) return;
  await set(ref(db, peerMicPath(state.roomId, state.localUid)), {
    micOn: Boolean(isOn),
    updatedAt: Date.now()
  }).catch(() => {});
}

async function joinRoom(roomId, options = {}) {
  const cleanRoom = String(roomId || "").trim();
  const modeHint = options.mode || window.activeOnlineRoom?.mode || "";

  if (!isAllowedVoiceSession(cleanRoom, modeHint)) {
    await leaveRoom();
    return false;
  }

  const uid = resolveCurrentUid();
  if (!uid) {
    throw new Error("Sign in required for Voice Chat");
  }

  if (state.roomId === cleanRoom && state.localUid === uid) {
    return true;
  }

  await leaveRoom();

  state.roomId = cleanRoom;
  state.mode = modeHint;
  state.localUid = uid;
  state.micOn = false;
  state.micStateByUid = { [uid]: false };
  state.speakingByUid = {};

  if (!db) {
    notifyMicState();
    return true;
  }

  await publishLocalMicState(false);

  // Watch room players list for join/leave updates
  const playersRef = ref(db, `rooms/${cleanRoom}/players`);
  const unsubPlayers = onValue(playersRef, (snap) => {
    if (state.roomId !== cleanRoom) return;
    syncRoomPeers(snap.val() || {});
  });
  state.roomCleanups.push(unsubPlayers);

  // Watch remote mic ON/OFF states in this room only
  const micsRef = ref(db, `voiceRooms/${cleanRoom}/mics`);
  const unsubMics = onValue(micsRef, (snap) => {
    if (state.roomId !== cleanRoom) return;
    const raw = snap.val() || {};
    const nextMics = {};
    Object.entries(raw).forEach(([peerId, val]) => {
      nextMics[String(peerId)] = Boolean(val?.micOn);
    });
    nextMics[state.localUid] = Boolean(state.micOn);
    state.micStateByUid = nextMics;
    notifyMicState();
  });
  state.roomCleanups.push(unsubMics);

  // Watch incoming WebRTC signals addressed to localUid in this room only
  const mySignalsRef = ref(db, `voiceRooms/${cleanRoom}/signals/${uid}`);
  const onSignalAdded = onChildAdded(mySignalsRef, (snap) => {
    if (state.roomId !== cleanRoom) return;
    handleIncomingSignal(snap.key, snap.val());
  });
  const onSignalChanged = onChildChanged(mySignalsRef, (snap) => {
    if (state.roomId !== cleanRoom) return;
    handleIncomingSignal(snap.key, snap.val());
  });
  const onSignalRemoved = onChildRemoved(mySignalsRef, (snap) => {
    if (state.roomId !== cleanRoom) return;
    if (snap.key) closePeerConnection(snap.key);
  });
  state.roomCleanups.push(() => onSignalAdded());
  state.roomCleanups.push(() => onSignalChanged());
  state.roomCleanups.push(() => onSignalRemoved());

  startSpeakingMonitor();
  notifyMicState();
  return true;
}

async function setMicEnabled(enabled, roomIdHint = "") {
  const targetRoom = String(roomIdHint || state.roomId || window.activeOnlineRoom?.roomId || "").trim();
  if (!isAllowedVoiceSession(targetRoom)) {
    throw new Error("Voice Chat is only available in Online & Private Rooms");
  }

  if (!state.roomId || state.roomId !== targetRoom) {
    await joinRoom(targetRoom);
  }

  const wantOn = Boolean(enabled);
  if (wantOn) {
    const stream = await ensureLocalMicrophoneStream();
    stream.getAudioTracks().forEach((track) => {
      track.enabled = true;
    });
    state.micOn = true;

    // Attach audio track to all existing peer connections
    for (const [peerUid, entry] of state.peers.entries()) {
      const senders = entry?.pc?.getSenders?.() || [];
      const audioSender = senders.find((s) => s.track && s.track.kind === "audio");
      const audioTrack = stream.getAudioTracks()[0];
      if (audioSender && audioTrack) {
        audioSender.replaceTrack(audioTrack).catch(() => {});
      } else if (audioTrack && entry?.pc) {
        try {
          entry.pc.addTrack(audioTrack, stream);
          if (shouldInitiateOffer(state.localUid, peerUid)) {
            const offer = await entry.pc.createOffer({ offerToReceiveAudio: true });
            await entry.pc.setLocalDescription(offer);
            if (db) {
              await set(ref(db, `${signalingPath(state.roomId, peerUid, state.localUid)}/offer`), {
                type: offer.type,
                sdp: offer.sdp,
                from: state.localUid,
                ts: Date.now()
              });
            }
          }
        } catch (_) {}
      }
    }
  } else {
    state.micOn = false;
    if (state.localStream) {
      state.localStream.getAudioTracks().forEach((track) => {
        track.enabled = false;
      });
    }
  }

  if (state.localUid) {
    state.micStateByUid[state.localUid] = state.micOn;
    state.speakingByUid[state.localUid] = state.micOn;
  }

  await publishLocalMicState(state.micOn);
  notifyMicState();
  notifySpeakingState();
  return state.micOn;
}

async function toggleMic(roomIdHint = "") {
  return setMicEnabled(!state.micOn, roomIdHint);
}

function setSpeakerMuted(muted) {
  state.speakerMuted = Boolean(muted);
  state.peers.forEach((entry) => {
    if (entry.audioEl) {
      entry.audioEl.muted = state.speakerMuted;
    }
  });
}

function setVolume(vol) {
  const clamped = Math.min(1, Math.max(0, Number(vol) || 0));
  state.speakerVolume = clamped;
  state.peers.forEach((entry) => {
    if (entry.audioEl) {
      entry.audioEl.volume = clamped;
    }
  });
}

async function leaveRoom() {
  if (state.speakingTimer) {
    clearInterval(state.speakingTimer);
    state.speakingTimer = null;
  }

  state.roomCleanups.forEach((fn) => {
    try { fn(); } catch (_) {}
  });
  state.roomCleanups = [];

  Array.from(state.peers.keys()).forEach((peerUid) => {
    closePeerConnection(peerUid);
  });

  if (db && state.roomId && state.localUid) {
    await remove(ref(db, peerMicPath(state.roomId, state.localUid))).catch(() => {});
    await remove(ref(db, signalingPath(state.roomId, state.localUid, state.localUid))).catch(() => {});
  }

  if (state.localStream) {
    try {
      state.localStream.getTracks().forEach((track) => {
        track.enabled = false;
        track.stop();
      });
    } catch (_) {}
    state.localStream = null;
  }

  state.roomId = "";
  state.mode = "";
  state.micOn = false;
  state.micStateByUid = {};
  state.speakingByUid = {};
  notifyMicState();
  notifySpeakingState();
}

const LudoVoiceChat = {
  joinRoom,
  leaveRoom,
  toggleMic,
  setMuted: async (muted, roomIdHint = "") => {
    if (muted) {
      return !(await setMicEnabled(false, roomIdHint));
    }
    return !(await setMicEnabled(true, roomIdHint));
  },
  muteMic: () => setMicEnabled(false),
  unmuteMic: (roomIdHint = "") => setMicEnabled(true, roomIdHint),
  setSpeakerMuted,
  setVolume,
  setRemoteVolume: setVolume,
  isMicOn: () => Boolean(state.micOn),
  getRoomId: () => state.roomId,
  getSpeakingByUid: () => ({ ...state.speakingByUid }),
  onMicStateChange: (cb) => {
    if (typeof cb === "function") state.micListeners.add(cb);
    return () => state.micListeners.delete(cb);
  },
  onSpeakingChange: (cb) => {
    if (typeof cb === "function") state.speakingListeners.add(cb);
    return () => state.speakingListeners.delete(cb);
  }
};

window.LudoVoiceChat = LudoVoiceChat;
export default LudoVoiceChat;
