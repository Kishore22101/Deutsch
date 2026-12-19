/**
 * Real-time 3D Animated German Teacher (Anna & Lukas) using Three.js.
 * Features natural blinking, breathing, head/eye movement, waving/gesturing,
 * and real-time audio-driven lip-sync.
 */
(function () {
  if (window.LPAvatar3D) return;

  const THREE_CDNS = [
    'https://cdn.jsdelivr.net/npm/three@0.128.0/build/three.min.js',
    'https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js'
  ];
  let threeLoadPromise = null;

  function loadThree() {
    if (window.THREE) return Promise.resolve(window.THREE);
    if (threeLoadPromise) return threeLoadPromise;
    threeLoadPromise = new Promise((resolve, reject) => {
      let idx = 0;
      function tryNext() {
        if (idx >= THREE_CDNS.length) {
          threeLoadPromise = null;
          return reject(new Error('Failed to load Three.js'));
        }
        const s = document.createElement('script');
        s.src = THREE_CDNS[idx++];
        s.async = true;
        s.onload = () => (window.THREE ? resolve(window.THREE) : tryNext());
        s.onerror = () => tryNext();
        document.head.appendChild(s);
      }
      tryNext();
    });
    return threeLoadPromise;
  }

  function createBackdropTexture(THREE, gender) {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 384;
    const ctx = canvas.getContext('2d');

    const grad = ctx.createLinearGradient(0, 0, 512, 384);
    if (gender === 'male') {
      grad.addColorStop(0, '#1e293b');
      grad.addColorStop(0.55, '#2b3445');
      grad.addColorStop(1, '#18181b');
    } else {
      grad.addColorStop(0, '#2c2233');
      grad.addColorStop(0.55, '#282538');
      grad.addColorStop(1, '#18181b');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 384);

    // Soft studio bokeh circles (blurred indoor room feel)
    const spots = [
      { x: 90, y: 95, r: 95, c: 'rgba(255, 224, 180, 0.12)' },
      { x: 425, y: 80, r: 110, c: 'rgba(165, 180, 252, 0.13)' },
      { x: 390, y: 290, r: 85, c: 'rgba(251, 191, 36, 0.08)' },
      { x: 115, y: 310, r: 100, c: 'rgba(192, 132, 252, 0.10)' }
    ];
    for (const sp of spots) {
      const g = ctx.createRadialGradient(sp.x, sp.y, 4, sp.x, sp.y, sp.r);
      g.addColorStop(0, sp.c);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, sp.r, 0, Math.PI * 2);
      ctx.fill();
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.needsUpdate = true;
    return tex;
  }

  function buildTeacherRig(THREE, gender) {
    const isMale = gender === 'male';
    const root = new THREE.Group();

    // Materials
    const skinMat = new THREE.MeshStandardMaterial({
      color: isMale ? 0xe5b190 : 0xf2c2a5,
      roughness: 0.56,
      metalness: 0.02
    });
    const cheekMat = new THREE.MeshStandardMaterial({
      color: 0xe88d82,
      roughness: 0.7,
      transparent: true,
      opacity: isMale ? 0.14 : 0.28
    });
    const hairMat = new THREE.MeshStandardMaterial({
      color: isMale ? 0x261c17 : 0x2a1b18,
      roughness: 0.45,
      metalness: 0.08
    });
    const highlightHairMat = new THREE.MeshStandardMaterial({
      color: isMale ? 0x3b2c24 : 0x6d3b8e,
      roughness: 0.42,
      metalness: 0.1
    });
    const shirtMat = new THREE.MeshStandardMaterial({
      color: isMale ? 0x7aa7d6 : 0x1e2028,
      roughness: 0.72,
      metalness: 0.02
    });
    const collarMat = new THREE.MeshStandardMaterial({
      color: isMale ? 0x8fb8e3 : 0xf4f4f5,
      roughness: 0.65
    });
    const scleraMat = new THREE.MeshStandardMaterial({
      color: 0xfdfdfd,
      roughness: 0.18
    });
    const irisMat = new THREE.MeshStandardMaterial({
      color: isMale ? 0x3a648c : 0x457b52,
      roughness: 0.22
    });
    const pupilMat = new THREE.MeshBasicMaterial({ color: 0x0d0f14 });
    const catchlightMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const lipMat = new THREE.MeshStandardMaterial({
      color: isMale ? 0xc2776b : 0xb85258,
      roughness: 0.38,
      metalness: 0.04
    });
    const mouthInnerMat = new THREE.MeshBasicMaterial({ color: 0x2b0d12 });
    const teethMat = new THREE.MeshStandardMaterial({ color: 0xfafafa, roughness: 0.25 });
    const tongueMat = new THREE.MeshStandardMaterial({ color: 0xd46a72, roughness: 0.5 });

    // Torso group
    const torsoGroup = new THREE.Group();
    torsoGroup.position.set(0, -1.05, 0);
    root.add(torsoGroup);

    const chest = new THREE.Mesh(
      new THREE.SphereGeometry(0.76, 32, 24),
      shirtMat
    );
    chest.scale.set(1.12, 0.92, 0.68);
    chest.position.set(0, -0.15, 0);
    torsoGroup.add(chest);

    // Collar / Neckline
    const collar = new THREE.Mesh(
      new THREE.TorusGeometry(0.27, 0.055, 16, 32),
      collarMat
    );
    collar.rotation.x = Math.PI / 2 - 0.18;
    collar.position.set(0, 0.48, 0.05);
    torsoGroup.add(collar);

    // Neck
    const neck = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.21, 0.42, 24),
      skinMat
    );
    neck.position.set(0, 0.65, 0);
    torsoGroup.add(neck);

    // Right Arm + Hand (Waving / Gesturing Arm — viewer's left, like Raven!)
    const armPivot = new THREE.Group();
    armPivot.position.set(-0.72, 0.25, 0.06);
    torsoGroup.add(armPivot);

    const upperArm = new THREE.Mesh(
      new THREE.CylinderGeometry(0.13, 0.115, 0.62, 18),
      shirtMat
    );
    upperArm.position.set(-0.08, -0.25, 0.05);
    upperArm.rotation.z = -0.25;
    armPivot.add(upperArm);

    const forearmPivot = new THREE.Group();
    forearmPivot.position.set(-0.16, -0.52, 0.08);
    armPivot.add(forearmPivot);

    const forearm = new THREE.Mesh(
      new THREE.CylinderGeometry(0.105, 0.088, 0.56, 18),
      shirtMat
    );
    forearm.position.set(0, 0.26, 0.12);
    forearm.rotation.x = -0.35;
    forearmPivot.add(forearm);

    const handGroup = new THREE.Group();
    handGroup.position.set(0, 0.56, 0.24);
    forearmPivot.add(handGroup);

    const palm = new THREE.Mesh(
      new THREE.SphereGeometry(0.115, 20, 16),
      skinMat
    );
    palm.scale.set(0.95, 1.1, 0.5);
    handGroup.add(palm);

    // 5 fingers on hand
    const fingerSpecs = [
      { x: -0.08, y: 0.11, r: 0.024, h: 0.14, rz: 0.18 },
      { x: -0.03, y: 0.14, r: 0.025, h: 0.17, rz: 0.06 },
      { x: 0.025, y: 0.145, r: 0.025, h: 0.175, rz: -0.04 },
      { x: 0.075, y: 0.12, r: 0.022, h: 0.145, rz: -0.14 },
      { x: 0.115, y: 0.01, r: 0.026, h: 0.12, rz: -0.75 }
    ];
    for (const f of fingerSpecs) {
      const fg = new THREE.Mesh(
        new THREE.CapsuleGeometry
          ? new THREE.CapsuleGeometry(f.r, f.h * 0.55, 8, 12)
          : new THREE.CylinderGeometry(f.r * 0.85, f.r, f.h, 12),
        skinMat
      );
      fg.position.set(f.x, f.y, 0);
      fg.rotation.z = f.rz;
      handGroup.add(fg);
    }

    // Left shoulder subtle balance
    const leftArm = new THREE.Mesh(
      new THREE.CylinderGeometry(0.13, 0.115, 0.65, 18),
      shirtMat
    );
    leftArm.position.set(0.76, -0.02, 0.02);
    leftArm.rotation.z = 0.24;
    torsoGroup.add(leftArm);

    // Head Group
    const headGroup = new THREE.Group();
    headGroup.position.set(0, 0.96, 0.03);
    torsoGroup.add(headGroup);

    // Sculpted Cranium + Jaw
    const headMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.56, 36, 32),
      skinMat
    );
    headMesh.scale.set(isMale ? 0.94 : 0.91, isMale ? 1.07 : 1.03, 0.96);
    headGroup.add(headMesh);

    const chinMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.28, 24, 20),
      skinMat
    );
    chinMesh.scale.set(isMale ? 0.96 : 0.82, 0.75, 0.82);
    chinMesh.position.set(0, -0.34, 0.16);
    headGroup.add(chinMesh);

    // Ears
    for (const side of [-1, 1]) {
      const ear = new THREE.Mesh(
        new THREE.SphereGeometry(0.105, 16, 14),
        skinMat
      );
      ear.scale.set(0.45, 0.85, 0.6);
      ear.position.set(side * 0.51, -0.02, -0.02);
      headGroup.add(ear);

      if (!isMale) {
        const stud = new THREE.Mesh(
          new THREE.SphereGeometry(0.028, 12, 12),
          new THREE.MeshStandardMaterial({ color: 0xe4e4e7, metalness: 0.7, roughness: 0.2 })
        );
        stud.position.set(side * 0.53, -0.09, 0.01);
        headGroup.add(stud);
      }
    }

    // Soft Cheeks
    for (const side of [-1, 1]) {
      const cheek = new THREE.Mesh(
        new THREE.SphereGeometry(0.11, 16, 14),
        cheekMat
      );
      cheek.scale.set(1.1, 0.7, 0.4);
      cheek.position.set(side * 0.26, -0.1, 0.44);
      headGroup.add(cheek);
    }

    // Nose
    const nose = new THREE.Mesh(
      new THREE.SphereGeometry(0.068, 18, 16),
      skinMat
    );
    nose.scale.set(0.95, 1.15, 1.15);
    nose.position.set(0, -0.055, 0.545);
    headGroup.add(nose);

    // Eyes + Eyelids + Brows
    const eyes = [];
    const eyelids = [];
    const brows = [];
    for (const side of [-1, 1]) {
      const eyeSocket = new THREE.Group();
      eyeSocket.position.set(side * 0.195, 0.075, 0.455);
      headGroup.add(eyeSocket);

      const sclera = new THREE.Mesh(
        new THREE.SphereGeometry(0.102, 24, 20),
        scleraMat
      );
      sclera.scale.set(1.02, 0.96, 0.72);
      eyeSocket.add(sclera);

      const pupilGroup = new THREE.Group();
      eyeSocket.add(pupilGroup);

      const iris = new THREE.Mesh(
        new THREE.SphereGeometry(0.058, 20, 18),
        irisMat
      );
      iris.scale.set(1, 1, 0.45);
      iris.position.set(0, 0, 0.058);
      pupilGroup.add(iris);

      const pupil = new THREE.Mesh(
        new THREE.SphereGeometry(0.032, 16, 14),
        pupilMat
      );
      pupil.scale.set(1, 1, 0.4);
      pupil.position.set(0, 0, 0.073);
      pupilGroup.add(pupil);

      const catchlight = new THREE.Mesh(
        new THREE.SphereGeometry(0.013, 10, 10),
        catchlightMat
      );
      catchlight.position.set(0.018, 0.02, 0.084);
      pupilGroup.add(catchlight);

      // Eyelid (hemisphere cap that rotates down on blink)
      const lid = new THREE.Mesh(
        new THREE.SphereGeometry(0.108, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.52),
        skinMat
      );
      lid.scale.set(1.05, 1.0, 0.78);
      lid.rotation.x = -Math.PI * 0.42;
      eyeSocket.add(lid);

      // Eyelash line for Anna
      if (!isMale) {
        const lash = new THREE.Mesh(
          new THREE.TorusGeometry(0.095, 0.011, 8, 20, Math.PI * 0.85),
          hairMat
        );
        lash.rotation.z = Math.PI * 0.08;
        lash.rotation.x = -0.3;
        lash.position.set(0, 0.015, 0.035);
        eyeSocket.add(lash);
      }

      // Eyebrow
      const brow = new THREE.Mesh(
        new THREE.TorusGeometry(0.11, isMale ? 0.02 : 0.015, 10, 20, Math.PI * 0.55),
        hairMat
      );
      brow.position.set(side * 0.2, 0.21, 0.47);
      brow.rotation.z = Math.PI * 0.22 + (side * -0.05);
      headGroup.add(brow);

      eyes.push(pupilGroup);
      eyelids.push(lid);
      brows.push(brow);
    }

    // Articulated Mouth Rig (for real-time lip-sync!)
    const mouthGroup = new THREE.Group();
    mouthGroup.position.set(0, -0.225, 0.475);
    headGroup.add(mouthGroup);

    const mouthInner = new THREE.Mesh(
      new THREE.SphereGeometry(0.095, 18, 14),
      mouthInnerMat
    );
    mouthInner.scale.set(1.25, 0.2, 0.45);
    mouthInner.position.set(0, 0, -0.01);
    mouthGroup.add(mouthInner);

    const teethUpper = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.032, 0.03),
      teethMat
    );
    teethUpper.position.set(0, 0.018, 0.015);
    mouthGroup.add(teethUpper);

    const tongue = new THREE.Mesh(
      new THREE.SphereGeometry(0.055, 14, 12),
      tongueMat
    );
    tongue.scale.set(1.1, 0.45, 0.7);
    tongue.position.set(0, -0.022, 0.01);
    mouthGroup.add(tongue);

    const upperLip = new THREE.Mesh(
      new THREE.TorusGeometry(0.095, 0.019, 12, 24, Math.PI),
      lipMat
    );
    upperLip.rotation.z = Math.PI;
    upperLip.rotation.x = 0.2;
    upperLip.scale.set(1.15, 0.48, 0.8);
    upperLip.position.set(0, 0.012, 0.025);
    mouthGroup.add(upperLip);

    const lowerLip = new THREE.Mesh(
      new THREE.TorusGeometry(0.095, 0.021, 12, 24, Math.PI),
      lipMat
    );
    lowerLip.rotation.x = -0.15;
    lowerLip.scale.set(1.12, 0.55, 0.8);
    lowerLip.position.set(0, -0.006, 0.024);
    mouthGroup.add(lowerLip);

    // Hair & Facial Details
    const hairGroup = new THREE.Group();
    headGroup.add(hairGroup);

    if (isMale) {
      // Lukas: Styled short dark hair + neat beard stubble
      const cap = new THREE.Mesh(
        new THREE.SphereGeometry(0.565, 32, 24, 0, Math.PI * 2, 0, Math.PI * 0.56),
        hairMat
      );
      cap.scale.set(0.96, 1.06, 0.99);
      cap.rotation.x = -0.22;
      cap.position.set(0, 0.05, -0.03);
      hairGroup.add(cap);

      const quiff = new THREE.Mesh(
        new THREE.SphereGeometry(0.26, 22, 18),
        hairMat
      );
      quiff.scale.set(1.45, 0.68, 0.95);
      quiff.position.set(0.04, 0.48, 0.24);
      quiff.rotation.x = 0.25;
      quiff.rotation.z = -0.15;
      hairGroup.add(quiff);

      const beard = new THREE.Mesh(
        new THREE.SphereGeometry(0.46, 28, 20, 0, Math.PI * 2, Math.PI * 0.54, Math.PI * 0.42),
        new THREE.MeshStandardMaterial({ color: 0x2b201b, roughness: 0.85, transparent: true, opacity: 0.42 })
      );
      beard.scale.set(0.95, 1.02, 0.96);
      beard.position.set(0, -0.06, 0.04);
      hairGroup.add(beard);
    } else {
      // Anna: Layered bob hair with bangs & signature purple highlight
      const topHair = new THREE.Mesh(
        new THREE.SphereGeometry(0.57, 32, 24, 0, Math.PI * 2, 0, Math.PI * 0.6),
        hairMat
      );
      topHair.scale.set(0.97, 1.04, 1.0);
      topHair.rotation.x = -0.18;
      topHair.position.set(0, 0.04, -0.04);
      hairGroup.add(topHair);

      // Side hair curtains
      for (const side of [-1, 1]) {
        const curtain = new THREE.Mesh(
          new THREE.CylinderGeometry(0.16, 0.13, 0.72, 18),
          hairMat
        );
        curtain.position.set(side * 0.46, -0.16, 0.02);
        curtain.rotation.z = side * -0.14;
        hairGroup.add(curtain);
      }

      // Back hair fullness
      const backHair = new THREE.Mesh(
        new THREE.SphereGeometry(0.54, 24, 20),
        hairMat
      );
      backHair.scale.set(1.02, 1.15, 0.78);
      backHair.position.set(0, -0.14, -0.22);
      hairGroup.add(backHair);

      // Side-swept bangs + subtle highlight streak
      const bang = new THREE.Mesh(
        new THREE.SphereGeometry(0.28, 22, 18),
        hairMat
      );
      bang.scale.set(1.4, 0.55, 0.75);
      bang.position.set(-0.14, 0.42, 0.34);
      bang.rotation.z = 0.28;
      hairGroup.add(bang);

      const streak = new THREE.Mesh(
        new THREE.SphereGeometry(0.14, 16, 14),
        highlightHairMat
      );
      streak.scale.set(1.1, 0.45, 0.6);
      streak.position.set(0.2, 0.42, 0.35);
      streak.rotation.z = -0.35;
      hairGroup.add(streak);
    }

    return {
      root,
      torsoGroup,
      headGroup,
      chinMesh,
      armPivot,
      forearmPivot,
      handGroup,
      eyes,
      eyelids,
      brows,
      mouthGroup,
      mouthInner,
      teethUpper,
      tongue,
      upperLip,
      lowerLip
    };
  }

  class Avatar3DController {
    constructor(containerEl, initialGender) {
      this.container = containerEl;
      this.gender = initialGender === 'male' ? 'male' : 'female';
      this.status = 'idle'; // idle | listening | thinking | speaking
      this.mouthTarget = 0;
      this.mouthSmooth = 0;
      this.waveTimer = 1.6; // wave hello on mount!
      this.nextBlink = 2.2;
      this.blinkProgress = 0;
      this.destroyed = false;
      this.rafId = null;
      this.lastTime = performance.now();
      this.rig = null;
      this.scene = null;
      this.camera = null;
      this.renderer = null;

      this.init();
    }

    async init() {
      try {
        const THREE = await loadThree();
        if (this.destroyed || !this.container) return;

        const w = this.container.clientWidth || 276;
        const h = this.container.clientHeight || 168;

        this.scene = new THREE.Scene();
        this.scene.background = createBackdropTexture(THREE, this.gender);

        this.camera = new THREE.PerspectiveCamera(34, w / h, 0.1, 20);
        this.camera.position.set(0, 0.04, 3.25);

        this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        this.renderer.setSize(w, h);
        this.renderer.outputEncoding = THREE.sRGBEncoding;

        this.renderer.domElement.style.width = '100%';
        this.renderer.domElement.style.height = '100%';
        this.renderer.domElement.style.display = 'block';
        this.renderer.domElement.style.position = 'relative';
        this.renderer.domElement.style.zIndex = '2';

        // 3-point studio lighting
        const hemi = new THREE.HemisphereLight(0xfff4e6, 0x2a2f45, 0.92);
        this.scene.add(hemi);

        const keyLight = new THREE.DirectionalLight(0xfff7ed, 0.95);
        keyLight.position.set(1.8, 2.4, 2.8);
        this.scene.add(keyLight);

        const fillLight = new THREE.DirectionalLight(0x93c5fd, 0.42);
        fillLight.position.set(-2.2, 0.8, 1.5);
        this.scene.add(fillLight);

        const rimLight = new THREE.DirectionalLight(0xe9d5ff, 0.45);
        rimLight.position.set(0, 1.8, -2.4);
        this.scene.add(rimLight);

        this.rig = buildTeacherRig(THREE, this.gender);
        this.scene.add(this.rig.root);

        // Render first frame BEFORE replacing the fallback <img>
        this.renderer.render(this.scene, this.camera);
        const fallbackImg = this.container.querySelector('.lp-ai-teacher-img');
        if (fallbackImg) fallbackImg.style.display = 'none';
        this.container.appendChild(this.renderer.domElement);

        this.resizeObserver = new ResizeObserver(() => this.handleResize());
        this.resizeObserver.observe(this.container);

        this.lastTime = performance.now();
        this.animate();
      } catch (err) {
        console.warn('[Avatar3D] Fallback to static view:', err);
      }
    }

    handleResize() {
      if (!this.renderer || !this.camera || !this.container) return;
      const w = this.container.clientWidth;
      const h = this.container.clientHeight;
      if (!w || !h) return;
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h);
    }

    setGender(gender) {
      const next = gender === 'male' ? 'male' : 'female';
      if (next === this.gender && this.rig) return;
      this.gender = next;
      this.waveTimer = 1.6;
      if (this.scene && window.THREE) {
        if (this.rig) this.scene.remove(this.rig.root);
        this.scene.background = createBackdropTexture(window.THREE, this.gender);
        this.rig = buildTeacherRig(window.THREE, this.gender);
        this.scene.add(this.rig.root);
      }
    }

    setStatus(status) {
      this.status = status || 'idle';
      if (this.status !== 'speaking') {
        this.mouthTarget = 0;
      }
    }

    setMouthOpen(val) {
      this.mouthTarget = Math.max(0, Math.min(1, Number(val) || 0));
    }

    triggerWave() {
      this.waveTimer = 1.6;
    }

    animate() {
      if (this.destroyed) return;
      this.rafId = requestAnimationFrame(() => this.animate());

      const now = performance.now();
      const dt = Math.min(0.05, (now - this.lastTime) / 1000);
      this.lastTime = now;
      const t = now / 1000;

      if (!this.rig) return;
      const r = this.rig;

      // Smooth lip-sync interpolation
      const speed = this.mouthTarget > this.mouthSmooth ? 24 : 14;
      this.mouthSmooth += (this.mouthTarget - this.mouthSmooth) * Math.min(1, dt * speed);
      const m = this.status === 'speaking' ? this.mouthSmooth : 0;

      // Lip & jaw movement
      r.mouthInner.scale.y = 0.16 + m * 1.15;
      r.mouthInner.scale.x = 1.25 - m * 0.22;
      r.upperLip.position.y = 0.012 + m * 0.018;
      r.lowerLip.position.y = -0.006 - m * 0.068;
      r.lowerLip.scale.y = 0.55 + m * 0.35;
      r.teethUpper.visible = m > 0.14;
      r.tongue.visible = m > 0.25;
      r.tongue.position.y = -0.022 - m * 0.025;
      r.chinMesh.position.y = -0.34 - m * 0.048;

      // Breathing
      r.torsoGroup.position.y = -1.05 + Math.sin(t * 1.8) * 0.014;

      // Head & eye movement by status
      let targetHeadX = Math.sin(t * 0.9) * 0.025;
      let targetHeadY = Math.sin(t * 0.55) * 0.04;
      let targetHeadZ = Math.sin(t * 0.7) * 0.02;
      let eyeX = 0;
      let eyeY = 0;
      let browLift = 0;

      if (this.status === 'listening') {
        targetHeadX = 0.06 + Math.sin(t * 2.2) * 0.025;
        targetHeadY = -0.05;
        targetHeadZ = 0.08;
        browLift = 0.015;
      } else if (this.status === 'thinking') {
        targetHeadX = -0.08;
        targetHeadY = 0.12 + Math.sin(t * 1.2) * 0.04;
        targetHeadZ = -0.07;
        eyeX = 0.018;
        eyeY = 0.016;
        browLift = 0.025;
      } else if (this.status === 'speaking') {
        targetHeadX = Math.sin(t * 3.8) * 0.045 - m * 0.04;
        targetHeadY = Math.sin(t * 2.1) * 0.09;
        targetHeadZ = Math.sin(t * 2.6) * 0.045;
        browLift = 0.01 + m * 0.022;
      }

      r.headGroup.rotation.x += (targetHeadX - r.headGroup.rotation.x) * Math.min(1, dt * 6);
      r.headGroup.rotation.y += (targetHeadY - r.headGroup.rotation.y) * Math.min(1, dt * 6);
      r.headGroup.rotation.z += (targetHeadZ - r.headGroup.rotation.z) * Math.min(1, dt * 6);

      for (const p of r.eyes) {
        p.position.x += (eyeX - p.position.x) * Math.min(1, dt * 8);
        p.position.y += (eyeY - p.position.y) * Math.min(1, dt * 8);
      }
      for (const b of r.brows) {
        b.position.y += ((0.21 + browLift) - b.position.y) * Math.min(1, dt * 8);
      }

      // Natural blinking
      this.nextBlink -= dt;
      if (this.nextBlink <= 0 && this.blinkProgress <= 0) {
        this.blinkProgress = 1;
        this.nextBlink = 2.6 + Math.random() * 2.4;
      }
      let lidRot = -Math.PI * 0.42;
      if (this.blinkProgress > 0) {
        this.blinkProgress = Math.max(0, this.blinkProgress - dt * 6.5);
        const blinkCurve = Math.sin(this.blinkProgress * Math.PI);
        lidRot = -Math.PI * 0.42 + blinkCurve * (Math.PI * 0.46);
      }
      for (const lid of r.eyelids) {
        lid.rotation.x = lidRot;
      }

      // Waving & speaking hand gestures
      if (this.waveTimer > 0) {
        this.waveTimer = Math.max(0, this.waveTimer - dt);
        const waveEnv = Math.min(1, this.waveTimer * 2.5) * Math.min(1, (1.6 - this.waveTimer) * 4 + 0.2);
        r.armPivot.rotation.z = -1.15 * waveEnv;
        r.armPivot.rotation.x = -0.35 * waveEnv;
        r.forearmPivot.rotation.z = -0.55 * waveEnv + Math.sin(t * 11) * 0.28 * waveEnv;
        r.handGroup.rotation.z = Math.sin(t * 11) * 0.22 * waveEnv;
      } else if (this.status === 'speaking') {
        const g = 0.35 + m * 0.5;
        r.armPivot.rotation.z += ((-0.45 - Math.sin(t * 2.4) * 0.14 * g) - r.armPivot.rotation.z) * Math.min(1, dt * 5);
        r.armPivot.rotation.x += ((-0.25 - m * 0.18) - r.armPivot.rotation.x) * Math.min(1, dt * 5);
        r.forearmPivot.rotation.z += ((-0.35 + Math.cos(t * 3.1) * 0.18) - r.forearmPivot.rotation.z) * Math.min(1, dt * 5);
        r.handGroup.rotation.z += ((Math.sin(t * 3.6) * 0.12) - r.handGroup.rotation.z) * Math.min(1, dt * 5);
      } else {
        r.armPivot.rotation.z += (0 - r.armPivot.rotation.z) * Math.min(1, dt * 4);
        r.armPivot.rotation.x += (0 - r.armPivot.rotation.x) * Math.min(1, dt * 4);
        r.forearmPivot.rotation.z += (0 - r.forearmPivot.rotation.z) * Math.min(1, dt * 4);
        r.handGroup.rotation.z += (0 - r.handGroup.rotation.z) * Math.min(1, dt * 4);
      }

      this.renderer.render(this.scene, this.camera);
    }

    destroy() {
      this.destroyed = true;
      if (this.rafId) cancelAnimationFrame(this.rafId);
      if (this.resizeObserver) this.resizeObserver.disconnect();
      if (this.renderer) this.renderer.dispose();
    }
  }

  window.LPAvatar3D = {
    mount(containerEl, gender) {
      return new Avatar3DController(containerEl, gender);
    }
  };
})();
