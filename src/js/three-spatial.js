import { state } from './state.js';

function createBook3D(coverColor = 0x3b82f6, open = true) {
  const group = new THREE.Group();
  const coverMat = new THREE.MeshPhongMaterial({
    color: coverColor,
    specular: 0xffffff,
    shininess: 85,
    transparent: true,
    opacity: 0.78
  });
  const pageMat = new THREE.MeshPhongMaterial({
    color: 0xf8fafc,
    specular: 0xffffff,
    shininess: 40,
    transparent: true,
    opacity: 0.9
  });
  const accentMat = new THREE.MeshPhongMaterial({
    color: 0xf59e0b,
    specular: 0xffffff,
    shininess: 90
  });

  if (open) {
    // Spine
    const spine = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 1.55), coverMat);
    spine.position.y = -0.04;
    group.add(spine);

    // Left & right covers
    const leftCover = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.08, 1.52), coverMat);
    leftCover.position.set(-0.56, 0.06, 0);
    leftCover.rotation.z = -0.22;
    group.add(leftCover);

    const rightCover = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.08, 1.52), coverMat);
    rightCover.position.set(0.56, 0.06, 0);
    rightCover.rotation.z = 0.22;
    group.add(rightCover);

    // Left & right page blocks
    const leftPages = new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.12, 1.42), pageMat);
    leftPages.position.set(-0.53, 0.14, 0);
    leftPages.rotation.z = -0.22;
    group.add(leftPages);

    const rightPages = new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.12, 1.42), pageMat);
    rightPages.position.set(0.53, 0.14, 0);
    rightPages.rotation.z = 0.22;
    group.add(rightPages);

    // Bookmark ribbon
    const ribbon = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.03, 1.65), accentMat);
    ribbon.position.set(0.12, 0.16, 0.12);
    ribbon.rotation.z = 0.22;
    group.add(ribbon);
  } else {
    const cover = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.28, 1.65), coverMat);
    group.add(cover);
    const pages = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.2, 1.56), pageMat);
    pages.position.x = 0.05;
    group.add(pages);
  }

  return group;
}

function createGradCap3D(capColor = 0x6366f1, tasselColor = 0xfbbf24) {
  const group = new THREE.Group();
  const capMat = new THREE.MeshPhongMaterial({
    color: capColor,
    specular: 0xffffff,
    shininess: 90,
    transparent: true,
    opacity: 0.88
  });
  const goldMat = new THREE.MeshPhongMaterial({
    color: tasselColor,
    specular: 0xffffff,
    shininess: 100
  });

  // Mortarboard top square
  const board = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.09, 1.55), capMat);
  board.position.y = 0.24;
  board.rotation.y = Math.PI / 4;
  group.add(board);

  // Skullcap base
  const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.62, 0.42, 16), capMat);
  crown.position.y = -0.02;
  group.add(crown);

  // Center button
  const btn = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.05, 12), goldMat);
  btn.position.y = 0.3;
  group.add(btn);

  // Tassel cord & drop
  const cord = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.035, 0.035), goldMat);
  cord.position.set(0.36, 0.29, 0);
  group.add(cord);

  const drop = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.065, 0.46, 10), goldMat);
  drop.position.set(0.74, 0.06, 0);
  group.add(drop);

  return group;
}

function createPencil3D(bodyColor = 0x38bdf8) {
  const group = new THREE.Group();
  const bodyMat = new THREE.MeshPhongMaterial({
    color: bodyColor,
    specular: 0xffffff,
    shininess: 85,
    transparent: true,
    opacity: 0.82
  });
  const woodMat = new THREE.MeshPhongMaterial({ color: 0xfde68a, shininess: 30 });
  const tipMat = new THREE.MeshPhongMaterial({ color: 0x334155, shininess: 60 });
  const eraserMat = new THREE.MeshPhongMaterial({ color: 0xfb7185, shininess: 40 });
  const ferruleMat = new THREE.MeshPhongMaterial({ color: 0xcbd5e1, shininess: 100 });

  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 1.65, 6), bodyMat);
  group.add(barrel);

  const cone = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.38, 6), woodMat);
  cone.position.y = 1.015;
  group.add(cone);

  const lead = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.14, 6), tipMat);
  lead.position.y = 1.14;
  group.add(lead);

  const ferrule = new THREE.Mesh(new THREE.CylinderGeometry(0.165, 0.165, 0.16, 12), ferruleMat);
  ferrule.position.y = -0.9;
  group.add(ferrule);

  const eraser = new THREE.Mesh(new THREE.CylinderGeometry(0.155, 0.155, 0.18, 12), eraserMat);
  eraser.position.y = -1.06;
  group.add(eraser);

  return group;
}

