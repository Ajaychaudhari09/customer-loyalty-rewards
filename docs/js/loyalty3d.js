/* Interactive Contained Three.js 3D Factory Box & Loyalty Stage for BoxMint */
(function (global) {
  "use strict";

  let spinBoost = 0;

  function initLoyalty3D(container) {
    if (typeof global.THREE === "undefined" || !container) return false;
    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    } catch {
      return false;
    }
    const w = container.clientWidth || 480;
    const h = container.clientHeight || 310;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h);
    renderer.shadowMap.enabled = true;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    container.textContent = "";
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0f172a);
    const camera = new THREE.PerspectiveCamera(42, w / h, 0.1, 30);
    camera.position.set(2.4, 1.8, 3.6);
    camera.lookAt(0, 0.45, 0);

    scene.add(new THREE.HemisphereLight(0xf8faf9, 0x0f172a, 0.9));
    const spot = new THREE.SpotLight(0xffffff, 26, 14, Math.PI / 3, 0.5, 1.4);
    spot.position.set(2.5, 4.5, 3.0);
    spot.castShadow = true;
    scene.add(spot);

    const emeraldLight = new THREE.PointLight(0x059669, 3.2, 6);
    emeraldLight.position.set(-1.6, 1.5, 1.6);
    scene.add(emeraldLight);

    // Pedestal floor
    const ped = new THREE.Mesh(
      new THREE.CylinderGeometry(2.1, 2.2, 0.14, 48),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7 })
    );
    ped.position.y = -0.07;
    ped.receiveShadow = true;
    scene.add(ped);

    // Hero Factory Product Box with Emerald Mint Seal & Floating Loyalty Ring
    const boxGroup = new THREE.Group();
    const boxBody = new THREE.Mesh(
      new THREE.BoxGeometry(1.35, 1.05, 1.35),
      new THREE.MeshStandardMaterial({ color: 0xf8faf9, roughness: 0.45 })
    );
    boxBody.position.y = 0.55;
    boxBody.castShadow = true;
    boxGroup.add(boxBody);

    const band1 = new THREE.Mesh(
      new THREE.BoxGeometry(1.38, 0.16, 1.38),
      new THREE.MeshStandardMaterial({ color: 0x059669, roughness: 0.3, metalness: 0.2 })
    );
    band1.position.y = 0.72;
    boxGroup.add(band1);

    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(1.15, 0.045, 16, 48),
      new THREE.MeshStandardMaterial({ color: 0x10b981, emissive: 0x059669, emissiveIntensity: 0.5, roughness: 0.25 })
    );
    ring.rotation.x = Math.PI / 2.4;
    ring.position.y = 0.65;
    boxGroup.add(ring);

    scene.add(boxGroup);

    let dragging = false;
    let prevX = 0;
    let manualYaw = 0;
    const dom = renderer.domElement;
    dom.style.cursor = "grab";
    dom.addEventListener("pointerdown", (e) => { dragging = true; prevX = e.clientX; dom.style.cursor = "grabbing"; });
    window.addEventListener("pointerup", () => { dragging = false; dom.style.cursor = "grab"; });
    window.addEventListener("pointermove", (e) => {
      if (!dragging) return;
      manualYaw += (e.clientX - prevX) * 0.01;
      prevX = e.clientX;
    });

    window.addEventListener("resize", () => {
      const nw = container.clientWidth || 480;
      const nh = container.clientHeight || 310;
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
    });

    let t = 0;
    function tick() {
      requestAnimationFrame(tick);
      t += 0.012 + spinBoost;
      spinBoost *= 0.93;
      const scrollRot = (window.scrollY || 0) * 0.002;
      boxGroup.rotation.y = t * 0.45 + manualYaw + scrollRot;
      ring.rotation.z = t * 0.6;
      renderer.render(scene, camera);
    }
    tick();
    return true;
  }

  function pulseClaim() { spinBoost = 0.12; }

  global.Loyalty3D = { init: initLoyalty3D, pulseClaim };
})(window);
