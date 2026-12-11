"use client";

import { useEffect, useRef } from "react";

/**
 * A real 3D trophy: lathe-turned gold cup on a stone plinth, lit by an image-based studio environment so the metal
 * actually reflects. Three.js is loaded on demand; `onReady` fires once the first frame is drawn so the caller can hide
 * its static fallback.
 */
export function Trophy3D({ onReady }: { onReady?: () => void }) {
  const host = useRef<HTMLDivElement>(null);
  const ready = useRef(onReady);
  ready.current = onReady;

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    let stop = false;
    let cleanup = () => {};

    (async () => {
      const THREE = await import("three");
      const { RoomEnvironment } = await import("three/examples/jsm/environments/RoomEnvironment.js");
      if (stop) return;

      let renderer: InstanceType<typeof THREE.WebGLRenderer>;
      try {
        renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: "high-performance" });
      } catch {
        return; // no WebGL: the static trophy stays
      }
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.05;
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.domElement.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block";
      el.appendChild(renderer.domElement);

      const scene = new THREE.Scene();
      const pmrem = new THREE.PMREMGenerator(renderer);
      const envTex = pmrem.fromScene(new RoomEnvironment(), 0.03).texture;
      scene.environment = envTex;
      scene.environmentIntensity = 1.0;

      const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 50);
      camera.position.set(0, 1.5, 9.2);
      camera.lookAt(0, 0.15, 0);

      const key = new THREE.DirectionalLight(0xffe3b0, 2.4);
      key.position.set(3.5, 5, 4);
      scene.add(key);
      const rim = new THREE.PointLight(0x8a5cff, 60, 20);
      rim.position.set(-4.5, 2.5, -3);
      scene.add(rim);
      const fill = new THREE.PointLight(0x5b3dff, 18, 20);
      fill.position.set(4, -1, 3);
      scene.add(fill);

      const gold = new THREE.MeshStandardMaterial({ color: 0xe0a73a, metalness: 1, roughness: 0.2, envMapIntensity: 1.25, side: THREE.DoubleSide });
      const goldSoft = new THREE.MeshStandardMaterial({ color: 0xc9902b, metalness: 1, roughness: 0.38, envMapIntensity: 1.1 });
      const stone = new THREE.MeshStandardMaterial({ color: 0x241650, metalness: 0.35, roughness: 0.32, envMapIntensity: 0.9 });

      const trophy = new THREE.Group();

      const outer = new THREE.SplineCurve([
        [0, 0], [0.92, 0], [1.0, 0.05], [1.0, 0.14], [0.78, 0.22], [0.34, 0.3], [0.21, 0.5], [0.17, 0.82], [0.22, 0.96],
        [0.36, 1.04], [0.38, 1.12], [0.3, 1.2], [0.2, 1.28], [0.2, 1.42], [0.5, 1.58], [0.88, 1.78], [1.12, 2.06],
        [1.25, 2.4], [1.29, 2.7], [1.28, 2.95],
      ].map(([x, y]) => new THREE.Vector2(x, y)));
      trophy.add(new THREE.Mesh(new THREE.LatheGeometry(outer.getPoints(140), 128), gold));

      const inner = new THREE.SplineCurve([
        [1.2, 2.95], [1.2, 2.7], [1.12, 2.4], [0.92, 2.1], [0.55, 1.9], [0, 1.82],
      ].map(([x, y]) => new THREE.Vector2(x, y)));
      const inside = new THREE.Mesh(
        new THREE.LatheGeometry(inner.getPoints(60), 128),
        new THREE.MeshStandardMaterial({ color: 0x8a5412, metalness: 1, roughness: 0.3, side: THREE.DoubleSide, envMapIntensity: 0.7 }),
      );
      trophy.add(inside);
      const rimRing = new THREE.Mesh(new THREE.TorusGeometry(1.24, 0.045, 20, 128), gold);
      rimRing.rotation.x = Math.PI / 2;
      rimRing.position.y = 2.95;
      trophy.add(rimRing);

      const handle = (sign: number) => {
        const pts = [[1.2, 2.62], [1.7, 2.72], [2.0, 2.3], [1.72, 1.88], [1.0, 1.8]].map(([x, y]) => new THREE.Vector3(sign * x, y, 0));
        return new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 64, 0.1, 16, false), gold);
      };
      trophy.add(handle(1), handle(-1));

      const plinth = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.45, 0.34, 96), stone);
      plinth.position.y = -0.17;
      trophy.add(plinth);
      const band = new THREE.Mesh(new THREE.CylinderGeometry(1.47, 1.47, 0.06, 96), goldSoft);
      band.position.y = -0.32;
      trophy.add(band);
      const plate = new THREE.Mesh(new THREE.CylinderGeometry(1.455, 1.455, 0.12, 96, 1, true, -0.55, 1.1), goldSoft);
      plate.position.y = -0.15;
      plate.scale.set(1.012, 1, 1.012);
      plate.rotation.y = Math.PI / 2;
      trophy.add(plate);

      trophy.position.y = -1.45;
      trophy.rotation.x = 0.06;
      scene.add(trophy);

      const resize = () => {
        const w = el.clientWidth || 1;
        const h = el.clientHeight || 1;
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
      };
      resize();
      const ro = new ResizeObserver(resize);
      ro.observe(el);

      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      let visible = true;
      const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; });
      io.observe(el);

      let raf = 0;
      let first = true;
      const t0 = performance.now();
      const frame = (now: number) => {
        raf = requestAnimationFrame(frame);
        if (!visible || document.hidden) return;
        const t = (now - t0) / 1000;
        trophy.rotation.y = reduce ? -0.5 : -0.5 + Math.sin(t * 0.55) * 0.95;
        trophy.position.y = -1.45 + (reduce ? 0 : Math.sin(t * 1.1) * 0.07);
        rim.position.x = -4.5 + Math.sin(t * 0.7) * 1.2;
        renderer.render(scene, camera);
        if (first) { first = false; ready.current?.(); }
      };
      raf = requestAnimationFrame(frame);

      cleanup = () => {
        cancelAnimationFrame(raf);
        ro.disconnect();
        io.disconnect();
        scene.traverse((o) => {
          const m = o as InstanceType<typeof THREE.Mesh>;
          m.geometry?.dispose?.();
        });
        [gold, goldSoft, stone].forEach((m) => m.dispose());
        envTex.dispose();
        pmrem.dispose();
        renderer.dispose();
        renderer.domElement.remove();
      };
    })();

    return () => {
      stop = true;
      cleanup();
    };
  }, []);

  return <div ref={host} className="tr3d" aria-hidden />;
}