export function initThreeSpatial() {
  if (typeof THREE === 'undefined') return;

  const bgCanvas = document.getElementById('three-bg');
  if (!bgCanvas) return;
  bgCanvas.style.display = state.settings.enable3d ? 'block' : 'none';

  const reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const isCompact = window.innerWidth < 768;

  const renderer = new THREE.WebGLRenderer({
    canvas: bgCanvas,
    alpha: true,
    antialias: !isCompact,
    powerPreference: 'low-power'
  });
  renderer.setPixelRatio(isCompact ? 1 : Math.min(window.devicePixelRatio || 1, 1.25));
  renderer.setSize(window.innerWidth, window.innerHeight);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.1, 80);
  camera.position.set(0, 0, 14);

  const ambientLight = new THREE.AmbientLight(0xffffff, 0.95);
  scene.add(ambientLight);

  const keyLight = new THREE.DirectionalLight(0x60a5fa, 1.35);
  keyLight.position.set(8, 10, 10);
  scene.add(keyLight);

  const rimLight = new THREE.PointLight(0xc084fc, 1.8, 40);
  rimLight.position.set(-9, -6, 6);
  scene.add(rimLight);

  // Floating 3D Learning Models (Books, Graduation Caps, Pencils)
  const shapesGroup = new THREE.Group();
  scene.add(shapesGroup);

  const floaters = [];
  const models = [
    { mesh: createBook3D(0x3b82f6, true), pos: [-5.6, 2.7, -2.5], scale: 1.05, speed: 0.28 },
    { mesh: createGradCap3D(0x8b5cf6, 0xfbbf24), pos: [5.5, 3.0, -3.6], scale: 1.0, speed: 0.25 },
    { mesh: createPencil3D(0x38bdf8), pos: [-5.1, -3.0, -3.4], scale: 1.05, speed: 0.32 },
    { mesh: createBook3D(0x14b8a6, false), pos: [5.5, -2.5, -3.0], scale: 0.95, speed: 0.24 },
    { mesh: createPencil3D(0xa855f7), pos: [0.4, 4.3, -5.2], scale: 0.9, speed: 0.22 }
  ];

  models.forEach((m, i) => {
    m.mesh.position.set(m.pos[0], m.pos[1], m.pos[2]);
    m.mesh.scale.setScalar(m.scale);
    m.mesh.userData = { baseY: m.pos[1], speed: m.speed, phase: i * 1.3 };
    shapesGroup.add(m.mesh);
    floaters.push(m.mesh);
  });

  const particleCount = isCompact ? 50 : 80;
  const pGeo = new THREE.BufferGeometry();
  const pPos = new Float32Array(particleCount * 3);
  for (let i = 0; i < particleCount; i++) {
    pPos[i * 3] = (Math.random() - 0.5) * 26;
    pPos[i * 3 + 1] = (Math.random() - 0.5) * 18;
    pPos[i * 3 + 2] = (Math.random() - 0.5) * 12 - 3;
  }
  pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
  const pMat = new THREE.PointsMaterial({ color: 0x60a5fa, size: 0.08, transparent: true, opacity: 0.55 });
  const particles = new THREE.Points(pGeo, pMat);
  scene.add(particles);

  const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
  let pulseBoost = 0;

  if (!reducedMotion) {
    window.addEventListener('pointermove', e => {
      pointer.tx = (e.clientX / window.innerWidth - 0.5) * 2;
      pointer.ty = (e.clientY / window.innerHeight - 0.5) * 2;
    }, { passive: true });
  }

  let resizeTimer = null;
  window.addEventListener('resize', () => {
    if (resizeTimer) clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      const compactNow = window.innerWidth < 768;
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(compactNow ? 1 : Math.min(window.devicePixelRatio || 1, 1.25));
      renderer.setSize(window.innerWidth, window.innerHeight);
    }, 120);
  });

  const bookPalettes = {
    g1: { key: 0x3b82f6, rim: 0x818cf8, p: 0x60a5fa },
    g2: { key: 0xa855f7, rim: 0xec4899, p: 0xc084fc },
    g3: { key: 0x14b8a6, rim: 0x38bdf8, p: 0x2dd4bf }
  };

  let heroRenderer = null;
  let heroFrameId = null;
  let heroObserver = null;
  let heroPointerUpHandler = null;

  function mountHeroOrb() {
    const canvas = document.getElementById('three-hero-canvas');
    if (!canvas) return;

    if (heroFrameId) cancelAnimationFrame(heroFrameId);
    if (heroObserver) heroObserver.disconnect();
    if (heroPointerUpHandler) window.removeEventListener('pointerup', heroPointerUpHandler);
    if (heroRenderer) heroRenderer.dispose();

    heroRenderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' });
    heroRenderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    heroRenderer.setSize(canvas.clientWidth || 120, canvas.clientHeight || 120, false);

    const hScene = new THREE.Scene();
    const hCam = new THREE.PerspectiveCamera(42, 1, 0.1, 30);
    hCam.position.set(0, 0.35, 5.1);
    hCam.lookAt(0, 0, 0);

    hScene.add(new THREE.AmbientLight(0xffffff, 1.05));
    const hDir = new THREE.DirectionalLight(0x60a5fa, 1.5);
    hDir.position.set(4, 6, 5);
    hScene.add(hDir);

    const hGroup = new THREE.Group();
    hScene.add(hGroup);

    // Hero 3D Learning Emblem: Open Book + Floating Graduation Cap + Knowledge Ring
    const heroBook = createBook3D(0x007aff, true);
    heroBook.position.y = -0.52;
    heroBook.scale.setScalar(1.05);
    hGroup.add(heroBook);

    const heroCap = createGradCap3D(0x5856d6, 0xfbbf24);
    heroCap.position.y = 0.56;
    heroCap.scale.setScalar(0.88);
    hGroup.add(heroCap);

    const orbitRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.75, 0.04, 12, 48),
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.25, metalness: 0.45 })
    );
    orbitRing.rotation.x = Math.PI / 2.4;
    hGroup.add(orbitRing);

    let dragRotX = 0, dragRotY = 0, isDragging = false, lastX = 0, lastY = 0, heroVisible = true;
    canvas.onpointerdown = e => { isDragging = true; lastX = e.clientX; lastY = e.clientY; };
    heroPointerUpHandler = () => { isDragging = false; };
    window.addEventListener('pointerup', heroPointerUpHandler);
    canvas.onpointermove = e => {
      if (!isDragging) return;
      dragRotY += (e.clientX - lastX) * 0.015;
      dragRotX += (e.clientY - lastY) * 0.015;
      lastX = e.clientX;
      lastY = e.clientY;
    };

    if ('IntersectionObserver' in window) {
      heroObserver = new IntersectionObserver(entries => {
        heroVisible = entries[0] ? entries[0].isIntersecting : true;
      }, { threshold: 0.05 });
      heroObserver.observe(canvas);
    }

    const hClock = new THREE.Clock();
    let lastHeroTime = 0;
    function animateHero(now) {
      if (!document.getElementById('three-hero-canvas')) return;
      if (!reducedMotion) heroFrameId = requestAnimationFrame(animateHero);
      if (document.hidden || !heroVisible) return;
      if (now - lastHeroTime < 30) return;
      lastHeroTime = now;

      const t = hClock.getElapsedTime();
      hGroup.rotation.y = t * 0.55 + dragRotY;
      hGroup.rotation.x = Math.sin(t * 0.7) * 0.08 + dragRotX * 0.5;
      heroCap.position.y = 0.56 + Math.sin(t * 1.8) * 0.08;
      orbitRing.rotation.z = t * 0.6;
      heroRenderer.render(hScene, hCam);
    }
    if (reducedMotion) {
      heroRenderer.render(hScene, hCam);
    } else {
      heroFrameId = requestAnimationFrame(animateHero);
    }
  }

  const clock = new THREE.Clock();
  let lastFrameTime = 0;
  const minFrameMs = 32;
  let bgFrameId = null;
  let isPaused = false;

  function renderSceneFrame(t) {
    pointer.x += (pointer.tx - pointer.x) * 0.06;
    pointer.y += (pointer.ty - pointer.y) * 0.06;
    pulseBoost *= 0.92;

    const scrollFactor = Math.min(window.scrollY / 900, 1.5);
    camera.position.x = pointer.x * 0.75;
    camera.position.y = -pointer.y * 0.55 - scrollFactor * 0.8;
    camera.lookAt(0, -scrollFactor * 0.4, 0);

    for (let i = 0; i < floaters.length; i++) {
      const m = floaters[i];
      const d = m.userData;
      m.rotation.x = Math.sin(t * d.speed + d.phase) * 0.45;
      m.rotation.y = t * d.speed * 0.9 + d.phase;
      m.position.y = d.baseY + Math.sin(t * 0.8 + d.phase) * 0.4;
      const sc = (models[i]?.scale || 1) * (1 + pulseBoost * 0.16);
      m.scale.set(sc, sc, sc);
    }

    particles.rotation.y = t * 0.025;
    particles.rotation.x = pointer.y * 0.05;
    renderer.render(scene, camera);
  }

  function animate(now) {
    if (isPaused) {
      bgFrameId = null;
      return;
    }
    bgFrameId = requestAnimationFrame(animate);
    if (document.hidden || !state.settings.enable3d) return;
    if (now - lastFrameTime < minFrameMs) return;
    lastFrameTime = now;
    renderSceneFrame(clock.getElapsedTime());
  }

  if (reducedMotion) {
    renderSceneFrame(0);
  } else {
    bgFrameId = requestAnimationFrame(animate);
  }

  window.ThreeSpatial = {
    mountHeroOrb,
    pause() {
      isPaused = true;
      if (bgFrameId !== null) {
        cancelAnimationFrame(bgFrameId);
        bgFrameId = null;
      }
      if (heroFrameId !== null) {
        cancelAnimationFrame(heroFrameId);
        heroFrameId = null;
      }
      clock.stop();
    },
    resume() {
      if (!isPaused) return;
      isPaused = false;
      clock.start();
      if (!reducedMotion && bgFrameId === null) {
        bgFrameId = requestAnimationFrame(animate);
      }
      if (state.view === 'home' && state.settings.enable3d && document.getElementById('three-hero-canvas')) {
        mountHeroOrb();
      }
    },
    setEnabled(enabled) {
      if (enabled && !reducedMotion) renderSceneFrame(clock.getElapsedTime());
    },
    setBook(bookId) {
      const pal = bookPalettes[bookId] || bookPalettes.g1;
      keyLight.color.setHex(pal.key);
      rimLight.color.setHex(pal.rim);
      pMat.color.setHex(pal.p);
      pulseBoost = 0.7;
      if (reducedMotion) renderSceneFrame(0);
    },
    setTheme(theme) {
      ambientLight.intensity = theme === 'dark' ? 0.7 : 0.95;
      pMat.opacity = theme === 'dark' ? 0.75 : 0.48;
      if (reducedMotion) renderSceneFrame(0);
    },
    pulse(isGood) {
      rimLight.color.setHex(isGood ? 0x22c55e : 0xf59e0b);
      pulseBoost = 1.4;
      if (reducedMotion) renderSceneFrame(0);
    }
  };

  window.ThreeSpatial.setTheme(state.theme);
  if (state.view === 'home' && state.settings.enable3d) mountHeroOrb();
}
