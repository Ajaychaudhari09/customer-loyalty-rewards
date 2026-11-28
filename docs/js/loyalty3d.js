/* Interactive Three.js 3D Factory Box, House Delivery Pedestal & Loyalty Stage for BoxMint */
(function (global) {
  "use strict";

  let spinBoost = 0;
  let targetCam = { x: 2.6, y: 1.9, z: 3.8 };

  function initLoyalty3D(container) {
    if (typeof global.THREE === "undefined" || !container) return false;
    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      return false;
    }
    const w = container.clientWidth || 480;
    const h = container.clientHeight || 330;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h);
    renderer.setClearColor(0x000000, 0);
    renderer.shadowMap.enabled = true;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.18;
    container.textContent = "";
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(44, w / h, 0.1, 40);
    camera.position.set(targetCam.x, targetCam.y, targetCam.z);
    camera.lookAt(0, 0.5, 0);

    scene.add(new THREE.HemisphereLight(0xf8fafc, 0x07090e, 0.9));
    const spot = new THREE.SpotLight(0xffffff, 28, 16, Math.PI / 3, 0.5, 1.3);
    spot.position.set(2.8, 4.8, 3.2);
    spot.castShadow = true;
    scene.add(spot);

    const blueLight = new THREE.PointLight(0x2563eb, 4.5, 8);
    blueLight.position.set(-1.8, 1.6, 1.8);
    scene.add(blueLight);

    const cyanLight = new THREE.PointLight(0x38bdf8, 2.5, 6);
    cyanLight.position.set(1.8, 1.0, -1.5);
    scene.add(cyanLight);

    // Pedestal floor
    const ped = new THREE.Mesh(
      new THREE.CylinderGeometry(2.35, 2.45, 0.14, 48),
      new THREE.MeshStandardMaterial({ color: 0x0f1420, roughness: 0.65, metalness: 0.2 })
    );
    ped.position.y = -0.07;
    ped.receiveShadow = true;
    scene.add(ped);

    const stageGroup = new THREE.Group();

    // Hero Factory Product Box
    const boxBody = new THREE.Mesh(
      new THREE.BoxGeometry(1.25, 0.98, 1.25),
      new THREE.MeshStandardMaterial({ color: 0x161d2f, roughness: 0.38, metalness: 0.35 })
    );
    boxBody.position.set(-0.35, 0.5, 0.1);
    boxBody.castShadow = true;
    stageGroup.add(boxBody);

    const band = new THREE.Mesh(
      new THREE.BoxGeometry(1.28, 0.16, 1.28),
      new THREE.MeshStandardMaterial({ color: 0x2563eb, emissive: 0x1d4ed8, emissiveIntensity: 0.4, roughness: 0.25 })
    );
    band.position.set(-0.35, 0.68, 0.1);
    stageGroup.add(band);

    // Stylized Customer House (Factory-to-Home delivery symbol)
    const houseGroup = new THREE.Group();
    const walls = new THREE.Mesh(
      new THREE.BoxGeometry(0.95, 0.68, 0.85),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.55 })
    );
    walls.position.y = 0.34;
    walls.castShadow = true;
    houseGroup.add(walls);

    const roof = new THREE.Mesh(
      new THREE.ConeGeometry(0.78, 0.52, 4),
      new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.35, metalness: 0.2 })
    );
    roof.position.y = 0.94;
    roof.rotation.y = Math.PI / 4;
    roof.castShadow = true;
    houseGroup.add(roof);

    const winMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    const win1 = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.22), winMat);
    win1.position.set(-0.2, 0.42, 0.43);
    const win2 = win1.clone();
    win2.position.set(0.2, 0.42, 0.43);
    houseGroup.add(win1, win2);

    houseGroup.position.set(1.05, 0, -0.35);
    stageGroup.add(houseGroup);

    // Floating Holographic Loyalty Ring
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(1.45, 0.04, 16, 64),
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x2563eb, emissiveIntensity: 0.7, roughness: 0.2 })
    );
    ring.rotation.x = Math.PI / 2.4;
    ring.position.y = 0.72;
    stageGroup.add(ring);

    scene.add(stageGroup);

    // Spherical Orbit Drag
    let dragging = false;
    let prev = { x: 0, y: 0 };
    let theta = 0.58;
    let phi = 1.08;
    const dom = renderer.domElement;
    dom.style.cursor = "grab";
    dom.addEventListener("pointerdown", (e) => {
      dragging = true;
      prev = { x: e.clientX, y: e.clientY };
      dom.style.cursor = "grabbing";
    });
    window.addEventListener("pointerup", () => {
      dragging = false;
      dom.style.cursor = "grab";
    });
    window.addEventListener("pointermove", (e) => {
      if (!dragging) return;
      theta -= (e.clientX - prev.x) * 0.007;
      phi = Math.max(0.45, Math.min(1.42, phi - (e.clientY - prev.y) * 0.006));
      prev = { x: e.clientX, y: e.clientY };
    });

    window.addEventListener("resize", () => {
      const nw = container.clientWidth || 480;
      const nh = container.clientHeight || 330;
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
    });

    let t = 0;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    function tick() {
      requestAnimationFrame(tick);
      if (!reduced) {
        t += 0.012 + spinBoost;
        spinBoost *= 0.93;
        stageGroup.rotation.y = t * 0.35;
        ring.rotation.z = t * 0.55;
      }
      const r = Math.hypot(targetCam.x, targetCam.y, targetCam.z);
      const tx = dragging ? r * Math.sin(phi) * Math.sin(theta) : targetCam.x;
      const ty = dragging ? r * Math.cos(phi) : targetCam.y;
      const tz = dragging ? r * Math.sin(phi) * Math.cos(theta) : targetCam.z;
      camera.position.x += (tx - camera.position.x) * 0.08;
      camera.position.y += (ty - camera.position.y) * 0.08;
      camera.position.z += (tz - camera.position.z) * 0.08;
      camera.lookAt(0, 0.5, 0);
      renderer.render(scene, camera);
    }
    tick();
    return true;
  }

  function setStage(stage) {
    if (stage === "house") targetCam = { x: 3.1, y: 2.1, z: 3.2 };
    else if (stage === "seal") targetCam = { x: 0.4, y: 1.4, z: 2.9 };
    else targetCam = { x: 2.6, y: 1.9, z: 3.8 };
  }

  function pulseClaim() { spinBoost = 0.14; }

  global.Loyalty3D = { init: initLoyalty3D, pulseClaim, setStage };
})(window);
