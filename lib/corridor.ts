import * as THREE from "three";
import { Reflector } from "three/addons/objects/Reflector.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { assetUrl, type Artwork } from "./types";

interface CorridorOptions {
  canvas: HTMLCanvasElement;
  artworks: Artwork[];
  onSelect: (artwork: Artwork) => void;
  onHover: (artwork: Artwork | null, x: number, y: number) => void;
  onReady: () => void;
}

interface Tile {
  position: THREE.Vector3;
  rotation: THREE.Euler;
  normal: THREE.Vector3;
  artwork: number;
  floor: boolean;
}

export interface Corridor {
  setPaused: (paused: boolean) => void;
  setObscured: (obscured: boolean) => void;
  focus: (id: string) => void;
  resetView: () => void;
  dispose: () => void;
}

export async function createCorridor(options: CorridorOptions): Promise<Corridor> {
  const { canvas, artworks, onSelect, onHover, onReady } = options;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" });
  let disposed = false;
  let texture: THREE.Texture;
  let atlas: { columns: number; rows: number; width: number; height: number };
  try {
    const atlasResponse = await fetch(assetUrl("data/atlas.json"));
    if (!atlasResponse.ok) throw new Error("The image atlas could not be loaded.");
    atlas = await atlasResponse.json();
    texture = await new THREE.TextureLoader().loadAsync(assetUrl("assets/gallery-atlas.webp"));
  } catch (error) {
    renderer.dispose();
    throw error;
  }
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#252b20");
  scene.fog = new THREE.FogExp2("#5c6650", 0.033);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;

  const camera = new THREE.PerspectiveCamera(73, 1, 0.1, 95);
  camera.position.set(0, 3.2, 4);
  camera.rotation.order = "YXZ";
  const dummy = new THREE.Object3D();
  const tiles: Tile[] = [];
  const unit = 1.28;
  const depthRows = 62;
  const span = depthRows * unit;
  let sequence = 0;
  for (let row = 0; row < depthRows; row++) {
    const z = 10 - row * unit;
    for (const side of [-1, 1]) {
      for (let y = 0; y < 5; y++) {
        tiles.push({
          position: new THREE.Vector3(side * 4.5, 0.65 + y * unit, z),
          rotation: new THREE.Euler(0, -side * Math.PI / 2, 0),
          normal: new THREE.Vector3(-side, 0, 0),
          artwork: (sequence++ * 157 + 19) % artworks.length,
          floor: false,
        });
      }
    }
    for (let x = 0; x < 7; x++) {
      for (const ceiling of [false, true]) {
        tiles.push({
          position: new THREE.Vector3((x - 3) * unit, ceiling ? 6.4 : 0.025, z),
          rotation: new THREE.Euler(ceiling ? Math.PI / 2 : -Math.PI / 2, 0, 0),
          normal: new THREE.Vector3(0, ceiling ? -1 : 1, 0),
          artwork: (sequence++ * 157 + 19) % artworks.length,
          floor: !ceiling,
        });
      }
    }
  }
  const geometry = new THREE.PlaneGeometry(unit - 0.035, unit - 0.035);
  const rects = new Float32Array(tiles.length * 4);
  const opacity = new Float32Array(tiles.length);
  geometry.setAttribute("atlasRect", new THREE.InstancedBufferAttribute(rects, 4));
  geometry.setAttribute("tileOpacity", new THREE.InstancedBufferAttribute(opacity, 1));
  const material = new THREE.MeshBasicMaterial({ map: texture, color: "#e5efd9", transparent: true });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = `attribute vec4 atlasRect;\nattribute float tileOpacity;\nvarying float vTileOpacity;\n${shader.vertexShader}`;
    shader.vertexShader = shader.vertexShader.replace("#include <uv_vertex>", `
      #include <uv_vertex>
      vMapUv = uv * atlasRect.zw + atlasRect.xy;
      vTileOpacity = tileOpacity;
    `);
    shader.fragmentShader = `varying float vTileOpacity;\n${shader.fragmentShader}`;
    shader.fragmentShader = shader.fragmentShader.replace("#include <opaque_fragment>", `
      diffuseColor.a *= vTileOpacity;
      #include <opaque_fragment>
    `);
  };
  const field = new THREE.InstancedMesh(geometry, material, tiles.length);
  field.frustumCulled = false;
  scene.add(field);

  function writeTile(tile: Tile, index: number) {
    dummy.position.copy(tile.position);
    dummy.rotation.copy(tile.rotation);
    dummy.updateMatrix();
    field.setMatrixAt(index, dummy.matrix);
    const column = tile.artwork % atlas.columns;
    const row = Math.floor(tile.artwork / atlas.columns);
    rects.set([
      (column + 1 / atlas.width) / atlas.columns,
      1 - (row + 1 - 1 / atlas.height) / atlas.rows,
      (1 - 2 / atlas.width) / atlas.columns,
      (1 - 2 / atlas.height) / atlas.rows,
    ], index * 4);
    opacity[index] = tile.floor ? 0.67 : 1;
  }
  tiles.forEach(writeTile);
  field.instanceMatrix.needsUpdate = true;

  const floor = new Reflector(new THREE.PlaneGeometry(9, span * 3), {
    color: 0x879485,
    textureWidth: Math.min(window.innerWidth, 1024),
    textureHeight: Math.min(window.innerHeight, 768),
    clipBias: 0.003,
  });
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, 0.005, -span / 2);
  scene.add(floor);
  const end = new THREE.Mesh(new THREE.PlaneGeometry(18, 12), new THREE.MeshBasicMaterial({ color: "#899580", fog: false }));
  end.position.set(0, 3.2, -74);
  scene.add(end);

  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.27, 0.65, 0.72);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  const selection = new THREE.Mesh(
    new THREE.PlaneGeometry(unit, unit),
    new THREE.MeshBasicMaterial({ color: "#e7f2ce", wireframe: true, transparent: true, opacity: 0.65, depthTest: false }),
  );
  selection.visible = false;
  scene.add(selection);
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const keys = new Set<string>();
  const listeners: (() => void)[] = [];
  let paused = reduced;
  let obscured = false;
  let targetZ = 4;
  let targetX = 0;
  let yaw = 0;
  let pitch = 0;
  let dragging = false;
  let pointerDown = false;
  let downX = 0;
  let downY = 0;
  let lastX = 0;
  let lastY = 0;
  let focusPosition: THREE.Vector3 | null = null;
  let focusLook: THREE.Vector3 | null = null;
  let hoverIndex = -1;
  let frame = 0;
  let lastTime = 0;
  let clickTimer: ReturnType<typeof setTimeout> | null = null;
  let needsRender = true;
  const previousPosition = new THREE.Vector3();
  const previousRotation = new THREE.Euler();

  function listen<K extends keyof WindowEventMap>(target: Window | HTMLCanvasElement, event: K, handler: (event: WindowEventMap[K]) => void, opts?: AddEventListenerOptions) {
    target.addEventListener(event, handler as EventListener, opts);
    listeners.push(() => target.removeEventListener(event, handler as EventListener, opts));
  }
  function pick(event: PointerEvent | MouseEvent) {
    const bounds = canvas.getBoundingClientRect();
    pointer.set((event.clientX - bounds.left) / bounds.width * 2 - 1, -(event.clientY - bounds.top) / bounds.height * 2 + 1);
    raycaster.setFromCamera(pointer, camera);
    return raycaster.intersectObject(field)[0]?.instanceId ?? -1;
  }
  function selectTile(index: number, zoom: boolean) {
    const tile = tiles[index];
    if (!tile) return;
    selection.position.copy(tile.position).addScaledVector(tile.normal, 0.015);
    selection.rotation.copy(tile.rotation);
    selection.visible = true;
    if (zoom) {
      focusPosition = tile.position.clone().addScaledVector(tile.normal, 2.4);
      focusLook = tile.position.clone();
    }
    onSelect(artworks[tile.artwork]);
  }
  listen(canvas, "pointerdown", (event) => {
    if (obscured) return;
    pointerDown = true;
    dragging = false;
    downX = lastX = event.clientX;
    downY = lastY = event.clientY;
    canvas.setPointerCapture(event.pointerId);
  });
  listen(canvas, "pointermove", (event) => {
    if (obscured) return;
    if (pointerDown) {
      if (Math.hypot(event.clientX - downX, event.clientY - downY) > 5) dragging = true;
      if (dragging) {
        yaw -= (event.clientX - lastX) * 0.003;
        pitch = THREE.MathUtils.clamp(pitch - (event.clientY - lastY) * 0.003, -0.95, 0.95);
      }
      lastX = event.clientX;
      lastY = event.clientY;
    } else {
      const index = pick(event);
      if (hoverIndex !== index) {
        hoverIndex = index;
        canvas.style.cursor = index >= 0 ? "pointer" : "grab";
      }
      onHover(index >= 0 ? artworks[tiles[index].artwork] : null, event.clientX, event.clientY);
    }
  });
  listen(canvas, "pointerup", (event) => {
    if (!obscured && pointerDown && !dragging) {
      const index = pick(event);
      if (clickTimer) clearTimeout(clickTimer);
      clickTimer = setTimeout(() => { if (!obscured) selectTile(index, false); }, 240);
    }
    pointerDown = false;
    dragging = false;
  });
  listen(canvas, "pointercancel", () => { pointerDown = false; dragging = false; });
  listen(canvas, "pointerleave", () => onHover(null, 0, 0));
  listen(canvas, "dblclick", (event) => {
    if (clickTimer) clearTimeout(clickTimer);
    if (!obscured) selectTile(pick(event), true);
  });
  listen(canvas, "wheel", (event) => {
    if (obscured) return;
    event.preventDefault();
    targetZ += THREE.MathUtils.clamp(event.deltaY, -150, 150) * -0.014;
    focusPosition = focusLook = null;
  }, { passive: false });
  listen(window, "keydown", (event) => {
    if (obscured || /INPUT|TEXTAREA|BUTTON|SELECT/.test((event.target as HTMLElement)?.tagName)) return;
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "w", "a", "s", "d"].includes(event.key)) {
      event.preventDefault();
      keys.add(event.key);
      focusPosition = focusLook = null;
    }
    if (event.key === "Escape") resetView();
  });
  listen(window, "keyup", (event) => keys.delete(event.key));
  listen(window, "blur", () => { keys.clear(); pointerDown = false; });
  listen(window, "resize", resize);
  function resize() {
    const width = window.innerWidth;
    const height = window.innerHeight;
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
    composer.setSize(width, height);
    needsRender = true;
  }
  function resetView() {
    focusPosition = focusLook = null;
    selection.visible = false;
    targetZ = camera.position.z;
    targetX = THREE.MathUtils.clamp(camera.position.x, -2.6, 2.6);
    yaw = pitch = 0;
    needsRender = true;
  }
  function animate(time: number) {
    if (disposed) return;
    frame = requestAnimationFrame(animate);
    const dt = Math.min((time - lastTime) / 1000 || 0, 0.05);
    const smoothing = 1 - Math.exp(-dt * 5);
    lastTime = time;
    if (document.hidden) return;
    if (obscured && (!focusPosition || camera.position.distanceTo(focusPosition) < 0.005) && !needsRender) return;
    previousPosition.copy(camera.position);
    previousRotation.copy(camera.rotation);
    if (!obscured) {
      if (!paused) targetZ -= dt * 0.6;
      if (keys.has("ArrowUp") || keys.has("w")) targetZ -= dt * 4;
      if (keys.has("ArrowDown") || keys.has("s")) targetZ += dt * 4;
      if (keys.has("ArrowLeft") || keys.has("a")) targetX -= dt * 2;
      if (keys.has("ArrowRight") || keys.has("d")) targetX += dt * 2;
    }
    targetX = THREE.MathUtils.clamp(targetX, -2.6, 2.6);
    if (focusPosition && focusLook) {
      camera.position.lerp(focusPosition, smoothing);
      const looking = new THREE.Matrix4().lookAt(camera.position, focusLook, camera.up);
      camera.quaternion.slerp(new THREE.Quaternion().setFromRotationMatrix(looking), smoothing);
    } else {
      camera.position.z = THREE.MathUtils.lerp(camera.position.z, targetZ, smoothing);
      camera.position.x = THREE.MathUtils.lerp(camera.position.x, targetX, smoothing);
      camera.position.y = THREE.MathUtils.lerp(camera.position.y, 3.2, smoothing);
      camera.rotation.y = THREE.MathUtils.lerp(camera.rotation.y, yaw, smoothing);
      camera.rotation.x = THREE.MathUtils.lerp(camera.rotation.x, pitch, smoothing);
      camera.rotation.z = reduced || paused ? 0 : Math.sin(time * 0.00015) * 0.012;
    }
    let updated = false;
    for (let index = 0; index < tiles.length; index++) {
      const tile = tiles[index];
      let moved = false;
      while (tile.position.z > camera.position.z + 12) { tile.position.z -= span; moved = true; }
      while (tile.position.z < camera.position.z - span + 12) { tile.position.z += span; moved = true; }
      if (moved) {
        tile.artwork = (tile.artwork + 113) % artworks.length;
        writeTile(tile, index);
        updated = true;
      }
    }
    if (updated) {
      field.instanceMatrix.needsUpdate = true;
      geometry.attributes.atlasRect.needsUpdate = true;
      field.computeBoundingSphere();
    }
    floor.position.z = camera.position.z - span / 2;
    end.position.z = camera.position.z - 78;
    const changed = camera.position.distanceToSquared(previousPosition) > 0.00000001 ||
      Math.abs(camera.rotation.x - previousRotation.x) + Math.abs(camera.rotation.y - previousRotation.y) +
      Math.abs(camera.rotation.z - previousRotation.z) > 0.00001;
    if (changed || needsRender || updated) {
      composer.render();
      needsRender = false;
    }
  }
  resize();
  frame = requestAnimationFrame(animate);
  onReady();
  return {
    setPaused(value) { paused = value; },
    setObscured(value) {
      obscured = value;
      if (value) { keys.clear(); onHover(null, 0, 0); }
      else resetView();
    },
    focus(id) {
      const index = tiles.findIndex((tile) => artworks[tile.artwork].id === id && tile.position.distanceTo(camera.position) < 14);
      if (index >= 0) selectTile(index, true);
    },
    resetView,
    dispose() {
      disposed = true;
      cancelAnimationFrame(frame);
      if (clickTimer) clearTimeout(clickTimer);
      listeners.forEach((remove) => remove());
      geometry.dispose();
      material.dispose();
      texture.dispose();
      floor.geometry.dispose();
      floor.dispose();
      end.geometry.dispose();
      end.material.dispose();
      selection.geometry.dispose();
      selection.material.dispose();
      composer.dispose();
      bloom.dispose();
      renderer.dispose();
    },
  };
}
