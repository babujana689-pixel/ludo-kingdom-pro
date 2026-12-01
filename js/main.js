// js/main.js - LUDO ADDA Master Controller, Auto-Login, Offline Mode, 4-Corner 3D Dice & Audio Manager
(function () {
  const canvas = document.getElementById("game-canvas");
  if (!canvas || !window.THREE) return;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x070b19);
  scene.fog = new THREE.FogExp2(0x070b19, 0.01);

  const camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.1, 150);
  camera.position.set(0, 4.5, 9.5);
  camera.lookAt(0, 0, 0);

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));

  const ambientLight = new THREE.AmbientLight(0xffffff, 0.92);
  scene.add(ambientLight);

  const dirLight = new THREE.DirectionalLight(0xffeedd, 1.0);
  dirLight.position.set(8, 24, 10);
  scene.add(dirLight);

  const rimLight = new THREE.PointLight(0xd4af37, 0.85, 35);
  rimLight.position.set(-8, 12, -8);
  scene.add(rimLight);

  // =========================================================
  // ROYAL ARCADE HERO STAGE (3D DICE, CROWN, RINGS & PARTICLES)
  // =========================================================
  const heroStageCanvas = document.getElementById("royal-hero-stage-canvas");
  const heroStageCtx = heroStageCanvas ? heroStageCanvas.getContext("2d") : null;

  const GOLDEN_PARTICLES = [
    { nx: 0.24, ny: 0.22, r: 1.6, speed: 1.5, phase: 0.2 },
    { nx: 0.76, ny: 0.20, r: 1.4, speed: 1.7, phase: 1.1 },
    { nx: 0.34, ny: 0.42, r: 1.3, speed: 1.4, phase: 2.0 },
    { nx: 0.67, ny: 0.38, r: 1.7, speed: 1.6, phase: 2.8 },
    { nx: 0.22, ny: 0.58, r: 1.3, speed: 1.3, phase: 3.6 },
    { nx: 0.78, ny: 0.56, r: 1.5, speed: 1.8, phase: 4.4 },
    { nx: 0.41, ny: 0.18, r: 1.2, speed: 1.6, phase: 5.1 },
    { nx: 0.60, ny: 0.64, r: 1.4, speed: 1.5, phase: 5.8 }
  ];

  function resizeHeroStageCanvas() {
    if (!heroStageCanvas || !heroStageCtx) return;
    const rect = heroStageCanvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, Math.floor(rect.width * dpr));
    const h = Math.max(1, Math.floor(rect.height * dpr));
    if (heroStageCanvas.width !== w || heroStageCanvas.height !== h) {
      heroStageCanvas.width = w;
      heroStageCanvas.height = h;
    }
  }

  function drawPipDot(ctx, x, y, r, dark = false) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = dark ? "#2a1600" : "rgba(255,255,255,0.95)";
    ctx.fill();
    ctx.restore();
  }

  function drawRoyalMiniCube(ctx, cx, cy, size, rotAngle, colorScheme) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rotAngle);
    const half = size * 0.5;
    const depth = size * 0.14;

    ctx.fillStyle = colorScheme.dark;
    ctx.beginPath();
    ctx.roundRect(-half + depth * 0.45, -half + depth * 0.45, size, size, size * 0.22);
    ctx.fill();

    const grad = ctx.createLinearGradient(-half, -half, half, half);
    grad.addColorStop(0, colorScheme.light);
    grad.addColorStop(0.58, colorScheme.mid);
    grad.addColorStop(1, colorScheme.dark);

    ctx.fillStyle = grad;
    ctx.strokeStyle = "rgba(253, 224, 71, 0.85)";
    ctx.lineWidth = Math.max(1.5, size * 0.055);
    ctx.beginPath();
    ctx.roundRect(-half, -half, size, size, size * 0.22);
    ctx.fill();
    ctx.stroke();

    const r = Math.max(1.5, size * 0.105);
    const off = size * 0.24;
    drawPipDot(ctx, -off, -off, r, false);
    drawPipDot(ctx, off, -off, r, false);
    drawPipDot(ctx, 0, 0, r, false);
    drawPipDot(ctx, -off, off, r, false);
    drawPipDot(ctx, off, off, r, false);
    ctx.restore();
  }

  function drawRoyalGoldCoin(ctx, cx, cy, rx, ry, tilt) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(tilt);

    ctx.beginPath();
    ctx.ellipse(2, 2.5, rx, ry, 0, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(0,0,0,0.42)";
    ctx.fill();

    const g = ctx.createLinearGradient(-rx, -ry, rx, ry);
    g.addColorStop(0, "#fef08a");
    g.addColorStop(0.5, "#f59e0b");
    g.addColorStop(1, "#b45309");

    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.fillStyle = g;
    ctx.strokeStyle = "#fef9c3";
    ctx.lineWidth = Math.max(1.2, rx * 0.12);
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.ellipse(0, 0, rx * 0.62, ry * 0.62, 0, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(120, 53, 15, 0.65)";
    ctx.lineWidth = Math.max(1, rx * 0.08);
    ctx.stroke();

    ctx.restore();
  }

  function drawRotatingRingArcs(ctx, cx, cy, rx, ry, rotationAngle, strokeStyle, lineWidth) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rotationAngle);

    ctx.strokeStyle = strokeStyle;
    ctx.lineWidth = lineWidth;
    ctx.lineCap = "round";

    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0.18, Math.PI * 1.12);
    ctx.stroke();

    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, Math.PI * 1.32, Math.PI * 1.92);
    ctx.stroke();

    ctx.restore();
  }

  function renderRoyalHeroStage(time) {
    if (!heroStageCanvas || !heroStageCtx) return;
    resizeHeroStageCanvas();

    const w = heroStageCanvas.width;
    const h = heroStageCanvas.height;
    const ctx = heroStageCtx;
    ctx.clearRect(0, 0, w, h);

    const cx = w * 0.5;
    const pedestalY = h * 0.74;
    const floatY = Math.sin(time * 1.85) * (h * 0.018);

    const spotlight = ctx.createRadialGradient(cx, h * 0.46, w * 0.03, cx, h * 0.48, w * 0.48);
    spotlight.addColorStop(0, "rgba(56, 189, 248, 0.24)");
    spotlight.addColorStop(0.55, "rgba(29, 78, 216, 0.10)");
    spotlight.addColorStop(1, "rgba(7, 11, 25, 0)");
    ctx.fillStyle = spotlight;
    ctx.fillRect(0, 0, w, h);

    ctx.save();
    ctx.globalAlpha = 0.095;
    const boardW = Math.min(w * 0.84, h * 0.82);
    const boardH = h * 0.44;
    const bx = cx - boardW * 0.5;
    const by = h * 0.14;
    ctx.fillStyle = "#0b193d";
    ctx.strokeStyle = "rgba(250, 204, 21, 0.25)";
    ctx.lineWidth = Math.max(1.2, w * 0.003);
    ctx.beginPath();
    ctx.roundRect(bx, by, boardW, boardH, 10);
    ctx.fill();
    ctx.stroke();

    const quadW = boardW * 0.36;
    const quadH = boardH * 0.36;
    ctx.fillStyle = "#1d4ed8";
    ctx.fillRect(bx + 8, by + 8, quadW, quadH);
    ctx.fillStyle = "#15803d";
    ctx.fillRect(bx + boardW - quadW - 8, by + 8, quadW, quadH);
    ctx.fillStyle = "#b91c1c";
    ctx.fillRect(bx + 8, by + boardH - quadH - 8, quadW, quadH);
    ctx.fillStyle = "#ca8a04";
    ctx.fillRect(bx + boardW - quadW - 8, by + boardH - quadH - 8, quadW, quadH);
    ctx.restore();

    GOLDEN_PARTICLES.forEach((pt) => {
      const px = pt.nx * w + Math.sin(time * pt.speed * 0.7 + pt.phase) * (w * 0.015);
      const py = pt.ny * h + Math.cos(time * pt.speed + pt.phase) * (h * 0.02);
      const alpha = 0.24 + 0.22 * Math.sin(time * 2.1 + pt.phase);
      ctx.save();
      ctx.globalAlpha = Math.max(0.08, Math.min(0.48, alpha));
      ctx.fillStyle = "#fde047";
      ctx.beginPath();
      ctx.arc(px, py, pt.r * (w / 360), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    });

    ctx.save();
    const glowGrad = ctx.createRadialGradient(cx, pedestalY, w * 0.02, cx, pedestalY, w * 0.42);
    glowGrad.addColorStop(0, "rgba(56, 189, 248, 0.34)");
    glowGrad.addColorStop(0.55, "rgba(250, 204, 21, 0.14)");
    glowGrad.addColorStop(1, "rgba(7, 11, 25, 0)");
    ctx.fillStyle = glowGrad;
    ctx.beginPath();
    ctx.ellipse(cx, pedestalY, w * 0.42, h * 0.14, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.beginPath();
    ctx.ellipse(cx, pedestalY, w * 0.32, h * 0.068, 0, 0, Math.PI * 2);
    ctx.fillStyle = "#091636";
    ctx.fill();
    ctx.lineWidth = Math.max(2, w * 0.0065);
    ctx.strokeStyle = "rgba(250, 204, 21, 0.85)";
    ctx.stroke();

    drawRotatingRingArcs(
      ctx,
      cx,
      pedestalY - h * 0.012,
      w * 0.24,
      h * 0.046,
      time * 0.65,
      "rgba(125, 211, 252, 0.72)",
      Math.max(1.5, w * 0.004)
    );
    ctx.restore();

    const diceSize = Math.min(w * 0.27, h * 0.26);
    const diceCenterY = h * 0.46 + floatY;
    const tilt = Math.sin(time * 0.85) * 0.055;
    const depthOffset = diceSize * 0.13;

    ctx.save();
    ctx.translate(cx, diceCenterY);
    ctx.rotate(tilt);

    const sideGrad = ctx.createLinearGradient(0, -diceSize * 0.5, diceSize * 0.5 + depthOffset, diceSize * 0.5 + depthOffset);
    sideGrad.addColorStop(0, "#b45309");
    sideGrad.addColorStop(1, "#652804");
    ctx.fillStyle = sideGrad;
    ctx.strokeStyle = "rgba(254, 240, 138, 0.55)";
    ctx.lineWidth = Math.max(1.2, diceSize * 0.02);
    ctx.beginPath();
    ctx.roundRect(
      -diceSize * 0.5 + depthOffset * 0.75,
      -diceSize * 0.5 + depthOffset * 0.75,
      diceSize,
      diceSize,
      diceSize * 0.2
    );
    ctx.fill();
    ctx.stroke();

    const dHalf = diceSize * 0.5;
    const goldBodyGrad = ctx.createLinearGradient(-dHalf, -dHalf, dHalf, dHalf);
    goldBodyGrad.addColorStop(0, "#fef08a");
    goldBodyGrad.addColorStop(0.35, "#facc15");
    goldBodyGrad.addColorStop(0.8, "#d97706");
    goldBodyGrad.addColorStop(1, "#92400e");

    ctx.fillStyle = goldBodyGrad;
    ctx.strokeStyle = "#fef9c3";
    ctx.lineWidth = Math.max(2, diceSize * 0.03);
    ctx.beginPath();
    ctx.roundRect(-dHalf, -dHalf, diceSize, diceSize, diceSize * 0.2);
    ctx.fill();
    ctx.stroke();

    const sheenGrad = ctx.createRadialGradient(-dHalf * 0.42, -dHalf * 0.42, 2, -dHalf * 0.3, -dHalf * 0.3, diceSize * 0.65);
    sheenGrad.addColorStop(0, "rgba(255,255,255,0.52)");
    sheenGrad.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = sheenGrad;
    ctx.beginPath();
    ctx.roundRect(-dHalf + 2, -dHalf + 2, diceSize - 4, diceSize - 4, diceSize * 0.18);
    ctx.fill();

    const pipR = Math.max(2.6, diceSize * 0.072);
    const px = diceSize * 0.24;
    const py = diceSize * 0.26;
    [
      [-px, -py], [px, -py],
      [-px, 0],   [px, 0],
      [-px, py],  [px, py]
    ].forEach(([dx, dy]) => drawPipDot(ctx, dx, dy, pipR, true));

    const crownGlowAlpha = 0.24 + 0.14 * Math.sin(time * 2.4);
    const crownW = diceSize * 0.68;
    const crownH = diceSize * 0.42;
    const cyTop = -dHalf - crownH * 0.58;

    ctx.save();
    ctx.shadowColor = `rgba(250, 204, 21, ${crownGlowAlpha.toFixed(2)})`;
    ctx.shadowBlur = Math.max(8, diceSize * 0.14);

    const crownGrad = ctx.createLinearGradient(0, cyTop - crownH * 0.5, 0, cyTop + crownH * 0.5);
    crownGrad.addColorStop(0, "#fef9c3");
    crownGrad.addColorStop(0.55, "#facc15");
    crownGrad.addColorStop(1, "#b45309");

    ctx.fillStyle = crownGrad;
    ctx.strokeStyle = "#fffbeb";
    ctx.lineWidth = Math.max(1.5, crownW * 0.03);
    ctx.beginPath();
    ctx.moveTo(-crownW * 0.5, cyTop + crownH * 0.35);
    ctx.lineTo(-crownW * 0.55, cyTop - crownH * 0.35);
    ctx.lineTo(-crownW * 0.22, cyTop + crownH * 0.02);
    ctx.lineTo(0, cyTop - crownH * 0.52);
    ctx.lineTo(crownW * 0.22, cyTop + crownH * 0.02);
    ctx.lineTo(crownW * 0.55, cyTop - crownH * 0.35);
    ctx.lineTo(crownW * 0.5, cyTop + crownH * 0.35);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    [
      [-crownW * 0.55, cyTop - crownH * 0.38, "#ef4444"],
      [0, cyTop - crownH * 0.55, "#38bdf8"],
      [crownW * 0.55, cyTop - crownH * 0.38, "#ef4444"]
    ].forEach(([jx, jy, jcol]) => {
      ctx.beginPath();
      ctx.arc(jx, jy, Math.max(2, crownW * 0.055), 0, Math.PI * 2);
      ctx.fillStyle = jcol;
      ctx.fill();
    });

    ctx.restore();

    drawRotatingRingArcs(
      ctx,
      cx,
      diceCenterY + diceSize * 0.06,
      w * 0.33,
      h * 0.062,
      -0.24 + time * 0.5,
      "rgba(253, 224, 71, 0.78)",
      Math.max(1.8, w * 0.0055)
    );

    const miniSize = Math.min(w * 0.11, h * 0.095);
    drawRoyalMiniCube(
      ctx,
      w * 0.17,
      h * 0.25 + Math.sin(time * 1.75) * 5.5,
      miniSize,
      -0.25 + Math.sin(time * 0.8) * 0.1,
      { light: "#60a5fa", mid: "#2563eb", dark: "#1e3a8a" }
    );
    drawRoyalMiniCube(
      ctx,
      w * 0.83,
      h * 0.44 + Math.cos(time * 1.85) * 5.5,
      miniSize,
      0.28 + Math.cos(time * 0.9) * 0.1,
      { light: "#f87171", mid: "#dc2626", dark: "#7f1d1d" }
    );

    const coinR = Math.max(8, Math.min(w * 0.055, h * 0.045));
    drawRoyalGoldCoin(ctx, w * 0.12, h * 0.44 + Math.sin(time * 2.1) * 4.5, coinR, coinR * 0.72, -0.45);
    drawRoyalGoldCoin(ctx, w * 0.84, h * 0.22 + Math.cos(time * 1.95) * 4.5, coinR * 0.95, coinR * 0.68, 0.52);
    drawRoyalGoldCoin(ctx, w * 0.16, h * 0.68 + Math.sin(time * 1.7 + 1) * 4, coinR * 0.9, coinR * 0.64, -0.2);
    drawRoyalGoldCoin(ctx, w * 0.85, h * 0.71 + Math.cos(time * 1.8 + 1) * 4, coinR * 0.92, coinR * 0.66, 0.35);
  }

  if (window.LudoSound) window.LudoSound.playLobbyMusic();

  // =========================================================
  // 4 PREMIUM GLOSSY 3D DICE WITH ACCURATE 1-6 PIPS (DOTS)
  // =========================================================
  const DICE_THEMES = {
    red:    { base: "#dc2626", dark: "#7f1d1d", border: "#fde047", pip: "#ffffff" },
    green:  { base: "#16a34a", dark: "#14532d", border: "#fde047", pip: "#ffffff" },
    yellow: { base: "#eab308", dark: "#854d0e", border: "#ffffff", pip: "#0f172a" },
    blue:   { base: "#0284c7", dark: "#0c4a6e", border: "#fde047", pip: "#ffffff" }
  };

  function createDiceFaceTexture(faceNum, theme) {
    const size = 256;
    const cvs = document.createElement("canvas");
    cvs.width = size;
    cvs.height = size;
    const ctx = cvs.getContext("2d");

    const grad = ctx.createLinearGradient(0, 0, size, size);
    grad.addColorStop(0, theme.base);
    grad.addColorStop(1, theme.dark);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    ctx.strokeStyle = theme.border;
    ctx.lineWidth = 14;
    ctx.strokeRect(10, 10, size - 20, size - 20);

    const sheen = ctx.createRadialGradient(55, 55, 5, 65, 65, 110);
    sheen.addColorStop(0, "rgba(255,255,255,0.42)");
    sheen.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = sheen;
    ctx.fillRect(0, 0, size, size);

    const pipCoords = {
      1: [[128, 128]],
      2: [[72, 72], [184, 184]],
      3: [[68, 68], [128, 128], [188, 188]],
      4: [[74, 74], [182, 74], [74, 182], [182, 182]],
      5: [[72, 72], [184, 72], [128, 128], [72, 184], [184, 184]],
      6: [[76, 62], [180, 62], [76, 128], [180, 128], [76, 194], [180, 194]]
    };

    const r = faceNum === 1 ? 30 : 21;
    (pipCoords[faceNum] || pipCoords[6]).forEach(([px, py]) => {
      ctx.beginPath();
      ctx.arc(px, py + 3, r, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(0,0,0,0.35)";
      ctx.fill();

      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fillStyle = theme.pip;
      ctx.fill();
    });

    const tex = new THREE.CanvasTexture(cvs);
    tex.anisotropy = 2;
    return tex;
  }

  const FACE_ORDER = [3, 4, 1, 6, 2, 5];
  const FACE_TARGET_ROT = {
    1: { x: 0,            z: 0 },
    6: { x: Math.PI,      z: 0 },
    2: { x: -Math.PI / 2, z: 0 },
    5: { x: Math.PI / 2,  z: 0 },
    3: { x: 0,            z: Math.PI / 2 },
    4: { x: 0,            z: -Math.PI / 2 }
  };

  const cornerDiceWidgets = {};

  function init4CornerGlossyDice() {
    ["red", "green", "yellow", "blue"].forEach((color) => {
      const slotEl = document.getElementById(`dice-slot-${color}`);
      if (!slotEl) return;

      const dScene = new THREE.Scene();
      const dCam = new THREE.PerspectiveCamera(34, 1, 0.1, 20);
      dCam.position.set(0, 3.1, 0.45);
      dCam.lookAt(0, 0, 0);

      dScene.add(new THREE.AmbientLight(0xffffff, 1.05));
      const dDir = new THREE.DirectionalLight(0xffffff, 0.9);
      dDir.position.set(2, 5, 3);
      dScene.add(dDir);

      const theme = DICE_THEMES[color];
      const mats = FACE_ORDER.map((num) => new THREE.MeshStandardMaterial({
        map: createDiceFaceTexture(num, theme),
        roughness: 0.18,
        metalness: 0.22
      }));

      const cube = new THREE.Mesh(new THREE.BoxGeometry(1.38, 1.38, 1.38), mats);
      dScene.add(cube);

      const dRenderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
      dRenderer.setSize(38, 38);
      dRenderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      slotEl.innerHTML = "";
      slotEl.appendChild(dRenderer.domElement);

      cornerDiceWidgets[color] = {
        scene: dScene,
        camera: dCam,
        renderer: dRenderer,
        mesh: cube,
        rolling: false,
        rollStart: 0,
        rollDuration: 430,
        targetValue: 6
      };
    });
  }
  init4CornerGlossyDice();

  function trigger3DDiceRoll(color, rolledValue) {
    const w = cornerDiceWidgets[color];
    if (!w) return;
    w.rolling = true;
    w.rollStart = performance.now();
    w.targetValue = rolledValue;
  }

  function updateAndRenderCornerDice(now, time) {
    const turnInfo = window.LudoEngine ? window.LudoEngine.getTurnState() : null;

    ["red", "green", "yellow", "blue"].forEach((color) => {
      const w = cornerDiceWidgets[color];
      if (!w) return;

      const isCurrentTurn = turnInfo && turnInfo.phase !== "OVER" && turnInfo.currentColor === color;

      if (w.rolling) {
        const p = Math.min(1, (now - w.rollStart) / w.rollDuration);
        const ease = 1 - Math.pow(1 - p, 3);
        const target = FACE_TARGET_ROT[w.targetValue] || { x: 0, z: 0 };

        w.mesh.rotation.x = target.x + (1 - ease) * Math.PI * 6;
        w.mesh.rotation.y = (1 - ease) * Math.PI * 4;
        w.mesh.rotation.z = target.z + (1 - ease) * Math.PI * 4;

        const bounceScale = 1 + Math.sin(p * Math.PI) * 0.22;
        w.mesh.scale.set(bounceScale, bounceScale, bounceScale);

        if (p >= 1) {
          w.rolling = false;
          w.mesh.rotation.set(target.x, 0, target.z);
          w.mesh.scale.set(1, 1, 1);
        }
      } else if (isCurrentTurn && turnInfo.phase === "ROLL") {
        const s = 1.04 + Math.sin(time * 6) * 0.05;
        w.mesh.scale.set(s, s, s);
        w.mesh.rotation.y = Math.sin(time * 4) * 0.16;
      } else {
        w.mesh.scale.set(0.95, 0.95, 0.95);
        w.mesh.rotation.y = 0;
      }

      w.renderer.render(w.scene, w.camera);
    });
  }

  let isBoardActive = false;
  let isOfflineStandaloneMode = false;
  const LOCKED_CAM_ANGLE = 0;
  const LOCKED_CAM_PITCH = 0.14;
  let touchStartPos = { x: 0, y: 0 };

  function setLockedBoardCamera() {
    const aspect = window.innerWidth / window.innerHeight;
    const vFovRad = (camera.fov * Math.PI) / 180;
    const hFovRad = 2 * Math.atan(Math.tan(vFovRad / 2) * aspect);

    const boardSpan = 16.4;
    const distWidth = (boardSpan / 2) / Math.tan(hFovRad / 2);
    const distHeight = (boardSpan / 2) / Math.tan(vFovRad / 2) * 1.44;
    const camDist = Math.max(distWidth, distHeight, 25.5);

    camera.position.x = camDist * Math.sin(LOCKED_CAM_PITCH) * Math.sin(LOCKED_CAM_ANGLE);
    camera.position.y = camDist * Math.cos(LOCKED_CAM_PITCH);
    camera.position.z = camDist * Math.sin(LOCKED_CAM_PITCH) * Math.cos(LOCKED_CAM_ANGLE);
    camera.lookAt(0, 0, 0.1);
    camera.updateMatrixWorld();
  }

  function positionCornerPods() {
    if (!isBoardActive) return;
    const rect = canvas.getBoundingClientRect();

    function projectBoardPoint(bx, bz) {
      const v = new THREE.Vector3(bx, 0.15, bz);
      v.project(camera);
      return {
        x: (v.x * 0.5 + 0.5) * rect.width + rect.left,
        y: (-v.y * 0.5 + 0.5) * rect.height + rect.top
      };
    }

    const topEdge = projectBoardPoint(0, -7.85);
    const botEdge = projectBoardPoint(0, 7.85);
    const leftEdge = projectBoardPoint(-7.7, 0);
    const rightEdge = projectBoardPoint(7.7, 0);

    const padX = Math.max(8, leftEdge.x);
    const rightOffset = Math.max(8, window.innerWidth - rightEdge.x);
    const topPodY = Math.max(54, topEdge.y - 58);
    const botPodY = Math.min(window.innerHeight - 114, Math.max(topPodY + 66, botEdge.y + 8));

    const greenPod = document.getElementById("hud-green");
    const yellowPod = document.getElementById("hud-yellow");
    const redPod = document.getElementById("hud-red");
    const bluePod = document.getElementById("hud-blue");

    if (greenPod) {
      greenPod.style.left = `${padX}px`;
      greenPod.style.top = `${topPodY}px`;
    }
    if (yellowPod) {
      yellowPod.style.right = `${rightOffset}px`;
      yellowPod.style.top = `${topPodY}px`;
    }
    if (redPod) {
      redPod.style.left = `${padX}px`;
      redPod.style.top = `${botPodY}px`;
    }
    if (bluePod) {
      bluePod.style.right = `${rightOffset}px`;
      bluePod.style.top = `${botPodY}px`;
    }
  }

  let boardBuilt = false;
  function syncPawnReferences() {
    if (!window.LudoBoard3D) return;
    const map = { red: [], green: [], yellow: [], blue: [] };
    scene.traverse((obj) => {
      if (obj.userData && obj.userData.color && typeof obj.userData.index === "number") {
        const c = obj.userData.color;
        if (map[c]) map[c][obj.userData.index] = obj;
      }
    });
    window.LudoBoard3D.piecesMap = map;
  }

  function ensureBoardBuilt() {
    if (!boardBuilt && window.LudoBoard3D) {
      window.LudoBoard3D.build(scene);
      boardBuilt = true;
    }
    syncPawnReferences();
  }
  ensureBoardBuilt();

  function showToast(msg) {
    const t = document.getElementById("toast");
    if (!t) return;
    t.textContent = msg;
    t.classList.remove("hidden");
    clearTimeout(t._timer);
    t._timer = setTimeout(() => t.classList.add("hidden"), 2300);
  }

  function renderPodAvatarNode(avatarEl, avatarValue, isAiBot) {
    if (!avatarEl) return;
    if (isAiBot) {
      avatarEl.innerHTML = "🤖";
      return;
    }
    const clean = String(avatarValue || "").trim();
    if (
      clean.startsWith("data:image/") ||
      clean.startsWith("http://") ||
      clean.startsWith("https://") ||
      clean.startsWith("./") ||
      clean.startsWith("/")
    ) {
      avatarEl.innerHTML = `<img src="${escapeRoyalHtml(clean)}" alt="Avatar" referrerpolicy="no-referrer" />`;
      return;
    }
    avatarEl.innerHTML = escapeRoyalHtml(clean || "👑");
  }

  function syncBoardPlayerPanelsUi() {
    if (!isBoardActive) return;
    const turnState = window.LudoEngine && typeof window.LudoEngine.getTurnState === "function"
      ? window.LudoEngine.getTurnState()
      : null;

    const currentTurnColor = turnState?.currentColor || "";
    const isGameOver = turnState?.phase === "OVER";
    const roomPlayers = (!isOfflineStandaloneMode && window.activeOnlineRoom?.players && typeof window.activeOnlineRoom.players === "object")
      ? Object.values(window.activeOnlineRoom.players)
      : [];

    const meUid = isOfflineStandaloneMode ? "" : getCurrentUserIdSafe();
    const myProfile = isOfflineStandaloneMode ? {} : (window.currentRoyalProfile || {});

    ["red", "green", "yellow", "blue"].forEach((colorKey) => {
      const podEl = document.getElementById(`hud-${colorKey}`);
      const nameEl = document.getElementById(`name-${colorKey}`);
      const scoreEl = document.getElementById(`score-${colorKey}`);
      const avatarEl = document.getElementById(`avatar-${colorKey}`);
      if (!podEl) return;

      const isInactive = podEl.classList.contains("inactive-slot");
      const isTurn = !isInactive && !isGameOver && currentTurnColor === colorKey;

      const matchedRoomPlayer = roomPlayers.find((p) => p && String(p.color || "").toLowerCase() === colorKey);
      let displayName = "AI Bot";
      let displayAvatar = "🤖";
      let isAiBot = true;

      if (matchedRoomPlayer) {
        isAiBot = false;
        displayName = matchedRoomPlayer.name || "Player";
        displayAvatar = matchedRoomPlayer.avatar || "👑";
      } else if (colorKey === "red" && meUid) {
        isAiBot = false;
        displayName = myProfile.name || document.getElementById("display-name")?.textContent || "Player";
        displayAvatar = myProfile.avatar || "👑";
      } else if (colorKey === "red") {
        isAiBot = false;
        displayName = "Player 1";
        displayAvatar = "👑";
      }

      if (nameEl) nameEl.textContent = displayName;
      renderPodAvatarNode(avatarEl, displayAvatar, isAiBot);

      const currentSubText = scoreEl?.textContent || "0/4";
      const homeMatch = currentSubText.match(/\d+\s*\/\s*4/);
      const homeRatio = homeMatch ? homeMatch[0].replace(/\s+/g, "") : "0/4";

      const stateText = isInactive
        ? "Inactive"
        : (isTurn ? "Turn" : "Active");

      if (scoreEl) {
        scoreEl.textContent = `🏠 ${homeRatio} • ${stateText}`;
      }
    });

    const bannerEl = document.getElementById("pro-turn-banner");
    if (bannerEl && turnState) {
      if (isGameOver) {
        bannerEl.textContent = "« Match Finished »";
      } else {
        const turnName = document.getElementById(`name-${currentTurnColor}`)?.textContent || currentTurnColor.toUpperCase();
        bannerEl.textContent = turnState.isAI
          ? `« ${turnName} Turn »`
          : `« ${turnName} • Your Turn »`;
      }
    }
  }

  if (window.LudoEngine) {
    window.LudoEngine.init({
      onToast: (msg) => {
        showToast(msg);
        syncBoardPlayerPanelsUi();
      },
      onDiceAnim: (color, rolledValue) => {
        trigger3DDiceRoll(color, rolledValue);
        syncBoardPlayerPanelsUi();
      }
    });
  }

  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const boardPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.2);
  const worldHitPoint = new THREE.Vector3();

  function detectPawnTap(clientX, clientY) {
    if (!isBoardActive || !window.LudoEngine) return;
    syncPawnReferences();
    const map = window.LudoBoard3D?.piecesMap;
    if (!map) return;

    const rect = canvas.getBoundingClientRect();
    pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;

    raycaster.setFromCamera(pointer, camera);

    const allPawns = [];
    ["red", "green", "yellow", "blue"].forEach((c) => {
      (map[c] || []).forEach((group) => {
        if (group && group.visible && group.children) allPawns.push(...group.children);
      });
    });

    const hits = raycaster.intersectObjects(allPawns, false);
    if (hits.length > 0) {
      const pawnGroup = hits[0].object.parent;
      if (pawnGroup && pawnGroup.userData) {
        window.LudoEngine.handlePawnTap(pawnGroup.userData.color, pawnGroup.userData.index);
        syncBoardPlayerPanelsUi();
        return;
      }
    }

    if (raycaster.ray.intersectPlane(boardPlane, worldHitPoint)) {
      let bestPawn = null;
      let minDist = 2.2;
      ["red", "green", "yellow", "blue"].forEach((c) => {
        (map[c] || []).forEach((group, idx) => {
          if (!group || !group.visible) return;
          const d = Math.hypot(group.position.x - worldHitPoint.x, group.position.z - worldHitPoint.z);
          if (d < minDist) {
            minDist = d;
            bestPawn = { color: c, index: idx };
          }
        });
      });

      if (bestPawn) {
        window.LudoEngine.handlePawnTap(bestPawn.color, bestPawn.index);
        syncBoardPlayerPanelsUi();
      }
    }
  }

  document.addEventListener("touchstart", (e) => {
    if (!isBoardActive) return;
    if (e.touches.length === 1) {
      touchStartPos = { x: e.touches[0].clientX, y: e.touches[0].clientY };
    }
  }, { passive: true });

  document.addEventListener("touchend", (e) => {
    if (!isBoardActive || e.changedTouches.length !== 1) return;
    if (e.target.closest("button, .modal-card, .corner-pod, .hud-top")) return;
    const endX = e.changedTouches[0].clientX;
    const endY = e.changedTouches[0].clientY;
    if (Math.hypot(endX - touchStartPos.x, endY - touchStartPos.y) < 25) {
      detectPawnTap(endX, endY);
    }
  });

  document.addEventListener("click", (e) => {
    if (!isBoardActive) return;
    if (e.target.closest("button, .modal-card, .corner-pod, .hud-top")) return;
    detectPawnTap(e.clientX, e.clientY);
  });

  ["red", "green", "yellow", "blue"].forEach((color) => {
    const pod = document.getElementById(`hud-${color}`);
    if (!pod) return;
    pod.addEventListener("click", () => {
      if (!isBoardActive || !window.LudoEngine) return;
      const turn = window.LudoEngine.getTurnState();
      if (turn.isAI) return;
      if (turn.currentColor !== color) {
        showToast(`⏳ Wait for ${color.toUpperCase()}'s turn!`);
        return;
      }
      if (turn.phase === "ROLL") {
        window.LudoEngine.rollDice(color);
        syncBoardPlayerPanelsUi();
      }
    });
  });

  const homeScreen = document.getElementById("home-screen");
  const gameHud = document.getElementById("game-hud");

  function applyOfflineHudRestrictions() {
    const boardChatBtn = document.getElementById("btn-board-chat");
    const roomMicBtn = document.getElementById("btn-room-mic");
    if (isOfflineStandaloneMode) {
      if (boardChatBtn) boardChatBtn.style.display = "none";
      if (roomMicBtn) roomMicBtn.style.display = "none";
      if (window.LudoVoiceChat && typeof window.LudoVoiceChat.leaveRoom === "function") {
        window.LudoVoiceChat.leaveRoom().catch(() => {});
      }
    } else {
      if (boardChatBtn) boardChatBtn.style.display = "";
    }
  }

  function syncVoiceChatUiVisuals() {
    if (isOfflineStandaloneMode) return;
    const micBtn = document.getElementById("btn-room-mic");
    const lobbyMicBtn = document.getElementById("btn-pr-lobby-mic");
    const voiceApi = window.LudoVoiceChat;
    const micOn = Boolean(voiceApi && typeof voiceApi.isMicOn === "function" && voiceApi.isMicOn());

    if (micBtn) {
      micBtn.classList.toggle("is-active", micOn);
      micBtn.classList.toggle("is-muted", !micOn);
      micBtn.style.boxShadow = micOn
        ? "0 0 18px rgba(34, 197, 94, 0.85), 0 0 10px rgba(74, 222, 128, 0.45)"
        : "0 0 14px rgba(239, 68, 68, 0.45)";
      micBtn.style.borderColor = micOn ? "#4ade80" : "rgba(248, 113, 113, 0.72)";
    }

    if (lobbyMicBtn) {
      lobbyMicBtn.classList.toggle("is-active", micOn);
      lobbyMicBtn.innerHTML = micOn ? "<span>🎙️</span><span>Voice Mic: ON</span>" : "<span>🔇</span><span>Voice Mic: OFF</span>";
    }

    const speakingByUid = voiceApi && typeof voiceApi.getSpeakingByUid === "function"
      ? voiceApi.getSpeakingByUid()
      : {};
    const roomPlayers = window.activeOnlineRoom?.players && typeof window.activeOnlineRoom.players === "object"
      ? Object.values(window.activeOnlineRoom.players)
      : [];

    ["red", "green", "yellow", "blue"].forEach((colorKey) => {
      const podEl = document.getElementById(`hud-${colorKey}`);
      if (!podEl) return;
      const matchedPlayer = roomPlayers.find((p) => p && String(p.color || "").toLowerCase() === colorKey);
      const isTalking = Boolean(matchedPlayer?.uid && speakingByUid[String(matchedPlayer.uid)]);
      podEl.style.outline = isTalking ? "2.5px solid #4ade80" : "";
      podEl.style.outlineOffset = isTalking ? "2px" : "";
    });
  }

  function syncMicButtonState() {
    const micBtn = document.getElementById("btn-room-mic");
    if (!micBtn) return;

    if (isOfflineStandaloneMode) {
      micBtn.style.display = "none";
      return;
    }

    const engineState =
      window.LudoEngine && typeof window.LudoEngine.getTurnState === "function"
        ? window.LudoEngine.getTurnState()
        : null;

    const isOfflineOrBot = Boolean(
      !engineState ||
      engineState.online === false ||
      window.activeOnlineRoom?.soloTestMode === true
    );
    const activeRoomId = String(window.activeOnlineRoom?.roomId || "").trim();
    const canUseVoice = Boolean(isBoardActive && !isOfflineOrBot && activeRoomId);

    micBtn.style.display = canUseVoice ? "" : "none";
    if (!canUseVoice && window.LudoVoiceChat && typeof window.LudoVoiceChat.leaveRoom === "function") {
      window.LudoVoiceChat.leaveRoom().catch(() => {});
    }
    syncVoiceChatUiVisuals();
  }

  function saveLocalOfflineMatchProgress(modeTitle, slotConfig) {
    try {
      const key = "ludo_adda_local_offline_progress";
      let curr = { matchesPlayed: 0, lastMode: "", lastSlots: null, updatedAt: 0 };
      const raw = localStorage.getItem(key);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object") curr = { ...curr, ...parsed };
      }
      const next = {
        matchesPlayed: (Number(curr.matchesPlayed) || 0) + 1,
        lastMode: modeTitle || "Offline Match",
        lastSlots: slotConfig && typeof slotConfig === "object" ? { ...slotConfig } : curr.lastSlots,
        updatedAt: Date.now()
      };
      localStorage.setItem(key, JSON.stringify(next));
    } catch (_) {}
  }

  function openOfflineModeFromLogin() {
    isOfflineStandaloneMode = true;
    hideAuthLoadingScreen();
    hideLoginScreenOverlay();
    homeScreen?.classList.remove("active");
    applyOfflineHudRestrictions();
    openOfflineSetupModal();
  }

  function enter3DBoard(modeTitle, modeOrConfig) {
    const isOnlineSession = Boolean(!isOfflineStandaloneMode && modeOrConfig && typeof modeOrConfig === "object" && modeOrConfig.online);
    if (!isOnlineSession) {
      window.activeOnlineRoom = null;
    }

    const cleanConfig = isOfflineStandaloneMode
      ? { ...(modeOrConfig || {}), online: false, offlineStandalone: true }
      : modeOrConfig;

    if (isOfflineStandaloneMode) {
      saveLocalOfflineMatchProgress(modeTitle, cleanConfig);
    }

    ensureBoardBuilt();
    isBoardActive = true;
    hideLoginScreenOverlay();
    homeScreen?.classList.remove("active");
    gameHud?.classList.add("active");
    if (window.LudoBoard3D) window.LudoBoard3D.showBoard(true);
    if (window.LudoEngine) window.LudoEngine.startMatch(cleanConfig);
    if (window.LudoSound) window.LudoSound.playBoardMusic();
    const modeLabelEl = document.getElementById("match-mode-label");
    if (modeLabelEl) modeLabelEl.textContent = isOfflineStandaloneMode ? "LUDO ADDA OFFLINE" : "LUDO ADDA PRO";
    closeModal(true);
    setLockedBoardCamera();
    positionCornerPods();
    syncBoardPlayerPanelsUi();
    applyOfflineHudRestrictions();
    syncMicButtonState();

    const roomIdForVoice = isOnlineSession
      ? String((modeOrConfig && modeOrConfig.roomId) || window.activeOnlineRoom?.roomId || "").trim()
      : "";
    if (roomIdForVoice && window.LudoVoiceChat && typeof window.LudoVoiceChat.joinRoom === "function") {
      window.LudoVoiceChat.joinRoom(roomIdForVoice, { mode: modeOrConfig?.mode || "" }).catch(() => {});
    } else if (window.LudoVoiceChat && typeof window.LudoVoiceChat.leaveRoom === "function") {
      window.LudoVoiceChat.leaveRoom().catch(() => {});
    }
  }

  function exitToLobby() {
    if (window.LudoVoiceChat && typeof window.LudoVoiceChat.leaveRoom === "function") {
      window.LudoVoiceChat.leaveRoom().catch(() => {});
    }
    isBoardActive = false;
    window.activeOnlineRoom = null;
    applyOfflineHudRestrictions();
    syncMicButtonState();
    gameHud?.classList.remove("active");

    if (isOfflineStandaloneMode) {
      openOfflineSetupModal();
      return;
    }

    homeScreen?.classList.add("active");
    if (window.LudoBoard3D) window.LudoBoard3D.showBoard(false);
    if (window.LudoSound) window.LudoSound.playLobbyMusic();
    camera.position.set(0, 4.5, 9.5);
    camera.lookAt(0, 0, 0);
  }

  syncMicButtonState();

  // =========================================================
  // AUTO LOGIN, FIREBASE PERSISTENCE, GUEST UPGRADE & LOGOUT
  // =========================================================
  const GUEST_UID_STORAGE_KEY = "ludo_adda_permanent_guest_uid";
  const GUEST_PROFILE_STORAGE_KEY = "ludo_adda_permanent_guest_profile";
  const LOGOUT_FLAG_STORAGE_KEY = "ludo_adda_explicit_logout_flag";

  function ensureStartupOverlaysExist() {
    if (!document.getElementById("royal-auth-loading-screen")) {
      const loader = document.createElement("div");
      loader.id = "royal-auth-loading-screen";
      loader.style.cssText =
        "position:fixed;inset:0;z-index:9999;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;background:radial-gradient(circle at top,#10234a 0%,#070b19 72%);color:#f8fafc;font-family:inherit;";
      loader.innerHTML = `
        <div style="font-size:2.4rem;">🎲</div>
        <div style="font-weight:900;font-size:1.1rem;letter-spacing:1px;color:#fde047;">LUDO ADDA PRO</div>
        <div id="royal-auth-loading-msg" style="font-size:0.78rem;color:#cbd5e1;">Checking session...</div>
      `;
      document.body.appendChild(loader);
    }

    if (!document.getElementById("royal-login-screen")) {
      const loginEl = document.createElement("div");
      loginEl.id = "royal-login-screen";
      loginEl.className = "hidden";
      loginEl.style.cssText =
        "position:fixed;inset:0;z-index:9990;display:none;flex-direction:column;align-items:center;justify-content:center;padding:20px;background:radial-gradient(circle at top,#112652 0%,#070b19 75%);color:#f8fafc;font-family:inherit;";
      loginEl.innerHTML = `
        <div style="width:100%;max-width:380px;background:rgba(13,23,46,0.95);border:1.5px solid rgba(250,204,21,0.45);border-radius:20px;padding:22px 18px;display:flex;flex-direction:column;gap:12px;box-shadow:0 18px 40px rgba(0,0,0,0.65);">
          <div style="text-align:center;">
            <div style="font-size:2.1rem;line-height:1.1;">👑🎲</div>
            <div style="font-weight:950;font-size:1.25rem;color:#fde047;letter-spacing:0.8px;margin-top:4px;">LUDO ADDA PRO</div>
            <div style="font-size:0.74rem;color:#94a3b8;margin-top:2px;">Sign in once for automatic login</div>
          </div>

          <button type="button" id="btn-auth-google" style="width:100%;padding:12px 14px;border-radius:12px;border:1px solid rgba(255,255,255,0.2);background:#1e293b;color:#f8fafc;font-weight:800;font-size:0.86rem;cursor:pointer;display:flex;align-items:center;justify-content:center;gap:8px;">
            <span>🔵</span><span>Continue with Google</span>
          </button>

          <button type="button" id="btn-auth-facebook" style="width:100%;padding:12px 14px;border-radius:12px;border:1px solid rgba(96,165,250,0.35);background:#172554;color:#eff6ff;font-weight:800;font-size:0.86rem;cursor:pointer;display:flex;align-items:center;justify-content:center;gap:8px;">
            <span>📘</span><span>Continue with Facebook</span>
          </button>

          <button type="button" id="btn-auth-guest" style="width:100%;padding:12px 14px;border-radius:12px;border:1.5px solid #facc15;background:linear-gradient(135deg,#f59e0b,#d97706);color:#090d16;font-weight:950;font-size:0.86rem;cursor:pointer;display:flex;align-items:center;justify-content:center;gap:8px;">
            <span>⚡</span><span>Play as Guest (Instant)</span>
          </button>

          <div style="height:1px;background:rgba(148,163,184,0.2);margin:2px 0;"></div>

          <button type="button" id="btn-auth-offline-only" style="width:100%;padding:12px 14px;border-radius:12px;border:1px solid rgba(250,204,21,0.5);background:rgba(15,23,42,0.9);color:#fde047;font-weight:800;font-size:0.84rem;cursor:pointer;display:flex;align-items:center;justify-content:center;gap:8px;">
            <span>🎲</span><span>Play Offline Without Account</span>
          </button>

          <div id="royal-login-error-msg" style="font-size:0.74rem;color:#fca5a5;text-align:center;min-height:16px;"></div>
        </div>
      `;
      document.body.appendChild(loginEl);
    }
  }

  function showAuthLoadingScreen(msg = "Checking session...") {
    ensureStartupOverlaysExist();
    const loader = document.getElementById("royal-auth-loading-screen");
    const msgEl = document.getElementById("royal-auth-loading-msg");
    if (msgEl) msgEl.textContent = msg;
    if (loader) loader.style.display = "flex";
  }

  function hideAuthLoadingScreen() {
    const loader = document.getElementById("royal-auth-loading-screen");
    if (loader) loader.style.display = "none";
  }

  function hideAnyExternalLoginModal() {
    const candidates = document.querySelectorAll(
      '[id*="login-modal"], [id*="auth-modal"], [class*="login-modal"], [class*="auth-modal"], [class*="login-overlay"], [class*="auth-overlay"]'
    );
    candidates.forEach((el) => {
      if (el.id === "royal-login-screen") return;
      const txt = String(el.textContent || "").toLowerCase();
      if (txt.includes("continue with google") || txt.includes("play as guest")) {
        el.classList.add("hidden");
        el.style.display = "none";
      }
    });
  }

  function showLoginScreenOverlay(errText = "") {
    ensureStartupOverlaysExist();
    hideAuthLoadingScreen();
    isOfflineStandaloneMode = false;
    homeScreen?.classList.remove("active");
    gameHud?.classList.remove("active");
    if (window.LudoBoard3D) window.LudoBoard3D.showBoard(false);

    const loginEl = document.getElementById("royal-login-screen");
    const errEl = document.getElementById("royal-login-error-msg");
    if (errEl) errEl.textContent = errText || "";
    if (loginEl) {
      loginEl.classList.remove("hidden");
      loginEl.style.display = "flex";
    }
  }

  function hideLoginScreenOverlay() {
    const loginEl = document.getElementById("royal-login-screen");
    if (loginEl) {
      loginEl.classList.add("hidden");
      loginEl.style.display = "none";
    }
    hideAnyExternalLoginModal();
  }

  function showAuthenticatedHomeScreen() {
    isOfflineStandaloneMode = false;
    hideAuthLoadingScreen();
    hideLoginScreenOverlay();
    if (!isBoardActive) {
      gameHud?.classList.remove("active");
      homeScreen?.classList.add("active");
      if (window.LudoBoard3D) window.LudoBoard3D.showBoard(false);
    }
    syncHeaderProfileFromState();
  }

  function syncHeaderProfileFromState() {
    const prof = window.currentRoyalProfile || {};
    const nameEl = document.getElementById("display-name");
    const coinEl = document.getElementById("coin-balance");
    const gemEl = document.getElementById("gem-balance");
    const avBox = document.getElementById("player-avatar-box");

    if (nameEl && prof.name) nameEl.textContent = String(prof.name);
    if (coinEl && typeof prof.coins === "number") coinEl.textContent = Math.max(0, Math.floor(prof.coins)).toLocaleString();
    const gemsVal = prof.gems ?? prof.diamonds;
    if (gemEl && typeof gemsVal === "number") gemEl.textContent = Math.max(0, Math.floor(gemsVal)).toLocaleString();
    if (avBox && prof.avatar) avBox.innerHTML = renderAvatarContent(prof.avatar, "👑");
  }

  function loadSavedGuestAccount() {
    try {
      const savedUid = String(localStorage.getItem(GUEST_UID_STORAGE_KEY) || "").trim();
      const rawProf = localStorage.getItem(GUEST_PROFILE_STORAGE_KEY);
      if (!savedUid) return null;
      const parsedProf = rawProf ? JSON.parse(rawProf) : {};
      return {
        uid: savedUid,
        profile: {
          uid: savedUid,
          name: parsedProf?.name || "Guest Player",
          avatar: parsedProf?.avatar || "👑",
          coins: typeof parsedProf?.coins === "number" ? parsedProf.coins : 1000,
          gems: typeof parsedProf?.gems === "number" ? parsedProf.gems : 0,
          friends: parsedProf?.friends && typeof parsedProf.friends === "object" ? parsedProf.friends : {},
          stats: parsedProf?.stats && typeof parsedProf.stats === "object" ? parsedProf.stats : {},
          isGuest: true,
          ...(parsedProf && typeof parsedProf === "object" ? parsedProf : {})
        }
      };
    } catch (_) {
      return null;
    }
  }

  function persistGuestAccount(uid, profilePatch = {}) {
    const cleanUid = String(uid || "").trim();
    if (!cleanUid) return;
    try {
      localStorage.setItem(GUEST_UID_STORAGE_KEY, cleanUid);
      const existing = loadSavedGuestAccount()?.profile || {};
      const merged = {
        ...existing,
        ...(window.currentRoyalProfile || {}),
        ...profilePatch,
        uid: cleanUid,
        isGuest: true
      };
      localStorage.setItem(GUEST_PROFILE_STORAGE_KEY, JSON.stringify(merged));
      window.currentRoyalProfile = merged;
    } catch (_) {}
  }

  window.addEventListener("ludo-profile-updated", () => {
    const curUid = getCurrentUserIdSafe();
    const guestSaved = loadSavedGuestAccount();
    if (window.currentRoyalProfile?.isGuest || (guestSaved && curUid === guestSaved.uid)) {
      persistGuestAccount(guestSaved?.uid || curUid, window.currentRoyalProfile || {});
    }
    syncHeaderProfileFromState();
  });

  window.addEventListener("ludo-wallet-updated", (e) => {
    const detail = e?.detail || {};
    const guestSaved = loadSavedGuestAccount();
    if (window.currentRoyalProfile?.isGuest && guestSaved?.uid) {
      persistGuestAccount(guestSaved.uid, {
        ...(typeof detail.coins === "number" ? { coins: detail.coins } : {}),
        ...(typeof detail.gems === "number" ? { gems: detail.gems, diamonds: detail.gems } : {})
      });
    }
  });

  async function configureFirebaseAuthPersistence() {
    if (typeof firebase === "undefined" || !firebase.auth) return null;
    const authInst = window.auth || firebase.auth();
    try {
      if (firebase.auth.Auth && firebase.auth.Auth.Persistence && typeof authInst.setPersistence === "function") {
        await authInst.setPersistence(firebase.auth.Auth.Persistence.LOCAL);
      }
    } catch (_) {}
    return authInst;
  }

  async function handleSignInWithProvider(providerType) {
    const errEl = document.getElementById("royal-login-error-msg");
    if (errEl) errEl.textContent = "";
    try {
      localStorage.removeItem(LOGOUT_FLAG_STORAGE_KEY);
    } catch (_) {}

    if (providerType === "google" && typeof window.__royalSignInGoogle === "function") {
      const r = await window.__royalSignInGoogle();
      if (r && r.ok === false) {
        if (errEl) errEl.textContent = r.error || "Google sign-in failed.";
        return;
      }
      showAuthenticatedHomeScreen();
      return;
    }

    if (providerType === "facebook" && typeof window.__royalSignInFacebook === "function") {
      const r = await window.__royalSignInFacebook();
      if (r && r.ok === false) {
        if (errEl) errEl.textContent = r.error || "Facebook sign-in failed.";
        return;
      }
      showAuthenticatedHomeScreen();
      return;
    }

    const authInst = await configureFirebaseAuthPersistence();
    if (!authInst || typeof authInst.signInWithPopup !== "function" || typeof firebase === "undefined") {
      if (errEl) errEl.textContent = "Firebase provider sign-in is not configured in this build.";
      return;
    }

    const provider = providerType === "facebook"
      ? new firebase.auth.FacebookAuthProvider()
      : new firebase.auth.GoogleAuthProvider();

    try {
      const cred = await authInst.signInWithPopup(provider);
      const u = cred?.user || authInst.currentUser;
      if (u) {
        window.currentRoyalUser = u;
        window.currentRoyalProfile = {
          ...(window.currentRoyalProfile || {}),
          uid: u.uid,
          name: u.displayName || window.currentRoyalProfile?.name || "Royal Player",
          avatar: u.photoURL || window.currentRoyalProfile?.avatar || "👑",
          isGuest: false
        };
        showAuthenticatedHomeScreen();
      }
    } catch (err) {
      if (errEl) errEl.textContent = err?.message || "Sign-in cancelled or failed.";
    }
  }

  async function handleGuestSignIn() {
    const errEl = document.getElementById("royal-login-error-msg");
    if (errEl) errEl.textContent = "";
    try {
      localStorage.removeItem(LOGOUT_FLAG_STORAGE_KEY);
    } catch (_) {}

    const existingGuest = loadSavedGuestAccount();

    if (typeof window.__royalSignInGuest === "function") {
      const r = await window.__royalSignInGuest(existingGuest?.uid || "");
      if (r && r.ok === false) {
        if (errEl) errEl.textContent = r.error || "Guest login failed.";
        return;
      }
      const resolvedUid = r?.uid || getCurrentUserIdSafe() || existingGuest?.uid || `guest_${Date.now()}`;
      persistGuestAccount(resolvedUid, existingGuest?.profile || window.currentRoyalProfile || {});
      showAuthenticatedHomeScreen();
      return;
    }

    const authInst = await configureFirebaseAuthPersistence();
    if (authInst && typeof authInst.signInAnonymously === "function") {
      try {
        const cred = await authInst.signInAnonymously();
        const u = cred?.user || authInst.currentUser;
        if (u) {
          const finalUid = existingGuest?.uid && existingGuest.uid === u.uid ? existingGuest.uid : u.uid;
          window.currentRoyalUser = u;
          persistGuestAccount(finalUid, {
            ...(existingGuest?.profile || {}),
            uid: finalUid,
            isGuest: true
          });
          showAuthenticatedHomeScreen();
          return;
        }
      } catch (_) {}
    }

    const fallbackUid = existingGuest?.uid || `guest_${Math.random().toString(36).slice(2, 10)}_${Date.now()}`;
    window.currentRoyalUser = { uid: fallbackUid, isAnonymous: true };
    persistGuestAccount(fallbackUid, existingGuest?.profile || {});
    showAuthenticatedHomeScreen();
  }

  async function linkGuestAccountWithProvider(providerType) {
    const uid = getCurrentUserIdSafe();
    if (!uid) {
      showToast("⚠️ Sign in first to link an account.");
      return { ok: false };
    }

    if (providerType === "google" && typeof window.__royalLinkGuestWithGoogle === "function") {
      return await window.__royalLinkGuestWithGoogle();
    }
    if (providerType === "facebook" && typeof window.__royalLinkGuestWithFacebook === "function") {
      return await window.__royalLinkGuestWithFacebook();
    }

    const authInst = await configureFirebaseAuthPersistence();
    const fbUser = authInst?.currentUser;
    if (!fbUser || typeof fbUser.linkWithPopup !== "function" || typeof firebase === "undefined") {
      return { ok: false, error: "Firebase account linking is not available." };
    }

    const provider = providerType === "facebook"
      ? new firebase.auth.FacebookAuthProvider()
      : new firebase.auth.GoogleAuthProvider();

    try {
      const res = await fbUser.linkWithPopup(provider);
      const linkedUser = res?.user || authInst.currentUser;
      const updatedProfile = {
        ...(window.currentRoyalProfile || {}),
        uid: linkedUser?.uid || uid,
        name: linkedUser?.displayName || window.currentRoyalProfile?.name || "Royal Player",
        avatar: linkedUser?.photoURL || window.currentRoyalProfile?.avatar || "👑",
        isGuest: false
      };
      window.currentRoyalProfile = updatedProfile;
      try {
        localStorage.setItem(GUEST_PROFILE_STORAGE_KEY, JSON.stringify(updatedProfile));
      } catch (_) {}
      if (typeof window.__royalUpdateProfile === "function") {
        await window.__royalUpdateProfile(updatedProfile).catch(() => {});
      }
      syncHeaderProfileFromState();
      return { ok: true };
    } catch (err) {
      const code = String(err?.code || "");
      if (code === "auth/credential-already-in-use" || code === "auth/provider-already-linked" || code === "auth/account-exists-with-different-credential") {
        return { ok: false, error: "This account is already linked or in use. Your Guest data remains safe." };
      }
      return { ok: false, error: err?.message || "Unable to link account." };
    }
  }

  async function performAppLogout() {
    try {
      localStorage.setItem(LOGOUT_FLAG_STORAGE_KEY, "1");
    } catch (_) {}

    if (window.LudoVoiceChat && typeof window.LudoVoiceChat.leaveRoom === "function") {
      await window.LudoVoiceChat.leaveRoom().catch(() => {});
    }

    if (window.currentRoyalProfile?.isGuest) {
      const gUid = getCurrentUserIdSafe() || loadSavedGuestAccount()?.uid || "";
      if (gUid) persistGuestAccount(gUid, window.currentRoyalProfile || {});
    }

    if (typeof window.__royalSignOut === "function") {
      await window.__royalSignOut().catch(() => {});
    } else if (typeof firebase !== "undefined" && firebase.auth) {
      const authInst = window.auth || firebase.auth();
      if (typeof authInst.signOut === "function") {
        await authInst.signOut().catch(() => {});
      }
    }

    window.currentRoyalUser = null;
    isBoardActive = false;
    window.activeOnlineRoom = null;
    closeModal(true);
    showLoginScreenOverlay("");
    showToast("Logged out. Your saved data is safe.");
  }

  function wireLoginScreenButtons() {
    ensureStartupOverlaysExist();
    document.getElementById("btn-auth-google")?.addEventListener("click", () => {
      if (window.LudoSound) window.LudoSound.click();
      handleSignInWithProvider("google");
    });
    document.getElementById("btn-auth-facebook")?.addEventListener("click", () => {
      if (window.LudoSound) window.LudoSound.click();
      handleSignInWithProvider("facebook");
    });
    document.getElementById("btn-auth-guest")?.addEventListener("click", () => {
      if (window.LudoSound) window.LudoSound.click();
      handleGuestSignIn();
    });
    const handleOfflineSetupFromLogin = (e) => {
      if (e) {
        e.preventDefault();
        e.stopImmediatePropagation();
      }
      if (window.LudoSound) window.LudoSound.click();
      openOfflineModeFromLogin();
    };
    document.getElementById("btn-auth-offline-only")?.addEventListener("click", handleOfflineSetupFromLogin, true);
    document.addEventListener("click", (e) => {
      const target = e.target.closest("button, a, [role='button']");
      if (!target) return;
      const txt = String(target.textContent || "").toLowerCase().replace(/\s+/g, " ").trim();
      if (target.id === "btn-auth-offline-only" || txt.includes("play offline without account")) {
        handleOfflineSetupFromLogin(e);
      }
    }, true);
  }

  wireLoginScreenButtons();

  async function runStartupSessionCheck() {
    showAuthLoadingScreen("Loading LUDO ADDA PRO...");
    let loggedOutExplicitly = false;
    try {
      loggedOutExplicitly = localStorage.getItem(LOGOUT_FLAG_STORAGE_KEY) === "1";
    } catch (_) {}

    const savedGuest = !loggedOutExplicitly ? loadSavedGuestAccount() : null;
    const authInst = await configureFirebaseAuthPersistence();

    if (authInst && typeof authInst.onAuthStateChanged === "function") {
      let settled = false;
      const finishCheck = (fbUser) => {
        if (settled) return;
        settled = true;
        if (fbUser && fbUser.uid && !loggedOutExplicitly) {
          window.currentRoyalUser = fbUser;
          if (fbUser.isAnonymous && savedGuest && savedGuest.uid === fbUser.uid) {
            window.currentRoyalProfile = { ...savedGuest.profile, uid: fbUser.uid, isGuest: true };
          } else {
            window.currentRoyalProfile = {
              ...(window.currentRoyalProfile || {}),
              uid: fbUser.uid,
              name: fbUser.displayName || window.currentRoyalProfile?.name || "Royal Player",
              avatar: fbUser.photoURL || window.currentRoyalProfile?.avatar || "👑",
              isGuest: Boolean(fbUser.isAnonymous)
            };
          }
          showAuthenticatedHomeScreen();
          return;
        }

        if (savedGuest && savedGuest.uid) {
          window.currentRoyalUser = { uid: savedGuest.uid, isAnonymous: true };
          window.currentRoyalProfile = savedGuest.profile;
          showAuthenticatedHomeScreen();
          return;
        }

        const existingName = String(document.getElementById("display-name")?.textContent || "").trim();
        if (!loggedOutExplicitly && existingName && existingName.toLowerCase() !== "guest") {
          const fallbackUid = `auto_guest_${existingName.toLowerCase().replace(/[^a-z0-9]/g, "_") || "player"}`;
          window.currentRoyalUser = { uid: fallbackUid, isAnonymous: true };
          persistGuestAccount(fallbackUid, { name: existingName, isGuest: true });
          showAuthenticatedHomeScreen();
          return;
        }

        showLoginScreenOverlay("");
      };

      const timeoutGuard = setTimeout(() => {
        finishCheck(authInst.currentUser || null);
      }, 1500);

      authInst.onAuthStateChanged((u) => {
        clearTimeout(timeoutGuard);
        finishCheck(u || null);
      });
      return;
    }

    if (savedGuest && savedGuest.uid) {
      window.currentRoyalUser = { uid: savedGuest.uid, isAnonymous: true };
      window.currentRoyalProfile = savedGuest.profile;
      showAuthenticatedHomeScreen();
      return;
    }

    const existingName = String(document.getElementById("display-name")?.textContent || "").trim();
    if (!loggedOutExplicitly && existingName && existingName.toLowerCase() !== "guest") {
      const fallbackUid = `auto_guest_${existingName.toLowerCase().replace(/[^a-z0-9]/g, "_") || "player"}`;
      window.currentRoyalUser = { uid: fallbackUid, isAnonymous: true };
      persistGuestAccount(fallbackUid, { name: existingName, isGuest: true });
      showAuthenticatedHomeScreen();
      return;
    }

    showLoginScreenOverlay("");
  }

  runStartupSessionCheck();

  const modalOverlay = document.getElementById("modal-overlay");
  const modalTitle = document.getElementById("modal-title");
  const modalBody = document.getElementById("modal-body");

  let matchFoundCountdownTimer = null;
  let matchFoundUnsubscribe = null;
  let matchFoundHasStarted = false;
  let activeProfileModalSyncCleanup = null;
  let privateRoomUnsubscribe = null;
  let privateRoomInvitesUnsubscribe = null;
  let privateRoomLaunchedMatch = false;
  let activeLoungeRoomUnsub = null;
  let activeLoungeChatUnsub = null;
  let activeLoungeRoomsListUnsub = null;

  function cleanupPublicLoungeUiSubs() {
    if (typeof activeLoungeRoomUnsub === "function") {
      activeLoungeRoomUnsub();
      activeLoungeRoomUnsub = null;
    }
    if (typeof activeLoungeChatUnsub === "function") {
      activeLoungeChatUnsub();
      activeLoungeChatUnsub = null;
    }
    if (typeof activeLoungeRoomsListUnsub === "function") {
      activeLoungeRoomsListUnsub();
      activeLoungeRoomsListUnsub = null;
    }
  }

  function cleanupPrivateRoomSubscription() {
    if (typeof privateRoomUnsubscribe === "function") {
      privateRoomUnsubscribe();
      privateRoomUnsubscribe = null;
    }
    if (typeof privateRoomInvitesUnsubscribe === "function") {
      privateRoomInvitesUnsubscribe();
      privateRoomInvitesUnsubscribe = null;
    }
    if (window.LudoTextChat && typeof window.LudoTextChat.unmountRoomChat === "function") {
      window.LudoTextChat.unmountRoomChat();
    }
    privateRoomLaunchedMatch = false;
  }

  function clearMatchFoundCountdown() {
    if (matchFoundCountdownTimer) {
      clearInterval(matchFoundCountdownTimer);
      matchFoundCountdownTimer = null;
    }
    if (typeof matchFoundUnsubscribe === "function") {
      matchFoundUnsubscribe();
      matchFoundUnsubscribe = null;
    }
    matchFoundHasStarted = false;
  }

  function forceModalScrollTop(targetEl = modalBody) {
    const resetAllScrolls = () => {
      if (targetEl) targetEl.scrollTop = 0;
      const bodyEl = modalOverlay?.querySelector(".modal-card .modal-body");
      if (bodyEl) bodyEl.scrollTop = 0;
      const cardEl = modalOverlay?.querySelector(".modal-card");
      if (cardEl) cardEl.scrollTop = 0;
      const wrapEl = modalOverlay?.querySelector("#game-rooms-topup-panel");
      if (wrapEl) wrapEl.scrollTop = 0;
      modalOverlay?.querySelectorAll("*").forEach((el) => {
        if (el.scrollTop > 0 && el.scrollHeight > el.clientHeight) {
          el.scrollTop = 0;
        }
      });
    };

    resetAllScrolls();
    requestAnimationFrame(() => {
      resetAllScrolls();
      requestAnimationFrame(resetAllScrolls);
    });
    [50, 150, 300, 500].forEach((delay) => {
      setTimeout(resetAllScrolls, delay);
    });
  }

  function openModal(title, html) {
    if (typeof activeProfileModalSyncCleanup === "function") {
      activeProfileModalSyncCleanup();
      activeProfileModalSyncCleanup = null;
    }
    if (window.LudoSound) window.LudoSound.click();
    if (modalTitle) modalTitle.textContent = title;
    if (modalBody) {
      modalBody.innerHTML = html;
      forceModalScrollTop(modalBody);
    }
    modalOverlay?.classList.remove("hidden");
  }

  function closeModal(skipMusicRestore = false) {
    if (typeof activeProfileModalSyncCleanup === "function") {
      activeProfileModalSyncCleanup();
      activeProfileModalSyncCleanup = null;
    }
    cleanupPublicLoungeUiSubs();
    cleanupPrivateRoomSubscription();
    clearMatchFoundCountdown();
    if (window.LudoTextChat && typeof window.LudoTextChat.unmountDirectChat === "function") {
      window.LudoTextChat.unmountDirectChat();
    }
    const card = modalOverlay?.querySelector(".modal-card");
    card?.classList.remove("chat-fullscreen-card");
    card?.classList.remove("pvl-fullscreen-card");
    card?.classList.remove("pr-light-3d-card");
    card?.classList.remove("gtu-store-card");
    const modalHeader = document.querySelector(".modal-header, .royal-modal-header, #modal-header");
    const closeBtn = document.getElementById("btn-close-modal");
    if (modalHeader) modalHeader.style.display = "";
    if (closeBtn) closeBtn.style.display = "";
    modalOverlay?.classList.add("hidden");
    if (!skipMusicRestore && window.LudoSound) {
      if (isBoardActive) window.LudoSound.playBoardMusic();
      else window.LudoSound.playLobbyMusic();
    }
  }

  function escapeRoyalHtml(value) {
    return String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function normalizeRoyalColor(rawColor, idx = 0, maxPlayers = 2) {
    const allowed = maxPlayers === 4
      ? ["red", "green", "yellow", "blue"]
      : ["red", "yellow"];
    const c = String(rawColor || "").toLowerCase().trim();
    if (["red", "green", "yellow", "blue"].includes(c)) return c;
    return allowed[idx] || "red";
  }

  function render3DAvatarMarkup(player, colorKey) {
    const avatarUrl = typeof player?.avatar === "string" ? player.avatar.trim() : "";
    const crownBadge = player?.isHost
      ? `<span class="mf-avatar-3d-crown" aria-hidden="true">👑</span>`
      : "";

    if (avatarUrl) {
      return `
        <div class="mf-avatar-3d-wrap">
          ${crownBadge}
          <div class="mf-avatar-ring">
            <div class="mf-avatar-inner">
              <img src="${escapeRoyalHtml(avatarUrl)}" alt="${escapeRoyalHtml(player?.name || "Player")}" referrerpolicy="no-referrer" />
            </div>
          </div>
        </div>
      `;
    }

    return `
      <div class="mf-avatar-3d-wrap">
        ${crownBadge}
        <div class="mf-avatar-ring">
          <div class="mf-avatar-inner" data-crest-color="${escapeRoyalHtml(colorKey)}">
            <span class="mf-avatar-crest" aria-hidden="true">
              <svg viewBox="0 0 48 48" fill="none">
                <path d="M24 5L38 11V23C38 32.5 31.8 40.4 24 43C16.2 40.4 10 32.5 10 23V11L24 5Z" fill="currentColor" fill-opacity="0.22" stroke="currentColor" stroke-width="2.4"/>
                <path d="M15 28L17.5 18L24 23L30.5 18L33 28H15Z" fill="#fde047" stroke="#fef08a" stroke-width="1.3" stroke-linejoin="round"/>
                <circle cx="24" cy="33" r="2.6" fill="#fffbeb"/>
              </svg>
            </span>
          </div>
        </div>
      </div>
    `;
  }

  function renderMatchFoundPlayerCard(player, index, maxPlayers) {
    const colorKey = normalizeRoyalColor(player?.color, index, maxPlayers);
    const colorLabel = colorKey.toUpperCase();
    const safeName = escapeRoyalHtml(player?.name || "Player");
    const isReady = Boolean(player?.ready);
    const levelText = typeof player?.level === "number" && player.level > 0
      ? `LVL ${player.level}`
      : (player?.tier ? escapeRoyalHtml(player.tier) : "");

    return `
      <div class="mf-player-card ${isReady ? "is-ready" : ""}" data-color="${escapeRoyalHtml(colorKey)}">
        ${render3DAvatarMarkup(player, colorKey)}
        <div class="mf-player-name">${safeName}</div>
        <div class="mf-player-meta">
          <span class="mf-meta-pill mf-color-pill" data-player-color="${escapeRoyalHtml(colorKey)}">${escapeRoyalHtml(colorLabel)}</span>
          ${levelText ? `<span class="mf-meta-pill">${levelText}</span>` : ""}
          <span class="mf-ready-tag ${isReady ? "ready-yes" : ""}">${isReady ? "READY" : "WAITING"}</span>
        </div>
      </div>
    `;
  }

  function showMatchFoundScreen(matchData, modeLabel, selectedMode, onComplete) {
    clearMatchFoundCountdown();

    const maxPlayers = matchData?.maxPlayers === 4 || selectedMode === "online-4p" ? 4 : 2;
    const rawPlayers = Array.isArray(matchData?.matchedPlayers)
      ? matchData.matchedPlayers
      : Object.values(matchData?.players || {}).filter((p) => p && p.uid);
    let players = rawPlayers.slice(0, maxPlayers);

    if (players.length < maxPlayers) return;

    const currentUid = window.auth?.currentUser?.uid || getCurrentUserIdSafe() || null;
    const totalSeconds = 5;
    let secondsLeft = totalSeconds;
    let countdownStarted = false;

    const modalHeader = document.querySelector(".modal-header, .royal-modal-header, #modal-header");
    const closeBtn = document.getElementById("btn-close-modal");
    if (modalHeader) modalHeader.style.display = "none";
    if (closeBtn) closeBtn.style.display = "none";

    const buildArenaMarkup = (list) => {
      if (maxPlayers === 4) {
        const topTwo = list.slice(0, 2);
        const bottomTwo = list.slice(2, 4);
        return `
          <div class="mf-arena-4p">
            <div class="mf-grid-4p">
              ${topTwo.map((p, idx) => renderMatchFoundPlayerCard(p, idx, 4)).join("")}
            </div>
            <div class="mf-vs-badge" aria-label="VS">VS</div>
            <div class="mf-grid-4p">
              ${bottomTwo.map((p, idx) => renderMatchFoundPlayerCard(p, idx + 2, 4)).join("")}
            </div>
          </div>
        `;
      }

      return `
        <div class="mf-arena-2p">
          ${renderMatchFoundPlayerCard(list[0], 0, 2)}
          <div class="mf-vs-badge" aria-label="VS">VS</div>
          ${renderMatchFoundPlayerCard(list[1], 1, 2)}
        </div>
      `;
    };

    const triggerStartMatch = async () => {
      if (matchFoundHasStarted) return;
      matchFoundHasStarted = true;
      if (matchFoundCountdownTimer) {
        clearInterval(matchFoundCountdownTimer);
        matchFoundCountdownTimer = null;
      }
      if (typeof matchFoundUnsubscribe === "function") {
        matchFoundUnsubscribe();
        matchFoundUnsubscribe = null;
      }
      if (modalHeader) modalHeader.style.display = "";
      if (closeBtn) closeBtn.style.display = "";

      if (matchData?.roomId && window.LudoOnlineRoom && typeof window.LudoOnlineRoom.startOnlineRoomMatch === "function") {
        await window.LudoOnlineRoom.startOnlineRoomMatch(matchData.roomId).catch(() => {});
      }

      const finalMatch = {
        ...matchData,
        maxPlayers,
        matchedPlayers: players
      };
      window.activeOnlineRoom = finalMatch;

      if (typeof onComplete === "function") {
        onComplete(finalMatch);
      }
    };

    const updateReadyAndTimerState = () => {
      const readyCount = players.filter((p) => Boolean(p?.ready)).length;
      const allReady = players.length >= maxPlayers && readyCount === maxPlayers;

      const me = currentUid ? players.find((p) => p.uid === currentUid) : null;
      const iAmReady = Boolean(me?.ready);

      const readyBtn = document.getElementById("mf-ready-btn");
      const readySummary = document.getElementById("mf-ready-summary");
      const labelEl = document.getElementById("mf-countdown-label");
      const timerEl = document.getElementById("mf-countdown-value");
      const barEl = document.getElementById("mf-countdown-bar");

      if (readyBtn) {
        readyBtn.disabled = !currentUid;
        readyBtn.classList.toggle("is-ready-state", iAmReady);
        readyBtn.textContent = iAmReady ? "✓ READY" : "READY";
      }

      if (readySummary) {
        readySummary.textContent = allReady
          ? `All ${maxPlayers}/${maxPlayers} players ready! Starting match...`
          : `Ready players: ${readyCount}/${maxPlayers}`;
      }

      if (allReady && !countdownStarted) {
        countdownStarted = true;
        secondsLeft = totalSeconds;
        if (labelEl) labelEl.textContent = "ALL PLAYERS READY — STARTING IN";
        if (timerEl) timerEl.textContent = `${secondsLeft}s`;
        if (barEl) barEl.style.width = "100%";

        matchFoundCountdownTimer = setInterval(() => {
          secondsLeft -= 1;
          const clamped = Math.max(0, secondsLeft);
          if (timerEl) timerEl.textContent = `${clamped}s`;
          if (barEl) {
            const pct = Math.max(0, Math.min(100, (clamped / totalSeconds) * 100));
            barEl.style.width = `${pct}%`;
          }
          if (secondsLeft <= 0) {
            triggerStartMatch();
          }
        }, 1000);
      } else if (!allReady) {
        if (matchFoundCountdownTimer) {
          clearInterval(matchFoundCountdownTimer);
          matchFoundCountdownTimer = null;
        }
        countdownStarted = false;
        secondsLeft = totalSeconds;
        if (labelEl) labelEl.textContent = "WAITING FOR ALL PLAYERS TO BE READY";
        if (timerEl) timerEl.textContent = `${totalSeconds}s`;
        if (barEl) barEl.style.width = "100%";
      }
    };

    const renderScreen = () => {
      openModal(
        "",
        `
        <div class="match-found-screen" id="match-found-screen">
          <h2 class="mf-banner-title">MATCH FOUND!</h2>
          <div class="mf-mode-badge">${escapeRoyalHtml(modeLabel || (maxPlayers === 4 ? "ONLINE 4P LIVE" : "ONLINE 2P LIVE"))}</div>
          ${buildArenaMarkup(players)}
          <div class="mf-ready-action-wrap">
            <button type="button" class="mf-ready-btn" id="mf-ready-btn">READY</button>
            <div class="mf-ready-summary" id="mf-ready-summary"></div>
          </div>
          <div class="mf-countdown-box">
            <div class="mf-countdown-label" id="mf-countdown-label">WAITING FOR ALL PLAYERS TO BE READY</div>
            <div class="mf-countdown-value" id="mf-countdown-value">${totalSeconds}s</div>
            <div class="mf-countdown-track" aria-hidden="true">
              <div class="mf-countdown-bar" id="mf-countdown-bar"></div>
            </div>
          </div>
        </div>
        `
      );

      const readyBtn = document.getElementById("mf-ready-btn");
      if (readyBtn) {
        readyBtn.addEventListener("click", async () => {
          if (!currentUid || matchFoundHasStarted) return;
          if (window.LudoSound) window.LudoSound.click();

          const me = players.find((p) => p.uid === currentUid);
          const nextReady = !Boolean(me?.ready);

          players = players.map((p) => (p.uid === currentUid ? { ...p, ready: nextReady } : p));
          renderScreen();

          if (matchData?.roomId && window.LudoOnlineRoom && typeof window.LudoOnlineRoom.setPlayerReady === "function") {
            await window.LudoOnlineRoom.setPlayerReady(matchData.roomId, nextReady).catch((err) => {
              showToast(err?.message || "Unable to update ready status");
            });
          }
        });
      }

      updateReadyAndTimerState();
    };

    renderScreen();

    if (matchData?.roomId && window.LudoOnlineRoom && typeof window.LudoOnlineRoom.subscribeToRoom === "function") {
      matchFoundUnsubscribe = window.LudoOnlineRoom.subscribeToRoom(matchData.roomId, (roomState) => {
        if (matchFoundHasStarted || !roomState) return;
        const updatedList = Array.isArray(roomState.matchedPlayers)
          ? roomState.matchedPlayers.slice(0, maxPlayers)
          : Object.values(roomState.players || {}).filter((p) => p && p.uid).slice(0, maxPlayers);

        if (updatedList.length >= maxPlayers) {
          players = updatedList;
          renderScreen();
        }

        if (roomState.status === "playing") {
          triggerStartMatch();
        }
      });
    }
  }

  document.getElementById("btn-close-modal")?.addEventListener("click", () => {
    if (window.LudoSound) window.LudoSound.click();
    closeModal(false);
  });

  function openOfflineSetupModal() {
    if (window.LudoSound) window.LudoSound.playSetupMusic();

    const slotState = { red: "human", green: "ai", yellow: "ai", blue: "ai" };
    let selectedPresetId = "p-1v3";

    const presets = [
      { id: "p-1v3",   icon: "🤖", label: "1 Player + 3 AI",   title: "1P + 3 AI",       slots: { red: "human", green: "ai",    yellow: "ai",    blue: "ai" } },
      { id: "p-2v2",   icon: "⚔️", label: "2 Players + 2 AI",  title: "2P + 2 AI",       slots: { red: "human", green: "ai",    yellow: "human", blue: "ai" } },
      { id: "p-3v1",   icon: "🛡️", label: "3 Players + 1 AI",  title: "3P + 1 AI",       slots: { red: "human", green: "human", yellow: "human", blue: "ai" } },
      { id: "p-pass2", icon: "👥", label: "2 Friends Offline", title: "2 Friends",       slots: { red: "human", green: "off",   yellow: "human", blue: "off" } },
      { id: "p-pass3", icon: "👑", label: "3 Friends Offline", title: "3 Friends",       slots: { red: "human", green: "human", yellow: "human", blue: "off" } },
      { id: "p-pass4", icon: "🏰", label: "4 Friends Offline", title: "4 Friends",       slots: { red: "human", green: "human", yellow: "human", blue: "human" } }
    ];

    const slotColors = [
      { key: "red",    dot: "#ef4444", text: "#ff5a5f", name: "RED" },
      { key: "green",  dot: "#22c55e", text: "#4ade80", name: "GREEN" },
      { key: "yellow", dot: "#facc15", text: "#facc15", name: "YELLOW" },
      { key: "blue",   dot: "#38bdf8", text: "#38bdf8", name: "BLUE" }
    ];

    openModal("🎲 LUDO ADDA OFFLINE MODE", `
      <div class="royal-section-title">⚡ QUICK MODES</div>
      <div class="quick-modes-grid">
        ${presets.map((p) => `
          <button type="button" class="quick-mode-card" id="${p.id}" data-mode="${p.id}">
            <span class="qm-icon">${p.icon}</span>
            <span>${p.label}</span>
          </button>
        `).join("")}
      </div>

      <div class="royal-section-title">🎭 CUSTOM PLAYER SLOTS</div>
      <div class="slot-list">
        ${slotColors.map((sc) => `
          <div class="slot-row">
            <div class="slot-color-info" style="color:${sc.text};">
              <span class="slot-dot" style="background:${sc.dot};"></span>
              <span>${sc.name}</span>
            </div>
            <div class="role-switch-group" data-slot="${sc.key}">
              <button type="button" class="role-pill slot-role-btn" data-slot-color="${sc.key}" data-role="human">Human</button>
              <button type="button" class="role-pill slot-role-btn" data-slot-color="${sc.key}" data-role="ai">AI</button>
              <button type="button" class="role-pill slot-role-btn" data-slot-color="${sc.key}" data-role="off">OFF</button>
            </div>
          </div>
        `).join("")}
      </div>

      <button type="button" class="golden-start-btn" id="btn-start-custom-offline">
        <span>🎲</span>
        <span>START OFFLINE GAME</span>
      </button>

      ${isOfflineStandaloneMode ? `
        <button type="button" class="pr-back-btn" id="btn-offline-back-to-login" style="margin-top:8px;">
          ← Back to Login Screen
        </button>
      ` : ""}
    `);

    document.getElementById("btn-offline-back-to-login")?.addEventListener("click", () => {
      closeModal(true);
      showLoginScreenOverlay("");
    });

    function refreshSetupUI() {
      presets.forEach((p) => {
        const el = document.getElementById(p.id);
        if (el) {
          const isSel = p.id === selectedPresetId;
          el.classList.toggle("selected-preset", isSel);
          el.classList.toggle("active", isSel);
          el.classList.toggle("selected", isSel);
        }
      });

      slotColors.forEach((sc) => {
        const container = modalBody?.querySelector(`[data-slot="${sc.key}"]`);
        if (!container) return;
        container.querySelectorAll(".role-pill").forEach((btn) => {
          const isRole = btn.dataset.role === slotState[sc.key];
          btn.classList.toggle("active", isRole);
          btn.classList.toggle("selected", isRole);
        });
      });

      syncOfflineSetupSelectionUi(modalBody, selectedPresetId, slotState);
    }

    modalBody?.querySelectorAll(".role-pill").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (window.LudoSound) window.LudoSound.click();
        selectedPresetId = "";
        const colorKey = btn.dataset.slotColor || btn.parentElement?.dataset?.slot;
        if (!colorKey) return;
        slotState[colorKey] = btn.dataset.role;
        refreshSetupUI();
      });
    });

    presets.forEach((p) => {
      const btn = document.getElementById(p.id);
      if (btn) {
        btn.addEventListener("click", () => {
          if (window.LudoSound) window.LudoSound.click();
          selectedPresetId = p.id;
          Object.assign(slotState, p.slots);
          refreshSetupUI();
        });
      }
    });

    document.getElementById("btn-start-custom-offline")?.addEventListener("click", () => {
      const entries = Object.values(slotState);
      const humans = entries.filter((r) => r === "human").length;
      const ais = entries.filter((r) => r === "ai").length;
      const total = humans + ais;

      if (total < 2) {
        showToast("⚠️ Select at least 2 active players!");
        return;
      }
      if (humans === 0) {
        showToast("⚠️ Select at least 1 Human player!");
        return;
      }

      const activePreset = presets.find((p) => p.id === selectedPresetId);
      const title = activePreset
        ? activePreset.title
        : (ais === 0 ? `${humans} Friends` : `${humans}P + ${ais} AI`);

      enter3DBoard(title, { ...slotState, online: false, offlineStandalone: isOfflineStandaloneMode });
    });

    refreshSetupUI();
  }

  window.openOfflineSetupModal = openOfflineSetupModal;

  document.getElementById("btn-offline-ludo")?.addEventListener("click", openOfflineSetupModal);
  document.getElementById("btn-play-offline")?.addEventListener("click", openOfflineSetupModal);

  document.addEventListener("click", (e) => {
    if (e.target.closest("#modal-overlay, #royal-login-screen")) return;
    const triggerEl = e.target.closest("button, a, [role='button'], .mode-card, .lobby-btn");
    if (!triggerEl) return;
    const idOrAttr = `${triggerEl.id || ""} ${triggerEl.dataset?.mode || ""} ${triggerEl.dataset?.action || ""}`.toLowerCase();
    const labelText = String(triggerEl.textContent || "").toLowerCase().replace(/\s+/g, " ").trim();
    if (
      idOrAttr.includes("offline-ludo") ||
      idOrAttr.includes("offline_ludo") ||
      labelText.includes("offline ludo")
    ) {
      e.preventDefault();
      e.stopImmediatePropagation();
      openOfflineSetupModal();
    }
  }, true);

  const privateChatState = {
    selectedPeerUid: "",
    selectedPeerName: "",
    peerOnline: false,
    emojiBarOpen: false,
    menuOpen: false,
    renderedIdsByPeer: {}
  };

  function getKnownFriendsList() {
    const me = window.LudoTextChat?.resolveUid?.() || window.currentRoyalUser?.uid || "";
    const fromChatApi = typeof window.LudoTextChat?.getAcceptedFriends === "function"
      ? window.LudoTextChat.getAcceptedFriends()
      : [];

    if (Array.isArray(fromChatApi) && fromChatApi.length > 0) {
      const filtered = fromChatApi.filter((f) => f && f.uid && f.uid !== me && !f.blocked);
      filtered.sort((a, b) => Number(Boolean(b.online)) - Number(Boolean(a.online)));
      return filtered;
    }

    const rawFriends = window.currentRoyalProfile?.friends;
    const list = [];
    if (rawFriends && typeof rawFriends === "object" && !Array.isArray(rawFriends)) {
      Object.entries(rawFriends).forEach(([uid, info], idx) => {
        if (!uid || uid === me) return;
        const accepted = typeof info === "object"
          ? (info?.status === "accepted" || info?.accepted === true || !info?.status)
          : Boolean(info);
        if (!accepted) return;
        const nm = typeof info === "object" ? (info?.name || info?.displayName) : "";
        list.push({
          uid,
          name: nm || `Friend ${idx + 1}`,
          avatar: (typeof info === "object" && info?.avatar) || "👑",
          online: false,
          unread: 0
        });
      });
    }
    return list;
  }

  function formatMessageTime(ts) {
    if (!ts) return "";
    const d = new Date(Number(ts));
    if (Number.isNaN(d.getTime())) return "";
    return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  }

  function appendPrivateMessageBubble(msg) {
    const box = document.getElementById("chat-messages-box");
    const peerUid = privateChatState.selectedPeerUid;
    if (!box || !msg || !peerUid) return;

    const me = window.LudoTextChat?.resolveUid?.() || "";
    const isMine = Boolean(me && msg.senderUid === me);
    const isForCurrentPeer =
      msg.peerUid === peerUid ||
      msg.senderUid === peerUid ||
      (isMine && (!msg.recipientUid || msg.recipientUid === peerUid));

    if (!isForCurrentPeer) return;

    if (!privateChatState.renderedIdsByPeer[peerUid]) {
      privateChatState.renderedIdsByPeer[peerUid] = new Set();
    }
    const dedupeKey = msg.id || `${msg.senderUid}_${msg.createdAt}_${msg.text}`;
    if (privateChatState.renderedIdsByPeer[peerUid].has(dedupeKey)) return;
    privateChatState.renderedIdsByPeer[peerUid].add(dedupeKey);

    const emptyNote = box.querySelector(".chat-empty-note");
    if (emptyNote) emptyNote.remove();

    const bubbleRow = document.createElement("div");
    bubbleRow.className = `chat-bubble-row ${isMine ? "right" : "left"}`;
    bubbleRow.innerHTML = `
      <div class="chat-bubble ${isMine ? "mine" : "peer"}">
        <div class="chat-bubble-text">${escapeRoyalHtml(msg.text || "")}</div>
        <div class="chat-bubble-time">${escapeRoyalHtml(formatMessageTime(msg.createdAt))}</div>
      </div>
    `;
    box.appendChild(bubbleRow);
    box.scrollTop = box.scrollHeight;
  }

  function updatePrivatePresenceUi(online) {
    privateChatState.peerOnline = Boolean(online);
    const dot = document.getElementById("chat-peer-dot");
    const label = document.getElementById("chat-peer-status-text");
    if (dot) dot.classList.toggle("online", privateChatState.peerOnline);
    if (label) label.textContent = privateChatState.peerOnline ? "Online" : "Offline";
  }

  async function mountSelectedFriendChat() {
    const chatApi = window.LudoTextChat;
    const box = document.getElementById("chat-messages-box");
    const peerUid = privateChatState.selectedPeerUid;

    if (box) {
      box.innerHTML = `<div class="chat-empty-note" style="color:#94a3b8;font-size:0.74rem;text-align:center;padding:14px;">${
        peerUid ? "Loading conversation..." : "Select a friend from the list to open private chat."
      }</div>`;
    }

    if (!peerUid || !chatApi) {
      updatePrivatePresenceUi(false);
      return;
    }

    privateChatState.renderedIdsByPeer[peerUid] = new Set();
    const status = await chatApi.getPeerOnlineStatus?.(peerUid);
    updatePrivatePresenceUi(Boolean(status?.online));
    await chatApi.mountDirectChat(peerUid);
  }

  async function sendPrivateTextValue(rawText) {
    const api = window.LudoTextChat;
    const text = String(rawText || "").trim();
    if (!text || !api) return false;
    if (!privateChatState.selectedPeerUid) {
      showToast("Select a friend first.");
      return false;
    }
    const senderName = window.currentRoyalProfile?.name || document.getElementById("display-name")?.textContent || "Player";
    const res = await api.sendDirectMessage(text, privateChatState.selectedPeerUid, senderName);
    if (!res.ok) {
      showToast(res.error || "Cannot send message.");
      return false;
    }
    return true;
  }

  async function openPrivateChatModal() {
    if (isOfflineStandaloneMode) return;
    const friends = getKnownFriendsList();
    if (privateChatState.selectedPeerUid && !friends.some((f) => f.uid === privateChatState.selectedPeerUid)) {
      privateChatState.selectedPeerUid = "";
      privateChatState.selectedPeerName = "";
    }

    const hasSelectedFriend = Boolean(privateChatState.selectedPeerUid);
    if (!hasSelectedFriend) {
      privateChatState.emojiBarOpen = false;
      privateChatState.menuOpen = false;
    }

    const activeFriend = friends.find((f) => f.uid === privateChatState.selectedPeerUid);
    const peerName = activeFriend?.name || privateChatState.selectedPeerName || "Select Friend";
    const emojis = window.LudoTextChat?.getQuickEmojis?.() || ["😀", "😂", "😍", "🔥", "👑"];
    const quickPhrases = ["Wow!", "Well Played!", "Lucky 6!", "Let's play!"];
    const isBlocked = hasSelectedFriend
      ? Boolean(window.LudoTextChat?.isUserBlocked?.(privateChatState.selectedPeerUid))
      : false;

    openModal("💬 PRIVATE CHAT", `
      <div class="chat-ui-wrap" id="ludo-private-chat-ui">
        <div class="royal-section-title" style="margin-bottom:2px;">Friends</div>
        <div class="chat-friends-strip" id="chat-friends-list">
          ${friends.length > 0
            ? friends.map((f) => {
              const isSelected = f.uid === privateChatState.selectedPeerUid;
              const isOnline = isSelected ? privateChatState.peerOnline : Boolean(f.online);
              const unreadCount = isSelected ? 0 : Math.max(0, Number(f.unread || 0) || 0);
              return `
              <button type="button" class="chat-friend-chip ${isSelected ? "active" : ""}" data-peer-uid="${escapeRoyalHtml(f.uid)}" data-peer-name="${escapeRoyalHtml(f.name)}">
                <span class="chat-status-dot ${isOnline ? "online" : ""}"></span>
                <span>${escapeRoyalHtml(f.name)}</span>
                ${unreadCount > 0 ? `<span class="chat-chip-unread">${unreadCount > 99 ? "99+" : unreadCount}</span>` : ""}
              </button>
            `;
            }).join("")
            : `<span style="font-size:0.72rem;color:#94a3b8;">No accepted friends available for chat.</span>`
          }
        </div>

        <div class="chat-thread-bar">
          <div class="chat-thread-peer">
            <span class="chat-status-dot ${hasSelectedFriend && privateChatState.peerOnline ? "online" : ""}" id="chat-peer-dot"></span>
            <div>
              <div id="chat-peer-name">${escapeRoyalHtml(peerName)}</div>
              <div style="font-size:0.65rem;color:#94a3b8;" id="chat-peer-status-text">${hasSelectedFriend ? (privateChatState.peerOnline ? "Online" : "Offline") : "Offline"}</div>
            </div>
          </div>

          <div class="chat-menu-wrap">
            <button type="button" class="chat-three-dot-btn" id="btn-chat-three-dot" aria-label="More options" ${!hasSelectedFriend ? "disabled" : ""}>⋮</button>
            <div class="chat-three-dot-menu ${hasSelectedFriend && privateChatState.menuOpen ? "" : "hidden"}" id="chat-three-dot-menu">
              <button type="button" class="chat-menu-item" id="btn-chat-block">${isBlocked ? "Unblock User" : "Block User"}</button>
              <button type="button" class="chat-menu-item danger" id="btn-chat-report">Report User</button>
            </div>
          </div>
        </div>

        <div class="chat-messages-box" id="chat-messages-box"></div>

        ${hasSelectedFriend ? `
          <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px;">
            ${quickPhrases.map((qp) => `
              <button type="button" class="chat-quick-phrase-btn" data-quick="${escapeRoyalHtml(qp)}" style="font-size:0.7rem;padding:4px 8px;border-radius:999px;border:1px solid rgba(250,204,21,0.3);background:#1e293b;color:#f8fafc;cursor:pointer;">
                ${escapeRoyalHtml(qp)}
              </button>
            `).join("")}
          </div>

          <div class="chat-emoji-bar ${privateChatState.emojiBarOpen ? "" : "hidden"}" id="chat-emoji-bar">
            ${emojis.map((em) => `<button type="button" class="chat-emoji-btn" data-emoji="${escapeRoyalHtml(em)}">${escapeRoyalHtml(em)}</button>`).join("")}
          </div>

          <div class="chat-composer-row" id="chat-composer-row">
            <button type="button" class="chat-emoji-toggle-btn" id="btn-chat-emoji-toggle" aria-label="Emojis">😊</button>
            <input type="text" class="chat-text-input" id="chat-message-input" maxlength="300" placeholder="Write a message..." />
            <button type="button" class="chat-send-btn" id="btn-chat-send">Send</button>
          </div>
        ` : ""}
      </div>
    `);

    modalOverlay?.querySelector(".modal-card")?.classList.add("chat-fullscreen-card");

    modalBody?.querySelectorAll(".chat-friend-chip").forEach((chip) => {
      chip.addEventListener("click", () => {
        if (window.LudoSound) window.LudoSound.click();
        privateChatState.selectedPeerUid = chip.dataset.peerUid || "";
        privateChatState.selectedPeerName = chip.dataset.peerName || "";
        privateChatState.menuOpen = false;
        privateChatState.emojiBarOpen = false;
        openPrivateChatModal();
      });
    });

    document.getElementById("btn-chat-three-dot")?.addEventListener("click", (e) => {
      e.stopPropagation();
      if (!privateChatState.selectedPeerUid) return;
      privateChatState.menuOpen = !privateChatState.menuOpen;
      document.getElementById("chat-three-dot-menu")?.classList.toggle("hidden", !privateChatState.menuOpen);
    });

    document.getElementById("btn-chat-block")?.addEventListener("click", async () => {
      const target = privateChatState.selectedPeerUid;
      const api = window.LudoTextChat;
      if (!target || !api) return;
      privateChatState.menuOpen = false;
      if (api.isUserBlocked?.(target)) {
        const res = await api.unblockUser(target);
        if (res.ok) showToast("User unblocked.");
      } else {
        const res = await api.blockUser(target);
        if (res.ok) showToast("User blocked.");
      }
      openPrivateChatModal();
    });

    document.getElementById("btn-chat-report")?.addEventListener("click", async () => {
      const target = privateChatState.selectedPeerUid;
      const api = window.LudoTextChat;
      if (!target || !api) return;
      privateChatState.menuOpen = false;
      const res = await api.reportUser(target, "Reported from private chat");
      if (res.ok) {
        showToast("Report submitted.");
      } else {
        showToast(res.error || "Unable to submit report.");
      }
      document.getElementById("chat-three-dot-menu")?.classList.add("hidden");
    });

    document.getElementById("btn-chat-emoji-toggle")?.addEventListener("click", () => {
      privateChatState.emojiBarOpen = !privateChatState.emojiBarOpen;
      document.getElementById("chat-emoji-bar")?.classList.toggle("hidden", !privateChatState.emojiBarOpen);
    });

    modalBody?.querySelectorAll(".chat-emoji-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const inp = document.getElementById("chat-message-input");
        if (!inp) return;
        inp.value = `${inp.value}${btn.dataset.emoji || ""}`.slice(0, 300);
        inp.focus();
      });
    });

    modalBody?.querySelectorAll(".chat-quick-phrase-btn").forEach((btn) => {
      btn.addEventListener("click", async () => {
        if (window.LudoSound) window.LudoSound.click();
        await sendPrivateTextValue(btn.dataset.quick || "");
      });
    });

    const handleSendPrivate = async () => {
      const inp = document.getElementById("chat-message-input");
      if (!inp) return;
      const ok = await sendPrivateTextValue(inp.value);
      if (ok) inp.value = "";
    };

    document.getElementById("btn-chat-send")?.addEventListener("click", handleSendPrivate);
    document.getElementById("chat-message-input")?.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        handleSendPrivate();
      }
    });

    await mountSelectedFriendChat();
  }

  function openFriendsCenterModal() {
    if (window.LudoSound) window.LudoSound.click();
    const myUid = getCurrentUserIdSafe();
    if (!myUid) {
      showToast("Please sign in first (Guest / Google / Facebook)");
      return;
    }

    const friends = getKnownFriendsList();

    openModal("👥 FRIENDS", `
      <div class="pr-panel-wrap" id="royal-friends-center-panel">
        <div class="royal-section-title">ADD FRIEND BY UID</div>
        <div style="display:flex;gap:6px;">
          <input
            type="text"
            class="royal-input"
            id="input-add-friend-uid"
            maxlength="40"
            placeholder="Enter Player UID..."
            style="font-size:0.8rem;text-align:left;letter-spacing:0.3px;"
          />
          <button type="button" class="royal-claim-btn" id="btn-send-friend-req" style="white-space:nowrap;">+ Add</button>
        </div>

        <div class="royal-section-title" style="margin-top:4px;">YOUR FRIENDS (${friends.length})</div>
        <div class="pr-invite-list" id="royal-friends-list-box">
          ${friends.length > 0
            ? friends.map((f) => `
                <div class="pr-invite-row">
                  <div class="pr-slot-left" style="cursor:pointer;" data-open-friend-uid="${escapeRoyalHtml(f.uid)}" data-open-friend-name="${escapeRoyalHtml(f.name)}">
                    <div class="pr-slot-avatar">${renderAvatarBadgeHtml(f.avatar, "👑")}</div>
                    <div>
                      <div class="pr-slot-name">${escapeRoyalHtml(f.name)}</div>
                      <div class="pr-slot-sub" style="display:flex;align-items:center;gap:5px;">
                        <span class="chat-status-dot ${f.online ? "online" : ""}"></span>
                        <span>${f.online ? "Online" : "Offline"}</span>
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    class="royal-copy-btn btn-friend-direct-chat"
                    data-chat-uid="${escapeRoyalHtml(f.uid)}"
                    data-chat-name="${escapeRoyalHtml(f.name)}"
                  >💬 Chat</button>
                </div>
              `).join("")
            : `<div style="text-align:center;color:#94a3b8;font-size:0.78rem;padding:16px;">No friends added yet. Enter a Player UID above to send a request.</div>`
          }
        </div>
      </div>
    `);

    document.getElementById("btn-send-friend-req")?.addEventListener("click", async () => {
      const inp = document.getElementById("input-add-friend-uid");
      const targetUid = String(inp?.value || "").trim();
      if (!targetUid) {
        showToast("Enter a valid Player UID.");
        return;
      }
      if (targetUid === myUid) {
        showToast("Cannot add yourself.");
        return;
      }
      if (window.__royalFriendsApi?.sendFriendRequest) {
        const res = await window.__royalFriendsApi.sendFriendRequest(targetUid);
        showToast(res?.ok ? "✅ Friend request sent!" : (res?.error || "Unable to send friend request."));
        if (res?.ok && inp) inp.value = "";
      } else {
        showToast("Friend request service unavailable.");
      }
    });

    modalBody?.querySelectorAll("[data-open-friend-uid]").forEach((el) => {
      el.addEventListener("click", () => {
        openOtherPlayerProfileModal({
          uid: el.dataset.openFriendUid || "",
          name: el.dataset.openFriendName || "Player"
        });
      });
    });

    modalBody?.querySelectorAll(".btn-friend-direct-chat").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        privateChatState.selectedPeerUid = btn.dataset.chatUid || "";
        privateChatState.selectedPeerName = btn.dataset.chatName || "";
        openPrivateChatModal();
      });
    });
  }

  document.getElementById("nav-friends")?.addEventListener("click", openFriendsCenterModal);

  function bindPrivateChatRealtimeListeners() {
    const api = window.LudoTextChat;
    if (!api) return;

    api.onMessage((msg) => {
      if (msg?.channel === "direct") {
        const modalVisible = modalOverlay && !modalOverlay.classList.contains("hidden");
        if (modalVisible && privateChatState.selectedPeerUid) {
          appendPrivateMessageBubble(msg);
          if (msg.threadId) {
            api.clearUnread?.(`dm:${msg.threadId}`);
          }
        }
      } else if (msg?.channel === "room") {
        const roomChatBox = document.getElementById("pr-room-chat-messages");
        if (roomChatBox && !roomChatBox.classList.contains("hidden")) {
          const emptyEl = roomChatBox.querySelector(".pr-room-chat-empty");
          if (emptyEl) emptyEl.remove();
          const row = document.createElement("div");
          row.className = "pr-room-chat-msg";
          row.innerHTML = `<span class="pr-room-chat-sender">${escapeRoyalHtml(msg.senderName || "Player")}:</span><span>${escapeRoyalHtml(msg.text || "")}</span>`;
          roomChatBox.appendChild(row);
          roomChatBox.scrollTop = roomChatBox.scrollHeight;
        }
      }
    });

    api.onPresenceChange((info) => {
      if (info?.peerUid && info.peerUid === privateChatState.selectedPeerUid) {
        updatePrivatePresenceUi(info.online);
      }
    });

    api.onUnreadChange(({ total }) => {
      const badge = document.getElementById("chat-unread-badge");
      if (!badge) return;
      const count = Number(total) || 0;
      if (count > 0) {
        badge.textContent = count > 99 ? "99+" : String(count);
        badge.classList.remove("hidden");
      } else {
        badge.textContent = "0";
        badge.classList.add("hidden");
      }
    });

    api.onFriendsSync?.(() => {
      const modalVisible = modalOverlay && !modalOverlay.classList.contains("hidden");
      if (modalVisible && document.getElementById("ludo-private-chat-ui")) {
        openPrivateChatModal();
      } else if (modalVisible && document.getElementById("royal-friends-center-panel")) {
        openFriendsCenterModal();
      }
    });
  }

  bindPrivateChatRealtimeListeners();

  window.toggleRoomVoiceMic = async function (roomIdOverride = "") {
    if (isOfflineStandaloneMode) return;
    const explicitRoom = String(roomIdOverride || "").trim().toUpperCase();
    syncMicButtonState();
    const engineState =
      window.LudoEngine && typeof window.LudoEngine.getTurnState === "function"
        ? window.LudoEngine.getTurnState()
        : null;

    const isOfflineOrBot = Boolean(
      !explicitRoom &&
      (!engineState ||
        engineState.online === false ||
        window.activeOnlineRoom?.soloTestMode === true)
    );
    const roomId = explicitRoom || (isBoardActive && !isOfflineOrBot
      ? String(window.activeOnlineRoom?.roomId || "").trim().toUpperCase()
      : "");

    if (!roomId) {
      return;
    }

    const voiceApi = window.LudoVoiceChat;
    if (voiceApi && typeof voiceApi.toggleMic === "function") {
      try {
        const micOn = await voiceApi.toggleMic(roomId);
        syncVoiceChatUiVisuals();
        showToast(micOn ? "🎤 Mic ON" : "🎤 Mic OFF");
      } catch (err) {
        showToast(err?.message || "Mic permission needed");
      }
      return;
    }
    showToast("🎤 Voice chat service unavailable");
  };

  window.addEventListener("ludo-voice-mic-changed", syncVoiceChatUiVisuals);
  window.addEventListener("ludo-voice-speaking-changed", syncVoiceChatUiVisuals);

  const DEFAULT_AUDIO_SETTINGS = Object.freeze({
    masterVolume: 1.0,
    musicEnabled: true,
    musicVolume: 0.45,
    sfxEnabled: true,
    sfxVolume: 0.85,
    voiceVolume: 0.85,
    micMuted: true
  });

  const DEFAULT_AVATAR_PRESETS = ["👑", "🎲", "🦁", "🔥", "⚡", "🛡️"];
  let latestMicPermissionError = "";

  function getAudioPlayerStorageKey() {
    const uid =
      window.auth?.currentUser?.uid ||
      window.currentRoyalUser?.uid ||
      window.currentRoyalProfile?.uid ||
      "guest";
    return `ludo_adda_audio_settings_${String(uid).trim() || "guest"}`;
  }

  function loadPlayerAudioSettings() {
    const base = { ...DEFAULT_AUDIO_SETTINGS };
    try {
      const raw = localStorage.getItem(getAudioPlayerStorageKey());
      if (!raw) return base;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object") return base;
      return {
        masterVolume: typeof parsed.masterVolume === "number" ? Math.min(1, Math.max(0, parsed.masterVolume)) : base.masterVolume,
        musicEnabled: typeof parsed.musicEnabled === "boolean" ? parsed.musicEnabled : base.musicEnabled,
        musicVolume: typeof parsed.musicVolume === "number" ? Math.min(1, Math.max(0, parsed.musicVolume)) : base.musicVolume,
        sfxEnabled: typeof parsed.sfxEnabled === "boolean" ? parsed.sfxEnabled : base.sfxEnabled,
        sfxVolume: typeof parsed.sfxVolume === "number" ? Math.min(1, Math.max(0, parsed.sfxVolume)) : base.sfxVolume,
        voiceVolume: typeof parsed.voiceVolume === "number" ? Math.min(1, Math.max(0, parsed.voiceVolume)) : base.voiceVolume,
        micMuted: typeof parsed.micMuted === "boolean" ? parsed.micMuted : base.micMuted
      };
    } catch (_) {
      return base;
    }
  }

  function savePlayerAudioSettings(settings) {
    try {
      localStorage.setItem(getAudioPlayerStorageKey(), JSON.stringify(settings));
    } catch (_) {}
  }

  function applyVoiceChatVolumeToRuntime(effectiveVoiceVol) {
    const clamped = Math.min(1, Math.max(0, Number(effectiveVoiceVol) || 0));
    const voiceApi = window.LudoVoiceChat;
    if (voiceApi) {
      if (typeof voiceApi.setVolume === "function") {
        try { voiceApi.setVolume(clamped); } catch (_) {}
      } else if (typeof voiceApi.setRemoteVolume === "function") {
        try { voiceApi.setRemoteVolume(clamped); } catch (_) {}
      }
      if (typeof voiceApi.setSpeakerMuted === "function") {
        try { voiceApi.setSpeakerMuted(clamped <= 0); } catch (_) {}
      }
    }

    document.querySelectorAll("audio, video").forEach((el) => {
      if (el.dataset && (el.dataset.voiceTrack === "true" || el.id?.includes("voice") || el.id?.includes("remote"))) {
        el.volume = clamped;
      }
    });
  }

  function applyAudioSettingsToRuntime(settings) {
    const master = Math.min(1, Math.max(0, Number(settings.masterVolume ?? 1)));
    const effectiveMusicVol = Math.min(1, Math.max(0, master * Number(settings.musicVolume ?? 0.45)));
    const effectiveSfxVol = Math.min(1, Math.max(0, master * Number(settings.sfxVolume ?? 0.85)));
    const effectiveVoiceVol = Math.min(1, Math.max(0, master * Number(settings.voiceVolume ?? 0.85)));
    const musicActive = Boolean(settings.musicEnabled) && master > 0;
    const sfxActive = Boolean(settings.sfxEnabled) && master > 0;

    if (window.LudoSound) {
      if (typeof window.LudoSound.setMusicVolume === "function") {
        window.LudoSound.setMusicVolume(effectiveMusicVol);
      }
      if (typeof window.LudoSound.setMusicEnabled === "function") {
        window.LudoSound.setMusicEnabled(musicActive);
      }
      if (typeof window.LudoSound.setSfxVolume === "function") {
        window.LudoSound.setSfxVolume(effectiveSfxVol);
      }
      if (typeof window.LudoSound.setSfxEnabled === "function") {
        window.LudoSound.setSfxEnabled(sfxActive);
      }
      if (musicActive && typeof window.LudoSound.playLobbyMusic === "function" && !isBoardActive) {
        window.LudoSound.playLobbyMusic();
      } else if (musicActive && typeof window.LudoSound.playBoardMusic === "function" && isBoardActive) {
        window.LudoSound.playBoardMusic();
      }
    }

    const muteBtn = document.getElementById("btn-ingame-audio");
    if (muteBtn) {
      const isMutedNow = master <= 0 || (!musicActive && !sfxActive);
      muteBtn.textContent = isMutedNow ? "🔇" : "🔊";
      muteBtn.classList.toggle("is-muted", isMutedNow);
    }

    applyVoiceChatVolumeToRuntime(effectiveVoiceVol);
    window.__royalAudioSettings = { ...settings };
  }

  function toggleBoardQuickMute() {
    const curr = loadPlayerAudioSettings();
    const currentlyMuted = curr.masterVolume <= 0 || (!curr.musicEnabled && !curr.sfxEnabled);
    const next = currentlyMuted
      ? { ...curr, masterVolume: 1.0, musicEnabled: true, sfxEnabled: true }
      : { ...curr, musicEnabled: false, sfxEnabled: false };
    savePlayerAudioSettings(next);
    applyAudioSettingsToRuntime(next);
    showToast(currentlyMuted ? "🔊 Audio Unmuted" : "🔇 Audio Muted");
  }

  async function setMicrophoneMuteState(shouldMute) {
    if (isOfflineStandaloneMode) return { ok: false, muted: true, error: "Offline mode does not use mic." };
    const voiceApi = window.LudoVoiceChat;
    const isOnlineMatch = Boolean(
      isBoardActive &&
      window.LudoEngine &&
      typeof window.LudoEngine.getTurnState === "function" &&
      window.LudoEngine.getTurnState()?.online
    );
    const activeRoomId = window.activeOnlineRoom?.roomId || window.activeVoiceRoom?.roomId || (isOnlineMatch ? "active-match" : null);

    if (shouldMute) {
      latestMicPermissionError = "";
      if (voiceApi && typeof voiceApi.setMuted === "function") {
        await voiceApi.setMuted(true);
      } else if (voiceApi && typeof voiceApi.muteMic === "function") {
        await voiceApi.muteMic();
      } else if (window.localVoiceStream && typeof window.localVoiceStream.getAudioTracks === "function") {
        window.localVoiceStream.getAudioTracks().forEach((t) => { t.enabled = false; });
      }
      return { ok: true, muted: true };
    }

    if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== "function") {
      latestMicPermissionError = "Microphone access is not supported on this device/WebView.";
      return { ok: false, muted: true, error: latestMicPermissionError };
    }

    try {
      if (voiceApi && typeof voiceApi.unmuteMic === "function") {
        await voiceApi.unmuteMic(activeRoomId);
      } else if (voiceApi && typeof voiceApi.setMuted === "function") {
        await voiceApi.setMuted(false, activeRoomId);
      } else {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        window.localVoiceStream = stream;
        stream.getAudioTracks().forEach((t) => { t.enabled = true; });
      }
      latestMicPermissionError = "";
      return { ok: true, muted: false };
    } catch (err) {
      const msg =
        err?.name === "NotAllowedError" || err?.name === "PermissionDeniedError"
          ? "Microphone permission denied. Please allow mic permission in browser/app settings."
          : (err?.message || "Unable to access microphone. Check permission.");
      latestMicPermissionError = msg;
      return { ok: false, muted: true, error: msg };
    }
  }

  function playTestAudioPreview(settings) {
    const master = Math.min(1, Math.max(0, Number(settings.masterVolume ?? 1)));
    const sfxGainLevel = settings.sfxEnabled ? Math.min(1, Math.max(0, master * Number(settings.sfxVolume ?? 0.85))) : 0;

    if (window.LudoSound && settings.sfxEnabled && master > 0) {
      if (typeof window.LudoSound.home === "function") {
        window.LudoSound.home();
        return;
      }
      if (typeof window.LudoSound.click === "function") {
        window.LudoSound.click();
        return;
      }
    }

    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) {
        showToast(sfxGainLevel > 0 ? "🔔 Test Audio Played" : "🔇 SFX or Master Volume is OFF");
        return;
      }
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(587.33, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.18);
      gain.gain.setValueAtTime(Math.max(0.01, sfxGainLevel * 0.25), ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.22);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.23);
      showToast(sfxGainLevel > 0 ? "🔔 Test Audio Played" : "🔇 Audio muted by current setting");
    } catch (_) {
      showToast("🔔 Test Audio Triggered");
    }
  }

  applyAudioSettingsToRuntime(loadPlayerAudioSettings());
  window.addEventListener("ludo-profile-updated", () => {
    applyAudioSettingsToRuntime(loadPlayerAudioSettings());
  });

  function copyTextToClipboard(text, successMsg = "Copied!") {
    const val = String(text || "").trim();
    if (!val) return;
    if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      navigator.clipboard.writeText(val).then(() => showToast(successMsg)).catch(() => {
        showToast(val);
      });
      return;
    }
    showToast(val);
  }

  function getDisplayTenDigitUid(profile = {}, authUid = "") {
    const candidate = String(profile.publicPlayerId || profile.playerUid10 || "").trim();
    if (/^\d{10}$/.test(candidate)) return candidate;
    const digitsOnly = String(authUid || "").replace(/\D/g, "");
    if (digitsOnly.length >= 10) return digitsOnly.slice(0, 10);
    return "";
  }

  function computeStatsFromRealHistory(profile = {}) {
    const history = Array.isArray(profile.matchHistory)
      ? profile.matchHistory
      : (profile.matchHistory && typeof profile.matchHistory === "object"
        ? Object.values(profile.matchHistory)
        : []);

    if (history.length > 0) {
      let totalMatches = 0;
      let totalWins = 0;
      let totalLosses = 0;
      let currentStreak = 0;

      history.forEach((m) => {
        if (!m || typeof m !== "object") return;
        totalMatches += 1;
        const won = Boolean(m.won || m.result === "win");
        if (won) {
          totalWins += 1;
          currentStreak += 1;
        } else {
          totalLosses += 1;
          currentStreak = 0;
        }
      });

      const winRate = totalMatches > 0 ? Math.round((totalWins / totalMatches) * 100) : 0;
      const xp = totalWins * 120 + totalMatches * 25;
      const level = Math.max(1, Math.floor(xp / 250) + 1);
      const xpInLevel = xp % 250;
      const xpPct = Math.min(100, Math.round((xpInLevel / 250) * 100));

      return {
        totalMatches,
        totalWins,
        totalLosses,
        winRate,
        currentStreak,
        xpInLevel,
        xpNeeded: 250,
        xpPct,
        level,
        achievementsCount: Array.isArray(profile.achievements) ? profile.achievements.length : 0,
        badges: Array.isArray(profile.badges) ? profile.badges : []
      };
    }

    const stats = profile.stats || {};
    const totalMatches = Math.max(0, Number(stats.totalMatches ?? stats.matches ?? 0) || 0);
    const totalWins = Math.max(0, Number(stats.totalWins ?? stats.wins ?? 0) || 0);
    const totalLosses = Math.max(0, Number(stats.totalLosses ?? stats.losses ?? Math.max(0, totalMatches - totalWins)) || 0);
    const currentStreak = Math.max(0, Number(stats.currentWinStreak ?? stats.streak ?? 0) || 0);
    const winRate = totalMatches > 0 ? Math.round((totalWins / totalMatches) * 100) : 0;
    const xp = Math.max(0, Number(profile.xp ?? stats.xp ?? 0) || 0);
    const level = Math.max(1, Number(profile.level ?? Math.floor(xp / 250) + 1) || 1);
    const xpInLevel = xp % 250;
    const xpPct = Math.min(100, Math.round((xpInLevel / 250) * 100));

    return {
      totalMatches,
      totalWins,
      totalLosses,
      winRate,
      currentStreak,
      xpInLevel,
      xpNeeded: 250,
      xpPct,
      level,
      achievementsCount: Array.isArray(profile.achievements) ? profile.achievements.length : 0,
      badges: Array.isArray(profile.badges) ? profile.badges : []
    };
  }

  function renderAvatarContent(avatarValue, fallbackIcon = "👑") {
    const val = String(avatarValue || "").trim();
    if (
      val.startsWith("data:image/") ||
      val.startsWith("http://") ||
      val.startsWith("https://") ||
      val.startsWith("./") ||
      val.startsWith("/")
    ) {
      return `<img src="${escapeRoyalHtml(val)}" alt="Avatar" referrerpolicy="no-referrer" />`;
    }
    return escapeRoyalHtml(val || fallbackIcon);
  }

  function openPlayerProfileModal() {
    const authUser = window.auth?.currentUser || window.currentRoyalUser || null;
    if (!authUser || !authUser.uid) {
      showToast("⚠️ Please sign in to view and edit your profile.");
      return;
    }

    const NAME_CHANGE_COST = 499;
    const authUid = String(authUser.uid);
    window.__royalInternalAuthUid = authUid;
    const profile = window.currentRoyalProfile || {};
    const tenDigitUid = getDisplayTenDigitUid(profile, authUid);
    const uidLabelText = tenDigitUid || "Assigning...";
    const currentName = String(profile.name || document.getElementById("display-name")?.textContent || "Royal Player");
    const currentAvatar = String(profile.avatar || "👑");
    const currentCoins = Math.max(
      0,
      Math.floor(Number(profile.coins ?? String(document.getElementById("coin-balance")?.textContent || "0").replace(/,/g, "")) || 0)
    );
    const currentDiamonds = Math.max(
      0,
      Math.floor(Number(profile.gems ?? profile.diamonds ?? String(document.getElementById("gem-balance")?.textContent || "0").replace(/,/g, "")) || 0)
    );
    const hasUsedFreeNameChange = Boolean(profile.nameChangedOnce);
    const st = computeStatsFromRealHistory(profile);
    const isGuestAccount = Boolean(profile.isGuest || authUser.isAnonymous);
    const tierLabel = isGuestAccount ? "Guest" : "Verified";

    openModal("👑 MY PROFILE", `
      <div class="royal-profile-card" id="my-profile-view">
        <div class="royal-profile-hero">
          <div class="royal-avatar-frame" id="my-profile-avatar-preview">${renderAvatarContent(currentAvatar, "👑")}</div>
          <div style="flex:1;min-width:0;">
            <div style="font-weight:900;font-size:0.98rem;color:#f8fafc;">${escapeRoyalHtml(currentName)}</div>
            <div style="font-size:0.74rem;color:#facc15;font-weight:700;">Lvl ${st.level} • ${escapeRoyalHtml(tierLabel)}</div>
            <div class="royal-uid-row">
              <span class="royal-uid-text" id="my-profile-uid-val">UID: ${escapeRoyalHtml(uidLabelText)}</span>
              <button type="button" class="royal-copy-btn" id="btn-copy-my-uid">Copy UID</button>
            </div>
            <div class="royal-xp-track" aria-label="XP Progress">
              <div class="royal-xp-fill" style="width:${st.xpPct}%;"></div>
            </div>
            <div style="font-size:0.66rem;color:#94a3b8;margin-top:3px;">XP: ${st.xpInLevel} / ${st.xpNeeded}</div>
          </div>
        </div>

        ${isGuestAccount ? `
          <div style="background:rgba(30,41,59,0.9);border:1px solid rgba(250,204,21,0.35);border-radius:12px;padding:10px;display:flex;flex-direction:column;gap:6px;">
            <div style="font-size:0.74rem;font-weight:800;color:#fde047;">🔗 Upgrade Guest Account (Keep Gold, Friends &amp; Progress)</div>
            <div style="display:flex;gap:6px;">
              <button type="button" class="royal-copy-btn" id="btn-link-guest-google" style="flex:1;padding:8px;">Link Google</button>
              <button type="button" class="royal-copy-btn" id="btn-link-guest-facebook" style="flex:1;padding:8px;">Link Facebook</button>
            </div>
          </div>
        ` : ""}

        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
          <div class="royal-stat-box">
            <div class="royal-stat-label">GOLD BALANCE</div>
            <div class="royal-stat-val" style="color:#facc15;" id="my-profile-gold-val">🟡 ${currentCoins.toLocaleString()}</div>
          </div>
          <div class="royal-stat-box">
            <div class="royal-stat-label">DIAMOND BALANCE</div>
            <div class="royal-stat-val" style="color:#38bdf8;" id="my-profile-gem-val">💎 ${currentDiamonds.toLocaleString()}</div>
          </div>
        </div>

        <div class="royal-section-title" style="margin-bottom:2px;">📊 GAMING STATISTICS</div>
        <div class="royal-stats-grid">
          <div class="royal-stat-box"><div class="royal-stat-label">MATCHES</div><div class="royal-stat-val">${st.totalMatches}</div></div>
          <div class="royal-stat-box"><div class="royal-stat-label">WINS</div><div class="royal-stat-val" style="color:#4ade80;">${st.totalWins}</div></div>
          <div class="royal-stat-box"><div class="royal-stat-label">LOSSES</div><div class="royal-stat-val" style="color:#f87171;">${st.totalLosses}</div></div>
          <div class="royal-stat-box"><div class="royal-stat-label">WIN RATE</div><div class="royal-stat-val" style="color:#facc15;">${st.winRate}%</div></div>
          <div class="royal-stat-box"><div class="royal-stat-label">WIN STREAK</div><div class="royal-stat-val">${st.currentStreak}</div></div>
          <div class="royal-stat-box"><div class="royal-stat-label">ACHIEVEMENTS</div><div class="royal-stat-val">${st.achievementsCount}</div></div>
        </div>

        <div style="font-size:0.72rem;color:#cbd5e1;">
          <strong>Badges:</strong> ${st.badges.length > 0 ? escapeRoyalHtml(st.badges.join(", ")) : "No badges unlocked yet"}
        </div>

        <div class="royal-section-title" style="margin-bottom:2px;">🖼️ AVATAR SELECTION & UPLOAD</div>
        <div class="royal-avatar-presets" id="my-avatar-presets">
          ${DEFAULT_AVATAR_PRESETS.map((av) => `
            <button type="button" class="royal-avatar-preset-btn" data-preset-avatar="${escapeRoyalHtml(av)}">${escapeRoyalHtml(av)}</button>
          `).join("")}
          <label class="royal-copy-btn" style="display:inline-flex;align-items:center;padding:8px 10px;cursor:pointer;">
            Upload Avatar
            <input type="file" id="input-my-avatar-file" accept="image/*" style="display:none;" />
          </label>
        </div>

        <div class="royal-section-title" style="margin-bottom:2px;">✏️ EDIT DISPLAY NAME</div>
        <input type="text" class="royal-input" id="input-profile-name" maxlength="20" value="${escapeRoyalHtml(currentName)}" style="letter-spacing:0.5px;font-size:0.92rem;text-align:left;" />
        <div style="font-size:0.74rem;color:${hasUsedFreeNameChange ? "#facc15" : "#4ade80"};font-weight:700;">
          ${hasUsedFreeNameChange
            ? `💎 Subsequent name changes cost ${NAME_CHANGE_COST} Diamonds (Available: ${currentDiamonds})`
            : "🎁 First name change is FREE! Subsequent changes cost 499 Diamonds."
          }
        </div>
        <button type="button" class="golden-start-btn" id="btn-save-profile-name">
          <span>${hasUsedFreeNameChange ? "💎" : "💾"}</span>
          <span>${hasUsedFreeNameChange ? `CHANGE NAME (${NAME_CHANGE_COST} 💎)` : "SAVE FREE NAME"}</span>
        </button>
      </div>
    `);

    document.getElementById("btn-link-guest-google")?.addEventListener("click", async (e) => {
      const b = e.currentTarget;
      b.disabled = true;
      const res = await linkGuestAccountWithProvider("google");
      b.disabled = false;
      if (res?.ok) {
        showToast("✅ Guest account linked with Google!");
        openPlayerProfileModal();
      } else {
        showToast(`⚠️ ${res?.error || "Unable to link Google."}`);
      }
    });

    document.getElementById("btn-link-guest-facebook")?.addEventListener("click", async (e) => {
      const b = e.currentTarget;
      b.disabled = true;
      const res = await linkGuestAccountWithProvider("facebook");
      b.disabled = false;
      if (res?.ok) {
        showToast("✅ Guest account linked with Facebook!");
        openPlayerProfileModal();
      } else {
        showToast(`⚠️ ${res?.error || "Unable to link Facebook."}`);
      }
    });

    const handleLiveProfileModalSync = () => {
      const uidEl = document.getElementById("my-profile-uid-val");
      const goldEl = document.getElementById("my-profile-gold-val");
      const gemEl = document.getElementById("my-profile-gem-val");
      const latestProf = window.currentRoyalProfile || {};
      const liveTenDigit = getDisplayTenDigitUid(latestProf, authUid);
      if (uidEl && /^\d{10}$/.test(liveTenDigit)) {
        uidEl.textContent = `UID: ${liveTenDigit}`;
      }
      if (goldEl) {
        const c = Math.max(0, Math.floor(Number(latestProf.coins ?? 0) || 0));
        goldEl.textContent = `🟡 ${c.toLocaleString()}`;
      }
      if (gemEl) {
        const g = Math.max(0, Math.floor(Number(latestProf.gems ?? latestProf.diamonds ?? 0) || 0));
        gemEl.textContent = `💎 ${g.toLocaleString()}`;
      }
    };

    window.addEventListener("ludo-ten-digit-uid-ready", handleLiveProfileModalSync);
    window.addEventListener("ludo-wallet-updated", handleLiveProfileModalSync);
    activeProfileModalSyncCleanup = () => {
      window.removeEventListener("ludo-ten-digit-uid-ready", handleLiveProfileModalSync);
      window.removeEventListener("ludo-wallet-updated", handleLiveProfileModalSync);
    };

    handleLiveProfileModalSync();

    document.getElementById("btn-copy-my-uid")?.addEventListener("click", () => {
      const latestTenDigit = getDisplayTenDigitUid(window.currentRoyalProfile || {}, authUid);
      if (!/^\d{10}$/.test(latestTenDigit)) {
        showToast("⏳ 10-digit Player ID is still being assigned.");
        return;
      }
      copyTextToClipboard(latestTenDigit, "✅ 10-digit UID copied!");
    });

    const persistAvatarForSelf = async (nextAvatar) => {
      const cleanAv = String(nextAvatar || "").trim();
      if (!cleanAv) return;
      const prevAv = String((window.currentRoyalProfile || {}).avatar || currentAvatar);

      window.currentRoyalProfile = {
        ...(window.currentRoyalProfile || {}),
        uid: authUid,
        avatar: cleanAv
      };

      const previewEl = document.getElementById("my-profile-avatar-preview");
      if (previewEl) previewEl.innerHTML = renderAvatarContent(cleanAv, "👑");
      const topBox = document.getElementById("player-avatar-box");
      if (topBox) topBox.innerHTML = renderAvatarContent(cleanAv, "👑");

      if (window.currentRoyalProfile?.isGuest) {
        persistGuestAccount(authUid, { avatar: cleanAv });
      }

      if (typeof window.__royalUpdateProfile === "function") {
        try {
          const res = await window.__royalUpdateProfile({ uid: authUid, avatar: cleanAv });
          if (res && res.ok === false) {
            window.currentRoyalProfile.avatar = prevAv;
            if (previewEl) previewEl.innerHTML = renderAvatarContent(prevAv, "👑");
            if (topBox) topBox.innerHTML = renderAvatarContent(prevAv, "👑");
            showToast(`⚠️ ${res.error || "Failed to save avatar"}`);
            return;
          }
        } catch (_) {}
      }
      showToast("✅ Avatar updated!");
    };

    modalBody?.querySelectorAll("[data-preset-avatar]").forEach((btn) => {
      btn.addEventListener("click", () => persistAvatarForSelf(btn.dataset.presetAvatar || "👑"));
    });

    document.getElementById("input-my-avatar-file")?.addEventListener("change", (e) => {
      const file = e.target?.files?.[0];
      if (!file) return;
      if (file.size > 1500000) {
        showToast("⚠️ Please choose an image smaller than 1.5 MB");
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === "string") {
          persistAvatarForSelf(reader.result);
        }
      };
      reader.readAsDataURL(file);
    });

    document.getElementById("btn-save-profile-name")?.addEventListener("click", async () => {
      const inp = document.getElementById("input-profile-name");
      const nextName = String(inp?.value || "").trim();
      if (!nextName) {
        showToast("⚠️ Enter a valid display name");
        return;
      }
      if (nextName === currentName) {
        showToast("ℹ️ Display name is unchanged");
        return;
      }

      const latestProfile = window.currentRoyalProfile || {};
      const alreadyChanged = Boolean(latestProfile.nameChangedOnce);
      const availableDiamonds = Math.max(
        0,
        Math.floor(Number(latestProfile.gems ?? latestProfile.diamonds ?? currentDiamonds) || 0)
      );

      if (alreadyChanged && availableDiamonds < NAME_CHANGE_COST) {
        showToast(`⚠️ Insufficient Diamonds! Need ${NAME_CHANGE_COST} 💎 to change name.`);
        return;
      }

      const confirmPrompt = alreadyChanged
        ? `Change display name to "${nextName}" for ${NAME_CHANGE_COST} Diamonds?`
        : `Use your one-time FREE name change to set "${nextName}"?`;

      if (!window.confirm(confirmPrompt)) return;

      let nextDiamonds = availableDiamonds;
      if (typeof window.__royalRequestNameChange === "function") {
        const srvRes = await window.__royalRequestNameChange({ uid: authUid, newName: nextName });
        if (!srvRes || !srvRes.ok) {
          showToast(`⚠️ ${srvRes?.error || "Name change rejected by server."}`);
          return;
        }
        if (typeof srvRes.gems === "number") nextDiamonds = Math.max(0, Math.floor(srvRes.gems));
      } else {
        if (alreadyChanged) nextDiamonds = availableDiamonds - NAME_CHANGE_COST;
        if (typeof window.__royalUpdateProfileName === "function") {
          try {
            await window.__royalUpdateProfileName({
              uid: authUid,
              name: nextName,
              gems: nextDiamonds,
              diamonds: nextDiamonds,
              nameChangedOnce: true
            });
          } catch (_) {}
        }
      }

      const updatedProf = {
        ...latestProfile,
        uid: authUid,
        name: nextName,
        gems: nextDiamonds,
        diamonds: nextDiamonds,
        nameChangedOnce: true
      };
      window.currentRoyalProfile = updatedProf;
      if (updatedProf.isGuest) {
        persistGuestAccount(authUid, updatedProf);
      }

      const nameEl = document.getElementById("display-name");
      if (nameEl) nameEl.textContent = nextName;
      const gemEl = document.getElementById("gem-balance");
      if (gemEl) gemEl.textContent = nextDiamonds.toLocaleString();

      showToast(alreadyChanged ? `✅ Name updated (-${NAME_CHANGE_COST} 💎)` : "✅ Free display name saved!");
      closeModal(false);
    });
  }

  function openOtherPlayerProfileModal(peer = {}) {
    const peerUid = String(peer.uid || "").trim();
    const selfUid = String(window.auth?.currentUser?.uid || window.currentRoyalUser?.uid || "").trim();

    if (!peerUid) {
      showToast("ℹ️ Player UID not available.");
      return;
    }
    if (selfUid && peerUid === selfUid) {
      openPlayerProfileModal();
      return;
    }

    const peerTenDigitUid = getDisplayTenDigitUid(peer, peerUid) || peerUid;
    const peerName = String(peer.name || peer.displayName || "Player");
    const peerAvatar = String(peer.avatar || "🛡️");
    const onlineText = peer.online === true ? "🟢 Online" : "⚫ Offline";
    const lastSeenText = peer.lastSeen ? formatTransactionDateTime(peer.lastSeen) : "Privacy restricted";
    const st = computeStatsFromRealHistory(peer);
    const friends = getKnownFriendsList();
    const isFriend = friends.some((f) => f.uid === peerUid);
    const isPending = Boolean(
      peer.requestPending ||
      (Array.isArray(window.currentRoyalProfile?.outgoingRequests) && window.currentRoyalProfile.outgoingRequests.includes(peerUid))
    );
    const hasIncomingRequest = Boolean(
      peer.incomingRequest ||
      (Array.isArray(window.currentRoyalProfile?.incomingRequests) && window.currentRoyalProfile.incomingRequests.includes(peerUid))
    );
    const isBlocked = Boolean(
      window.LudoTextChat?.isUserBlocked?.(peerUid) ||
      (Array.isArray(window.currentRoyalProfile?.blockedUsers) && window.currentRoyalProfile.blockedUsers.includes(peerUid))
    );

    openModal("👤 FRIEND PROFILE", `
      <div class="royal-profile-card" id="friend-profile-view">
        <div class="royal-profile-hero">
          <div class="royal-avatar-frame">${renderAvatarContent(peerAvatar, "🛡️")}</div>
          <div style="flex:1;min-width:0;">
            <div style="font-weight:900;font-size:0.98rem;color:#f8fafc;">${escapeRoyalHtml(peerName)}</div>
            <div style="font-size:0.74rem;color:#facc15;font-weight:700;">Lvl ${st.level} • ${escapeRoyalHtml(onlineText)}</div>
            <div style="font-size:0.68rem;color:#94a3b8;margin-top:2px;">Last Seen: ${escapeRoyalHtml(lastSeenText)}</div>
            <div class="royal-uid-row">
              <span class="royal-uid-text">UID: ${escapeRoyalHtml(peerTenDigitUid)}</span>
              <button type="button" class="royal-copy-btn" id="btn-copy-friend-uid">Copy UID</button>
            </div>
            <div class="royal-xp-track" aria-label="Friend XP Progress">
              <div class="royal-xp-fill" style="width:${st.xpPct}%;"></div>
            </div>
            <div style="font-size:0.66rem;color:#94a3b8;margin-top:3px;">XP: ${st.xpInLevel} / ${st.xpNeeded}</div>
          </div>
        </div>

        <div class="royal-section-title" style="margin-bottom:2px;">📊 GAMING STATISTICS</div>
        <div class="royal-stats-grid">
          <div class="royal-stat-box"><div class="royal-stat-label">MATCHES</div><div class="royal-stat-val">${st.totalMatches}</div></div>
          <div class="royal-stat-box"><div class="royal-stat-label">WINS</div><div class="royal-stat-val" style="color:#4ade80;">${st.totalWins}</div></div>
          <div class="royal-stat-box"><div class="royal-stat-label">LOSSES</div><div class="royal-stat-val" style="color:#f87171;">${st.totalLosses}</div></div>
          <div class="royal-stat-box"><div class="royal-stat-label">WIN RATE</div><div class="royal-stat-val" style="color:#facc15;">${st.winRate}%</div></div>
          <div class="royal-stat-box"><div class="royal-stat-label">WIN STREAK</div><div class="royal-stat-val">${st.currentStreak}</div></div>
          <div class="royal-stat-box"><div class="royal-stat-label">ACHIEVEMENTS</div><div class="royal-stat-val">${st.achievementsCount}</div></div>
        </div>

        <div style="font-size:0.72rem;color:#cbd5e1;">
          <strong>Badges:</strong> ${st.badges.length > 0 ? escapeRoyalHtml(st.badges.join(", ")) : "No badges unlocked yet"}
        </div>

        <div class="royal-action-grid">
          ${hasIncomingRequest && !isFriend
            ? `<button type="button" class="golden-start-btn" id="btn-fp-accept-req" style="padding:10px;font-size:0.78rem;">✓ Accept Request</button>`
            : isFriend
              ? `<button type="button" class="royal-secondary-btn" id="btn-fp-friend-status" disabled>✓ Friends</button>`
              : `<button type="button" class="golden-start-btn" id="btn-fp-add-friend" style="padding:10px;font-size:0.78rem;" ${isPending || isBlocked ? "disabled" : ""}>${isPending ? "⏳ Request Pending" : "+ Add Friend"}</button>`
          }
          <button type="button" class="royal-secondary-btn" id="btn-fp-message" ${isBlocked ? "disabled" : ""}>💬 Message</button>
          <button type="button" class="royal-secondary-btn" id="btn-fp-invite" ${isBlocked ? "disabled" : ""}>🎮 Invite to Game</button>
          <button type="button" class="royal-secondary-btn" id="btn-fp-challenge" ${isBlocked ? "disabled" : ""}>⚔️ Challenge Friend</button>
        </div>

        <div style="display:flex;gap:8px;">
          <button type="button" class="royal-secondary-btn" id="btn-fp-report" style="flex:1;">🚩 Report Player</button>
          <button type="button" class="royal-secondary-btn danger" id="btn-fp-block" style="flex:1;">${isBlocked ? "🔓 Unblock Player" : "🚫 Block Player"}</button>
        </div>
      </div>
    `);

    document.getElementById("btn-copy-friend-uid")?.addEventListener("click", () => {
      copyTextToClipboard(peerTenDigitUid, "✅ UID copied!");
    });

    document.getElementById("btn-fp-add-friend")?.addEventListener("click", async () => {
      if (window.__royalFriendsApi?.sendFriendRequest) {
        const res = await window.__royalFriendsApi.sendFriendRequest(peerUid);
        showToast(res?.ok ? "✅ Friend request sent!" : (res?.error || "Unable to send friend request."));
      } else {
        showToast("ℹ️ Friend request service is not connected.");
      }
    });

    document.getElementById("btn-fp-accept-req")?.addEventListener("click", async () => {
      if (window.__royalFriendsApi?.acceptFriendRequest) {
        const res = await window.__royalFriendsApi.acceptFriendRequest(peerUid);
        showToast(res?.ok ? "✅ Friend request accepted!" : (res?.error || "Unable to accept request."));
      } else {
        showToast("ℹ️ Friend request service is not connected.");
      }
    });

    document.getElementById("btn-fp-message")?.addEventListener("click", () => {
      if (isBlocked) {
        showToast("Unblock this player first to send messages.");
        return;
      }
      if (!isFriend) {
        showToast("Only accepted friends can use Lobby Friends Chat.");
        return;
      }
      privateChatState.selectedPeerUid = peerUid;
      privateChatState.selectedPeerName = peerName;
      openPrivateChatModal();
    });

    document.getElementById("btn-fp-invite")?.addEventListener("click", async () => {
      if (isBlocked) {
        showToast("⚠️ Blocked players cannot receive game invites.");
        return;
      }
      if (window.LudoOnlineRoom?.invitePlayerToGame) {
        const res = await window.LudoOnlineRoom.invitePlayerToGame(peerUid);
        showToast(res?.ok ? `🎮 Game invite sent to ${peerName}` : (res?.error || "Unable to send invite."));
      } else {
        showToast("ℹ️ Game invite backend is not connected yet.");
      }
    });

    document.getElementById("btn-fp-challenge")?.addEventListener("click", async () => {
      if (isBlocked) {
        showToast("⚠️ Blocked players cannot be challenged.");
        return;
      }
      if (window.LudoOnlineRoom?.challengeFriend) {
        const res = await window.LudoOnlineRoom.challengeFriend(peerUid);
        showToast(res?.ok ? `⚔️ Challenge sent to ${peerName}` : (res?.error || "Unable to send challenge."));
      } else {
        showToast("ℹ️ Challenge backend is not connected yet.");
      }
    });

    document.getElementById("btn-fp-report")?.addEventListener("click", async () => {
      const reason = window.prompt("Select/enter report reason (Abuse / Cheating / Spam / Harassment):");
      if (!reason || !String(reason).trim()) return;
      if (window.LudoTextChat?.reportUser) {
        const res = await window.LudoTextChat.reportUser(peerUid, String(reason).trim());
        showToast(res?.ok ? "✅ Report submitted." : (res?.error || "Unable to submit report."));
      } else {
        showToast("ℹ️ Report service is not connected.");
      }
    });

    document.getElementById("btn-fp-block")?.addEventListener("click", async () => {
      const api = window.LudoTextChat;
      if (isBlocked) {
        if (api?.unblockUser) {
          const res = await api.unblockUser(peerUid);
          if (res?.ok) {
            showToast("✅ Player unblocked.");
            openOtherPlayerProfileModal({ ...peer, uid: peerUid, name: peerName });
          } else {
            showToast(res?.error || "Unable to unblock player.");
          }
        } else {
          showToast("ℹ️ Block service is not connected.");
        }
        return;
      }

      if (!window.confirm(`Block ${peerName}? They will not be able to message or invite you.`)) return;
      if (api?.blockUser) {
        const res = await api.blockUser(peerUid);
        if (res?.ok) {
          showToast("🚫 Player blocked.");
          openOtherPlayerProfileModal({ ...peer, uid: peerUid, name: peerName });
        } else {
          showToast(res?.error || "Unable to block player.");
        }
      } else {
        showToast("ℹ️ Block service is not connected.");
      }
    });
  }

  window.openOtherPlayerProfileModal = openOtherPlayerProfileModal;

  function formatTransactionDateTime(ts) {
    const num = Number(ts);
    if (!num) return "Just now";
    const d = new Date(num);
    if (Number.isNaN(d.getTime())) return "Just now";
    return d.toLocaleString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit"
    });
  }

  function renderWalletAndHistoryHtml() {
    const profile = window.currentRoyalProfile || {};
    const coins = Math.max(0, Math.floor(Number(profile.coins ?? 0) || 0));
    const gems = Math.max(0, Math.floor(Number(profile.gems ?? profile.diamonds ?? 0) || 0));
    const txList = Array.isArray(window.__royalWalletTransactions) ? window.__royalWalletTransactions : [];

    const txRowsHtml = txList.length > 0
      ? txList.map((tx) => {
          const isEarn = tx.type !== "spend" && Number(tx.amount || 0) >= 0;
          const absAmt = Math.abs(Math.floor(Number(tx.amount) || 0)).toLocaleString();
          const currIcon = tx.currency === "gems" ? "💎" : "🟡";
          const sign = isEarn ? "+" : "-";
          const label = tx.reason || (isEarn ? "Reward / Earned" : "Spent");
          return `
            <div class="royal-tx-item">
              <div>
                <div class="royal-tx-title">${escapeRoyalHtml(label)}</div>
                <div class="royal-tx-meta">${escapeRoyalHtml(formatTransactionDateTime(tx.createdAt))}</div>
              </div>
              <div class="royal-tx-amount ${isEarn ? "plus" : "minus"}">${sign}${absAmt} ${currIcon}</div>
            </div>
          `;
        }).join("")
      : `<div style="text-align:center;color:#94a3b8;font-size:0.78rem;padding:16px;">No transactions recorded yet.</div>`;

    return `
      <div class="royal-wallet-card">
        <div class="royal-wallet-balances">
          <div class="royal-bal-box">
            <div class="royal-bal-label">GOLD BALANCE</div>
            <div class="royal-bal-val" style="color:#facc15;">🟡 ${coins.toLocaleString()}</div>
          </div>
          <div class="royal-bal-box">
            <div class="royal-bal-label">DIAMOND BALANCE</div>
            <div class="royal-bal-val" style="color:#38bdf8;">💎 ${gems.toLocaleString()}</div>
          </div>
        </div>
        <div class="royal-section-title" style="margin-bottom:6px;">📜 TRANSACTION HISTORY</div>
        <div class="royal-tx-list" id="royal-wallet-tx-list">${txRowsHtml}</div>
      </div>
    `;
  }

  function openRoyalWalletModal() {
    openModal("👛 ROYAL WALLET & HISTORY", renderWalletAndHistoryHtml());
  }

  window.openRoyalWalletModal = openRoyalWalletModal;

  // =========================================================
  // GOLD MATCH LEVEL SELECTION, REWARD CELEBRATION & GOLD HISTORY
  // =========================================================
  const GOLD_LEVEL_OPTIONS = [100, 500, 1000, 5000, 10000, 25000, 50000];
  let selectedGoldMatchLevel = 100;

  function renderGoldLevelSelectorHtml(currentCoins, maxPlayers = 2, chosenLevel = 100) {
    const mult = maxPlayers === 4 ? 4 : 2;
    const bonusPreview = chosenLevel * mult;
    const hasEnough = currentCoins >= chosenLevel;

    return `
      <div class="gm-header-strip">
        <span class="gm-bal-chip">🟡 <span id="gm-live-bal">${currentCoins.toLocaleString()}</span></span>
        <button type="button" class="gm-history-link-btn" id="btn-open-gold-history">History</button>
      </div>

      <div class="pr-light-section-label">GOLD LEVEL</div>
      <div class="gm-levels-grid" id="gm-levels-grid">
        ${GOLD_LEVEL_OPTIONS.map((lvl) => {
          const isSel = lvl === chosenLevel;
          const locked = currentCoins < lvl;
          const winBonus = lvl * mult;
          return `
            <button type="button" class="gm-level-card ${isSel ? "is-selected" : ""} ${locked ? "is-locked" : ""}" data-gold-level="${lvl}">
              <span class="gm-level-amount">🟡 ${lvl.toLocaleString()}</span>
              <span class="gm-level-bonus">Win +${winBonus.toLocaleString()}</span>
            </button>
          `;
        }).join("")}
      </div>

      <div class="gm-preview-panel" id="gm-preview-panel">
        <div class="gm-preview-row"><span>Level</span><strong>${chosenLevel.toLocaleString()}</strong></div>
        <div class="gm-preview-row"><span>${maxPlayers}P Win (${mult}×)</span><strong>+${bonusPreview.toLocaleString()}</strong></div>
        <div class="gm-preview-row"><span>Loss</span><strong>-${chosenLevel.toLocaleString()}</strong></div>
      </div>

      <div class="gm-warning-box ${hasEnough ? "hidden" : ""}" id="gm-insufficient-warning">
        Insufficient Gold Balance!
      </div>
    `;
  }

  function bindGoldLevelSelectorEvents(getMaxPlayersFn, onStateUpdated) {
    document.getElementById("btn-open-gold-history")?.addEventListener("click", () => {
      openGoldMatchHistoryModal();
    });

    modalBody?.querySelectorAll("[data-gold-level]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        if (window.LudoSound) window.LudoSound.click();
        selectedGoldMatchLevel = Number(btn.dataset.goldLevel) || 100;
        const maxP = typeof getMaxPlayersFn === "function" ? getMaxPlayersFn() : 2;
        const balRes = window.LudoGoldMatch?.fetchVerifiedFirebaseGoldBalance
          ? await window.LudoGoldMatch.fetchVerifiedFirebaseGoldBalance()
          : { coins: Number(window.currentRoyalProfile?.coins ?? 0) };
        const liveCoins = Math.max(0, Math.floor(Number(balRes.coins ?? 0) || 0));

        const container = document.getElementById("gm-selector-container");
        if (container) {
          container.innerHTML = renderGoldLevelSelectorHtml(liveCoins, maxP, selectedGoldMatchLevel);
          bindGoldLevelSelectorEvents(getMaxPlayersFn, onStateUpdated);
        }
        if (typeof onStateUpdated === "function") {
          onStateUpdated({
            goldLevel: selectedGoldMatchLevel,
            coins: liveCoins,
            eligible: liveCoins >= selectedGoldMatchLevel
          });
        }
      });
    });
  }

  window.showGoldRewardCelebration = function (res) {
    if (!res || !res.ok) return;
    const old = document.getElementById("gm-reward-celebration");
    if (old) old.remove();
    const banner = document.createElement("div");
    banner.id = "gm-reward-celebration";
    banner.className = "gm-reward-celebration";
    banner.innerHTML = res.isWinner
      ? `<div style="font-weight:950;font-size:0.94rem;color:#fde047;">🏆 WIN +${Number(res.winnerBonus || 0).toLocaleString()} 🟡</div>`
      : `<div style="font-weight:900;font-size:0.88rem;color:#fca5a5;">LOSS -${Number(res.goldLevel || 0).toLocaleString()} 🟡</div>`;
    document.body.appendChild(banner);
    setTimeout(() => banner.remove(), 3500);
  };

  async function openGoldMatchHistoryModal() {
    if (window.LudoSound) window.LudoSound.click();
    openModal("GOLD HISTORY", `<div style="text-align:center;color:#94a3b8;padding:16px;">Loading...</div>`);
    const items = window.LudoGoldMatch?.getGoldMatchHistory
      ? await window.LudoGoldMatch.getGoldMatchHistory()
      : [];

    const rowsHtml = items.length > 0
      ? items.map((h) => {
          const delta = Number(h.goldChange ?? h.rewardAmount ?? 0);
          const isPositive = delta >= 0;
          return `
          <div class="gm-history-card">
            <div>
              <div style="font-size:0.8rem;font-weight:900;color:#f8fafc;">
                ${h.isWinner ? "WIN" : "LOSS"} • ${escapeRoyalHtml(h.matchMode || "2P")} • ${Number(h.selectedGoldLevel || 100).toLocaleString()}
              </div>
              <div style="font-size:0.66rem;color:#94a3b8;margin-top:2px;">
                ${escapeRoyalHtml(h.matchId || "-")} • ${escapeRoyalHtml(formatTransactionDateTime(h.date))}
              </div>
            </div>
            <div style="font-weight:950;color:${isPositive ? "#4ade80" : "#f87171"};font-size:0.86rem;white-space:nowrap;">
              ${isPositive ? "+" : ""}${delta.toLocaleString()} 🟡
            </div>
          </div>
        `;
        }).join("")
      : `<div style="text-align:center;color:#94a3b8;font-size:0.78rem;padding:18px;">No records yet.</div>`;

    openModal("GOLD HISTORY", `<div class="gm-history-list">${rowsHtml}</div>`);
  }

  window.addEventListener("ludo-wallet-updated", (e) => {
    const detail = e?.detail || {};
    const coinEl = document.getElementById("coin-balance");
    const gemEl = document.getElementById("gem-balance");
    if (coinEl && typeof detail.coins === "number") {
      coinEl.textContent = Math.max(0, detail.coins).toLocaleString();
    }
    if (gemEl && typeof detail.gems === "number") {
      gemEl.textContent = Math.max(0, detail.gems).toLocaleString();
    }
  });

  window.addEventListener("ludo-transactions-updated", () => {
    const txBox = document.getElementById("royal-wallet-tx-list");
    if (txBox && modalOverlay && !modalOverlay.classList.contains("hidden")) {
      openRoyalWalletModal();
    }
  });

  document.getElementById("top-profile-card")?.addEventListener("click", openPlayerProfileModal);

  function openAudioSettingsModal() {
    let current = loadPlayerAudioSettings();
    applyAudioSettingsToRuntime(current);

    const masterPct = Math.round(current.masterVolume * 100);
    const bgmPct = Math.round(current.musicVolume * 100);
    const sfxPct = Math.round(current.sfxVolume * 100);
    const voicePct = Math.round(current.voiceVolume * 100);
    const micUnmuted = !current.micMuted;

    openModal("🎵 ROYAL AUDIO SETTINGS", `
      <div class="royal-audio-panel">
        <div class="audio-setting-card">
          <div class="audio-row-top">
            <span>🎚️ Master Volume</span>
            <span class="audio-pct-label" id="label-master-vol">${masterPct}%</span>
          </div>
          <div class="audio-slider-row">
            <input type="range" min="0" max="100" value="${masterPct}" class="royal-slider" id="slider-master-vol" />
          </div>
        </div>

        <div class="audio-setting-card">
          <div class="audio-row-top">
            <span>🎼 Background Music</span>
            <button type="button" class="toggle-pill-btn ${current.musicEnabled ? "on" : "off"}" id="toggle-bgm-btn">
              ${current.musicEnabled ? "ON" : "OFF"}
            </button>
          </div>
          <div class="audio-slider-row">
            <span style="font-size:0.74rem;color:#94a3b8;font-weight:700;">Volume</span>
            <input type="range" min="0" max="100" value="${bgmPct}" class="royal-slider" id="slider-bgm-vol" />
            <span class="audio-pct-label" id="label-bgm-vol">${bgmPct}%</span>
          </div>
        </div>

        <div class="audio-setting-card">
          <div class="audio-row-top">
            <span>🎲 Game Sound Effects</span>
            <button type="button" class="toggle-pill-btn ${current.sfxEnabled ? "on" : "off"}" id="toggle-sfx-btn">
              ${current.sfxEnabled ? "ON" : "OFF"}
            </button>
          </div>
          <div class="audio-slider-row">
            <span style="font-size:0.74rem;color:#94a3b8;font-weight:700;">Volume</span>
            <input type="range" min="0" max="100" value="${sfxPct}" class="royal-slider" id="slider-sfx-vol" />
            <span class="audio-pct-label" id="label-sfx-vol">${sfxPct}%</span>
          </div>
        </div>

        <div class="audio-setting-card">
          <div class="audio-row-top">
            <span>🔊 Voice Chat Volume</span>
            <span class="audio-pct-label" id="label-voice-vol">${voicePct}%</span>
          </div>
          <div class="audio-slider-row">
            <input type="range" min="0" max="100" value="${voicePct}" class="royal-slider" id="slider-voice-vol" />
          </div>
        </div>

        <div class="audio-setting-card">
          <div class="audio-row-top">
            <span>🎙️ Microphone</span>
            <button type="button" class="toggle-pill-btn ${micUnmuted ? "on" : "off"}" id="toggle-mic-mute-btn">
              ${micUnmuted ? "UNMUTED" : "MUTED"}
            </button>
          </div>
          <div class="audio-perm-note" id="audio-mic-status-note">
            ${latestMicPermissionError
              ? escapeRoyalHtml(latestMicPermissionError)
              : "Works in Private Room & Public Gaming Voice Room."
            }
          </div>
        </div>

        <div class="audio-actions-row">
          <button type="button" class="golden-start-btn" id="btn-test-royal-sound">
            <span>🔔</span>
            <span>TEST AUDIO</span>
          </button>
          <button type="button" class="royal-reset-btn" id="btn-reset-audio-settings">
            <span>↺</span>
            <span>RESET</span>
          </button>
        </div>

        <button type="button" class="royal-secondary-btn danger" id="btn-royal-logout" style="width:100%;margin-top:6px;">
          🚪 Logout
        </button>
      </div>
    `);

    document.getElementById("btn-royal-logout")?.addEventListener("click", async () => {
      if (window.LudoSound) window.LudoSound.click();
      await performAppLogout();
    });

    const commitAndSave = (nextPatch) => {
      current = { ...current, ...nextPatch };
      savePlayerAudioSettings(current);
      applyAudioSettingsToRuntime(current);
    };

    document.getElementById("slider-master-vol")?.addEventListener("input", (e) => {
      const pct = Math.min(100, Math.max(0, Number(e.target.value) || 0));
      const lbl = document.getElementById("label-master-vol");
      if (lbl) lbl.textContent = `${pct}%`;
      commitAndSave({ masterVolume: pct / 100 });
    });

    const bgmBtn = document.getElementById("toggle-bgm-btn");
    bgmBtn?.addEventListener("click", () => {
      const nextOn = !current.musicEnabled;
      bgmBtn.textContent = nextOn ? "ON" : "OFF";
      bgmBtn.className = `toggle-pill-btn ${nextOn ? "on" : "off"}`;
      commitAndSave({ musicEnabled: nextOn });
      if (current.sfxEnabled && window.LudoSound?.click) window.LudoSound.click();
    });

    document.getElementById("slider-bgm-vol")?.addEventListener("input", (e) => {
      const pct = Math.min(100, Math.max(0, Number(e.target.value) || 0));
      const lbl = document.getElementById("label-bgm-vol");
      if (lbl) lbl.textContent = `${pct}%`;
      commitAndSave({ musicVolume: pct / 100 });
    });

    const sfxBtn = document.getElementById("toggle-sfx-btn");
    sfxBtn?.addEventListener("click", () => {
      const nextOn = !current.sfxEnabled;
      sfxBtn.textContent = nextOn ? "ON" : "OFF";
      sfxBtn.className = `toggle-pill-btn ${nextOn ? "on" : "off"}`;
      commitAndSave({ sfxEnabled: nextOn });
      if (nextOn && window.LudoSound?.click) window.LudoSound.click();
    });

    document.getElementById("slider-sfx-vol")?.addEventListener("input", (e) => {
      const pct = Math.min(100, Math.max(0, Number(e.target.value) || 0));
      const lbl = document.getElementById("label-sfx-vol");
      if (lbl) lbl.textContent = `${pct}%`;
      commitAndSave({ sfxVolume: pct / 100 });
    });

    document.getElementById("slider-voice-vol")?.addEventListener("input", (e) => {
      const pct = Math.min(100, Math.max(0, Number(e.target.value) || 0));
      const lbl = document.getElementById("label-voice-vol");
      if (lbl) lbl.textContent = `${pct}%`;
      commitAndSave({ voiceVolume: pct / 100 });
    });

    const micBtn = document.getElementById("toggle-mic-mute-btn");
    const micNote = document.getElementById("audio-mic-status-note");
    micBtn?.addEventListener("click", async () => {
      const wantUnmute = Boolean(current.micMuted);
      const res = await setMicrophoneMuteState(!wantUnmute);
      if (!wantUnmute) {
        commitAndSave({ micMuted: true });
        micBtn.textContent = "MUTED";
        micBtn.className = "toggle-pill-btn off";
        if (micNote) micNote.textContent = "Microphone is muted.";
        showToast("🔇 Microphone Muted");
        return;
      }

      if (res.ok) {
        commitAndSave({ micMuted: false });
        micBtn.textContent = "UNMUTED";
        micBtn.className = "toggle-pill-btn on";
        if (micNote) micNote.textContent = "Microphone is active for room voice chat.";
        showToast("🎙️ Microphone Unmuted");
      } else {
        commitAndSave({ micMuted: true });
        micBtn.textContent = "MUTED";
        micBtn.className = "toggle-pill-btn off";
        if (micNote) micNote.textContent = res.error || "Microphone permission required.";
        showToast(`⚠️ ${res.error || "Microphone permission required."}`);
      }
    });

    document.getElementById("btn-test-royal-sound")?.addEventListener("click", () => {
      playTestAudioPreview(current);
    });

    document.getElementById("btn-reset-audio-settings")?.addEventListener("click", async () => {
      await setMicrophoneMuteState(true).catch(() => {});
      const resetVal = { ...DEFAULT_AUDIO_SETTINGS };
      savePlayerAudioSettings(resetVal);
      applyAudioSettingsToRuntime(resetVal);
      showToast("↺ Default audio settings restored");
      openAudioSettingsModal();
    });
  }

  document.getElementById("btn-settings")?.addEventListener("click", openAudioSettingsModal);
  document.getElementById("btn-ingame-audio")?.addEventListener("click", () => {
    if (window.LudoSound) window.LudoSound.click();
    toggleBoardQuickMute();
  });
  document.getElementById("btn-board-chat")?.addEventListener("click", () => {
    if (isOfflineStandaloneMode) return;
    if (window.LudoSound) window.LudoSound.click();
    openPrivateChatModal();
  });

  document.getElementById("btn-exit-match")?.addEventListener("click", () => {
    if (window.LudoSound) window.LudoSound.click();
    const activeMeta = window.__activeGoldMatchMeta;
    window.__activeGoldMatchMeta = null;
    if (!isOfflineStandaloneMode && activeMeta && activeMeta.matchId && window.LudoGoldMatch?.settleGoldMatchOutcome) {
      const uid = getCurrentUserIdSafe();
      window.LudoGoldMatch.settleGoldMatchOutcome({
        matchId: activeMeta.matchId,
        roomId: activeMeta.roomId || "",
        matchMode: activeMeta.maxPlayers === 4 ? "4P" : "2P",
        maxPlayers: activeMeta.maxPlayers || 2,
        goldLevel: activeMeta.goldLevel || 100,
        completed: false,
        abandonedByUid: uid
      }).catch(() => {});
    }
    if (window.LudoTextChat && typeof window.LudoTextChat.unmountDirectChat === "function") {
      window.LudoTextChat.unmountDirectChat();
    }
    exitToLobby();
  });

  document.getElementById("btn-play-online")?.addEventListener("click", async () => {
    if (window.LudoSound) window.LudoSound.click();
    const balRes = window.LudoGoldMatch?.fetchVerifiedFirebaseGoldBalance
      ? await window.LudoGoldMatch.fetchVerifiedFirebaseGoldBalance()
      : { coins: Number(window.currentRoyalProfile?.coins ?? 0) };
    let currentCoins = Math.max(0, Math.floor(Number(balRes.coins ?? 0) || 0));
    let selectedOnlineMode = "online-2p";

    openModal(
      "🌐 LUDO ADDA Online Matchmaking",
      `
      <div class="royal-section-title">SELECT MATCH FORMAT</div>
      <div class="pro-match-grid" id="online-mode-select">
        <button type="button" class="pro-format-card active" data-mode="online-2p">
          <span>⚔️</span>
          <strong>2 Players Live</strong>
          <small>1v1 Duel Arena</small>
        </button>
        <button type="button" class="pro-format-card" data-mode="online-4p">
          <span>👑</span>
          <strong>4 Players Live</strong>
          <small>Royal 4-Player Table</small>
        </button>
      </div>
      <div id="gm-selector-container">
        ${renderGoldLevelSelectorHtml(currentCoins, 2, selectedGoldMatchLevel)}
      </div>
      <button type="button" class="pro-cta-btn" id="btn-start-online-match" ${currentCoins < selectedGoldMatchLevel ? "disabled" : ""}>
        🚀 FIND MATCH
      </button>
    `
    );

    const startOnlineBtn = document.getElementById("btn-start-online-match");
    const syncFindMatchEligibility = ({ coins, eligible }) => {
      currentCoins = coins;
      if (startOnlineBtn) {
        startOnlineBtn.disabled = !eligible;
      }
    };

    bindGoldLevelSelectorEvents(
      () => (selectedOnlineMode === "online-4p" ? 4 : 2),
      syncFindMatchEligibility
    );

    modalBody?.querySelectorAll("#online-mode-select .pro-format-card").forEach((btn) => {
      btn.addEventListener("click", async () => {
        if (window.LudoSound) window.LudoSound.click();
        modalBody.querySelectorAll("#online-mode-select .pro-format-card").forEach((b) => {
          b.classList.remove("active");
        });
        btn.classList.add("active");
        selectedOnlineMode = btn.dataset.mode;
        const maxP = selectedOnlineMode === "online-4p" ? 4 : 2;
        const container = document.getElementById("gm-selector-container");
        if (container) {
          container.innerHTML = renderGoldLevelSelectorHtml(currentCoins, maxP, selectedGoldMatchLevel);
          bindGoldLevelSelectorEvents(() => maxP, syncFindMatchEligibility);
        }
        if (startOnlineBtn) {
          startOnlineBtn.disabled = currentCoins < selectedGoldMatchLevel;
        }
      });
    });

    if (startOnlineBtn) {
      startOnlineBtn.addEventListener("click", async () => {
        if (window.LudoSound) window.LudoSound.click();
        const elig = window.LudoGoldMatch?.verifyGoldLevelEligibility
          ? await window.LudoGoldMatch.verifyGoldLevelEligibility(selectedGoldMatchLevel)
          : { eligible: currentCoins >= selectedGoldMatchLevel, coins: currentCoins };

        if (!elig.eligible) {
          if (startOnlineBtn) startOnlineBtn.disabled = true;
          const warnEl = document.getElementById("gm-insufficient-warning");
          if (warnEl) warnEl.classList.remove("hidden");
          showToast("Insufficient Gold Balance!");
          return;
        }

        const maxPlayers = selectedOnlineMode === "online-4p" ? 4 : 2;
        const label = maxPlayers === 4 ? "Online 4P Live" : "Online 2P Live";

        const selfUid = getCurrentUserIdSafe();
        const selfProfile = window.currentRoyalProfile || {};
        const selfName = String(selfProfile.name || document.getElementById("display-name")?.textContent || "Player");
        const selfAvatar = String(selfProfile.avatar || "👑");

        const renderFmSlotHtml = (player, slotIndex) => {
          if (player && player.uid) {
            const pName = escapeRoyalHtml(player.name || "Player");
            const pAvatar = String(player.avatar || "👑");
            const avatarMarkup = (
              pAvatar.startsWith("data:image/") ||
              pAvatar.startsWith("http://") ||
              pAvatar.startsWith("https://") ||
              pAvatar.startsWith("./") ||
              pAvatar.startsWith("/")
            )
              ? `<img src="${escapeRoyalHtml(pAvatar)}" alt="${pName}" referrerpolicy="no-referrer" />`
              : escapeRoyalHtml(pAvatar);

            return `
              <div class="fm-player-slot is-joined" data-fm-slot="${slotIndex}">
                <div class="fm-slot-avatar">${avatarMarkup}</div>
                <div class="fm-slot-name">${pName}</div>
                <div class="fm-slot-status"><span class="chat-status-dot online"></span><span>Online</span></div>
              </div>
            `;
          }

          return `
            <div class="fm-player-slot is-searching" data-fm-slot="${slotIndex}">
              <div class="fm-slot-avatar">🔎</div>
              <div class="fm-slot-name" style="color:#93c5fd;">Searching...</div>
              <div class="fm-slot-status searching"><span>Waiting</span></div>
            </div>
          `;
        };

        const buildFindingMatchUiHtml = (joinedList, statusMsgText, matchedFlag) => {
          const safeList = Array.isArray(joinedList) ? joinedList.filter((p) => p && p.uid) : [];
          const count = Math.min(maxPlayers, safeList.length);
          const leftPlayer = safeList[0] || (selfUid ? { uid: selfUid, name: selfName, avatar: selfAvatar } : null);
          const rightPlayer = safeList[1] || null;

          return `
            <div class="fm-radar-screen ${matchedFlag ? "is-matched-celebrate" : ""}" id="fm-radar-screen">
              <div class="fm-particles-layer" aria-hidden="true">
                <span class="fm-gold-particle p1"></span>
                <span class="fm-gold-particle p2"></span>
                <span class="fm-gold-particle p3"></span>
                <span class="fm-gold-particle p4"></span>
              </div>

              <div class="fm-top-header">
                <h3 class="fm-title-main">${matchedFlag ? "MATCH FOUND!" : "FINDING MATCH"}</h3>
                <div class="fm-counter-pill ${count >= maxPlayers ? "is-full" : ""}" id="fm-player-counter">
                  ${count}/${maxPlayers} PLAYERS JOINED
                </div>
              </div>

              <div class="fm-radar-center-stage" aria-hidden="true">
                <div class="fm-radar-pulse-ring"></div>
                <div class="fm-radar-sweep"></div>
                <div class="fm-radar-grid-ring"></div>
                <div class="fm-radar-core-emblem">
                  <span class="fm-radar-dice">🎲</span>
                  <span class="fm-radar-brand">LUDO ADDA PRO</span>
                </div>
              </div>

              <div class="fm-duel-row">
                ${renderFmSlotHtml(leftPlayer, 0)}
                <div class="fm-vs-badge">VS</div>
                ${renderFmSlotHtml(rightPlayer, 1)}
              </div>

              <div class="fm-live-status-text" id="pro-search-status-text">
                ${escapeRoyalHtml(statusMsgText || "SEARCHING FOR OPPONENT...")}
              </div>

              <button type="button" class="fm-cancel-search-btn" id="btn-cancel-matchmaking">
                ✕ CANCEL SEARCH
              </button>
            </div>
          `;
        };

        const initialJoined = selfUid ? [{ uid: selfUid, name: selfName, avatar: selfAvatar }] : [];
        openModal("", buildFindingMatchUiHtml(initialJoined, "SEARCHING FOR OPPONENT...", false));

        let isCancelled = false;
        let isMatchFound = false;
        let latestJoinedPlayers = [...initialJoined];

        const syncFindingMatchScreen = (playersArr, statusLabel, matchedNow = false) => {
          if (isCancelled || !modalBody) return;
          if (Array.isArray(playersArr) && playersArr.length > 0) {
            latestJoinedPlayers = playersArr.filter((p) => p && p.uid).slice(0, maxPlayers);
          }
          modalBody.innerHTML = buildFindingMatchUiHtml(latestJoinedPlayers, statusLabel, matchedNow);
          attachCancelHandler();
        };

        const handleRealMatchFound = (matchData) => {
          if (isCancelled || isMatchFound) return;
          const playersList = Array.isArray(matchData?.matchedPlayers)
            ? matchData.matchedPlayers
            : Object.values(matchData?.players || {}).filter((p) => p && p.uid);

          if (playersList.length < maxPlayers) return;
          isMatchFound = true;

          syncFindingMatchScreen(playersList.slice(0, maxPlayers), "MATCH FOUND! ENTERING BOARD...", true);

          setTimeout(() => {
            if (isCancelled) return;
            showMatchFoundScreen(
              {
                ...matchData,
                maxPlayers,
                goldLevel: selectedGoldMatchLevel,
                matchedPlayers: playersList.slice(0, maxPlayers)
              },
              label,
              selectedOnlineMode,
              (confirmedMatch) => {
                if (isCancelled) return;
                const mid = confirmedMatch?.roomId || `online_${maxPlayers}p_${Date.now()}`;
                window.__activeGoldMatchMeta = {
                  matchId: mid,
                  roomId: confirmedMatch?.roomId || "",
                  maxPlayers,
                  goldLevel: selectedGoldMatchLevel
                };
                closeModal(false);
                enter3DBoard(label, {
                  mode: selectedOnlineMode,
                  roomId: confirmedMatch?.roomId || null,
                  online: true
                });
                showToast("🌐 Match Started — " + label + "!");
              }
            );
          }, 550);
        };

        function attachCancelHandler() {
          const cancelBtn = document.getElementById("btn-cancel-matchmaking");
          if (!cancelBtn) return;
          cancelBtn.addEventListener("click", async () => {
            if (isMatchFound) return;
            isCancelled = true;
            cancelBtn.disabled = true;
            if (window.LudoSound) window.LudoSound.click();
            const statusEl = document.getElementById("pro-search-status-text");
            if (statusEl) statusEl.textContent = "CANCELLING SEARCH...";

            if (window.LudoOnlineRoom) {
              if (typeof window.LudoOnlineRoom.cancelMatchmaking === "function") {
                await window.LudoOnlineRoom.cancelMatchmaking().catch(() => {});
              }
              if (typeof window.LudoOnlineRoom.leaveOnlineRoom === "function") {
                await window.LudoOnlineRoom.leaveOnlineRoom().catch(() => {});
              }
            }
            closeModal(false);
            exitToLobby();
            showToast("Matchmaking cancelled.");
          });
        }

        attachCancelHandler();

        try {
          if (window.LudoOnlineRoom && typeof window.LudoOnlineRoom.findOnlineMatch === "function") {
            const result = await window.LudoOnlineRoom.findOnlineMatch(maxPlayers, {
              onStatusChange: (state, info) => {
                if (isCancelled || isMatchFound) return;
                const liveList = Array.isArray(info?.matchedPlayers)
                  ? info.matchedPlayers
                  : Object.values(info?.players || {}).filter((p) => p && p.uid);

                if (state === "searching") {
                  syncFindingMatchScreen(
                    liveList.length > 0 ? liveList : latestJoinedPlayers,
                    "SEARCHING FOR OPPONENT...",
                    false
                  );
                } else if (state === "matched") {
                  handleRealMatchFound(info);
                }
              },
              onMatchFound: handleRealMatchFound,
              onMatched: handleRealMatchFound
            });

            if (!isCancelled && !isMatchFound && result && (result.matchedPlayers || result.players)) {
              handleRealMatchFound(result);
            }
          } else {
            syncFindingMatchScreen(latestJoinedPlayers, "ONLINE MATCHMAKING NOT CONNECTED", false);
          }
        } catch (err) {
          if (isCancelled) return;
          syncFindingMatchScreen(latestJoinedPlayers, err?.message || "UNABLE TO START MATCHMAKING", false);
          showToast(err?.message || "Matchmaking error");
        }
      });
    }
  });

  // =========================================================
  // PRIVATE ROOM SYSTEM (PREMIUM LOBBY + INVITE FRIENDS + ROOM CHAT/MIC)
  // =========================================================
  function renderAvatarBadgeHtml(avatarVal, fallback = "👑") {
    const clean = String(avatarVal || "").trim();
    if (
      clean.startsWith("data:image/") ||
      clean.startsWith("http://") ||
      clean.startsWith("https://") ||
      clean.startsWith("./") ||
      clean.startsWith("/")
    ) {
      return `<img src="${escapeRoyalHtml(clean)}" alt="Avatar" referrerpolicy="no-referrer" style="width:100%;height:100%;object-fit:cover;border-radius:50%;" />`;
    }
    return `<span>${escapeRoyalHtml(clean || fallback)}</span>`;
  }

  function copyRoomCodeWithIconFeedback(code) {
    const cleanCode = String(code || "").trim().toUpperCase();
    if (!cleanCode) return;
    copyTextToClipboard(cleanCode, `Copied Room Code: ${cleanCode}`);
    const btn = document.getElementById("btn-pr-copy-icon");
    if (btn) {
      btn.textContent = "✓";
      btn.classList.add("is-copied");
      setTimeout(() => {
        btn.textContent = "📋";
        btn.classList.remove("is-copied");
      }, 1500);
    }
  }

  function launchPrivateRoomBoard(roomData) {
    if (privateRoomLaunchedMatch || !roomData) return;
    privateRoomLaunchedMatch = true;
    cleanupPrivateRoomSubscription();

    const maxP = roomData.maxPlayers === 2 ? 2 : 4;
    const roomCode = String(roomData.roomId || "").trim().toUpperCase();
    const playersObj = roomData.players || {};
    const activeColors = maxP === 2 ? ["red", "yellow"] : ["red", "green", "yellow", "blue"];
    const slotConfig = { red: "off", green: "off", yellow: "off", blue: "off" };

    activeColors.forEach((c) => {
      const hasPlayer = Object.values(playersObj).some((p) => p && p.uid && p.color === c);
      slotConfig[c] = hasPlayer ? "human" : "off";
    });

    window.__activeGoldMatchMeta = {
      matchId: roomCode,
      roomId: roomCode,
      maxPlayers: maxP,
      goldLevel: Number(roomData.goldLevel || selectedGoldMatchLevel)
    };

    window.activeOnlineRoom = roomData;
    closeModal(true);
    enter3DBoard("LUDO ADDA PRO", {
      ...slotConfig,
      mode: maxP === 2 ? "private-2p" : "private-4p",
      roomId: roomCode,
      online: true
    });
    showToast(`Private Room ${roomCode} started!`);
  }

  function openInviteFriendsToRoomModal(roomData, returnToLobbyFn) {
    if (window.LudoSound) window.LudoSound.click();
    const cleanCode = String(roomData?.roomId || "").trim().toUpperCase();
    const maxPlayers = roomData?.maxPlayers === 2 ? 2 : 4;
    const hostName = window.currentRoyalProfile?.name || document.getElementById("display-name")?.textContent || "Room Host";
    const friends = getKnownFriendsList();
    let latestInvitesMap = { ...(roomData?.invites || {}) };

    const renderInviteList = () => {
      const listEl = document.getElementById("pr-invite-friends-list");
      if (!listEl) return;

      if (friends.length === 0) {
        listEl.innerHTML = `<div style="text-align:center;color:#94a3b8;font-size:0.78rem;padding:14px;">No accepted friends found.</div>`;
        return;
      }

      listEl.innerHTML = friends.map((f) => {
        const inv = latestInvitesMap[f.uid] || null;
        const rawStatus = String(inv?.status || "").toLowerCase().trim();
        const isAlreadyInRoom = Boolean(
          roomData?.players &&
          Object.values(roomData.players).some((p) => p && String(p.uid) === String(f.uid))
        );

        let rightMarkup = `<button type="button" class="royal-claim-btn" data-invite-uid="${escapeRoyalHtml(f.uid)}" data-invite-name="${escapeRoyalHtml(f.name)}">Invite</button>`;
        if (isAlreadyInRoom || rawStatus === "accepted") {
          rightMarkup = `<span class="pr-invite-status-pill accepted">Accepted</span>`;
        } else if (rawStatus === "declined") {
          rightMarkup = `<span class="pr-invite-status-pill declined">Declined</span>`;
        } else if (rawStatus === "invited") {
          rightMarkup = `<span class="pr-invite-status-pill invited">Invited</span>`;
        }

        return `
          <div class="pr-invite-row">
            <div class="pr-slot-left">
              <div class="pr-slot-avatar">${renderAvatarBadgeHtml(f.avatar, "👑")}</div>
              <div>
                <div class="pr-slot-name">${escapeRoyalHtml(f.name)}</div>
                <div class="pr-slot-sub" style="display:flex;align-items:center;gap:5px;">
                  <span class="chat-status-dot ${f.online ? "online" : ""}"></span>
                  <span>${f.online ? "Online" : "Offline"}</span>
                </div>
              </div>
            </div>
            ${rightMarkup}
          </div>
        `;
      }).join("");

      listEl.querySelectorAll("[data-invite-uid]").forEach((btn) => {
        btn.addEventListener("click", async (e) => {
          const b = e.currentTarget;
          const targetUid = b.dataset.inviteUid || "";
          const targetName = b.dataset.inviteName || "Friend";
          if (!targetUid) return;
          b.disabled = true;

          if (typeof window.LudoTextChat?.sendRoomInvite === "function") {
            const res = await window.LudoTextChat.sendRoomInvite(cleanCode, targetUid, hostName, maxPlayers);
            if (res?.ok) {
              latestInvitesMap[targetUid] = res.invite;
              showToast(`Invitation sent to ${targetName}`);
              renderInviteList();
            } else {
              b.disabled = false;
              showToast(res?.error || "Unable to send invite.");
            }
          } else {
            b.disabled = false;
            showToast("Invitation service unavailable.");
          }
        });
      });
    };

    openModal(
      "👥 INVITE FRIENDS",
      `
      <div class="pr-panel-wrap">
        <div class="pr-lobby-header-card">
          <div>
            <div class="pr-lobby-header-title">ROOM ${escapeRoyalHtml(cleanCode)}</div>
            <div class="pr-lobby-header-sub">Online friends listed first • Live invite status</div>
          </div>
          <span class="pr-capacity-pill">${maxPlayers}P Table</span>
        </div>
        <div class="pr-invite-list" id="pr-invite-friends-list"></div>
        <button type="button" class="pr-back-btn" id="btn-pr-invite-back">← Back to Room Lobby</button>
      </div>
      `
    );

    renderInviteList();

    const unsubInv = typeof window.LudoTextChat?.subscribeToRoomInvitesForRoom === "function"
      ? window.LudoTextChat.subscribeToRoomInvitesForRoom(cleanCode, (invMap) => {
        latestInvitesMap = invMap || {};
        renderInviteList();
      })
      : () => {};

    document.getElementById("btn-pr-invite-back")?.addEventListener("click", () => {
      try { unsubInv(); } catch (_) {}
      if (typeof returnToLobbyFn === "function") {
        returnToLobbyFn();
      } else {
        openPrivateRoomLobbyModal(cleanCode);
      }
    });
  }

  function openPrivateRoomLobbyModal(roomCode) {
    cleanupPrivateRoomSubscription();
    const cleanCode = String(roomCode || "").trim().toUpperCase();
    const roomApi = window.LudoOnlineRoom || window.__royalRoomApi;

    if (!roomApi || typeof roomApi.subscribeToRoom !== "function") {
      showToast("Room service not available.");
      return;
    }

    if (typeof window.LudoTextChat?.mountRoomChat === "function") {
      window.LudoTextChat.mountRoomChat(cleanCode).catch(() => {});
    }

    let roomChatOpen = false;
    let latestRoomSnapshot = null;
    let latestInvitesSnapshot = {};

    const unsubInvites = typeof window.LudoTextChat?.subscribeToRoomInvitesForRoom === "function"
      ? window.LudoTextChat.subscribeToRoomInvitesForRoom(cleanCode, (invMap) => {
        latestInvitesSnapshot = invMap || {};
        if (latestRoomSnapshot && !privateRoomLaunchedMatch && !document.getElementById("pr-invite-friends-list")) {
          renderLobbyState(latestRoomSnapshot);
        }
      })
      : () => {};
    privateRoomInvitesUnsubscribe = unsubInvites;

    const renderLobbyState = (roomData) => {
      if (!roomData || !roomData.roomId) {
        cleanupPrivateRoomSubscription();
        closeModal(false);
        showToast("Room was closed.");
        return;
      }

      latestRoomSnapshot = roomData;

      if (roomData.status === "playing") {
        launchPrivateRoomBoard(roomData);
        return;
      }

      if (document.getElementById("pr-invite-friends-list")) {
        return;
      }

      const myUid = getCurrentUserIdSafe();
      const maxPlayers = roomData.maxPlayers === 2 ? 2 : 4;
      const colors = maxPlayers === 2 ? ["red", "yellow"] : ["red", "green", "yellow", "blue"];
      const playersList = Array.isArray(roomData.matchedPlayers)
        ? roomData.matchedPlayers
        : Object.values(roomData.players || {}).filter((p) => p && p.uid);

      const isHost = Boolean(myUid && roomData.hostUid === myUid);
      const meInRoom = playersList.find((p) => p.uid === myUid);
      const myReady = Boolean(meInRoom?.ready);
      const allJoined = playersList.length >= maxPlayers;
      const nonHostPlayers = playersList.filter((p) => p.uid !== roomData.hostUid);
      const allNonHostReady = nonHostPlayers.every((p) => Boolean(p.ready));
      const canHostStart = isHost && allJoined && allNonHostReady;

      const inviteEntries = Object.values(latestInvitesSnapshot || {});
      const inviteSummaryHtml = inviteEntries.length > 0
        ? `<div style="display:flex;flex-wrap:wrap;gap:6px;">${inviteEntries.map((inv) => {
          const st = String(inv?.status || "invited").toLowerCase();
          const fObj = getKnownFriendsList().find((x) => x.uid === inv?.targetUid);
          const fName = fObj?.name || inv?.targetName || "Friend";
          return `<span class="pr-invite-status-pill ${escapeRoyalHtml(st)}">${escapeRoyalHtml(fName)}: ${escapeRoyalHtml(st.charAt(0).toUpperCase() + st.slice(1))}</span>`;
        }).join("")}</div>`
        : "";

      const slotsHtml = colors.map((colorKey, idx) => {
        const assignedPlayer =
          playersList.find((p) => p.color === colorKey) || playersList[idx] || null;

        if (assignedPlayer) {
          const isSlotHost = assignedPlayer.uid === roomData.hostUid || assignedPlayer.isHost;
          const isSlotReady = isSlotHost ? true : Boolean(assignedPlayer.ready);
          return `
            <div class="pr-slot-card filled" data-pr-color="${escapeRoyalHtml(colorKey)}">
              <div class="pr-slot-left">
                <div class="pr-slot-avatar">${renderAvatarBadgeHtml(assignedPlayer.avatar, "👑")}</div>
                <div>
                  <div class="pr-slot-name">
                    ${escapeRoyalHtml(assignedPlayer.name || "Player")}
                    ${isSlotHost ? `<span class="pr-host-tag">👑 HOST</span>` : ""}
                  </div>
                  <div class="pr-slot-sub">${escapeRoyalHtml(colorKey.toUpperCase())} Slot</div>
                </div>
              </div>
              <span class="pr-ready-pill ${isSlotReady ? "ready" : "waiting"}">
                ${isSlotHost ? "👑 HOST" : (isSlotReady ? "READY" : "WAITING")}
              </span>
            </div>
          `;
        }

        return `
          <div class="pr-slot-card empty" data-pr-color="${escapeRoyalHtml(colorKey)}">
            <div class="pr-slot-left">
              <div class="pr-slot-avatar empty-circle">+</div>
              <div>
                <div class="pr-slot-name muted">Waiting for Friend...</div>
                <div class="pr-slot-sub">${escapeRoyalHtml(colorKey.toUpperCase())} Slot</div>
              </div>
            </div>
            <span class="pr-ready-pill empty">OPEN</span>
          </div>
        `;
      }).join("");

      const micActiveNow = Boolean(window.LudoVoiceChat?.isMicOn?.());

      openModal(
        "🏰 PRIVATE ROOM LOBBY",
        `
        <div class="pr-lobby-wrap" id="pr-lobby-view">
          <div class="pr-lobby-header-card">
            <div>
              <div class="pr-lobby-header-title">ROYAL PRIVATE LOUNGE</div>
              <div class="pr-lobby-header-sub">${isHost ? "Host Controls Active" : "Waiting for Host to Start"}</div>
            </div>
            <span class="pr-capacity-pill" id="pr-player-count-badge">${playersList.length}/${maxPlayers}</span>
          </div>

          <div class="pr-code-box">
            <div>
              <div class="pr-code-label">ROOM CODE • ${playersList.length}/${maxPlayers} PLAYERS</div>
              <div class="pr-code-value" id="pr-lobby-code-val">${escapeRoyalHtml(roomData.roomId)}</div>
            </div>
            <button type="button" class="pr-code-copy-icon-btn" id="btn-pr-copy-icon" aria-label="Copy Room Code" title="Copy Room Code">📋</button>
          </div>

          <button type="button" class="pr-invite-hero-btn" id="btn-pr-open-invite-friends">
            <span>👥</span>
            <span>INVITE FRIENDS</span>
          </button>

          ${inviteSummaryHtml}

          <div class="pr-lobby-comms-row">
            <button type="button" class="pr-comm-btn" id="btn-pr-lobby-chat">
              <span>💬</span>
              <span>Room Chat</span>
            </button>
            <button type="button" class="pr-comm-btn ${micActiveNow ? "is-active" : ""}" id="btn-pr-lobby-mic">
              <span>${micActiveNow ? "🎙️" : "🔇"}</span>
              <span>${micActiveNow ? "Voice Mic: ON" : "Voice Mic: OFF"}</span>
            </button>
          </div>

          <div id="pr-room-chat-panel" class="${roomChatOpen ? "" : "hidden"}" style="display:${roomChatOpen ? "flex" : "none"};flex-direction:column;gap:6px;">
            <div class="pr-room-chat-box" id="pr-room-chat-messages">
              <div class="pr-room-chat-empty" style="color:#94a3b8;font-size:0.7rem;text-align:center;padding:8px;">Room chat messages appear only for players in this room.</div>
            </div>
            <div class="chat-composer-row">
              <input type="text" class="chat-text-input" id="pr-room-chat-input" maxlength="240" placeholder="Chat with players in this room..." />
              <button type="button" class="chat-send-btn" id="btn-pr-room-chat-send">Send</button>
            </div>
          </div>

          <div class="royal-section-title">PLAYER SLOTS (${playersList.length}/${maxPlayers})</div>
          <div class="pr-slot-list">${slotsHtml}</div>

          <div class="pr-lobby-footer">
            ${
              !isHost
                ? `<button type="button" class="pr-ready-btn ${myReady ? "is-ready" : ""}" id="btn-pr-toggle-ready">
                    ${myReady ? "✓ READY" : "READY"}
                   </button>
                   <button type="button" class="pr-leave-btn" id="btn-pr-leave-room">Leave Room</button>`
                : `<button type="button" class="golden-start-btn" id="btn-pr-start-game" ${canHostStart ? "" : "disabled"}>
                    <span>▶</span>
                    <span>${
                      !allJoined
                        ? `START GAME (${playersList.length}/${maxPlayers})`
                        : (!allNonHostReady ? "WAITING FOR READY" : "START GAME")
                    }</span>
                   </button>
                   <div class="pr-host-controls-grid">
                     <button type="button" class="pr-host-sub-btn" id="btn-pr-host-invite">
                       <span>👥</span>
                       <span>Invite Friends</span>
                     </button>
                     <button type="button" class="pr-host-sub-btn" id="btn-pr-host-settings">
                       <span>⚙️</span>
                       <span>Room Settings</span>
                     </button>
                   </div>
                   <button type="button" class="pr-leave-btn" id="btn-pr-leave-room">Leave Room</button>`
            }
          </div>
        </div>
        `
      );

      const triggerInviteModal = () => {
        openInviteFriendsToRoomModal(
          { ...roomData, invites: latestInvitesSnapshot },
          () => openPrivateRoomLobbyModal(roomData.roomId)
        );
      };

      document.getElementById("btn-pr-copy-icon")?.addEventListener("click", () => {
        if (window.LudoSound) window.LudoSound.click();
        copyRoomCodeWithIconFeedback(roomData.roomId);
      });

      document.getElementById("btn-pr-open-invite-friends")?.addEventListener("click", triggerInviteModal);
      document.getElementById("btn-pr-host-invite")?.addEventListener("click", triggerInviteModal);

      document.getElementById("btn-pr-host-settings")?.addEventListener("click", () => {
        if (window.LudoSound) window.LudoSound.click();
        openAudioSettingsModal();
      });

      document.getElementById("btn-pr-lobby-chat")?.addEventListener("click", () => {
        if (window.LudoSound) window.LudoSound.click();
        roomChatOpen = !roomChatOpen;
        const panel = document.getElementById("pr-room-chat-panel");
        const box = document.getElementById("pr-room-chat-messages");
        if (panel) {
          panel.classList.toggle("hidden", !roomChatOpen);
          panel.style.display = roomChatOpen ? "flex" : "none";
        }
        if (box) box.classList.remove("hidden");
      });

      const sendRoomChatText = async () => {
        const inp = document.getElementById("pr-room-chat-input");
        const txt = String(inp?.value || "").trim();
        if (!txt) return;
        const res = await window.LudoTextChat?.sendRoomMessage?.(roomData.roomId, txt);
        if (res?.ok && inp) {
          inp.value = "";
        } else if (res?.error) {
          showToast(res.error);
        }
      };

      document.getElementById("btn-pr-room-chat-send")?.addEventListener("click", sendRoomChatText);
      document.getElementById("pr-room-chat-input")?.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          sendRoomChatText();
        }
      });

      document.getElementById("btn-pr-lobby-mic")?.addEventListener("click", async () => {
        if (window.LudoSound) window.LudoSound.click();
        if (typeof window.toggleRoomVoiceMic === "function") {
          await window.toggleRoomVoiceMic(roomData.roomId);
          syncVoiceChatUiVisuals();
        }
      });

      document.getElementById("btn-pr-toggle-ready")?.addEventListener("click", async (e) => {
        const btn = e.currentTarget;
        if (window.LudoSound) window.LudoSound.click();
        btn.disabled = true;
        try {
          if (typeof roomApi.togglePrivateRoomReady === "function") {
            await roomApi.togglePrivateRoomReady(roomData.roomId);
          } else if (typeof roomApi.setPlayerReady === "function") {
            await roomApi.setPlayerReady(roomData.roomId, !myReady);
          }
        } catch (err) {
          showToast(err?.message || "Could not update Ready status.");
          btn.disabled = false;
        }
      });

      document.getElementById("btn-pr-start-game")?.addEventListener("click", async (e) => {
        const btn = e.currentTarget;
        if (window.LudoSound) window.LudoSound.click();
        btn.disabled = true;
        try {
          if (typeof roomApi.startPrivateRoomGame === "function") {
            const startedRoom = await roomApi.startPrivateRoomGame(roomData.roomId);
            if (startedRoom) {
              launchPrivateRoomBoard(startedRoom);
            }
          } else {
            launchPrivateRoomBoard(roomData);
          }
        } catch (err) {
          showToast(err?.message || "Cannot start game yet.");
          btn.disabled = false;
        }
      });

      document.getElementById("btn-pr-leave-room")?.addEventListener("click", async (e) => {
        const btn = e.currentTarget;
        if (window.LudoSound) window.LudoSound.click();
        btn.disabled = true;
        cleanupPrivateRoomSubscription();
        try {
          if (typeof roomApi.leavePrivateRoom === "function") {
            await roomApi.leavePrivateRoom(roomData.roomId);
          } else if (typeof roomApi.leaveOnlineRoom === "function") {
            await roomApi.leaveOnlineRoom();
          }
        } catch (_) {}
        closeModal(false);
        showToast("You left the Private Room.");
      });
    };

    privateRoomUnsubscribe = roomApi.subscribeToRoom(cleanCode, (updatedRoom) => {
      renderLobbyState(updatedRoom);
    });
  }

  function openJoinPrivateRoomModal() {
    if (window.LudoSound) window.LudoSound.click();
    openModal(
      "🔑 JOIN PRIVATE ROOM",
      `
      <div class="pr-panel-wrap" id="pr-join-view">
        <div class="royal-section-title">ENTER 6-CHARACTER ROOM CODE</div>
        <input
          type="text"
          class="royal-input pr-code-input"
          id="input-pr-join-code"
          maxlength="8"
          placeholder="ABCDEF"
          autocomplete="off"
        />
        <div class="pr-error-banner hidden" id="pr-join-error"></div>
        <button type="button" class="golden-start-btn" id="btn-pr-confirm-join">
          <span>🔑</span>
          <span>JOIN</span>
        </button>
        <button type="button" class="pr-back-btn" id="btn-pr-join-back">← Back to Private Room</button>
      </div>
      `
    );

    const inputEl = document.getElementById("input-pr-join-code");
    const errEl = document.getElementById("pr-join-error");
    const joinBtn = document.getElementById("btn-pr-confirm-join");

    const showJoinError = (msg) => {
      if (!errEl) return;
      errEl.textContent = msg;
      errEl.classList.remove("hidden");
    };

    document.getElementById("btn-pr-join-back")?.addEventListener("click", () => {
      openPrivateRoomMenuModal();
    });

    const submitJoin = async () => {
      const code = String(inputEl?.value || "").trim().toUpperCase();
      if (errEl) errEl.classList.add("hidden");

      if (!code || code.length < 4) {
        showJoinError("Please enter a valid Room Code.");
        return;
      }

      const roomApi = window.LudoOnlineRoom || window.__royalRoomApi;
      if (!roomApi || typeof roomApi.joinPrivateRoom !== "function") {
        showJoinError("Private room service is not connected.");
        return;
      }

      if (joinBtn) joinBtn.disabled = true;
      try {
        const joinedRoom = await roomApi.joinPrivateRoom(code);
        if (typeof window.LudoTextChat?.respondToRoomInvite === "function") {
          window.LudoTextChat.respondToRoomInvite(joinedRoom?.roomId || code, "accepted").catch(() => {});
        }
        openPrivateRoomLobbyModal(joinedRoom?.roomId || code);
      } catch (err) {
        const rawMsg = String(err?.message || "Unable to join room.");
        if (rawMsg.toLowerCase().includes("full")) {
          showJoinError("Room Full! No empty player slots available.");
        } else if (rawMsg.toLowerCase().includes("not found") || rawMsg.toLowerCase().includes("valid")) {
          showJoinError("Invalid Room Code! Please check and try again.");
        } else {
          showJoinError(rawMsg);
        }
        if (joinBtn) joinBtn.disabled = false;
      }
    };

    joinBtn?.addEventListener("click", submitJoin);
    inputEl?.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        submitJoin();
      }
    });
  }

  async function openCreatePrivateRoomModal(initialPlayers = 4) {
    if (window.LudoSound) window.LudoSound.click();
    let selectedCount = initialPlayers === 2 ? 2 : 4;
    const balRes = window.LudoGoldMatch?.fetchVerifiedFirebaseGoldBalance
      ? await window.LudoGoldMatch.fetchVerifiedFirebaseGoldBalance()
      : { coins: Number(window.currentRoyalProfile?.coins ?? 0) };
    let currentCoins = Math.max(0, Math.floor(Number(balRes.coins ?? 0) || 0));

    const hostUser = window.auth?.currentUser || window.currentRoyalUser || null;
    const hostProfile = window.currentRoyalProfile || {};
    const hostName = hostProfile.name || hostUser?.displayName || "Room Host";
    const hostAvatar = hostProfile.avatar || hostUser?.photoURL || "👑";

    const renderCompactGoldGrid = (coins, maxP, chosen) => {
      const mult = maxP === 4 ? 4 : 2;
      const bonus = chosen * mult;
      const ok = coins >= chosen;
      return `
        <div class="gm-header-strip">
          <span class="gm-bal-chip">🟡 ${coins.toLocaleString()}</span>
          <button type="button" class="gm-history-link-btn" id="btn-open-gold-history">History</button>
        </div>

        <div class="pr-light-section-label">GOLD LEVEL</div>
        <div class="gm-levels-grid" id="gm-levels-grid">
          ${GOLD_LEVEL_OPTIONS.map((lvl) => {
            const isSel = lvl === chosen;
            const locked = coins < lvl;
            return `
              <button type="button" class="gm-level-card ${isSel ? "is-selected" : ""} ${locked ? "is-locked" : ""}" data-gold-level="${lvl}">
                <span class="gm-level-amount">🟡 ${lvl.toLocaleString()}</span>
                <span class="gm-level-bonus">Win +${(lvl * mult).toLocaleString()}</span>
              </button>
            `;
          }).join("")}
        </div>

        <div class="gm-preview-panel" id="gm-preview-panel">
          <div class="gm-preview-row"><span>Level</span><strong>${chosen.toLocaleString()}</strong></div>
          <div class="gm-preview-row"><span>${maxP}P Win (${mult}×)</span><strong>+${bonus.toLocaleString()}</strong></div>
          <div class="gm-preview-row"><span>Loss</span><strong>-${chosen.toLocaleString()}</strong></div>
        </div>

        <div class="gm-warning-box ${ok ? "hidden" : ""}" id="gm-insufficient-warning">
          Insufficient Gold Balance!
        </div>
      `;
    };

    const bindCompactGoldEvents = (onSync) => {
      document.getElementById("btn-open-gold-history")?.addEventListener("click", () => {
        openGoldMatchHistoryModal();
      });

      modalBody?.querySelectorAll("[data-gold-level]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          if (window.LudoSound) window.LudoSound.click();
          selectedGoldMatchLevel = Number(btn.dataset.goldLevel) || 100;
          const bal = window.LudoGoldMatch?.fetchVerifiedFirebaseGoldBalance
            ? await window.LudoGoldMatch.fetchVerifiedFirebaseGoldBalance()
            : { coins: Number(window.currentRoyalProfile?.coins ?? 0) };
          currentCoins = Math.max(0, Math.floor(Number(bal.coins ?? 0) || 0));
          const box = document.getElementById("gm-selector-container");
          if (box) {
            box.innerHTML = renderCompactGoldGrid(currentCoins, selectedCount, selectedGoldMatchLevel);
            bindCompactGoldEvents(onSync);
          }
          if (typeof onSync === "function") {
            onSync({ coins: currentCoins, eligible: currentCoins >= selectedGoldMatchLevel });
          }
        });
      });
    };

    const renderCreateView = () => {
      openModal(
        "CREATE PRIVATE ROOM",
        `
        <div class="pr-light-3d-wrap" id="pr-create-view">
          <div class="pr-light-ambient-layer" aria-hidden="true">
            <span class="pr-light-bg-dice d1">🎲</span>
            <span class="pr-light-bg-dice d2">🎲</span>
            <span class="pr-light-particle p1"></span>
            <span class="pr-light-particle p2"></span>
            <span class="pr-light-particle p3"></span>
            <span class="pr-light-particle p4"></span>
          </div>

          <div class="pr-light-header-bar">
            <div class="pr-light-header-left">
              <div class="pr-light-house-3d" aria-hidden="true">🏠</div>
              <div>
                <div class="pr-light-header-title">CREATE PRIVATE ROOM</div>
                <div class="pr-light-header-sub">Light 3D Lobby</div>
              </div>
            </div>
            <button type="button" class="pr-light-close-btn" id="btn-pr-light-close" aria-label="Close">✕</button>
          </div>

          <div class="pr-light-section-label">PLAYERS</div>
          <div class="pr-light-capacity-grid">
            <button type="button" class="pr-light-cap-card cap-2p ${selectedCount === 2 ? "is-selected" : ""}" data-pr-size="2">
              <span class="pr-light-cap-badge">🟡 2 PLAYERS</span>
              <span class="pr-light-cap-desc">1 vs 1 Table</span>
            </button>
            <button type="button" class="pr-light-cap-card cap-4p ${selectedCount === 4 ? "is-selected" : ""}" data-pr-size="4">
              <span class="pr-light-cap-badge">🔵 4 PLAYERS</span>
              <span class="pr-light-cap-desc">4P Table</span>
            </button>
          </div>

          <div id="gm-selector-container">
            ${renderCompactGoldGrid(currentCoins, selectedCount, selectedGoldMatchLevel)}
          </div>

          <div class="pr-light-host-card">
            <div class="pr-light-crown-avatar" aria-label="Host Avatar">
              <span class="pr-light-crown-top" aria-hidden="true">👑</span>
              <div class="pr-light-host-avatar-inner">${renderAvatarBadgeHtml(hostAvatar, "👑")}</div>
            </div>
            <div class="pr-light-host-meta">
              <div class="pr-light-host-name-row">
                <span class="pr-light-host-name">${escapeRoyalHtml(hostName)}</span>
                <span class="pr-light-host-badge">HOST</span>
              </div>
              <div class="pr-light-host-slots" id="pr-create-slot-label">Slots: 1/${selectedCount}</div>
            </div>
          </div>

          <div class="pr-error-banner hidden" id="pr-create-error"></div>

          <button type="button" class="pr-light-create-btn" id="btn-pr-confirm-create" ${currentCoins < selectedGoldMatchLevel ? "disabled" : ""}>
            <span class="pr-light-create-icon">🏰</span>
            <span>CREATE & ENTER LOBBY</span>
          </button>

          <button type="button" class="pr-light-back-btn" id="btn-pr-create-back">
            <span>←</span>
            <span>Back to Private Room</span>
          </button>
        </div>
        `
      );

      const modalHeaderEl = document.querySelector("#modal-overlay .modal-header");
      const cardEl = document.querySelector("#modal-overlay .modal-card");
      if (modalHeaderEl) modalHeaderEl.style.display = "none";
      if (cardEl) cardEl.classList.add("pr-light-3d-card");

      const slotLabelEl = document.getElementById("pr-create-slot-label");
      const errEl = document.getElementById("pr-create-error");
      const createBtn = document.getElementById("btn-pr-confirm-create");

      const onGoldStateSync = ({ coins, eligible }) => {
        currentCoins = coins;
        if (createBtn) createBtn.disabled = !eligible;
      };

      bindCompactGoldEvents(onGoldStateSync);

      document.getElementById("btn-pr-light-close")?.addEventListener("click", () => {
        if (window.LudoSound) window.LudoSound.click();
        closeModal(false);
      });

      modalBody?.querySelectorAll("[data-pr-size]").forEach((btn) => {
        btn.addEventListener("click", () => {
          if (window.LudoSound) window.LudoSound.click();
          selectedCount = Number(btn.dataset.prSize) === 2 ? 2 : 4;
          modalBody.querySelectorAll("[data-pr-size]").forEach((b) => {
            b.classList.toggle("is-selected", Number(b.dataset.prSize) === selectedCount);
          });
          if (slotLabelEl) slotLabelEl.textContent = `Slots: 1/${selectedCount}`;
          const gmBox = document.getElementById("gm-selector-container");
          if (gmBox) {
            gmBox.innerHTML = renderCompactGoldGrid(currentCoins, selectedCount, selectedGoldMatchLevel);
            bindCompactGoldEvents(onGoldStateSync);
          }
          if (createBtn) createBtn.disabled = currentCoins < selectedGoldMatchLevel;
        });
      });

      document.getElementById("btn-pr-create-back")?.addEventListener("click", () => {
        openPrivateRoomMenuModal();
      });

      createBtn?.addEventListener("click", async (e) => {
        const btn = e.currentTarget;
        if (window.LudoSound) window.LudoSound.click();
        if (errEl) errEl.classList.add("hidden");

        const elig = window.LudoGoldMatch?.verifyGoldLevelEligibility
          ? await window.LudoGoldMatch.verifyGoldLevelEligibility(selectedGoldMatchLevel)
          : { eligible: currentCoins >= selectedGoldMatchLevel };

        if (!elig.eligible) {
          btn.disabled = true;
          const warnEl = document.getElementById("gm-insufficient-warning");
          if (warnEl) warnEl.classList.remove("hidden");
          showToast("Insufficient Gold Balance!");
          return;
        }

        const roomApi = window.LudoOnlineRoom || window.__royalRoomApi;
        if (!roomApi || typeof roomApi.createPrivateRoom !== "function") {
          if (errEl) {
            errEl.textContent = "Private room service is not connected.";
            errEl.classList.remove("hidden");
          }
          return;
        }

        btn.disabled = true;
        try {
          const createdRoom = await roomApi.createPrivateRoom(selectedCount);
          openPrivateRoomLobbyModal(createdRoom?.roomId);
        } catch (err) {
          if (errEl) {
            errEl.textContent = err?.message || "Unable to create private room.";
            errEl.classList.remove("hidden");
          }
          btn.disabled = false;
        }
      });
    };

    renderCreateView();
  }

  function openPrivateRoomMenuModal() {
    if (window.LudoSound) window.LudoSound.click();
    let chosenPlayers = 4;

    openModal(
      "🏰 PRIVATE ROOM",
      `
      <div class="pr-menu-wrap" id="pr-menu-view">
        <div class="pr-main-actions">
          <button type="button" class="pr-primary-action-btn" id="btn-pr-open-create">
            <span class="pr-action-icon">🏠</span>
            <span class="pr-action-title">CREATE ROOM</span>
          </button>
          <button type="button" class="pr-secondary-action-btn" id="btn-pr-open-join">
            <span class="pr-action-icon">🔑</span>
            <span class="pr-action-title">JOIN ROOM</span>
          </button>
        </div>

        <div class="pr-player-count-row" id="pr-menu-player-toggle">
          <button type="button" class="pr-count-pill ${chosenPlayers === 2 ? "active" : ""}" data-pr-count="2">2 Players</button>
          <button type="button" class="pr-count-pill ${chosenPlayers === 4 ? "active" : ""}" data-pr-count="4">4 Players</button>
        </div>
      </div>
      `
    );

    modalBody?.querySelectorAll("[data-pr-count]").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (window.LudoSound) window.LudoSound.click();
        chosenPlayers = Number(btn.dataset.prCount) === 2 ? 2 : 4;
        modalBody.querySelectorAll("[data-pr-count]").forEach((b) => {
          b.classList.toggle("active", Number(b.dataset.prCount) === chosenPlayers);
        });
      });
    });

    document.getElementById("btn-pr-open-create")?.addEventListener("click", () => {
      openCreatePrivateRoomModal(chosenPlayers);
    });

    document.getElementById("btn-pr-open-join")?.addEventListener("click", () => {
      openJoinPrivateRoomModal();
    });
  }

  document.getElementById("btn-private-room")?.addEventListener("click", openPrivateRoomMenuModal);

  function openPublicVoiceLoungeModal() {
    if (window.LudoSound) window.LudoSound.click();
    cleanupPublicLoungeUiSubs();

    const lounge = window.LudoPublicVoiceLounge;
    const myUid = getCurrentUserIdSafe();

    if (!lounge || !myUid) {
      openModal("🎙️ PUBLIC VOICE LOUNGE", `
        <p style="color:#cbd5e1;font-size:0.84rem;line-height:1.5;">
          Please sign in first (Guest / Google / Facebook)
        </p>
      `);
      return;
    }

    const activeRoomId = lounge.getActiveRoomId?.() || "";
    if (!activeRoomId) {
      openModal("🎙️ PUBLIC VOICE LOUNGE", `
        <div class="pvl-wrap" id="pvl-lobby-browser">
          <div class="pvl-hero-banner">
            <div>
              <div class="pvl-hero-title">🎙️ PUBLIC VOICE LOUNGE</div>
              <div class="pvl-hero-sub">Talk • Play • Enjoy • Real Online Rooms</div>
            </div>
            <span class="pvl-live-pill"><span class="chat-status-dot online"></span>LIVE</span>
          </div>

          <div class="pvl-create-row">
            <input type="text" class="pvl-input" id="pvl-room-title-input" maxlength="32" placeholder="Room Name..." />
            <button type="button" class="pvl-create-btn" id="btn-pvl-create-room">+ Create</button>
          </div>

          <div class="pvl-section-header">
            <span id="pvl-active-count-label">🟢 Active Public Rooms (0)</span>
            <span style="font-size:0.65rem;color:#7dd3fc;">Max 15/Room</span>
          </div>

          <div class="pvl-room-list" id="pvl-rooms-list">
            <div class="pvl-empty-box"><span class="pvl-spinner-dot"></span>Loading active rooms...</div>
          </div>
        </div>
      `);

      document.getElementById("btn-pvl-create-room")?.addEventListener("click", async (e) => {
        const btn = e.currentTarget;
        const inputEl = document.getElementById("pvl-room-title-input");
        const titleVal = inputEl?.value || "";
        btn.disabled = true;
        btn.textContent = "Creating...";

        const res = await lounge.createPublicVoiceRoom(titleVal);
        if (!res || !res.ok || !res.roomId) {
          btn.disabled = false;
          btn.textContent = "+ Create";
          showToast(res?.error || "Room could not be created.");
          return;
        }

        showToast("Room created!");
        openPublicVoiceLoungeModal();
      });

      activeLoungeRoomsListUnsub = lounge.subscribePublicRoomsList((payload) => {
        const listEl = document.getElementById("pvl-rooms-list");
        const countEl = document.getElementById("pvl-active-count-label");
        const isLoading = Boolean(payload && typeof payload === "object" && payload.loading);
        const listError = payload && typeof payload === "object" && payload.error ? String(payload.error) : "";
        const safeRooms = Array.isArray(payload)
          ? payload
          : (Array.isArray(payload?.rooms) ? payload.rooms : []);

        if (countEl) {
          countEl.textContent = `🟢 Active Public Rooms (${safeRooms.length})`;
        }
        if (!listEl) return;

        if (listError) {
          listEl.innerHTML = `<div class="pvl-empty-box" style="color:#fca5a5;">${escapeRoyalHtml(listError)}</div>`;
          return;
        }

        if (isLoading) {
          listEl.innerHTML = `<div class="pvl-empty-box"><span class="pvl-spinner-dot"></span>Loading active rooms...</div>`;
          return;
        }

        if (safeRooms.length === 0) {
          listEl.innerHTML = `<div class="pvl-empty-box">No Active Rooms</div>`;
          return;
        }

        listEl.innerHTML = safeRooms.map((r, idx) => {
          const emblem = idx === 0 ? "👑" : (idx === 1 ? "🎮" : "🏆");
          const voiceClass = r.voiceActive ? "on" : "off";
          const voiceText = r.voiceActive ? "🎙️ Voice ON" : "🔇 Voice OFF";
          const countNow = Math.min(15, Number(r.memberCount || 0));
          const isFull = countNow >= 15 || Boolean(r.isFull);

          return `
            <div class="pvl-room-card">
              <div class="pvl-room-emblem">${emblem}</div>
              <div class="pvl-room-info">
                <div class="pvl-room-title-row">
                  <span class="pvl-room-name">${escapeRoyalHtml(r.title)}</span>
                  <span class="pvl-owner-pill">👑 ${escapeRoyalHtml(r.ownerName)}</span>
                </div>
                <div class="pvl-room-meta-row">
                  <span>👥 ${countNow}/15</span>
                  <span>|</span>
                  <span class="pvl-voice-badge ${voiceClass}">${voiceText}</span>
                </div>
              </div>
              <button
                type="button"
                class="pvl-join-btn btn-pvl-join-room"
                data-pvl-room="${escapeRoyalHtml(r.id)}"
                ${isFull ? "disabled" : ""}
              >${isFull ? "Room Full" : "Join"}</button>
            </div>
          `;
        }).join("");

        listEl.querySelectorAll(".btn-pvl-join-room").forEach((b) => {
          b.addEventListener("click", async () => {
            const rid = b.dataset.pvlRoom || "";
            if (!rid || b.disabled) return;
            b.disabled = true;
            b.textContent = "Joining...";
            const res = await lounge.joinPublicVoiceRoom(rid);
            if (!res?.ok) {
              if (res?.roomFull || String(res?.error || "").toLowerCase().includes("room full")) {
                b.textContent = "Room Full";
                b.disabled = true;
                showToast("Room Full");
              } else {
                b.disabled = false;
                b.textContent = "Join";
                showToast(res?.error || "Unable to join room.");
              }
              return;
            }
            openPublicVoiceLoungeModal();
          });
        });
      });
      return;
    }

    let roomMeta = lounge.getCurrentRoomSnapshot?.() || {
      title: "Voice Room",
      ownerName: "Owner",
      ownerUid: myUid,
      admins: {},
      members: []
    };

    const initialMicOn = Boolean(lounge.isMicOn?.());
    const initialSpkOn = lounge.isSpeakerOn ? Boolean(lounge.isSpeakerOn()) : true;
    const initialCount = Math.min(15, Array.isArray(roomMeta.members) ? roomMeta.members.length : 0);

    openModal("🎙️ PUBLIC VOICE ROOM", `
      <div class="pvl-wrap" id="pvl-active-room">
        <div class="pvl-room-header-box">
          <div style="min-width:0;">
            <div class="pvl-room-main-line">
              <span>👑</span>
              <span id="pvl-room-title" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeRoyalHtml(roomMeta.title || "Voice Room")}</span>
              <span>|</span>
              <span>👥 <strong id="pvl-header-count">${initialCount}/15</strong></span>
            </div>
            <div class="pvl-room-sub-line" id="pvl-room-meta">Owner: ${escapeRoyalHtml(roomMeta.ownerName || "Owner")}</div>
          </div>
          <div style="display:flex;align-items:center;gap:6px;flex-shrink:0;">
            <span class="pvl-live-pill"><span class="chat-status-dot online"></span>LIVE</span>
            <button type="button" class="pvl-mini-action danger" id="btn-pvl-leave">Leave</button>
          </div>
        </div>

        <div class="pvl-controls-bar">
          <button type="button" class="pvl-ctrl-btn mic-btn ${initialMicOn ? "is-on" : "is-off"}" id="btn-pvl-mic">
            ${initialMicOn ? "🎙️ Mic ON" : "🔇 Mic OFF"}
          </button>
          <button type="button" class="pvl-ctrl-btn speaker-btn ${initialSpkOn ? "is-on" : "is-off"}" id="btn-pvl-speaker">
            ${initialSpkOn ? "🔊 Speaker ON" : "🔈 Speaker OFF"}
          </button>
          <button type="button" class="pvl-ctrl-btn chat-btn" id="btn-pvl-toggle-chat">
            💬 Chat
          </button>
        </div>

        <div class="pvl-members-panel">
          <div class="pvl-section-header" style="padding:5px 8px;">
            <span>👥 ROOM MEMBERS (<span id="pvl-member-count">${initialCount}/15</span>)</span>
            <span style="font-size:0.62rem;color:#86efac;">Live</span>
          </div>
          <div class="pvl-members-box" id="pvl-members-list"></div>
        </div>

        <div id="pvl-chat-section" style="display:flex;flex-direction:column;gap:6px;">
          <div class="pvl-chat-box" id="pvl-chat-messages"></div>
          <div style="display:flex;gap:4px;flex-wrap:wrap;">
            ${(lounge.getEmojis?.() || []).map((em) => `
              <button type="button" class="chat-emoji-btn pvl-emoji-btn" data-pvl-emoji="${escapeRoyalHtml(em)}">${escapeRoyalHtml(em)}</button>
            `).join("")}
          </div>
          <div class="chat-composer-row">
            <input type="text" class="chat-text-input" id="pvl-chat-input" maxlength="240" placeholder="Say something in room..." />
            <button type="button" class="chat-send-btn" id="btn-pvl-chat-send">Send</button>
          </div>
        </div>
      </div>
    `);

    modalOverlay?.querySelector(".modal-card")?.classList.add("pvl-fullscreen-card");

    const renderMembersGridOnly = (membersArr) => {
      const members = Array.isArray(membersArr) ? membersArr.slice(0, 15) : [];
      const cntEl = document.getElementById("pvl-member-count");
      const hdrCntEl = document.getElementById("pvl-header-count");
      const metaEl = document.getElementById("pvl-room-meta");
      const listEl = document.getElementById("pvl-members-list");

      if (cntEl) cntEl.textContent = `${members.length}/15`;
      if (hdrCntEl) hdrCntEl.textContent = `${members.length}/15`;
      if (metaEl) metaEl.textContent = `Owner: ${roomMeta.ownerName || "Owner"}`;

      const amOwner = roomMeta.ownerUid === myUid;
      const amAdmin = amOwner || Boolean(roomMeta.admins && roomMeta.admins[myUid]);

      if (listEl) {
        listEl.innerHTML = members.map((m) => {
          const isTargetOwner = m.uid === roomMeta.ownerUid;
          const isTargetAdmin = Boolean(roomMeta.admins && roomMeta.admins[m.uid]);
          const isSelf = m.uid === myUid;
          const isOnline = m.online !== false;

          const roleBadge = isTargetOwner
            ? `<span class="pvl-role-tag">👑 OWNER</span>`
            : (isTargetAdmin ? `<span class="pvl-role-tag">🛡️ ADMIN</span>` : "");

          let modButtons = "";
          if (!isSelf) {
            if (amOwner && !isTargetOwner) {
              modButtons += `<button type="button" class="pvl-mini-action" data-mod-admin="${escapeRoyalHtml(m.uid)}" data-make-admin="${isTargetAdmin ? "0" : "1"}">${isTargetAdmin ? "Admin-" : "Admin+"}</button>`;
            }
            if (amAdmin && !isTargetOwner) {
              modButtons += `<button type="button" class="pvl-mini-action danger" data-mod-kick="${escapeRoyalHtml(m.uid)}">Kick</button>`;
            }
            modButtons += `<button type="button" class="pvl-mini-action danger" data-mod-block="${escapeRoyalHtml(m.uid)}">Block</button>`;
            modButtons += `<button type="button" class="pvl-mini-action" data-mod-report="${escapeRoyalHtml(m.uid)}">Report</button>`;
          }

          return `
            <div class="pvl-member-card ${isTargetOwner ? "is-owner" : ""}">
              <div class="pvl-member-dp-wrap">
                <span class="pvl-member-online-dot ${isOnline ? "is-online" : ""}" title="${isOnline ? "Online" : "Offline"}"></span>
                <div class="pvl-member-dp-clip">
                  ${renderAvatarBadgeHtml(m.avatar, "👑")}
                </div>
              </div>
              <div class="pvl-member-username">${escapeRoyalHtml(m.name || "Player")}</div>
              <div class="pvl-member-badges">
                ${roleBadge}
                <span style="font-size:0.62rem;color:${m.micOn ? "#4ade80" : "#94a3b8"};">${m.micOn ? "🎙️" : "🔇"}</span>
              </div>
              ${modButtons ? `<div class="pvl-member-mod-row">${modButtons}</div>` : ""}
            </div>
          `;
        }).join("");

        listEl.querySelectorAll("[data-mod-admin]").forEach((btn) => {
          btn.addEventListener("click", async () => {
            await lounge.setMemberAdmin(btn.dataset.modAdmin, btn.dataset.makeAdmin === "1");
          });
        });

        listEl.querySelectorAll("[data-mod-kick]").forEach((btn) => {
          btn.addEventListener("click", async () => {
            await lounge.kickMemberFromRoom(btn.dataset.modKick);
            showToast("Member kicked.");
          });
        });

        listEl.querySelectorAll("[data-mod-block]").forEach((btn) => {
          btn.addEventListener("click", async () => {
            await lounge.blockAndKickUser(btn.dataset.modBlock);
            showToast("User blocked.");
          });
        });

        listEl.querySelectorAll("[data-mod-report]").forEach((btn) => {
          btn.addEventListener("click", async () => {
            const reason = window.prompt("Report reason (Abuse / Spam / Harassment):");
            if (!reason || !String(reason).trim()) return;
            await lounge.reportRoomUser(btn.dataset.modReport, String(reason).trim());
            showToast("Report submitted.");
          });
        });
      }
    };

    renderMembersGridOnly(roomMeta.members || []);

    document.getElementById("btn-pvl-mic")?.addEventListener("click", async () => {
      try {
        const micNow = await lounge.toggleMic();
        const b = document.getElementById("btn-pvl-mic");
        if (b) {
          b.classList.toggle("is-on", micNow);
          b.classList.toggle("is-off", !micNow);
          b.textContent = micNow ? "🎙️ Mic ON" : "🔇 Mic OFF";
        }
        showToast(micNow ? "Microphone ON" : "Microphone OFF");
      } catch (err) {
        showToast(err?.message || "Microphone permission denied.");
      }
    });

    document.getElementById("btn-pvl-speaker")?.addEventListener("click", () => {
      const spkNow = lounge.toggleSpeaker();
      const b = document.getElementById("btn-pvl-speaker");
      if (b) {
        b.classList.toggle("is-on", spkNow);
        b.classList.toggle("is-off", !spkNow);
        b.textContent = spkNow ? "🔊 Speaker ON" : "🔈 Speaker OFF";
      }
      showToast(spkNow ? "Speaker ON" : "Speaker OFF");
    });

    document.getElementById("btn-pvl-toggle-chat")?.addEventListener("click", () => {
      const sec = document.getElementById("pvl-chat-section");
      if (!sec) return;
      const hidden = sec.style.display === "none";
      sec.style.display = hidden ? "flex" : "none";
    });

    modalBody?.querySelectorAll(".pvl-emoji-btn").forEach((eb) => {
      eb.addEventListener("click", () => {
        const inp = document.getElementById("pvl-chat-input");
        if (!inp) return;
        inp.value = `${inp.value}${eb.dataset.pvlEmoji || ""}`.slice(0, 240);
        inp.focus();
      });
    });

    const sendChat = async () => {
      const inp = document.getElementById("pvl-chat-input");
      const txt = String(inp?.value || "").trim();
      if (!txt) return;
      const r = await lounge.sendRoomChatMessage(txt);
      if (r?.ok && inp) inp.value = "";
      else if (r?.error) showToast(r.error);
    };

    document.getElementById("btn-pvl-chat-send")?.addEventListener("click", sendChat);
    document.getElementById("pvl-chat-input")?.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        sendChat();
      }
    });

    document.getElementById("btn-pvl-leave")?.addEventListener("click", async () => {
      cleanupPublicLoungeUiSubs();
      await lounge.leavePublicVoiceRoom(true);
      closeModal(false);
      showToast("Left Public Voice Room.");
    });

    activeLoungeChatUnsub = lounge.onChatMessage((m) => {
      const box = document.getElementById("pvl-chat-messages");
      if (!box) return;
      const matchedMember = Array.isArray(roomMeta.members)
        ? roomMeta.members.find((x) => String(x.uid) === String(m.senderUid || ""))
        : null;
      const senderAv = matchedMember?.avatar || m.senderAvatar || "👑";
      const isOnline = matchedMember ? matchedMember.online !== false : m.senderOnline !== false;
      const timeLabel = formatMessageTime(m.createdAt);

      const row = document.createElement("div");
      row.className = "pvl-msg-row";
      row.innerHTML = `
        <div class="pvl-msg-avatar-wrap">
          <span class="pvl-member-online-dot ${isOnline ? "is-online" : ""}"></span>
          <div class="pvl-msg-avatar-clip">
            ${renderAvatarBadgeHtml(senderAv, "👑")}
          </div>
        </div>
        <div class="pvl-msg-bubble">
          <div class="pvl-msg-top">
            <span class="pvl-msg-sender">${escapeRoyalHtml(m.senderName || "Player")}</span>
            ${timeLabel ? `<span class="pvl-msg-time">${escapeRoyalHtml(timeLabel)}</span>` : ""}
          </div>
          <div class="pvl-msg-text">${escapeRoyalHtml(m.text || "")}</div>
        </div>
      `;
      box.appendChild(row);
      box.scrollTop = box.scrollHeight;
    });

    const membersDirectUnsub = lounge.subscribeRoomMembers?.(activeRoomId, (mPayload) => {
      if (mPayload?.error) {
        showToast(mPayload.error);
        const metaEl = document.getElementById("pvl-room-meta");
        if (metaEl) metaEl.textContent = mPayload.error;
        return;
      }
      if (Array.isArray(mPayload?.members)) {
        roomMeta = { ...roomMeta, members: mPayload.members };
        renderMembersGridOnly(mPayload.members);
      }
    });

    const roomUnsubOnly = lounge.onRoomChange((info) => {
      if (!info) return;

      const titleEl = document.getElementById("pvl-room-title");
      const metaEl = document.getElementById("pvl-room-meta");

      if (info.error) {
        showToast(info.error);
        if (metaEl) metaEl.textContent = info.error;
        return;
      }

      if (info.closed || info.kickedOrRemoved) {
        cleanupPublicLoungeUiSubs();
        closeModal(false);
        showToast(info.kickedOrRemoved ? "You were removed from the room." : "Room closed.");
        return;
      }

      roomMeta = {
        ...roomMeta,
        title: info.title || roomMeta.title || "Voice Room",
        ownerUid: info.ownerUid ?? roomMeta.ownerUid,
        ownerName: info.ownerName || roomMeta.ownerName || "Owner",
        admins: info.admins || roomMeta.admins || {},
        members: Array.isArray(info.members) ? info.members : roomMeta.members
      };

      if (titleEl) titleEl.textContent = roomMeta.title;
      renderMembersGridOnly(roomMeta.members || []);
    });

    activeLoungeRoomUnsub = () => {
      try { membersDirectUnsub?.(); } catch (_) {}
      try { roomUnsubOnly?.(); } catch (_) {}
    };
  }

  document.getElementById("btn-voice-room")?.addEventListener("click", openPublicVoiceLoungeModal);

  document.getElementById("nav-home")?.addEventListener("click", () => {
    if (window.LudoSound) window.LudoSound.click();
    closeModal(false);
    showToast("🏠 LUDO ADDA Home");
  });

  // =========================================================
  // SKIN SHOP (COMING SOON)
  // =========================================================
  function openSkinShopComingSoonModal() {
    if (window.LudoSound) window.LudoSound.click();
    openModal(
      "🎨 SKIN SHOP",
      `
      <div style="text-align:center;padding:24px 14px;display:flex;flex-direction:column;align-items:center;gap:10px;">
        <div style="font-size:2.2rem;">🎨</div>
        <div style="font-weight:950;font-size:1.05rem;color:#fde047;">COMING SOON</div>
        <div style="font-size:0.78rem;color:#94a3b8;line-height:1.45;">
          Custom dice, board themes &amp; pawn skins are coming soon.
        </div>
      </div>
      `
    );
  }

  document.getElementById("nav-skin-shop")?.addEventListener("click", openSkinShopComingSoonModal);
  document.querySelectorAll('[data-nav="skin-shop"], [data-tab="skin-shop"]').forEach((el) => {
    el.addEventListener("click", openSkinShopComingSoonModal);
  });

  document.addEventListener("click", (e) => {
    if (e.target.closest("#modal-overlay")) return;
    const triggerEl = e.target.closest("button, a, [role='button'], .nav-item, .bottom-nav-item, .tab-btn");
    if (!triggerEl) return;
    const idOrAttr = `${triggerEl.id || ""} ${triggerEl.dataset?.nav || ""} ${triggerEl.dataset?.tab || ""}`.toLowerCase();
    const labelText = String(triggerEl.textContent || "").toLowerCase().trim();
    if (idOrAttr.includes("skin-shop") || idOrAttr.includes("skinshop") || labelText === "skin shop") {
      e.preventDefault();
      e.stopImmediatePropagation();
      openSkinShopComingSoonModal();
    }
  }, true);

  // =========================================================
  // GOLD TOP-UP PACKAGES & MEMBERSHIP (PAYMENT COMING SOON)
  // =========================================================
  const GOLD_TOPUP_PACKAGES = Object.freeze([
    { id: "pkg_starter", name: "Starter Pack", artIcon: "🪙", gold: 1000, diamonds: 50, demoPrice: "₹50" },
    { id: "pkg_royal",   name: "Royal Pack",   artIcon: "👑", gold: 2000, diamonds: 100, demoPrice: "₹90" },
    { id: "pkg_pro",     name: "Pro Pack",     artIcon: "📦", gold: 4000, diamonds: 200, demoPrice: "₹199" },
    { id: "pkg_master",  name: "Master Pack",  artIcon: "👑", gold: 9000, diamonds: 450, demoPrice: "₹399" }
  ]);

  let activeTopUpDialogOpen = false;
  let activeMembershipDialogOpen = false;

  function openTopUpPackageDetailsDialog(pkg) {
    if (!pkg || activeTopUpDialogOpen) return;
    activeTopUpDialogOpen = true;
    const packTopUpIcon = pkg.artIcon || "🪙";

    openModal(
      `🪙 ${pkg.name.toUpperCase()} TOP-UP`,
      `
      <div class="gtu-wrap" id="topup-coming-soon-dialog">
        <div class="gtu-detail-card">
          <div class="gtu-detail-top">
            <div style="display:flex;align-items:center;gap:10px;min-width:0;">
              <span class="gtu-gold-art-badge">${escapeRoyalHtml(packTopUpIcon)}</span>
              <div>
                <div class="gtu-detail-pack-title">${escapeRoyalHtml(pkg.name)}</div>
                <div class="gtu-detail-pack-sub">🪙 Gold Top-Up Package</div>
              </div>
            </div>
            <span class="gtu-gold-art-badge">⚡</span>
          </div>

          <div class="gtu-detail-rows">
            <div class="gtu-detail-row">
              <span style="color:#e2e8f0;">🟡 Gold Reward</span>
              <strong style="color:#fde047;">${Number(pkg.gold || 0).toLocaleString()}</strong>
            </div>
            <div class="gtu-detail-row">
              <span style="color:#e2e8f0;">💎 Diamond Bonus</span>
              <strong style="color:#7dd3fc;">${Number(pkg.diamonds || 0).toLocaleString()}</strong>
            </div>
            <div class="gtu-detail-row">
              <span style="color:#e2e8f0;">🪙 Pack Price</span>
              <strong style="color:#f8fafc;">${escapeRoyalHtml(pkg.demoPrice || "")}</strong>
            </div>
          </div>

          <div class="gtu-detail-notice" id="topup-dialog-status-notice">
            🪙 Payment Coming Soon — Gold &amp; Diamond balances are not changed.
          </div>

          <button type="button" class="gtu-gold-btn" id="btn-topup-dialog-confirm">🪙 Top-Up</button>
        </div>
      </div>
      `
    );
    modalOverlay?.querySelector(".modal-card")?.classList.add("gtu-store-card");
    forceModalScrollTop(modalBody);

    document.getElementById("btn-topup-dialog-confirm")?.addEventListener("click", () => {
      if (window.LudoSound) window.LudoSound.click();
      const noticeEl = document.getElementById("topup-dialog-status-notice");
      if (noticeEl) {
        noticeEl.textContent = "🪙 Payment Coming Soon — Payment gateway not connected yet. Balance unchanged.";
      }
      showToast("🪙 Payment Coming Soon");
    });
  }

  function bindGoldTopUpButtons() {
    modalBody?.querySelectorAll(".btn-gtu-topup").forEach((btn) => {
      if (btn.dataset.topupBound === "1") return;
      btn.dataset.topupBound = "1";
      btn.onclick = null;

      btn.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        const pkgId = String(e.currentTarget.dataset.pkgId || "").trim();
        const pkg = GOLD_TOPUP_PACKAGES.find((p) => p.id === pkgId);
        if (!pkg) return;

        if (window.LudoSound) window.LudoSound.click();
        activeTopUpDialogOpen = false;
        openTopUpPackageDetailsDialog(pkg);
      });
    });
  }

  const MEMBERSHIP_PLANS = Object.freeze({
    silver: {
      id: "silver",
      title: "SILVER MEMBERSHIP",
      priceInr: 299,
      priceLabel: "₹299",
      emblem: "👑",
      subIcon: "🥈",
      durationDays: 30,
      cardClass: "is-silver",
      btnClass: "silver",
      features: [
        { icon: "🏅", label: "Silver Badge" },
        { icon: "🎲", label: "Silver Dice" },
        { icon: "🖼️", label: "Silver Frame" },
        { icon: "✨", label: "Name Glow" },
        { icon: "🎁", label: "Daily Bonus" }
      ]
    },
    diamond: {
      id: "diamond",
      title: "DIAMOND MEMBERSHIP",
      priceInr: 399,
      priceLabel: "₹399",
      emblem: "💎",
      subIcon: "👑",
      durationDays: 30,
      cardClass: "is-diamond",
      btnClass: "diamond",
      features: [
        { icon: "👑", label: "Diamond Crown" },
        { icon: "💎", label: "Diamond Badge" },
        { icon: "♟️", label: "Board Theme" },
        { icon: "⚡", label: "Profile Anim" },
        { icon: "🟡", label: "VIP Gold Boost" }
      ]
    }
  });

  function openMembershipDetailsDialog(plan) {
    if (!plan || activeMembershipDialogOpen) return;
    activeMembershipDialogOpen = true;
    const memArtIcon = plan.emblem || "👑";
    const benefitsSummary = plan.features.map((f) => f.label).join(" • ");

    openModal(
      `👑 ${plan.title}`,
      `
      <div class="gtu-wrap" id="membership-coming-soon-dialog">
        <div class="gtu-detail-card">
          <div class="gtu-detail-top">
            <div style="display:flex;align-items:center;gap:10px;min-width:0;">
              <span class="gtu-gold-art-badge">${escapeRoyalHtml(memArtIcon)}</span>
              <div>
                <div class="gtu-detail-pack-title">${escapeRoyalHtml(plan.title)}</div>
                <div class="gtu-detail-pack-sub">👑 ${escapeRoyalHtml(benefitsSummary)}</div>
              </div>
            </div>
            <span class="gtu-gold-art-badge">${escapeRoyalHtml(plan.subIcon || "⚡")}</span>
          </div>

          <div class="gtu-detail-rows">
            <div class="gtu-detail-row">
              <span style="color:#e2e8f0;">👑 Plan Duration</span>
              <strong style="color:#fde047;">${plan.durationDays} Days</strong>
            </div>
            <div class="gtu-detail-row">
              <span style="color:#e2e8f0;">✨ Benefits</span>
              <strong style="color:#7dd3fc;">${escapeRoyalHtml(benefitsSummary)}</strong>
            </div>
            <div class="gtu-detail-row">
              <span style="color:#e2e8f0;">👑 Plan Price</span>
              <strong style="color:#f8fafc;">${escapeRoyalHtml(plan.priceLabel)}</strong>
            </div>
          </div>

          <div class="gtu-detail-notice" id="membership-dialog-status-notice">
            👑 Payment Coming Soon — Membership is not activated.
          </div>

          <button type="button" class="gtu-gold-btn" id="btn-membership-dialog-confirm">👑 Membership</button>
        </div>
      </div>
      `
    );
    modalOverlay?.querySelector(".modal-card")?.classList.add("gtu-store-card");
    forceModalScrollTop(modalBody);

    document.getElementById("btn-membership-dialog-confirm")?.addEventListener("click", () => {
      if (window.LudoSound) window.LudoSound.click();
      const noticeEl = document.getElementById("membership-dialog-status-notice");
      if (noticeEl) {
        noticeEl.textContent = "👑 Payment Coming Soon — Payment gateway not connected yet. Membership not activated.";
      }
      showToast("👑 Payment Coming Soon");
    });
  }

  function getCurrentGoldBalanceSafe() {
    const profCoins = window.currentRoyalProfile?.coins;
    if (typeof profCoins === "number" && Number.isFinite(profCoins)) {
      return Math.max(0, Math.floor(profCoins));
    }
    const domText = String(document.getElementById("coin-balance")?.textContent || "0").replace(/,/g, "");
    return Math.max(0, Math.floor(Number(domText) || 0));
  }

  function getCurrentDiamondBalanceSafe() {
    const prof = window.currentRoyalProfile || {};
    const rawVal = prof.gems ?? prof.diamonds;
    if (typeof rawVal === "number" && Number.isFinite(rawVal)) {
      return Math.max(0, Math.floor(rawVal));
    }
    const domEl = document.getElementById("gem-balance");
    if (!domEl) return null;
    const parsed = Number(String(domEl.textContent || "").replace(/,/g, "").trim());
    return Number.isFinite(parsed) && parsed >= 0 ? Math.floor(parsed) : null;
  }

  function renderMembershipCardHtml(plan) {
    return `
      <div class="gtu-mem-card ${escapeRoyalHtml(plan.cardClass)}" data-mem-plan="${escapeRoyalHtml(plan.id)}">
        <div class="gtu-mem-head">
          <div class="gtu-mem-emblem-row">
            <span>${escapeRoyalHtml(plan.emblem || "👑")}</span>
            <span>${escapeRoyalHtml(plan.subIcon || "🟡")}</span>
          </div>
          <div class="gtu-mem-title">${escapeRoyalHtml(plan.title)}</div>
          <span class="gtu-mem-duration">${escapeRoyalHtml(plan.priceLabel)} • ${plan.durationDays} DAYS</span>
        </div>

        <div class="gtu-mem-status-box">
          <div class="gtu-mem-status-row">
            <span style="color:#94a3b8;font-weight:700;">Plan Price</span>
            <strong style="color:#fde047;">${escapeRoyalHtml(plan.priceLabel)}</strong>
          </div>
          <div class="gtu-mem-status-row">
            <span style="color:#94a3b8;font-weight:700;">Duration</span>
            <strong style="color:#f8fafc;">${plan.durationDays} Days</strong>
          </div>
          <div class="gtu-mem-status-row">
            <span style="color:#94a3b8;font-weight:700;">Status</span>
            <span class="gtu-badge-none">COMING SOON</span>
          </div>
        </div>

        <ul class="gtu-mem-features">
          ${plan.features.map((feat) => `
            <li>
              <span class="gtu-feat-icon">${escapeRoyalHtml(feat.icon || "✓")}</span>
              <span>${escapeRoyalHtml(feat.label)}</span>
            </li>
          `).join("")}
        </ul>

        <button
          type="button"
          class="gtu-mem-btn ${escapeRoyalHtml(plan.btnClass)} btn-activate-membership"
          data-plan-id="${escapeRoyalHtml(plan.id)}"
        >${escapeRoyalHtml(plan.priceLabel)}</button>
      </div>
    `;
  }

  function renderGameRoomsAndTopUpHtml(uid, coins, diamonds = null) {
    const diamondBadgeHtml = typeof diamonds === "number" && Number.isFinite(diamonds)
      ? `<span class="gtu-diamond-pill">💎 ${Math.max(0, Math.floor(diamonds)).toLocaleString()}</span>`
      : `<span class="gtu-diamond-pill">💎 VIP</span>`;

    return `
      <div class="gtu-wrap" id="game-rooms-topup-panel">
        <div class="gtu-balance-card">
          <div class="gtu-balance-left">
            <span class="gtu-coin-stack-badge">🪙</span>
            <div>
              <div class="gtu-balance-label">Your Gold Balance</div>
              <div class="gtu-balance-gold-row">
                <span>🟡</span>
                <span class="gtu-balance-gold-num" id="gtu-live-gold-val">${Math.max(0, Math.floor(Number(coins) || 0)).toLocaleString()}</span>
              </div>
            </div>
          </div>
          ${diamondBadgeHtml}
        </div>

        <div class="gtu-section">
          <div class="gtu-ribbon-banner">
            <span>🟡</span>
            <span>GOLD TOP-UP</span>
          </div>
          <div class="gtu-gold-grid">
            ${GOLD_TOPUP_PACKAGES.map((pkg) => `
              <div class="gtu-gold-card" data-topup-pkg="${escapeRoyalHtml(pkg.id)}">
                <div class="gtu-gold-top">
                  <span class="gtu-gold-pkg-name">${escapeRoyalHtml(pkg.name)}</span>
                  <span class="gtu-gold-art-badge">${escapeRoyalHtml(pkg.artIcon || "🪙")}</span>
                </div>
                <div class="gtu-pack-metrics">
                  <div class="gtu-pack-gold-line">
                    <span>🟡</span>
                    <span>${Number(pkg.gold || 0).toLocaleString()} Gold</span>
                  </div>
                  <div class="gtu-pack-diamond-line">
                    <span>💎</span>
                    <span>${Number(pkg.diamonds || 0).toLocaleString()} Diamond</span>
                  </div>
                </div>
                <button
                  type="button"
                  class="gtu-gold-btn btn-gtu-topup"
                  id="btn-topup-${escapeRoyalHtml(pkg.id)}"
                  data-pkg-id="${escapeRoyalHtml(pkg.id)}"
                >${escapeRoyalHtml(pkg.demoPrice || "")}</button>
              </div>
            `).join("")}
          </div>
        </div>

        <div class="gtu-section">
          <div class="gtu-ribbon-banner">
            <span>👑</span>
            <span>MEMBERSHIP</span>
          </div>
          <div class="gtu-membership-list">
            ${renderMembershipCardHtml(MEMBERSHIP_PLANS.silver)}
            ${renderMembershipCardHtml(MEMBERSHIP_PLANS.diamond)}
          </div>
        </div>
      </div>
    `;
  }

  async function openGameRoomsAndTopUpModal() {
    if (window.LudoSound) window.LudoSound.click();
    activeTopUpDialogOpen = false;
    activeMembershipDialogOpen = false;
    const uid = getCurrentUserIdSafe();

    let currentCoins = getCurrentGoldBalanceSafe();
    let currentDiamonds = getCurrentDiamondBalanceSafe();

    openModal("👑 GOLD STORE & MEMBERSHIP", renderGameRoomsAndTopUpHtml(uid, currentCoins, currentDiamonds));
    modalOverlay?.querySelector(".modal-card")?.classList.add("gtu-store-card");
    forceModalScrollTop(modalBody);

    bindGoldTopUpButtons();

    modalBody?.querySelectorAll(".btn-activate-membership").forEach((btn) => {
      if (btn.dataset.memBound === "1") return;
      btn.dataset.memBound = "1";
      btn.onclick = null;

      btn.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        const planId = String(e.currentTarget.dataset.planId || "");
        const plan = MEMBERSHIP_PLANS[planId];
        if (!plan) return;

        if (window.LudoSound) window.LudoSound.click();
        activeMembershipDialogOpen = false;
        openMembershipDetailsDialog(plan);
      });
    });

    if (uid && window.LudoGoldMatch?.fetchVerifiedFirebaseGoldBalance) {
      try {
        const balRes = await window.LudoGoldMatch.fetchVerifiedFirebaseGoldBalance();
        const verifiedCoins = typeof balRes?.coins === "number" && Number.isFinite(balRes.coins)
          ? Math.max(0, Math.floor(balRes.coins))
          : currentCoins;
        const verifiedGems = typeof balRes?.gems === "number" && Number.isFinite(balRes.gems)
          ? Math.max(0, Math.floor(balRes.gems))
          : currentDiamonds;

        if (document.getElementById("game-rooms-topup-panel")) {
          currentCoins = verifiedCoins;
          currentDiamonds = verifiedGems;
          const goldEl = document.getElementById("gtu-live-gold-val");
          if (goldEl) goldEl.textContent = verifiedCoins.toLocaleString();
          const diaPill = modalBody?.querySelector(".gtu-diamond-pill");
          if (diaPill && typeof verifiedGems === "number") {
            diaPill.textContent = `💎 ${verifiedGems.toLocaleString()}`;
          }
        }
      } catch (_) {}
    }
  }

  document.getElementById("nav-game-rooms")?.addEventListener("click", openGameRoomsAndTopUpModal);

  // =========================================================
  // PART 6: EVENTS SECTION (DAILY, WEEKLY, SPECIAL - COMING SOON)
  // =========================================================
  function buildEventsSectionHtml() {
    const sections = [
      { key: "daily", title: "1. Daily Tournament", icon: "🏆" },
      { key: "weekly", title: "2. Weekly Championship", icon: "👑" },
      { key: "special", title: "3. Special Event", icon: "✨" }
    ];

    return `
      <div class="royal-events-wrap" id="royal-events-section">
        ${sections.map((sec) => `
          <div class="royal-event-card" data-event-category="${escapeRoyalHtml(sec.key)}">
            <div class="royal-event-body">
              <div class="royal-event-top">
                <div class="royal-event-name">${escapeRoyalHtml(sec.title)}</div>
                <span class="royal-event-status is-upcoming">COMING SOON</span>
              </div>
              <div class="royal-event-meta">
                <span>${escapeRoyalHtml(sec.icon)} Coming Soon — Tournaments will open in a future update.</span>
              </div>
              <button type="button" class="golden-start-btn btn-coming-soon-event" data-event-title="${escapeRoyalHtml(sec.title)}" style="padding:10px 12px;font-size:0.8rem;">
                <span>⏳</span>
                <span>COMING SOON</span>
              </button>
            </div>
          </div>
        `).join("")}
      </div>
    `;
  }

  function openRoyalEventsModal() {
    if (window.LudoSound) window.LudoSound.click();
    openModal("EVENTS", buildEventsSectionHtml());

    modalBody?.querySelectorAll(".btn-coming-soon-event").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (window.LudoSound) window.LudoSound.click();
        const titleText = btn.dataset.eventTitle || "Events";
        showToast(`⏳ ${titleText} — Coming Soon!`);
      });
    });
  }

  document.getElementById("btn-events")?.addEventListener("click", openRoyalEventsModal);

  window.addEventListener("ludo-events-updated", () => {
    if (modalOverlay && !modalOverlay.classList.contains("hidden") && document.getElementById("royal-events-section")) {
      openRoyalEventsModal();
    }
  });

  // =========================================================
  // PART 7: ALERTS NOTIFICATION CENTER (6 TYPES + LIVE ROOM INVITES)
  // =========================================================
  const ALERT_TYPE_META = Object.freeze({
    friend_request: { icon: "👥", label: "Friend Request", targetScreen: "friends" },
    game_invite:    { icon: "🎲", label: "Game Invite",    targetScreen: "online" },
    room_invite:    { icon: "🏰", label: "Room Invite",    targetScreen: "private_room" },
    match_result:   { icon: "🏅", label: "Match Result",   targetScreen: "profile" },
    event_update:   { icon: "🏆", label: "Event Update",   targetScreen: "events" },
    system_notice:  { icon: "📢", label: "System Notice",  targetScreen: "wallet" }
  });

  let latestIncomingInvitesMap = {};
  if (typeof window.LudoTextChat?.subscribeToMyIncomingInvites === "function") {
    window.LudoTextChat.subscribeToMyIncomingInvites((invObj) => {
      latestIncomingInvitesMap = invObj || {};
      const pendingList = Object.values(latestIncomingInvitesMap).filter(
        (x) => x && String(x.status || "").toLowerCase() === "invited" && x.roomId
      );
      if (pendingList.length > 0 && modalOverlay && !modalOverlay.classList.contains("hidden") && document.getElementById("royal-alerts-center")) {
        openAlertsCenterModal();
      }
    });
  }

  function navigateFromNotificationType(type, roomId = "") {
    const meta = ALERT_TYPE_META[type] || ALERT_TYPE_META.system_notice;
    closeModal(false);

    if (type === "room_invite" && roomId) {
      openPrivateRoomLobbyModal(roomId);
      return;
    }

    if (meta.targetScreen === "friends") {
      document.getElementById("nav-friends")?.click();
    } else if (meta.targetScreen === "online") {
      document.getElementById("btn-play-online")?.click();
    } else if (meta.targetScreen === "private_room") {
      document.getElementById("btn-private-room")?.click();
    } else if (meta.targetScreen === "profile") {
      openPlayerProfileModal();
    } else if (meta.targetScreen === "events") {
      openRoyalEventsModal();
    } else {
      openRoyalWalletModal();
    }
  }

  function buildAlertsCenterHtml(notifications = []) {
    const list = Array.isArray(notifications) ? notifications : [];
    const pendingInvites = Object.values(latestIncomingInvitesMap || {}).filter(
      (x) => x && String(x.status || "").toLowerCase() === "invited" && x.roomId
    );
    const hasUnread = list.some((n) => n && !n.read);

    const inviteCardsHtml = pendingInvites.map((inv) => `
      <div class="royal-alert-card is-unread" style="flex-direction:column;gap:8px;cursor:default;">
        <div style="display:flex;align-items:center;gap:10px;width:100%;">
          <div class="royal-alert-icon">🏰</div>
          <div class="royal-alert-content">
            <div class="royal-alert-title">Private Room Invite (${escapeRoyalHtml(inv.roomId)})</div>
            <div class="royal-alert-msg">${escapeRoyalHtml(inv.hostName || "Host")} invited you to a ${inv.maxPlayers === 2 ? "2P" : "4P"} room.</div>
          </div>
        </div>
        <div style="display:flex;gap:8px;width:100%;">
          <button type="button" class="golden-start-btn btn-accept-room-invite" data-inv-room="${escapeRoyalHtml(inv.roomId)}" style="padding:8px 10px;font-size:0.74rem;">Accept</button>
          <button type="button" class="royal-secondary-btn danger btn-decline-room-invite" data-inv-room="${escapeRoyalHtml(inv.roomId)}" style="padding:8px 10px;font-size:0.74rem;">Reject</button>
        </div>
      </div>
    `).join("");

    const cardsHtml = list.length > 0
      ? list.map((n) => {
          const meta = ALERT_TYPE_META[n.type] || ALERT_TYPE_META.system_notice;
          const titleText = n.title || meta.label;
          const isUnread = !Boolean(n.read);
          return `
            <div class="royal-alert-card ${isUnread ? "is-unread" : ""}" data-alert-id="${escapeRoyalHtml(n.id)}" data-alert-type="${escapeRoyalHtml(n.type)}" data-alert-room="${escapeRoyalHtml(n.roomId || "")}">
              <div class="royal-alert-icon">${escapeRoyalHtml(meta.icon)}</div>
              <div class="royal-alert-content">
                <div class="royal-alert-top">
                  <div class="royal-alert-title">${escapeRoyalHtml(titleText)}</div>
                  <div class="royal-alert-time">${escapeRoyalHtml(formatTransactionDateTime(n.createdAt))}</div>
                </div>
                <div class="royal-alert-msg">${escapeRoyalHtml(n.message || "")}</div>
              </div>
              ${isUnread ? `<span class="royal-unread-dot" aria-label="Unread"></span>` : ""}
            </div>
          `;
        }).join("")
      : (pendingInvites.length === 0 ? `<div class="royal-alerts-empty">No notifications</div>` : "");

    return `
      <div class="royal-alerts-wrap" id="royal-alerts-center">
        <div class="royal-alerts-toolbar">
          <button type="button" class="royal-copy-btn" id="btn-alerts-mark-all" style="padding:7px 10px;font-size:0.72rem;" ${hasUnread ? "" : "disabled"}>
            Mark All as Read
          </button>
          <button type="button" class="royal-secondary-btn danger" id="btn-alerts-clear-all" style="padding:7px 10px;font-size:0.72rem;" ${list.length > 0 ? "" : "disabled"}>
            Clear All
          </button>
        </div>
        <div class="royal-alerts-list">${inviteCardsHtml}${cardsHtml}</div>
      </div>
    `;
  }

  function openAlertsCenterModal() {
    if (window.LudoSound) window.LudoSound.click();
    const list = Array.isArray(window.__royalUserNotifications) ? window.__royalUserNotifications : [];
    openModal("ALERTS", buildAlertsCenterHtml(list));

    modalBody?.querySelectorAll(".btn-accept-room-invite").forEach((btn) => {
      btn.addEventListener("click", async (e) => {
        const b = e.currentTarget;
        const rCode = String(b.dataset.invRoom || "").trim().toUpperCase();
        if (!rCode) return;
        b.disabled = true;
        try {
          await window.LudoTextChat?.respondToRoomInvite?.(rCode, "accepted");
          const roomApi = window.LudoOnlineRoom || window.__royalRoomApi;
          if (typeof roomApi?.joinPrivateRoom === "function") {
            await roomApi.joinPrivateRoom(rCode);
          }
          openPrivateRoomLobbyModal(rCode);
        } catch (err) {
          b.disabled = false;
          showToast(err?.message || "Unable to join invited room.");
        }
      });
    });

    modalBody?.querySelectorAll(".btn-decline-room-invite").forEach((btn) => {
      btn.addEventListener("click", async (e) => {
        const b = e.currentTarget;
        const rCode = String(b.dataset.invRoom || "").trim().toUpperCase();
        if (!rCode) return;
        b.disabled = true;
        await window.LudoTextChat?.respondToRoomInvite?.(rCode, "declined");
        delete latestIncomingInvitesMap[rCode];
        showToast("Room invitation declined.");
        openAlertsCenterModal();
      });
    });

    document.getElementById("btn-alerts-mark-all")?.addEventListener("click", async () => {
      if (window.__royalNotificationsApi?.markAllAsRead) {
        await window.__royalNotificationsApi.markAllAsRead().catch(() => {});
      }
    });

    document.getElementById("btn-alerts-clear-all")?.addEventListener("click", async () => {
      if (window.__royalNotificationsApi?.clearAll) {
        await window.__royalNotificationsApi.clearAll().catch(() => {});
      }
    });

    modalBody?.querySelectorAll(".royal-alert-card[data-alert-id]").forEach((card) => {
      card.addEventListener("click", async () => {
        const alertId = card.dataset.alertId || "";
        const alertType = card.dataset.alertType || "system_notice";
        const alertRoom = card.dataset.alertRoom || "";
        if (alertId && window.__royalNotificationsApi?.markAsRead) {
          await window.__royalNotificationsApi.markAsRead(alertId).catch(() => {});
        }
        navigateFromNotificationType(alertType, alertRoom);
      });
    });
  }

  document.getElementById("btn-alerts")?.addEventListener("click", openAlertsCenterModal);

  window.addEventListener("ludo-notifications-updated", () => {
    if (modalOverlay && !modalOverlay.classList.contains("hidden") && document.getElementById("royal-alerts-center")) {
      openAlertsCenterModal();
    }
  });

  document.getElementById("nav-chats")?.addEventListener("click", () => {
    if (window.LudoSound) window.LudoSound.click();
    openPrivateChatModal();
  });

  // =========================================================
  // PART 5: DAILY REWARDS CENTER (LOGIN, MISSIONS, CHEST, WEEKLY, ACHIEVEMENTS)
  // =========================================================
  const DAILY_LOGIN_SCHEDULE = [
    { day: 1, coins: 100, gems: 0 },
    { day: 2, coins: 150, gems: 0 },
    { day: 3, coins: 200, gems: 5 },
    { day: 4, coins: 250, gems: 0 },
    { day: 5, coins: 300, gems: 10 },
    { day: 6, coins: 400, gems: 0 },
    { day: 7, coins: 600, gems: 25 }
  ];

  const DAILY_TREASURE_REWARD = { coins: 150, gems: 5 };
  const WEEKLY_BONUS_REWARD = { coins: 1000, gems: 40 };

  function getServerNowMs() {
    const offset = Number(window.__LUDO_SERVER_TIME_OFFSET_MS__ || 0);
    return Date.now() + (Number.isFinite(offset) ? offset : 0);
  }

  function getServerDayKey(nowMs = getServerNowMs()) {
    const d = new Date(nowMs);
    const y = d.getUTCFullYear();
    const m = String(d.getUTCMonth() + 1).padStart(2, "0");
    const day = String(d.getUTCDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }

  function getSecondsUntilNextUtcDay(nowMs = getServerNowMs()) {
    const d = new Date(nowMs);
    const nextUtcMidnight = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1, 0, 0, 0, 0);
    return Math.max(0, Math.floor((nextUtcMidnight - nowMs) / 1000));
  }

  function formatCountdownHms(totalSec) {
    const s = Math.max(0, Math.floor(Number(totalSec) || 0));
    const h = String(Math.floor(s / 3600)).padStart(2, "0");
    const m = String(Math.floor((s % 3600) / 60)).padStart(2, "0");
    const sec = String(s % 60).padStart(2, "0");
    return `${h}:${m}:${sec}`;
  }

  function getDailyProgressStorageKey(uid) {
    return `ludo_adda_daily_rewards_${String(uid || "").trim()}`;
  }

  function loadDailyCenterState(uid) {
    const cleanUid = String(uid || "").trim();
    const dayKey = getServerDayKey();
    const fallback = {
      lastDayKey: "",
      loginStreak: 0,
      claimedLoginDays: [],
      chestClaimedDay: "",
      weeklyClaimedCycle: "",
      claimedMissions: [],
      claimedAchievements: []
    };
    if (!cleanUid) return fallback;

    const dbState = window.currentRoyalProfile?.dailyRewards;
    let localState = null;
    try {
      const raw = localStorage.getItem(getDailyProgressStorageKey(cleanUid));
      if (raw) localState = JSON.parse(raw);
    } catch (_) {}

    const merged = {
      ...fallback,
      ...(localState && typeof localState === "object" ? localState : {}),
      ...(dbState && typeof dbState === "object" ? dbState : {})
    };

    if (merged.lastDayKey && merged.lastDayKey !== dayKey) {
      merged.claimedMissions = [];
      merged.claimedAchievements = [];
    }
    return merged;
  }

  function saveDailyCenterState(uid, stateObj) {
    const cleanUid = String(uid || "").trim();
    if (!cleanUid) return;
    try {
      localStorage.setItem(getDailyProgressStorageKey(cleanUid), JSON.stringify(stateObj));
    } catch (_) {}
    window.currentRoyalProfile = {
      ...(window.currentRoyalProfile || {}),
      dailyRewards: stateObj
    };
    if (typeof window.__royalSyncDailyRewardsState === "function") {
      window.__royalSyncDailyRewardsState(cleanUid, stateObj).catch(() => {});
    }
  }

  async function creditRewardWithGuard(claimId, reason, coinsAmt, gemsAmt) {
    const uid = String(window.auth?.currentUser?.uid || window.currentRoyalUser?.uid || "").trim();
    if (!uid) {
      showToast("⚠️ Please sign in (Guest, Google, or Facebook) to claim rewards.");
      return { ok: false };
    }

    const walletApi = window.__royalWalletApi;
    if (!walletApi || typeof walletApi.requestVerifiedSpendOrReward !== "function") {
      showToast("⚠️ Wallet service is not connected.");
      return { ok: false };
    }

    if (coinsAmt > 0) {
      const cRes = await walletApi.requestVerifiedSpendOrReward({
        actionType: "reward",
        amount: coinsAmt,
        currency: "coins",
        reason,
        claimId: `${claimId}_coins`
      });
      if (!cRes?.ok) {
        showToast(`⚠️ ${cRes?.error || "Unable to claim Gold reward."}`);
        return { ok: false };
      }
    }

    if (gemsAmt > 0) {
      const gRes = await walletApi.requestVerifiedSpendOrReward({
        actionType: "reward",
        amount: gemsAmt,
        currency: "gems",
        reason,
        claimId: `${claimId}_gems`
      });
      if (!gRes?.ok) {
        showToast(`⚠️ ${gRes?.error || "Unable to claim Diamond reward."}`);
        return { ok: false };
      }
    }

    return { ok: true };
  }

  function getRealMissionsAndAchievements(profile = {}) {
    const stats = computeStatsFromRealHistory(profile);
    const todayStats = profile.dailyStats || {};
    const matchesToday = Math.max(0, Number(todayStats.matchesPlayed ?? 0) || 0);
    const winsToday = Math.max(0, Number(todayStats.wins ?? 0) || 0);

    const missions = [
      {
        id: "mission_play_1",
        title: "Play 1 Ludo Match Today",
        progress: Math.min(1, matchesToday),
        target: 1,
        completed: matchesToday >= 1,
        coins: 100,
        gems: 0
      },
      {
        id: "mission_win_1",
        title: "Win 1 Match Today",
        progress: Math.min(1, winsToday),
        target: 1,
        completed: winsToday >= 1,
        coins: 150,
        gems: 5
      }
    ];

    const achievements = [
      {
        id: "ach_first_win",
        title: "First Victory",
        completed: stats.totalWins >= 1,
        coins: 200,
        gems: 5
      },
      {
        id: "ach_streak_3",
        title: "3-Match Win Streak",
        completed: stats.currentStreak >= 3,
        coins: 350,
        gems: 15
      }
    ];

    return { missions, achievements, streak: Number(profile.dailyRewards?.loginStreak || 0) };
  }

  function openDailyRewardsCenterModal() {
    const uid = String(window.auth?.currentUser?.uid || window.currentRoyalUser?.uid || "").trim();
    if (!uid) {
      showToast("⚠️ Please sign in first to access Daily Rewards Center.");
      return;
    }

    const dayKey = getServerDayKey();
    let state = loadDailyCenterState(uid);
    const nextLoginDayIndex = Math.min(7, Math.max(1, (Number(state.loginStreak) || 0) + 1));
    const claimedTodayLogin = Array.isArray(state.claimedLoginDays) && state.claimedLoginDays.includes(dayKey);
    const chestClaimedToday = state.chestClaimedDay === dayKey;
    const weeklyUnlocked = (Number(state.loginStreak) || 0) >= 7;
    const weeklyClaimed = state.weeklyClaimedCycle === `week_${dayKey.slice(0, 7)}`;
    const { missions, achievements, streak } = getRealMissionsAndAchievements(window.currentRoyalProfile || {});

    const loginCardsHtml = DAILY_LOGIN_SCHEDULE.map((item) => {
      const isCurrentAvailable = !claimedTodayLogin && item.day === nextLoginDayIndex;
      const isAlreadyClaimed = item.day < nextLoginDayIndex || (claimedTodayLogin && item.day <= (Number(state.loginStreak) || 0));
      const statusClass = isAlreadyClaimed ? "is-claimed" : (isCurrentAvailable ? "is-available" : "is-locked");
      const statusText = isAlreadyClaimed ? "Claimed" : (isCurrentAvailable ? "Available" : "Locked");
      const rewardText = item.gems > 0 ? `${item.coins} 🟡 + ${item.gems} 💎` : `${item.coins} 🟡`;

      return `
        <div class="royal-reward-card ${statusClass}">
          <div style="font-size:0.72rem;font-weight:900;color:#facc15;">Day ${item.day}</div>
          <div style="font-size:0.72rem;font-weight:800;color:#f8fafc;">${escapeRoyalHtml(rewardText)}</div>
          <button type="button" class="royal-claim-btn" data-claim-login-day="${item.day}" ${isCurrentAvailable ? "" : "disabled"}>
            ${escapeRoyalHtml(statusText)}
          </button>
        </div>
      `;
    }).join("");

    const missionsHtml = missions.map((m) => {
      const alreadyClaimed = Array.isArray(state.claimedMissions) && state.claimedMissions.includes(m.id);
      const canClaim = m.completed && !alreadyClaimed;
      const statusLabel = alreadyClaimed ? "Claimed" : (canClaim ? "Claim" : "Locked");
      const rewText = m.gems > 0 ? `${m.coins} 🟡 + ${m.gems} 💎` : `${m.coins} 🟡`;
      return `
        <div class="royal-daily-row-card">
          <div>
            <div style="font-size:0.8rem;font-weight:800;color:#f8fafc;">${escapeRoyalHtml(m.title)}</div>
            <div style="font-size:0.68rem;color:#94a3b8;">Progress: ${m.progress}/${m.target} • Reward: ${escapeRoyalHtml(rewText)}</div>
          </div>
          <button type="button" class="royal-claim-btn" data-claim-mission="${escapeRoyalHtml(m.id)}" ${canClaim ? "" : "disabled"}>
            ${escapeRoyalHtml(statusLabel)}
          </button>
        </div>
      `;
    }).join("");

    const achievementsHtml = achievements.map((a) => {
      const alreadyClaimed = Array.isArray(state.claimedAchievements) && state.claimedAchievements.includes(a.id);
      const canClaim = a.completed && !alreadyClaimed;
      const statusLabel = alreadyClaimed ? "Claimed" : (canClaim ? "Claim" : "Locked");
      return `
        <div class="royal-daily-row-card">
          <div>
            <div style="font-size:0.8rem;font-weight:800;color:#f8fafc;">${escapeRoyalHtml(a.title)}</div>
            <div style="font-size:0.68rem;color:#94a3b8;">Reward: ${a.coins} 🟡 + ${a.gems} 💎</div>
          </div>
          <button type="button" class="royal-claim-btn" data-claim-ach="${escapeRoyalHtml(a.id)}" ${canClaim ? "" : "disabled"}>
            ${escapeRoyalHtml(statusLabel)}
          </button>
        </div>
      `;
    }).join("");

    openModal("🎁 DAILY REWARDS CENTER", `
      <div class="royal-daily-center" id="daily-rewards-center-panel">
        <div class="royal-daily-timer-banner">
          <div style="font-size:0.74rem;font-weight:800;color:#facc15;">⏳ Daily Reset Timer</div>
          <div style="font-size:0.84rem;font-weight:900;color:#38bdf8;" id="daily-reset-countdown">${formatCountdownHms(getSecondsUntilNextUtcDay())}</div>
        </div>

        <div class="royal-daily-section">
          <div class="royal-section-title">1. Daily Login Rewards (7-Day Calendar)</div>
          <div class="royal-login-grid">${loginCardsHtml}</div>
        </div>

        <div class="royal-daily-section">
          <div class="royal-section-title">2. Daily Missions</div>
          ${missionsHtml}
        </div>

        <div class="royal-daily-section">
          <div class="royal-section-title">3. Daily Treasure Chest</div>
          <div class="royal-daily-row-card">
            <div>
              <div style="font-size:0.8rem;font-weight:800;color:#f8fafc;">Free Daily Chest</div>
              <div style="font-size:0.68rem;color:#94a3b8;">Reward: ${DAILY_TREASURE_REWARD.coins} 🟡 + ${DAILY_TREASURE_REWARD.gems} 💎 (Once daily)</div>
            </div>
            <button type="button" class="royal-claim-btn" id="btn-claim-daily-chest" ${chestClaimedToday ? "disabled" : ""}>
              ${chestClaimedToday ? "Claimed" : "Open Chest"}
            </button>
          </div>
        </div>

        <div class="royal-daily-section">
          <div class="royal-section-title">4. Weekly Bonus (7-Day Streak)</div>
          <div class="royal-daily-row-card">
            <div>
              <div style="font-size:0.8rem;font-weight:800;color:#f8fafc;">Royal 7-Day Login Bonus</div>
              <div style="font-size:0.68rem;color:#94a3b8;">Streak: ${streak}/7 days • Reward: ${WEEKLY_BONUS_REWARD.coins} 🟡 + ${WEEKLY_BONUS_REWARD.gems} 💎</div>
            </div>
            <button type="button" class="royal-claim-btn" id="btn-claim-weekly-bonus" ${weeklyUnlocked && !weeklyClaimed ? "" : "disabled"}>
              ${weeklyClaimed ? "Claimed" : (weeklyUnlocked ? "Claim Bonus" : "Locked")}
            </button>
          </div>
        </div>

        <div class="royal-daily-section">
          <div class="royal-section-title">5. Daily Achievements</div>
          ${achievementsHtml}
        </div>
      </div>
    `);

    const ticker = setInterval(() => {
      const cdEl = document.getElementById("daily-reset-countdown");
      if (!cdEl) {
        clearInterval(ticker);
        return;
      }
      cdEl.textContent = formatCountdownHms(getSecondsUntilNextUtcDay());
    }, 1000);

    modalBody?.querySelectorAll("[data-claim-login-day]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const dayNum = Number(btn.dataset.claimLoginDay);
        const sched = DAILY_LOGIN_SCHEDULE.find((x) => x.day === dayNum);
        if (!sched || claimedTodayLogin || dayNum !== nextLoginDayIndex) return;
        btn.disabled = true;
        const okRes = await creditRewardWithGuard(
          `daily_login_${dayKey}_d${dayNum}`,
          `Daily Login Day ${dayNum}`,
          sched.coins,
          sched.gems
        );
        if (!okRes.ok) {
          btn.disabled = false;
          return;
        }
        state = {
          ...state,
          lastDayKey: dayKey,
          loginStreak: dayNum,
          claimedLoginDays: Array.from(new Set([...(state.claimedLoginDays || []), dayKey]))
        };
        saveDailyCenterState(uid, state);
        showToast(`✅ Day ${dayNum} login reward claimed!`);
        openDailyRewardsCenterModal();
      });
    });

    modalBody?.querySelectorAll("[data-claim-mission]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const mId = String(btn.dataset.claimMission || "");
        const mission = missions.find((x) => x.id === mId);
        if (!mission || !mission.completed || (state.claimedMissions || []).includes(mId)) return;
        btn.disabled = true;
        const okRes = await creditRewardWithGuard(
          `daily_mission_${dayKey}_${mId}`,
          mission.title,
          mission.coins,
          mission.gems
        );
        if (!okRes.ok) {
          btn.disabled = false;
          return;
        }
        state = {
          ...state,
          lastDayKey: dayKey,
          claimedMissions: Array.from(new Set([...(state.claimedMissions || []), mId]))
        };
        saveDailyCenterState(uid, state);
        showToast(`✅ ${mission.title} claimed!`);
        openDailyRewardsCenterModal();
      });
    });

    document.getElementById("btn-claim-daily-chest")?.addEventListener("click", async (e) => {
      const btn = e.currentTarget;
      if (state.chestClaimedDay === dayKey) return;
      btn.disabled = true;
      const okRes = await creditRewardWithGuard(
        `daily_chest_${dayKey}`,
        "Daily Treasure Chest",
        DAILY_TREASURE_REWARD.coins,
        DAILY_TREASURE_REWARD.gems
      );
      if (!okRes.ok) {
        btn.disabled = false;
        return;
      }
      state = {
        ...state,
        lastDayKey: dayKey,
        chestClaimedDay: dayKey
      };
      saveDailyCenterState(uid, state);
      showToast("✅ Daily Treasure Chest opened!");
      openDailyRewardsCenterModal();
    });

    document.getElementById("btn-claim-weekly-bonus")?.addEventListener("click", async (e) => {
      const btn = e.currentTarget;
      const cycleKey = `week_${dayKey.slice(0, 7)}`;
      if ((Number(state.loginStreak) || 0) < 7 || state.weeklyClaimedCycle === cycleKey) return;
      btn.disabled = true;
      const okRes = await creditRewardWithGuard(
        `weekly_bonus_${cycleKey}`,
        "Weekly 7-Day Login Bonus",
        WEEKLY_BONUS_REWARD.coins,
        WEEKLY_BONUS_REWARD.gems
      );
      if (!okRes.ok) {
        btn.disabled = false;
        return;
      }
      state = {
        ...state,
        lastDayKey: dayKey,
        weeklyClaimedCycle: cycleKey
      };
      saveDailyCenterState(uid, state);
      showToast("✅ Weekly Bonus claimed!");
      openDailyRewardsCenterModal();
    });

    modalBody?.querySelectorAll("[data-claim-ach]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const aId = String(btn.dataset.claimAch || "");
        const ach = achievements.find((x) => x.id === aId);
        if (!ach || !ach.completed || (state.claimedAchievements || []).includes(aId)) return;
        btn.disabled = true;
        const okRes = await creditRewardWithGuard(
          `daily_ach_${dayKey}_${aId}`,
          ach.title,
          ach.coins,
          ach.gems
        );
        if (!okRes.ok) {
          btn.disabled = false;
          return;
        }
        state = {
          ...state,
          lastDayKey: dayKey,
          claimedAchievements: Array.from(new Set([...(state.claimedAchievements || []), aId]))
        };
        saveDailyCenterState(uid, state);
        showToast(`✅ ${ach.title} claimed!`);
        openDailyRewardsCenterModal();
      });
    });
  }

  document.getElementById("btn-daily")?.addEventListener("click", openDailyRewardsCenterModal);

  window.addEventListener("resize", () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
    resizeHeroStageCanvas();
    if (isBoardActive) {
      setLockedBoardCamera();
      positionCornerPods();
      syncBoardPlayerPanelsUi();
      syncVoiceChatUiVisuals();
    }
  });

  const clock = new THREE.Clock();
  function animate() {
    requestAnimationFrame(animate);
    const now = performance.now();
    const t = clock.getElapsedTime();

    if (!isBoardActive) {
      renderRoyalHeroStage(t);
    } else {
      updateAndRenderCornerDice(now, t);
      syncBoardPlayerPanelsUi();
      syncVoiceChatUiVisuals();
      if (window.LudoBoard3D && window.LudoBoard3D.animate) {
        const activeTurnColor = window.LudoEngine?.getTurnState?.()?.currentColor || null;
        window.LudoBoard3D.animate(t, activeTurnColor);
      }
      if (window.LudoEngine) {
        window.LudoEngine.animateHighlights(t);
      }
    }

    renderer.render(scene, camera);
  }
  animate();

  // =========================================================
  // PART 4: EARN REWARDS & ADS CENTER - LIVE PROGRESS & SSV BRIDGE
  // =========================================================
  const REWARD_MILESTONES = {
    targetAds: 20,
    firstMilestoneAds: 10,
    firstMilestoneGold: 1500,
    secondMilestoneExtraGold: 3000,
    secondMilestoneExtraDiamonds: 50
  };

  let latestRewardData = { completedAds: 0 };
  let activeAdRewardEarnedFlag = false;

  function getCurrentUserIdSafe() {
    if (typeof currentUser !== "undefined" && currentUser && currentUser.uid) {
      return currentUser.uid;
    }
    if (window.currentRoyalUser && window.currentRoyalUser.uid) {
      return window.currentRoyalUser.uid;
    }
    if (typeof firebase !== "undefined" && firebase.auth && firebase.auth().currentUser) {
      return firebase.auth().currentUser.uid;
    }
    return "";
  }

  function getCompletedAdsFromProfile() {
    const profile = window.currentRoyalProfile || {};
    const fromAdRewards = profile?.adRewards?.completedAds;
    if (typeof fromAdRewards === "number") return fromAdRewards;
    if (typeof profile?.completedAds === "number") return profile.completedAds;
    return Number(latestRewardData?.completedAds) || 0;
  }

  function createRewardSessionId(uid) {
    return `${uid}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  }

  function getRewardStatusText(completedAds) {
    const count = Math.min(20, Math.max(0, Number(completedAds) || 0));
    if (count >= 20) return "Completed (20/20)";
    if (count >= 10) return `${20 - count} ads left for 3000 Gold + 50 Diamonds`;
    return `${10 - count} ads left for 1500 Gold`;
  }

  function buildAdsCenterInnerHtml(completedAds) {
    const count = Math.min(20, Math.max(0, Number(completedAds) || 0));
    const pct = Math.round((count / REWARD_MILESTONES.targetAds) * 100);
    const done20 = count >= 20;

    return `
      <div class="royal-ads-center-card" id="royal-ads-center-panel">
        <div class="royal-ads-progress-top">
          <span>Daily Ad Progress</span>
          <span class="royal-ads-progress-count" id="reward-progress-count">${count}/20</span>
        </div>

        <div class="royal-ads-progress-track">
          <div class="royal-ads-progress-fill" id="reward-progress-bar" style="width:${pct}%;"></div>
        </div>

        <div class="royal-ads-reward-box">
          <div class="royal-ads-reward-line">
            <span>10 Ads</span>
            <span class="royal-ads-reward-val">= 1500 Gold</span>
          </div>
          <div class="royal-ads-reward-line">
            <span>20 Ads</span>
            <span class="royal-ads-reward-val">= 3000 Gold + 50 Diamonds</span>
          </div>
        </div>

        <div id="reward-status-text" style="font-size:0.74rem;color:#94a3b8;text-align:center;min-height:16px;">
          ${escapeRoyalHtml(getRewardStatusText(count))}
        </div>

        <button id="watch-rewarded-ad-btn" type="button" class="golden-start-btn" ${done20 ? "disabled" : ""}>
          <span>${done20 ? "✓" : "▶️"}</span>
          <span>${done20 ? "COMPLETED (20/20)" : "WATCH AD"}</span>
        </button>
      </div>
    `;
  }

  function renderEarnRewardsCard(containerEl, rewardData = {}) {
    if (!containerEl) return;
    const rawAds =
      typeof rewardData.completedAds === "number"
        ? rewardData.completedAds
        : getCompletedAdsFromProfile();

    latestRewardData = { ...latestRewardData, ...rewardData, completedAds: rawAds };
    containerEl.innerHTML = buildAdsCenterInnerHtml(rawAds);

    const btn = containerEl.querySelector("#watch-rewarded-ad-btn");
    if (btn && Math.min(20, Math.max(0, Number(rawAds) || 0)) < 20) {
      btn.addEventListener("click", () => handleWatchRewardedAdClick(btn));
    }
  }

  function openAdsCenterModal() {
    if (window.LudoSound) window.LudoSound.click();
    const uid = getCurrentUserIdSafe();
    const count = uid ? Math.min(20, Math.max(0, Number(getCompletedAdsFromProfile()) || 0)) : 0;

    openModal("ADS CENTER", buildAdsCenterInnerHtml(count));

    const btn = document.getElementById("watch-rewarded-ad-btn");
    const statusEl = document.getElementById("reward-status-text");
    if (!uid) {
      if (btn) btn.disabled = true;
      if (statusEl) statusEl.textContent = "Sign in required";
      return;
    }
    if (btn && count < 20) {
      btn.addEventListener("click", () => handleWatchRewardedAdClick(btn));
    }
  }

  document.getElementById("btn-ads")?.addEventListener("click", openAdsCenterModal);

  function handleWatchRewardedAdClick(buttonEl) {
    const uid = getCurrentUserIdSafe();
    const statusEl = document.getElementById("reward-status-text");

    if (!uid) {
      if (statusEl) statusEl.textContent = "Sign in required";
      return;
    }

    if (!window.LudoAdBridge || typeof window.LudoAdBridge.showRewardedAd !== "function") {
      if (statusEl) statusEl.textContent = "Android app required";
      return;
    }

    activeAdRewardEarnedFlag = false;
    const sessionId = createRewardSessionId(uid);
    if (buttonEl) buttonEl.disabled = true;
    if (statusEl) statusEl.textContent = "Loading...";

    try {
      window.LudoAdBridge.showRewardedAd(uid, sessionId);
    } catch (err) {
      if (buttonEl) buttonEl.disabled = false;
      if (statusEl) statusEl.textContent = "Unable to start ad";
    }
  }

  async function applyVerifiedAdCompletionProgress(uid) {
    const cleanUid = String(uid || "").trim();
    if (!cleanUid) return;

    const dayKey = getServerDayKey();
    const prevAdObj = window.currentRoyalProfile?.adRewards || {};
    const sameDay = prevAdObj.dayKey === dayKey;
    const prevCount = sameDay ? Math.min(20, Math.max(0, Number(prevAdObj.completedAds) || 0)) : 0;

    if (prevCount >= 20) return;

    const nextCount = prevCount + 1;
    const claimedMilestones = sameDay && Array.isArray(prevAdObj.claimedMilestones)
      ? [...prevAdObj.claimedMilestones]
      : [];

    if (nextCount >= 10 && !claimedMilestones.includes("ads_10")) {
      const m1Res = await window.__royalWalletApi?.requestVerifiedSpendOrReward?.({
        actionType: "reward",
        amount: REWARD_MILESTONES.firstMilestoneGold,
        currency: "coins",
        reason: "10 Daily Ads Reward",
        claimId: `ads_${dayKey}_m10`
      });
      if (m1Res?.ok) {
        claimedMilestones.push("ads_10");
      }
    }

    if (nextCount >= 20 && !claimedMilestones.includes("ads_20")) {
      const m2GoldRes = await window.__royalWalletApi?.requestVerifiedSpendOrReward?.({
        actionType: "reward",
        amount: REWARD_MILESTONES.secondMilestoneExtraGold,
        currency: "coins",
        reason: "20 Daily Ads Bonus Gold",
        claimId: `ads_${dayKey}_m20_gold`
      });
      const m2GemRes = await window.__royalWalletApi?.requestVerifiedSpendOrReward?.({
        actionType: "reward",
        amount: REWARD_MILESTONES.secondMilestoneExtraDiamonds,
        currency: "gems",
        reason: "20 Daily Ads Bonus Diamonds",
        claimId: `ads_${dayKey}_m20_gems`
      });
      if (m2GoldRes?.ok && m2GemRes?.ok) {
        claimedMilestones.push("ads_20");
      }
    }

    const nextAdState = {
      dayKey,
      completedAds: nextCount,
      claimedMilestones,
      updatedAt: getServerNowMs()
    };

    latestRewardData = { ...latestRewardData, completedAds: nextCount };
    window.currentRoyalProfile = {
      ...(window.currentRoyalProfile || {}),
      adRewards: nextAdState,
      completedAds: nextCount
    };

    if (typeof window.__royalSyncAdRewardsState === "function") {
      await window.__royalSyncAdRewardsState(cleanUid, nextAdState).catch(() => {});
    }

    const panel = document.getElementById("royal-ads-center-panel");
    if (panel && panel.parentElement) {
      panel.parentElement.innerHTML = buildAdsCenterInnerHtml(nextCount);
      const nextBtn = document.getElementById("watch-rewarded-ad-btn");
      if (nextBtn && nextCount < 20) {
        nextBtn.addEventListener("click", () => handleWatchRewardedAdClick(nextBtn));
      }
    }
    const earnSlot = document.getElementById("earn-rewards-slot");
    if (earnSlot) {
      renderEarnRewardsCard(earnSlot, { completedAds: nextCount });
    }
  }

  window.renderEarnRewardsCard = renderEarnRewardsCard;

  window.addEventListener("ludo-profile-updated", () => {
    const slot = document.getElementById("earn-rewards-slot");
    if (slot) {
      renderEarnRewardsCard(slot, { completedAds: getCompletedAdsFromProfile() });
    }
  });

  window.onNativeRewardedAdStatus = function (status) {
    const statusEl = document.getElementById("reward-status-text");
    if (!statusEl) return;
    if (status === "loading") statusEl.textContent = "Loading...";
    if (status === "showing") statusEl.textContent = "Playing...";
  };

  window.onNativeRewardedAdEarned = function () {
    activeAdRewardEarnedFlag = true;
    const statusEl = document.getElementById("reward-status-text");
    if (statusEl) {
      statusEl.textContent = "Verifying...";
    }
  };

  window.onNativeRewardedAdClosed = async function (earnedReward) {
    const btn = document.getElementById("watch-rewarded-ad-btn");
    const statusEl = document.getElementById("reward-status-text");
    if (btn) btn.disabled = false;

    const completedFullAd = Boolean(earnedReward === true || activeAdRewardEarnedFlag === true);
    activeAdRewardEarnedFlag = false;

    if (!completedFullAd) {
      if (statusEl) statusEl.textContent = "Ad not completed";
      return;
    }

    const uid = getCurrentUserIdSafe();
    if (uid) {
      await applyVerifiedAdCompletionProgress(uid);
    }

    if (typeof refreshUserProfileAndRewards === "function") {
      refreshUserProfileAndRewards();
    }
  };

  window.onNativeRewardedAdError = function (message) {
    activeAdRewardEarnedFlag = false;
    const btn = document.getElementById("watch-rewarded-ad-btn");
    const statusEl = document.getElementById("reward-status-text");
    if (btn) btn.disabled = false;
    if (statusEl) {
      statusEl.textContent = message || "Ad unavailable";
    }
  };
})();

function syncOfflineSetupSelectionUi(modalBodyEl, selectedModeKey, slotRolesObj) {
  if (!modalBodyEl) return;

  modalBodyEl.querySelectorAll(".quick-mode-card").forEach((card) => {
    const modeVal = card.dataset.mode || card.id;
    const isMatch = Boolean(selectedModeKey && modeVal === selectedModeKey);
    card.classList.toggle("active", isMatch);
    card.classList.toggle("selected", isMatch);
    card.classList.toggle("selected-preset", isMatch);
  });

  if (slotRolesObj) {
    Object.keys(slotRolesObj).forEach((color) => {
      const role = slotRolesObj[color];
      modalBodyEl.querySelectorAll(`[data-slot-color="${color}"]`).forEach((btn) => {
        const isRole = btn.dataset.role === role;
        btn.classList.toggle("active", isRole);
        btn.classList.toggle("selected", isRole);
      });
    });
  }
}
// =========================================================
// SAFE SOUND & SCREEN MUSIC SYNC PATCH (FOR EXISTING main.js)
// =========================================================
(function () {
  const snd = () => window.LudoSound || null;

  function routeMusicByState() {
    const s = snd();
    if (!s) return;

    const loginScreen = document.getElementById("royal-login-screen");
    const gameHud = document.getElementById("game-hud");
    const modalOverlay = document.getElementById("modal-overlay");
    const modalText = String(document.getElementById("modal-title")?.textContent || "").toLowerCase();

    const loginVisible = loginScreen && !loginScreen.classList.contains("hidden") && loginScreen.style.display !== "none";
    if (loginVisible) {
      s.playLoginMusic?.();
      return;
    }

    const hudActive = gameHud && gameHud.classList.contains("active");
    if (hudActive) {
      const modeLbl = String(document.getElementById("match-mode-label")?.textContent || "").toLowerCase();
      if (modeLbl.includes("offline")) {
        s.playOfflineMusic?.();
      } else {
        s.playBoardMusic?.();
      }
      return;
    }

    const modalOpen = modalOverlay && !modalOverlay.classList.contains("hidden");
    if (modalOpen) {
      if (modalText.includes("offline")) {
        s.playOfflineMusic?.();
        return;
      }
      if (modalText.includes("room") || modalText.includes("lounge") || modalText.includes("matchmaking")) {
        s.playRoomMusic?.();
        return;
      }
    }

    s.playLobbyMusic?.();
  }

  // Trigger popupOpen / popupClose SFX cleanly without restarting same music
  let lastModalOpenState = false;
  const modalObserver = new MutationObserver(() => {
    const overlay = document.getElementById("modal-overlay");
    const isOpenNow = Boolean(overlay && !overlay.classList.contains("hidden"));
    if (isOpenNow && !lastModalOpenState) {
      snd()?.popupOpen?.();
    } else if (!isOpenNow && lastModalOpenState) {
      snd()?.popupClose?.();
    }
    lastModalOpenState = isOpenNow;
    routeMusicByState();
  });

  const overlayEl = document.getElementById("modal-overlay");
  if (overlayEl) {
    lastModalOpenState = !overlayEl.classList.contains("hidden");
    modalObserver.observe(overlayEl, { attributes: true, attributeFilter: ["class"] });
  }

  window.addEventListener("ludo-profile-updated", () => {
    routeMusicByState();
  });

  window.addEventListener("ludo-login-success", () => {
    snd()?.loginSuccess?.();
    routeMusicByState();
  });

  window.addEventListener("ludo-reward-claimed", () => {
    snd()?.rewardClaim?.();
  });

  window.addEventListener("ludo-room-joined", () => {
    snd()?.roomJoin?.();
    routeMusicByState();
  });

  // Ensure Settings sliders & toggles sync with LudoSound & LocalStorage
  document.getElementById("btn-settings")?.addEventListener("click", () => {
    setTimeout(() => {
      const s = snd();
      if (!s || typeof s.getSettings !== "function") return;
      const cfg = s.getSettings();

      const bgmBtn = document.getElementById("toggle-bgm-btn");
      const sfxBtn = document.getElementById("toggle-sfx-btn");
      const bgmSlider = document.getElementById("slider-bgm-vol");
      const sfxSlider = document.getElementById("slider-sfx-vol");
      const bgmLabel = document.getElementById("label-bgm-vol");
      const sfxLabel = document.getElementById("label-sfx-vol");

      if (bgmBtn) {
        bgmBtn.textContent = cfg.musicEnabled ? "ON" : "OFF";
        bgmBtn.className = `toggle-pill-btn ${cfg.musicEnabled ? "on" : "off"}`;
        bgmBtn.onclick = () => {
          const next = !Boolean(s.getSettings().musicEnabled);
          s.setMusicEnabled(next);
          bgmBtn.textContent = next ? "ON" : "OFF";
          bgmBtn.className = `toggle-pill-btn ${next ? "on" : "off"}`;
          s.click?.();
        };
      }

      if (sfxBtn) {
        sfxBtn.textContent = cfg.sfxEnabled ? "ON" : "OFF";
        sfxBtn.className = `toggle-pill-btn ${cfg.sfxEnabled ? "on" : "off"}`;
        sfxBtn.onclick = () => {
          const next = !Boolean(s.getSettings().sfxEnabled);
          s.setSfxEnabled(next);
          sfxBtn.textContent = next ? "ON" : "OFF";
          sfxBtn.className = `toggle-pill-btn ${next ? "on" : "off"}`;
          if (next) s.click?.();
        };
      }

      if (bgmSlider) {
        const pct = Math.round((cfg.musicVolume ?? 0.36) * 100);
        bgmSlider.value = String(pct);
        if (bgmLabel) bgmLabel.textContent = `${pct}%`;
        bgmSlider.oninput = (e) => {
          const val = Math.min(100, Math.max(0, Number(e.target.value) || 0));
          if (bgmLabel) bgmLabel.textContent = `${val}%`;
          s.setMusicVolume(val / 100);
        };
      }

      if (sfxSlider) {
        const pct = Math.round((cfg.sfxVolume ?? 0.85) * 100);
        sfxSlider.value = String(pct);
        if (sfxLabel) sfxLabel.textContent = `${pct}%`;
        sfxSlider.oninput = (e) => {
          const val = Math.min(100, Math.max(0, Number(e.target.value) || 0));
          if (sfxLabel) sfxLabel.textContent = `${val}%`;
          s.setSfxVolume(val / 100);
          s.click?.();
        };
      }
    }, 30);
  });

  setTimeout(routeMusicByState, 120);
})();
// =========================================================
// LUDO ADDA PRO — ADS CENTER MODAL & LIVE SYNC BRIDGE
// =========================================================
(function () {
  if (window.__ludoAdsCenterBridgeInitialized) return;
  window.__ludoAdsCenterBridgeInitialized = true;

  function getUidSafe() {
    if (window.auth?.currentUser?.uid) return String(window.auth.currentUser.uid).trim();
    if (window.currentRoyalUser?.uid) return String(window.currentRoyalUser.uid).trim();
    if (window.currentRoyalProfile?.uid) return String(window.currentRoyalProfile.uid).trim();
    return "";
  }

  function renderAdsCenterModalHtml() {
    if (window.LudoAdsCenter && typeof window.LudoAdsCenter.buildAdsCenterHtml === "function") {
      return window.LudoAdsCenter.buildAdsCenterHtml();
    }
    return `<div class="ac-status-msg">Ads Center is loading...</div>`;
  }

  async function openAdsCenterModal() {
    window.LudoSound?.click?.();

    const modalOverlay = document.getElementById("modal-overlay");
    const modalTitle = document.getElementById("modal-title");
    const modalBody = document.getElementById("modal-body");
    const uid = getUidSafe();

    if (modalTitle) modalTitle.textContent = "ADS CENTER";
    if (modalBody) {
      modalBody.innerHTML = renderAdsCenterModalHtml();
      modalBody.scrollTop = 0;
    }
    if (modalOverlay) {
      modalOverlay.classList.remove("hidden");
      modalOverlay.style.display = "flex";
    }

    window.LudoAdsCenter?.bindAdsCenterButton?.();

    if (uid && window.LudoAdsCenter?.refreshAdsProgressFromFirebase) {
      await window.LudoAdsCenter.refreshAdsProgressFromFirebase(uid).catch(() => {});
      const isOpen = modalOverlay && !modalOverlay.classList.contains("hidden");
      const titleMatches = String(modalTitle?.textContent || "").toUpperCase().includes("ADS");
      if (isOpen && titleMatches && modalBody && !document.getElementById("royal-ads-center-panel")) {
        modalBody.innerHTML = renderAdsCenterModalHtml();
        window.LudoAdsCenter?.bindAdsCenterButton?.();
      }
    }
  }

  window.openAdsCenterModal = openAdsCenterModal;

  const adsBtn = document.getElementById("btn-ads");
  if (adsBtn) {
    adsBtn.addEventListener(
      "click",
      (e) => {
        e.preventDefault();
        e.stopImmediatePropagation();
        openAdsCenterModal();
      },
      true
    );
  }

  window.addEventListener("ludo-profile-updated", () => {
    const uid = getUidSafe();
    if (uid && window.LudoAdsCenter?.refreshAdsProgressFromFirebase) {
      window.LudoAdsCenter.refreshAdsProgressFromFirebase(uid).catch(() => {});
    }
  });

  window.addEventListener("ludo-wallet-updated", () => {
    const uid = getUidSafe();
    if (uid && window.LudoAdsCenter?.refreshAdsProgressFromFirebase) {
      window.LudoAdsCenter.refreshAdsProgressFromFirebase(uid).catch(() => {});
    }
  });
})();
// =========================================================
// BANNER (APPROPRIATE SCREEN) & INTERSTITIAL (BREAKS ONLY)
// =========================================================
(function () {
  function syncBannerForCurrentScreen() {
    const hudActive = Boolean(document.getElementById("game-hud")?.classList.contains("active"));
    // Show banner on lobby/menu screens; keep active gameplay board clean
    window.LudoAdsCenter?.setBannerAdPlacement?.("lobby_footer", !hudActive);
  }

  // Trigger interstitial only when exiting a finished/abandoned match back to lobby
  document.getElementById("btn-exit-match")?.addEventListener("click", () => {
    setTimeout(() => {
      window.LudoAdsCenter?.triggerInterstitialOnBreak?.("match_exit_break");
      syncBannerForCurrentScreen();
    }, 150);
  });

  setInterval(syncBannerForCurrentScreen, 800);
})();
