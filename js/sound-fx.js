// js/sound.js - LUDO ADDA PRO Gentle, Sweet & Family-Friendly Background Music + SFX Engine
(function () {
  if (window.LudoSound && window.LudoSound.__isMasterEngine) return;

  const STORAGE_KEY_PREFIX = "ludo_adda_pro_sound_v1_";
  const LEGACY_KEY_PREFIX = "ludo_adda_audio_settings_";

  const DEFAULTS = Object.freeze({
    musicEnabled: true,
    sfxEnabled: true,
    musicVolume: 0.34,
    sfxVolume: 0.85,
    masterVolume: 1.0,
    voiceVolume: 0.85,
    micMuted: true
  });

  // Gentle levels suitable for kids & elders without ear fatigue
  const CHANNEL_GAIN_SCALE = Object.freeze({
    login: 0.50,
    lobby: 0.82,
    room: 0.74,
    offline: 0.78,
    match: 0.32
  });

  // Sweet, playful pentatonic / major notes (no harsh dissonance)
  const CHANNELS = Object.freeze({
    login: {
      stepMs: 620,
      notes: [523.25, 659.25, 783.99, 659.25, 440.00, 523.25, 659.25, 587.33]
    },
    lobby: {
      stepMs: 470,
      notes: [523.25, 659.25, 783.99, 1046.50, 783.99, 659.25, 587.33, 659.25, 440.00, 523.25, 659.25, 587.33]
    },
    room: {
      stepMs: 500,
      notes: [587.33, 783.99, 880.00, 783.99, 659.25, 587.33, 523.25, 659.25]
    },
    offline: {
      stepMs: 480,
      notes: [523.25, 587.33, 659.25, 783.99, 880.00, 783.99, 659.25, 523.25]
    },
    match: {
      stepMs: 600,
      notes: [440.00, 523.25, 659.25, 523.25, 392.00, 440.00, 523.25, 440.00]
    }
  });

  let audioCtx = null;
  let musicBusGain = null;
  let sfxBusGain = null;
  let musicLoopTimer = null;
  let noteIndex = 0;
  let activeChannel = null;
  let isUnlocked = false;
  let pendingChannel = "lobby";
  let settings = loadSettings();

  function getUidSuffix() {
    const uid =
      window.auth?.currentUser?.uid ||
      window.currentRoyalUser?.uid ||
      window.currentRoyalProfile?.uid ||
      "guest";
    return String(uid).trim() || "guest";
  }

  function clamp01(val, fallback) {
    const n = Number(val);
    if (!Number.isFinite(n)) return fallback;
    return Math.min(1, Math.max(0, n));
  }

  function loadSettings() {
    const suffix = getUidSuffix();
    const primaryKey = `${STORAGE_KEY_PREFIX}${suffix}`;
    const legacyKey = `${LEGACY_KEY_PREFIX}${suffix}`;
    let parsed = null;

    try {
      const rawPrimary = localStorage.getItem(primaryKey);
      if (rawPrimary) parsed = JSON.parse(rawPrimary);
      else {
        const rawLegacy = localStorage.getItem(legacyKey);
        if (rawLegacy) parsed = JSON.parse(rawLegacy);
      }
    } catch (_) {}

    if (!parsed || typeof parsed !== "object") return { ...DEFAULTS };

    return {
      musicEnabled: typeof parsed.musicEnabled === "boolean" ? parsed.musicEnabled : DEFAULTS.musicEnabled,
      sfxEnabled: typeof parsed.sfxEnabled === "boolean" ? parsed.sfxEnabled : DEFAULTS.sfxEnabled,
      musicVolume: clamp01(parsed.musicVolume, DEFAULTS.musicVolume),
      sfxVolume: clamp01(parsed.sfxVolume, DEFAULTS.sfxVolume),
      masterVolume: clamp01(parsed.masterVolume, DEFAULTS.masterVolume),
      voiceVolume: clamp01(parsed.voiceVolume, DEFAULTS.voiceVolume),
      micMuted: typeof parsed.micMuted === "boolean" ? parsed.micMuted : DEFAULTS.micMuted
    };
  }

  function persistSettings() {
    const suffix = getUidSuffix();
    try {
      localStorage.setItem(`${STORAGE_KEY_PREFIX}${suffix}`, JSON.stringify(settings));
      localStorage.setItem(`${LEGACY_KEY_PREFIX}${suffix}`, JSON.stringify(settings));
    } catch (_) {}
    window.__royalAudioSettings = { ...settings };
    window.dispatchEvent(new CustomEvent("ludo-sound-settings-changed", { detail: { ...settings } }));
  }

  function ensureAudioContext() {
    if (audioCtx && musicBusGain && sfxBusGain) return audioCtx;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;

    try {
      audioCtx = new Ctx();
      musicBusGain = audioCtx.createGain();
      sfxBusGain = audioCtx.createGain();

      musicBusGain.gain.value = 0.0001;
      sfxBusGain.gain.value = getEffectiveSfxGain();

      musicBusGain.connect(audioCtx.destination);
      sfxBusGain.connect(audioCtx.destination);
      return audioCtx;
    } catch (_) {
      return null;
    }
  }

  function getEffectiveMusicGain(channel = activeChannel) {
    if (!settings.musicEnabled || settings.masterVolume <= 0 || document.hidden) return 0.0001;
    const scale = CHANNEL_GAIN_SCALE[channel] ?? 0.78;
    const raw = settings.masterVolume * settings.musicVolume * scale;
    return Math.max(0.0001, Math.min(0.62, raw));
  }

  function getEffectiveSfxGain() {
    if (!settings.sfxEnabled || settings.masterVolume <= 0 || document.hidden) return 0.0001;
    const raw = settings.masterVolume * settings.sfxVolume;
    return Math.max(0.0001, Math.min(1.0, raw));
  }

  function updateBusGainsSmooth(fadeSec = 0.35) {
    const ctx = ensureAudioContext();
    if (!ctx || !musicBusGain || !sfxBusGain) return;
    const now = ctx.currentTime;
    const targetMusic = getEffectiveMusicGain(activeChannel);
    const targetSfx = getEffectiveSfxGain();

    musicBusGain.gain.cancelScheduledValues(now);
    musicBusGain.gain.setValueAtTime(Math.max(0.0001, musicBusGain.gain.value), now);
    musicBusGain.gain.exponentialRampToValueAtTime(targetMusic, now + fadeSec);

    sfxBusGain.gain.setValueAtTime(targetSfx, now);
  }

  function clearMusicTimer() {
    if (musicLoopTimer !== null) {
      clearInterval(musicLoopTimer);
      musicLoopTimer = null;
    }
  }

  function playSweetNoteStep(channel) {
    if (!settings.musicEnabled || settings.masterVolume <= 0 || document.hidden) return;
    const ctx = ensureAudioContext();
    if (!ctx || ctx.state !== "running" || !musicBusGain) return;

    const spec = CHANNELS[channel] || CHANNELS.lobby;
    const freq = spec.notes[noteIndex % spec.notes.length];
    noteIndex = (noteIndex + 1) % spec.notes.length;

    const now = ctx.currentTime;
    const dur = (spec.stepMs / 1000) * 1.45;

    // Soft marimba/bell-like sine + gentle lowpass filter
    const osc = ctx.createOscillator();
    const overtone = ctx.createOscillator();
    const gain = ctx.createGain();
    const filter = ctx.createBiquadFilter();

    osc.type = "sine";
    osc.frequency.setValueAtTime(freq, now);

    overtone.type = "triangle";
    overtone.frequency.setValueAtTime(freq * 2, now);

    const overtoneGain = ctx.createGain();
    overtoneGain.gain.setValueAtTime(0.018, now);
    overtoneGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);

    filter.type = "lowpass";
    filter.frequency.setValueAtTime(channel === "match" ? 650 : 1200, now);

    const peak = channel === "match" ? 0.045 : 0.095;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(peak, now + 0.035);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    osc.connect(filter);
    overtone.connect(overtoneGain);
    overtoneGain.connect(filter);

    filter.connect(gain);
    gain.connect(musicBusGain);

    osc.start(now);
    overtone.start(now);
    osc.stop(now + dur + 0.04);
    overtone.stop(now + 0.25);
  }

  function startMusicChannel(channel) {
    const normalized = CHANNELS[channel] ? channel : "lobby";
    pendingChannel = normalized;

    if (activeChannel === normalized && musicLoopTimer !== null) {
      updateBusGainsSmooth(0.35);
      return;
    }

    clearMusicTimer();
    activeChannel = normalized;
    noteIndex = 0;

    if (!settings.musicEnabled || settings.masterVolume <= 0 || document.hidden) {
      stopMusicImmediate();
      activeChannel = normalized;
      return;
    }

    const ctx = ensureAudioContext();
    if (!ctx || ctx.state !== "running") {
      return;
    }

    const spec = CHANNELS[normalized] || CHANNELS.lobby;
    updateBusGainsSmooth(0.45);
    playSweetNoteStep(normalized);

    musicLoopTimer = setInterval(() => {
      playSweetNoteStep(normalized);
    }, spec.stepMs);
  }

  function stopMusicImmediate() {
    clearMusicTimer();
    if (audioCtx && musicBusGain) {
      try {
        const now = audioCtx.currentTime;
        musicBusGain.gain.cancelScheduledValues(now);
        musicBusGain.gain.setValueAtTime(Math.max(0.0001, musicBusGain.gain.value), now);
        musicBusGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.25);
      } catch (_) {}
    }
    document.querySelectorAll("audio").forEach((el) => {
      if (el.dataset && el.dataset.voiceTrack === "true") return;
      try {
        el.pause();
        if (el.loop) el.currentTime = 0;
      } catch (_) {}
    });
    activeChannel = null;
  }

  function unlockAudio() {
    const ctx = ensureAudioContext();
    if (!ctx) return;

    const resumeAndStart = () => {
      isUnlocked = true;
      if (sfxBusGain) sfxBusGain.gain.value = getEffectiveSfxGain();
      if (settings.musicEnabled && settings.masterVolume > 0 && !document.hidden) {
        const targetCh = pendingChannel || activeChannel || "lobby";
        activeChannel = null;
        startMusicChannel(targetCh);
      }
    };

    if (ctx.state === "suspended" || ctx.state === "interrupted") {
      ctx.resume().then(resumeAndStart).catch(() => {});
    } else {
      resumeAndStart();
    }
  }

  function playTone(freqStart, freqEnd, durationSec, type = "sine", peakGain = 0.25, delaySec = 0) {
    if (!settings.sfxEnabled || settings.masterVolume <= 0 || document.hidden) return;
    const ctx = ensureAudioContext();
    if (!ctx || !sfxBusGain) return;
    if (ctx.state === "suspended") {
      ctx.resume().catch(() => {});
    }

    const startAt = ctx.currentTime + delaySec;
    const stopAt = startAt + Math.max(0.03, durationSec);

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, freqStart), startAt);
    if (freqEnd && freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), stopAt);
    }

    gain.gain.setValueAtTime(0.0001, startAt);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.001, peakGain), startAt + Math.min(0.02, durationSec * 0.2));
    gain.gain.exponentialRampToValueAtTime(0.0001, stopAt);

    osc.connect(gain);
    gain.connect(sfxBusGain);

    osc.start(startAt);
    osc.stop(stopAt + 0.02);
  }

  function playNoiseBurst(durationSec, peakGain = 0.16, filterFreq = 1400, delaySec = 0) {
    if (!settings.sfxEnabled || settings.masterVolume <= 0 || document.hidden) return;
    const ctx = ensureAudioContext();
    if (!ctx || !sfxBusGain) return;
    if (ctx.state === "suspended") {
      ctx.resume().catch(() => {});
    }

    const sampleCount = Math.max(1, Math.floor(ctx.sampleRate * durationSec));
    const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(filterFreq, ctx.currentTime + delaySec);

    const gain = ctx.createGain();
    const startAt = ctx.currentTime + delaySec;
    gain.gain.setValueAtTime(Math.max(0.001, peakGain), startAt);
    gain.gain.exponentialRampToValueAtTime(0.0001, startAt + durationSec);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(sfxBusGain);

    src.start(startAt);
    src.stop(startAt + durationSec + 0.02);
  }

  const SFX = {
    diceRoll() {
      playNoiseBurst(0.18, 0.14, 1600, 0);
      playTone(210, 420, 0.08, "triangle", 0.16, 0.0);
      playTone(260, 510, 0.08, "triangle", 0.16, 0.07);
      playTone(310, 580, 0.09, "triangle", 0.18, 0.14);
    },
    diceResult() {
      playTone(523.25, 659.25, 0.11, "triangle", 0.22, 0);
      playTone(659.25, 783.99, 0.14, "sine", 0.24, 0.08);
    },
    tokenMove() {
      playTone(340, 520, 0.09, "sine", 0.2, 0);
    },
    tokenCut() {
      playNoiseBurst(0.14, 0.24, 900, 0);
      playTone(460, 120, 0.22, "sawtooth", 0.22, 0.02);
    },
    tokenHome() {
      playTone(523.25, 523.25, 0.11, "triangle", 0.22, 0);
      playTone(659.25, 659.25, 0.11, "triangle", 0.22, 0.09);
      playTone(783.99, 1046.5, 0.22, "sine", 0.26, 0.18);
    },
    winCelebration() {
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((n, i) => {
        playTone(n, n * 1.02, 0.22, "triangle", 0.26, i * 0.12);
      });
    },
    click() {
      playTone(680, 540, 0.045, "sine", 0.16, 0);
    },
    popupOpen() {
      playTone(420, 620, 0.08, "sine", 0.15, 0);
    },
    popupClose() {
      playTone(540, 340, 0.08, "sine", 0.14, 0);
    },
    loginSuccess() {
      playTone(440, 554.37, 0.12, "triangle", 0.2, 0);
      playTone(554.37, 659.25, 0.16, "sine", 0.22, 0.1);
    },
    rewardClaim() {
      playTone(587.33, 880, 0.14, "triangle", 0.24, 0);
      playTone(880, 1174.66, 0.22, "sine", 0.25, 0.11);
    },
    roomJoin() {
      playTone(392.0, 523.25, 0.1, "triangle", 0.18, 0);
      playTone(523.25, 659.25, 0.14, "sine", 0.2, 0.08);
    }
  };

  ["pointerdown", "touchstart", "click", "keydown"].forEach((evName) => {
    document.addEventListener(evName, unlockAudio, { passive: true });
  });

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      stopMusicImmediate();
    } else if (settings.musicEnabled && settings.masterVolume > 0 && isUnlocked) {
      const targetCh = pendingChannel || "lobby";
      activeChannel = null;
      startMusicChannel(targetCh);
    }
  });

  window.addEventListener("pagehide", stopMusicImmediate);

  window.addEventListener("ludo-profile-updated", () => {
    settings = loadSettings();
    updateBusGainsSmooth(0.25);
  });

  window.LudoSound = {
    __isMasterEngine: true,
    unlockAudio,
    getSettings() {
      return { ...settings };
    },
    setMusicEnabled(enabled) {
      settings.musicEnabled = Boolean(enabled);
      persistSettings();
      if (!settings.musicEnabled) {
        stopMusicImmediate();
      } else if (isUnlocked && !document.hidden) {
        activeChannel = null;
        startMusicChannel(pendingChannel || "lobby");
      }
    },
    setSfxEnabled(enabled) {
      settings.sfxEnabled = Boolean(enabled);
      persistSettings();
      updateBusGainsSmooth(0.1);
    },
    setMusicVolume(vol) {
      settings.musicVolume = clamp01(vol, settings.musicVolume);
      persistSettings();
      updateBusGainsSmooth(0.2);
    },
    setSfxVolume(vol) {
      settings.sfxVolume = clamp01(vol, settings.sfxVolume);
      persistSettings();
      updateBusGainsSmooth(0.1);
    },
    updateSettings(patch = {}) {
      settings = {
        ...settings,
        ...(typeof patch.musicEnabled === "boolean" ? { musicEnabled: patch.musicEnabled } : {}),
        ...(typeof patch.sfxEnabled === "boolean" ? { sfxEnabled: patch.sfxEnabled } : {}),
        ...(patch.musicVolume !== undefined ? { musicVolume: clamp01(patch.musicVolume, settings.musicVolume) } : {}),
        ...(patch.sfxVolume !== undefined ? { sfxVolume: clamp01(patch.sfxVolume, settings.sfxVolume) } : {}),
        ...(patch.masterVolume !== undefined ? { masterVolume: clamp01(patch.masterVolume, settings.masterVolume) } : {}),
        ...(patch.voiceVolume !== undefined ? { voiceVolume: clamp01(patch.voiceVolume, settings.voiceVolume) } : {}),
        ...(typeof patch.micMuted === "boolean" ? { micMuted: patch.micMuted } : {})
      };
      persistSettings();
      if (!settings.musicEnabled || settings.masterVolume <= 0) {
        stopMusicImmediate();
      } else if (isUnlocked && !document.hidden) {
        if (!activeChannel) startMusicChannel(pendingChannel || "lobby");
        else updateBusGainsSmooth(0.25);
      }
    },
    playLoginMusic() {
      startMusicChannel("login");
    },
    playLobbyMusic() {
      startMusicChannel("lobby");
    },
    playRoomMusic() {
      startMusicChannel("room");
    },
    playOfflineMusic() {
      startMusicChannel("offline");
    },
    playBoardMusic() {
      startMusicChannel("match");
    },
    playSetupMusic() {
      startMusicChannel("offline");
    },
    stopMusic() {
      stopMusicImmediate();
    },
    stopAll() {
      stopMusicImmediate();
    },
    diceRoll: SFX.diceRoll,
    diceResult: SFX.diceResult,
    tokenMove: SFX.tokenMove,
    tokenCut: SFX.tokenCut,
    tokenHome: SFX.tokenHome,
    winCelebration: SFX.winCelebration,
    click: SFX.click,
    popupOpen: SFX.popupOpen,
    popupClose: SFX.popupClose,
    loginSuccess: SFX.loginSuccess,
    rewardClaim: SFX.rewardClaim,
    roomJoin: SFX.roomJoin,
    move: SFX.tokenMove,
    capture: SFX.tokenCut,
    home: SFX.tokenHome,
    win: SFX.winCelebration
  };
})();
