/* Interactive Scroll-Reactive Three.js 3D Factory Box & Loyalty Stage */
(function (global) {
  "use strict";

  let spinBoost = 0;

  function initLoyalty3D(container) {
    if (typeof global.THREE === "undefined" || !container) return false;
    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      return false;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(window.innerWidth, window.innerHeight);
    container.textContent = "";
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(44, window.innerWidth / window.innerHeight, 0.1, 30);
    camera.position.set(0, 0, 7.5);

    scene.add(new THREE.AmbientLight(0xf7f6f1, 1.0));
    const key = new THREE.DirectionalLight(0x047857, 1.3);
    key.position.set(4, 5, 5);
    scene.add(key);

    // 3D Factory Product Boxes & Loyalty Tokens matching #F7F6F1 / #17191C / #047857
    const boxMat = new THREE.MeshStandardMaterial({ color: 0x17191c, roughness: 0.48, metalness: 0.25 });
    const sealMat = new THREE.MeshStandardMaterial({ color: 0x047857, roughness: 0.35, metalness: 0.35 });
    const paperMat = new THREE.MeshStandardMaterial({ color: 0xefede5, roughness: 0.8 });

    const objects = [];
    const specs = [
      { pos: [-3.9, 1.5, -1.6], size: 0.85, kind: "box" },
      { pos: [3.8, 1.6, -2.0], size: 0.55, kind: "token" },
      { pos: [-3.7, -1.7, -2.2], size: 0.5, kind: "token" },
      { pos: [3.9, -1.4, -1.5], size: 0.95, kind: "box" },
    ];

    specs.forEach((s, idx) => {
      const grp = new THREE.Group();
      if (s.kind === "box") {
        const body = new THREE.Mesh(new THREE.BoxGeometry(s.size, s.size * 0.82, s.size), boxMat);
        const band = new THREE.Mesh(new THREE.BoxGeometry(s.size * 1.03, s.size * 0.14, s.size * 1.03), sealMat);
        grp.add(body, band);
      } else {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(s.size, s.size * 0.16, 12, 28), sealMat);
        const core = new THREE.Mesh(new THREE.CylinderGeometry(s.size * 0.72, s.size * 0.72, 0.08, 24), paperMat);
        core.rotation.x = Math.PI / 2;
        grp.add(ring, core);
      }
      grp.position.set(...s.pos);
      grp.userData = { baseY: s.pos[1], phase: idx * 1.5 };
      scene.add(grp);
      objects.push(grp);
    });

    let scrollY = window.scrollY || 0;
    let ptrX = 0;
    let ptrY = 0;
    window.addEventListener("scroll", () => { scrollY = window.scrollY || 0; }, { passive: true });
    window.addEventListener("pointermove", (e) => {
      ptrX = (e.clientX / window.innerWidth - 0.5) * 0.6;
      ptrY = (e.clientY / window.innerHeight - 0.5) * 0.4;
    }, { passive: true });
    window.addEventListener("resize", () => {
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(window.innerWidth, window.innerHeight);
    });

    const reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    document.querySelectorAll(".card").forEach((c) => c.classList.add("reveal"));
    if ("IntersectionObserver" in window && !reduceMotion) {
      const io = new IntersectionObserver(
        (entries) => entries.forEach((e) => { if (e.isIntersecting) e.target.classList.add("in-view"); }),
        { threshold: 0.08 }
      );
      document.querySelectorAll(".card").forEach((c) => io.observe(c));
    } else {
      document.querySelectorAll(".card").forEach((c) => c.classList.add("in-view"));
    }

    let t = 0;
    function tick() {
      requestAnimationFrame(tick);
      if (!reduceMotion) t += 0.012 + spinBoost;
      spinBoost *= 0.94;
      const scrollNorm = scrollY * 0.0025;
      objects.forEach((obj) => {
        obj.position.y = obj.userData.baseY + Math.sin(t + obj.userData.phase) * 0.15 + scrollNorm * 0.55;
        obj.rotation.y = t * 0.45 + obj.userData.phase + ptrX * 0.6;
        obj.rotation.x = scrollNorm * 0.4 + ptrY * 0.35;
      });
      renderer.render(scene, camera);
    }
    tick();
    return true;
  }

  function pulseClaim() {
    spinBoost = 0.09;
  }

  global.Loyalty3D = { init: initLoyalty3D, pulseClaim };
})(window);
