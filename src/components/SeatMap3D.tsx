import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { Eye, Moon, RotateCcw, Sun, Sunrise } from "lucide-react";
import { getLang, t, useLang } from "../i18n";
import type { DiningSeat, SeatStatus, SeatZone } from "../data/menu";

type HallLightPreset = "morning" | "sunset" | "evening";
type CameraViewMode = "overview" | "pov";

/**
 * Interactive 3D floor plan of the 2nd-floor dining hall.
 * Plain three.js (no extra React bindings): rotate / zoom with mouse or touch,
 * click a table to select it, colours follow the live seat status.
 */

interface SeatMap3DProps {
  seats: DiningSeat[];
  selectedSeatId: string;
  onSelectSeat: (id: string) => void;
  /** seats that match the current zone/status filter (others are dimmed) */
  visibleSeatIds: Set<string>;
  onUnsupported?: () => void;
}

const STATUS_COLOR: Record<SeatStatus, number> = {
  free: 0x2f9e63,
  occupied: 0xc0392b,
  leaving: 0xe0a21a,
};

const STATUS_LABEL: Record<SeatStatus, string> = {
  free: "Бос",
  occupied: "Бос емес",
  leaving: "Тұрып кетті",
};

const ZONE_COLOR: Record<SeatZone, number> = {
  "URBO диван аймағы": 0xfde8d7,
  "Атриум балюстрадасы": 0xe4e8ee,
  "Терезе & микротолқын": 0xe6eadb,
  "YoGood аймағы": 0xf3e3d6,
};

/** Table anchor per zone slot (x, z) and bar-height flag */
const ZONE_LAYOUT: Record<SeatZone, Array<[number, number]>> = {
  "URBO диван аймағы": [
    [-7.8, -3.4],
    [-4.8, -3.4],
    [-6.3, -0.4],
  ],
  "Атриум балюстрадасы": [
    [-2.2, 4.6],
    [0.8, 4.6],
    [3.8, 4.6],
  ],
  "Терезе & микротолқын": [
    [8.2, -4.4],
    [8.2, -1.6],
    [8.2, 1.2],
  ],
  "YoGood аймағы": [
    [-7.4, 3.4],
    [-7.4, 5.6],
    [-4.6, 4.5],
  ],
};

const ZONE_CENTER: Record<SeatZone, [number, number]> = {
  "URBO диван аймағы": [-6.3, -2.2],
  "Атриум балюстрадасы": [0.8, 4.6],
  "Терезе & микротолқын": [8.2, -1.6],
  "YoGood аймағы": [-6.6, 4.6],
};

function slotPosition(seat: DiningSeat, allSeats: DiningSeat[]): [number, number] {
  const sameZone = allSeats.filter((s) => s.zone === seat.zone);
  const idx = Math.max(0, sameZone.findIndex((s) => s.id === seat.id));
  const slots = ZONE_LAYOUT[seat.zone];
  if (slots && slots[idx]) return slots[idx];
  // unknown / extra seats: spread along the front edge
  const n = allSeats.indexOf(seat);
  return [-8 + (n % 8) * 2.2, 0.5 + Math.floor(n / 8) * 2];
}

function makeTextTexture(
  text: string,
  opts: {
    w: number;
    h: number;
    font: string;
    color: string;
    bg?: string;
    radius?: number;
  }
) {
  const dpr = 2;
  const canvas = document.createElement("canvas");
  canvas.width = opts.w * dpr;
  canvas.height = opts.h * dpr;
  const ctx = canvas.getContext("2d")!;
  ctx.scale(dpr, dpr);
  if (opts.bg) {
    const r = opts.radius ?? 12;
    ctx.fillStyle = opts.bg;
    ctx.beginPath();
    ctx.moveTo(r, 0);
    ctx.arcTo(opts.w, 0, opts.w, opts.h, r);
    ctx.arcTo(opts.w, opts.h, 0, opts.h, r);
    ctx.arcTo(0, opts.h, 0, 0, r);
    ctx.arcTo(0, 0, opts.w, 0, r);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = opts.color;
  ctx.font = opts.font;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, opts.w / 2, opts.h / 2 + 1);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

interface SeatNode {
  id: string;
  group: THREE.Group;
  top: THREE.Mesh;
  topMat: THREE.MeshStandardMaterial;
  beacon: THREE.Mesh;
  beaconMat: THREE.MeshStandardMaterial;
  ring: THREE.Mesh;
  ringMat: THREE.MeshBasicMaterial;
  labelSprite: THREE.Sprite;
  labelKey: string;
  baseY: number;
  position: THREE.Vector3;
  hit: THREE.Mesh;
}

export function SeatMap3D({
  seats,
  selectedSeatId,
  onSelectSeat,
  visibleSeatIds,
  onUnsupported,
}: SeatMap3DProps) {
  const lang = useLang();
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [lightPreset, setLightPreset] = useState<HallLightPreset>("morning");
  const [cameraMode, setCameraMode] = useState<CameraViewMode>("overview");
  const [hover, setHover] = useState<{
    id: string;
    x: number;
    y: number;
  } | null>(null);

  // live data accessible from the render loop without rebuilding the scene
  const live = useRef({
    seats,
    selectedSeatId,
    visibleSeatIds,
    onSelectSeat,
    cameraMode,
  });
  live.current = {
    seats,
    selectedSeatId,
    visibleSeatIds,
    onSelectSeat,
    cameraMode,
  };

  const apiRef = useRef<{
    sync: () => void;
    rebuildLabels: () => void;
    resetView: () => void;
    setLightPreset: (preset: HallLightPreset) => void;
    setCameraMode: (mode: CameraViewMode) => void;
  } | null>(null);

  // build the scene once
  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    } catch {
      onUnsupported?.();
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setClearColor(0xfff6ec);
    renderer.domElement.style.display = "block";
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    renderer.domElement.style.touchAction = "none";
    renderer.domElement.setAttribute(
      "aria-label",
      t("2-қабат залының 3D сұлбасы: айналдыру және үстелді таңдау")
    );
    mount.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.fog = new THREE.Fog(0xfff6ec, 40, 70);

    const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 120);
    const HOME_DIR = new THREE.Vector3(0, 17, 19);
    let homeScale = 1;
    const homePos = () => HOME_DIR.clone().multiplyScalar(homeScale);
    camera.position.copy(homePos());
    let placed = false;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.enablePan = false;
    controls.minDistance = 9;
    controls.maxDistance = 36;
    controls.maxPolarAngle = Math.PI * 0.44;
    controls.minPolarAngle = 0.15;
    controls.target.set(0, 0, 0);

    // lights
    const hemi = new THREE.HemisphereLight(0xffffff, 0xcfc6c0, 0.85);
    scene.add(hemi);
    const sun = new THREE.DirectionalLight(0xffffff, 1.05);
    sun.position.set(-8, 18, 10);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.left = -16;
    sun.shadow.camera.right = 16;
    sun.shadow.camera.top = 12;
    sun.shadow.camera.bottom = -12;
    sun.shadow.camera.near = 1;
    sun.shadow.camera.far = 50;
    sun.shadow.bias = -0.0005;
    scene.add(sun);

    const disposables: Array<{ dispose: () => void }> = [];
    const track = <T extends { dispose: () => void }>(o: T): T => {
      disposables.push(o);
      return o;
    };

    // Cozy warm pendant lamps for sunset / evening presets
    const cozyLights: THREE.PointLight[] = [];
    const lampBulbMats: THREE.MeshBasicMaterial[] = [];
    const lampGeo = track(new THREE.SphereGeometry(0.24, 14, 12));
    (Object.values(ZONE_CENTER) as Array<[number, number]>).forEach(([lx, lz]) => {
      const pt = new THREE.PointLight(0xffae52, 0, 14, 1.4);
      pt.position.set(lx, 3.6, lz);
      scene.add(pt);
      cozyLights.push(pt);
      const bulbMat = track(
        new THREE.MeshBasicMaterial({ color: 0xffd08a, transparent: true, opacity: 0.25 })
      );
      const bulb = new THREE.Mesh(lampGeo, bulbMat);
      bulb.position.set(lx, 3.75, lz);
      scene.add(bulb);
      lampBulbMats.push(bulbMat);
    });
    const std = (color: number, extra?: THREE.MeshStandardMaterialParameters) =>
      track(
        new THREE.MeshStandardMaterial({ color, roughness: 0.75, ...extra })
      );

    const box = (
      w: number,
      h: number,
      d: number,
      mat: THREE.Material,
      x: number,
      y: number,
      z: number,
      parent: THREE.Object3D = scene
    ) => {
      const m = new THREE.Mesh(track(new THREE.BoxGeometry(w, h, d)), mat);
      m.position.set(x, y, z);
      m.castShadow = true;
      m.receiveShadow = true;
      parent.add(m);
      return m;
    };

    // ---- floor ----
    const FLOOR_W = 22;
    const FLOOR_D = 16;
    const floor = new THREE.Mesh(
      track(new THREE.BoxGeometry(FLOOR_W, 0.3, FLOOR_D)),
      std(0xfaf8f7)
    );
    floor.position.y = -0.15;
    floor.receiveShadow = true;
    scene.add(floor);

    // zone patches
    (Object.keys(ZONE_COLOR) as SeatZone[]).forEach((zone) => {
      const [cx, cz] = ZONE_CENTER[zone];
      const isWide = zone === "Атриум балюстрадасы";
      const patch = new THREE.Mesh(
        track(new THREE.PlaneGeometry(isWide ? 9.5 : 6.4, isWide ? 4.2 : zone === "YoGood аймағы" ? 6.0 : 7.2)),
        track(
          new THREE.MeshStandardMaterial({
            color: ZONE_COLOR[zone],
            roughness: 0.95,
          })
        )
      );
      patch.rotation.x = -Math.PI / 2;
      patch.position.set(
        cx,
        0.012,
        cz + (zone === "URBO диван аймағы" ? -0.2 : zone === "YoGood аймағы" ? 0.3 : 0)
      );
      patch.receiveShadow = true;
      scene.add(patch);
    });

    // ---- walls, windows, counters ----
    const wallMat = std(0xe7e1de);
    const glassMat = track(
      new THREE.MeshStandardMaterial({
        color: 0x9ccbe6,
        transparent: true,
        opacity: 0.35,
        roughness: 0.1,
        metalness: 0.2,
      })
    );
    const frameMat = std(0x3a3436);
    // back wall
    box(FLOOR_W, 3.2, 0.3, wallMat, 0, 1.6, -FLOOR_D / 2 + 0.15);
    // left wall
    box(0.3, 3.2, FLOOR_D, wallMat, -FLOOR_W / 2 + 0.15, 1.6, 0);
    // right wall = windows (glass + frame)
    const winX = FLOOR_W / 2 - 0.15;
    box(0.12, 2.8, FLOOR_D, glassMat, winX, 1.5, 0);
    for (let i = -3; i <= 3; i++) {
      box(0.2, 3, 0.14, frameMat, winX, 1.5, i * 2.6);
    }
    box(0.2, 0.14, FLOOR_D, frameMat, winX, 2.95, 0);
    box(0.2, 0.14, FLOOR_D, frameMat, winX, 0.08, 0);
    // atrium balustrade (front edge): glass rail + posts
    const railZ = FLOOR_D / 2 - 0.25;
    box(FLOOR_W, 0.06, 0.1, frameMat, 0, 1.05, railZ);
    box(FLOOR_W, 0.9, 0.04, glassMat, 0, 0.55, railZ);
    for (let i = -5; i <= 5; i++) box(0.08, 1.05, 0.08, frameMat, i * 2, 0.52, railZ);

    // URBO counter (back-left)
    const counterMat = std(0xf05a28);
    const topMat = std(0xfff6ec);
    box(7.4, 1.0, 1.1, counterMat, -6.6, 0.5, -FLOOR_D / 2 + 1.1);
    box(7.6, 0.08, 1.3, topMat, -6.6, 1.04, -FLOOR_D / 2 + 1.1);
    box(1.0, 0.5, 0.5, std(0x2b2527), -8.6, 1.33, -FLOOR_D / 2 + 1.1); // espresso machine
    // YoGood counter (left wall)
    const yogoodMat = std(0xe8742a);
    box(1.1, 1.0, 5.2, yogoodMat, -FLOOR_W / 2 + 1.1, 0.5, 4.2);
    box(1.3, 0.08, 5.4, topMat, -FLOOR_W / 2 + 1.1, 1.04, 4.2);
    // microwave station (window side)
    box(1.0, 0.9, 2.0, std(0x6a6265), 9.4, 0.45, 3.9);
    box(0.7, 0.35, 0.6, std(0x2b2527), 9.4, 1.05, 3.4);
    box(0.7, 0.35, 0.6, std(0x2b2527), 9.4, 1.05, 4.4);

    // ---- text sprites that depend on language ----
    const labelGroup = new THREE.Group();
    scene.add(labelGroup);
    const labelTextures: THREE.Texture[] = [];

    const buildStaticLabels = () => {
      while (labelGroup.children.length) {
        const c = labelGroup.children[0] as THREE.Mesh | THREE.Sprite;
        labelGroup.remove(c);
        const mat = (c as THREE.Sprite).material as THREE.SpriteMaterial | undefined;
        mat?.dispose();
        if ((c as THREE.Mesh).geometry) (c as THREE.Mesh).geometry.dispose();
      }
      labelTextures.splice(0).forEach((tx) => tx.dispose());

      const floorLabel = (
        text: string,
        x: number,
        z: number,
        w: number,
        color = "#f05a28"
      ) => {
        const tex = makeTextTexture(text, {
          w: 320,
          h: 56,
          font: '700 26px "Nunito", "Manrope", system-ui, sans-serif',
          color,
        });
        labelTextures.push(tex);
        const m = new THREE.Mesh(
          new THREE.PlaneGeometry(w, w * (56 / 320)),
          new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false })
        );
        m.rotation.x = -Math.PI / 2;
        m.position.set(x, 0.03, z);
        labelGroup.add(m);
      };
      floorLabel(t("URBO диван аймағы"), -6.3, -5.7, 5);
      floorLabel(t("Атриум балюстрадасы"), 0.8, 6.55, 5);
      floorLabel(t("Терезе & микротолқын"), 6.4, -6.2, 5);
      floorLabel(t("YoGood аймағы"), -6.6, 2.1, 4.2);

      const signLabel = (text: string, x: number, y: number, z: number, bg: string, w: number) => {
        const tex = makeTextTexture(text, {
          w: 200,
          h: 52,
          font: '700 24px "Nunito", "Manrope", system-ui, sans-serif',
          color: "#ffffff",
          bg,
          radius: 10,
        });
        labelTextures.push(tex);
        const sp = new THREE.Sprite(
          new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false })
        );
        sp.scale.set(w, w * (52 / 200), 1);
        sp.position.set(x, y, z);
        labelGroup.add(sp);
      };
      signLabel("URBO coffee", -6.6, 2.2, -FLOOR_D / 2 + 1.1, "#f05a28", 2.8);
      signLabel("YoGood", -FLOOR_W / 2 + 1.1, 2.2, 4.2, "#10b981", 2.2);
      signLabel(t("Микротолқын"), 9.4, 2.0, 3.9, "#4b4346", 2.6);
    };
    buildStaticLabels();

    // ---- seats ----
    const seatNodes = new Map<string, SeatNode>();
    const hitMeshes: THREE.Mesh[] = [];
    const chairWoodBase = std(0xb08968);
    const chairSofaBase = std(0x8c2f45);
    const legMatBase = std(0x4a4245);
    const tableTopGeoCache = new Map<string, THREE.BufferGeometry>();

    const buildSeat = (seat: DiningSeat) => {
      const [x, z] = slotPosition(seat, live.current.seats);
      const g = new THREE.Group();
      g.position.set(x, 0, z);
      const isBar = seat.zone === "Терезе & микротолқын";
      const isSofa = seat.zone === "URBO диван аймағы";
      // per-seat materials so that dimming one table never affects the others
      const legMat = track(legMatBase.clone());
      const chairMat = track((isSofa ? chairSofaBase : chairWoodBase).clone());
      const radius = seat.capacity >= 4 ? 0.8 : 0.58;
      const height = isBar ? 1.15 : 0.78;

      const key = `${radius}`;
      let topGeo = tableTopGeoCache.get(key) as THREE.CylinderGeometry | undefined;
      if (!topGeo) {
        topGeo = track(new THREE.CylinderGeometry(radius, radius, 0.08, 40));
        tableTopGeoCache.set(key, topGeo);
      }
      const topMat = track(
        new THREE.MeshStandardMaterial({ color: STATUS_COLOR.free, roughness: 0.5 })
      );
      const top = new THREE.Mesh(topGeo, topMat);
      top.position.y = height;
      top.castShadow = true;
      top.receiveShadow = true;
      g.add(top);

      const leg = new THREE.Mesh(
        track(new THREE.CylinderGeometry(0.08, 0.12, height, 12)),
        legMat
      );
      leg.position.y = height / 2;
      leg.castShadow = true;
      g.add(leg);
      const base = new THREE.Mesh(
        track(new THREE.CylinderGeometry(0.35, 0.4, 0.05, 20)),
        legMat
      );
      base.position.y = 0.03;
      g.add(base);

      // chairs around the table
      const chairR = radius + 0.42;
      const baseAngle = isBar ? Math.PI : Math.PI / 2; // face wall / balustrade
      for (let i = 0; i < seat.capacity; i++) {
        const spread = seat.capacity === 1 ? 0 : Math.PI * 1.1;
        const a =
          seat.capacity <= 2
            ? baseAngle + (i - (seat.capacity - 1) / 2) * Math.PI * 0.9
            : baseAngle + (i / seat.capacity) * Math.PI * 2 + spread * 0;
        const cx = Math.cos(a) * chairR;
        const cz = Math.sin(a) * chairR;
        const chair = new THREE.Group();
        chair.position.set(cx, 0, cz);
        chair.rotation.y = -a + Math.PI / 2;
        if (isBar) {
          const stool = new THREE.Mesh(
            track(new THREE.CylinderGeometry(0.22, 0.22, 0.06, 18)),
            chairMat
          );
          stool.position.y = 0.8;
          stool.castShadow = true;
          chair.add(stool);
          const sl = new THREE.Mesh(
            track(new THREE.CylinderGeometry(0.04, 0.05, 0.8, 8)),
            legMat
          );
          sl.position.y = 0.4;
          chair.add(sl);
        } else {
          const seatBox = new THREE.Mesh(
            track(new THREE.BoxGeometry(isSofa ? 0.8 : 0.5, isSofa ? 0.45 : 0.1, isSofa ? 0.7 : 0.5)),
            chairMat
          );
          seatBox.position.y = isSofa ? 0.25 : 0.45;
          seatBox.castShadow = true;
          chair.add(seatBox);
          const back = new THREE.Mesh(
            track(new THREE.BoxGeometry(isSofa ? 0.8 : 0.5, isSofa ? 0.6 : 0.5, 0.08)),
            chairMat
          );
          back.position.set(0, isSofa ? 0.62 : 0.72, isSofa ? -0.33 : -0.23);
          back.castShadow = true;
          chair.add(back);
          if (!isSofa) {
            const legOffsets: ReadonlyArray<readonly [number, number]> = [
              [-0.2, -0.2],
              [0.2, -0.2],
              [-0.2, 0.2],
              [0.2, 0.2],
            ];
            for (const [lx, lz] of legOffsets) {
              const l = new THREE.Mesh(
                track(new THREE.BoxGeometry(0.05, 0.42, 0.05)),
                legMat
              );
              l.position.set(lx, 0.21, lz);
              chair.add(l);
            }
          }
        }
        g.add(chair);
      }

      // status beacon above the table
      const beaconMat = track(
        new THREE.MeshStandardMaterial({
          color: STATUS_COLOR.free,
          emissive: STATUS_COLOR.free,
          emissiveIntensity: 0.45,
          roughness: 0.4,
        })
      );
      const beacon = new THREE.Mesh(
        track(new THREE.ConeGeometry(0.2, 0.42, 4)),
        beaconMat
      );
      beacon.rotation.x = Math.PI; // point down
      beacon.position.y = height + 0.95;
      beacon.castShadow = false;
      g.add(beacon);

      // selection ring
      const ringMat = track(
        new THREE.MeshBasicMaterial({
          color: 0xf05a28,
          transparent: true,
          opacity: 0,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      const ring = new THREE.Mesh(
        track(new THREE.RingGeometry(radius + 0.95, radius + 1.2, 48)),
        ringMat
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.03;
      g.add(ring);

      // number label
      const num = seat.label.replace(/\D+/g, "").replace(/^0+/, "") || seat.id;
      const labelTex = makeTextTexture(`№${num.padStart(2, "0")}`, {
        w: 120,
        h: 48,
        font: '700 26px "Nunito", "Manrope", system-ui, sans-serif',
        color: "#231815",
        bg: "rgba(255,251,245,0.95)",
        radius: 12,
      });
      const labelMat = new THREE.SpriteMaterial({
        map: labelTex,
        transparent: true,
        depthTest: false,
      });
      const labelSprite = new THREE.Sprite(labelMat);
      labelSprite.scale.set(1.05, 0.42, 1);
      labelSprite.position.y = height + 1.75;
      labelSprite.renderOrder = 10;
      g.add(labelSprite);
      track(labelTex);
      track(labelMat);

      // generous invisible hit target
      const hit = new THREE.Mesh(
        track(new THREE.CylinderGeometry(radius + 0.9, radius + 0.9, 2.6, 16)),
        track(new THREE.MeshBasicMaterial({ visible: false }))
      );
      hit.position.y = 1.2;
      hit.userData.seatId = seat.id;
      g.add(hit);
      hitMeshes.push(hit);

      scene.add(g);
      const node: SeatNode = {
        id: seat.id,
        group: g,
        top,
        topMat,
        beacon,
        beaconMat,
        ring,
        ringMat,
        labelSprite,
        labelKey: "",
        baseY: beacon.position.y,
        position: new THREE.Vector3(x, 0, z),
        hit,
      };
      seatNodes.set(seat.id, node);
      return node;
    };

    for (const seat of live.current.seats) buildSeat(seat);

    // ---- sync data -> visuals ----
    let targetFocus = new THREE.Vector3(0, 0, 0);
    let cameraGoalPos: THREE.Vector3 | null = null;
    const onControlStart = () => {
      cameraGoalPos = null;
    };
    controls.addEventListener("start", onControlStart);

    const applyLightPreset = (preset: HallLightPreset) => {
      if (preset === "morning") {
        renderer.setClearColor(0xfff6ec);
        scene.fog = new THREE.Fog(0xfff6ec, 40, 70);
        hemi.color.setHex(0xffffff);
        hemi.groundColor.setHex(0xcfc6c0);
        hemi.intensity = 0.85;
        sun.color.setHex(0xffffff);
        sun.intensity = 1.05;
        sun.position.set(-8, 18, 10);
        cozyLights.forEach((pt) => (pt.intensity = 0));
        lampBulbMats.forEach((m) => (m.opacity = 0.22));
      } else if (preset === "sunset") {
        renderer.setClearColor(0xfde6d2);
        scene.fog = new THREE.Fog(0xfde6d2, 36, 68);
        hemi.color.setHex(0xffd4ad);
        hemi.groundColor.setHex(0x9e6a52);
        hemi.intensity = 0.78;
        sun.color.setHex(0xff8a3d);
        sun.intensity = 1.15;
        sun.position.set(-16, 7, 12);
        cozyLights.forEach((pt) => (pt.intensity = 0.75));
        lampBulbMats.forEach((m) => (m.opacity = 0.72));
      } else {
        renderer.setClearColor(0x1c141a);
        scene.fog = new THREE.Fog(0x1c141a, 34, 65);
        hemi.color.setHex(0x7c6fa0);
        hemi.groundColor.setHex(0x2a1c17);
        hemi.intensity = 0.55;
        sun.color.setHex(0x8ca6db);
        sun.intensity = 0.42;
        sun.position.set(10, 16, -8);
        cozyLights.forEach((pt) => (pt.intensity = 2.4));
        lampBulbMats.forEach((m) => (m.opacity = 0.98));
      }
    };

    const applyCameraMode = (mode: CameraViewMode) => {
      const selNode = seatNodes.get(live.current.selectedSeatId);
      if (mode === "pov" && selNode) {
        const outDir = new THREE.Vector3(
          selNode.position.x,
          0,
          selNode.position.z
        );
        if (outDir.lengthSq() < 0.01) outDir.set(0, 0, 1);
        outDir.normalize();
        cameraGoalPos = new THREE.Vector3(
          selNode.position.x + outDir.x * 2.1,
          1.85,
          selNode.position.z + outDir.z * 2.1
        );
        targetFocus = new THREE.Vector3(
          selNode.position.x * 0.15,
          1.2,
          selNode.position.z * 0.15
        );
        controls.minDistance = 1.2;
        controls.maxPolarAngle = Math.PI * 0.56;
      } else {
        cameraGoalPos = homePos();
        targetFocus = selNode
          ? new THREE.Vector3(selNode.position.x * 0.45, 0, selNode.position.z * 0.45)
          : new THREE.Vector3(0, 0, 0);
        controls.minDistance = 9;
        controls.maxPolarAngle = Math.PI * 0.44;
      }
    };

    const sync = () => {
      const { seats: list, selectedSeatId: sel, visibleSeatIds: vis, cameraMode: mode } =
        live.current;
      for (const seat of list) {
        let node = seatNodes.get(seat.id);
        if (!node) node = buildSeat(seat);
        const color = STATUS_COLOR[seat.status];
        node.topMat.color.setHex(color);
        node.beaconMat.color.setHex(color);
        node.beaconMat.emissive.setHex(color);
        const visible = vis.has(seat.id);
        const opacity = visible ? 1 : 0.28;
        node.group.traverse((o) => {
          const mesh = o as THREE.Mesh;
          if (!mesh.isMesh && !(o as THREE.Sprite).isSprite) return;
          if (mesh === node!.hit || mesh === node!.ring) return;
          const m = (mesh.material as THREE.Material) ?? null;
          if (!m) return;
          m.transparent = !visible || (m as THREE.SpriteMaterial).isSpriteMaterial;
          m.opacity = opacity;
        });
        node.ringMat.opacity = seat.id === sel ? 0.95 : 0;
        node.group.userData.visible = visible;
      }
      if (mode === "pov") {
        applyCameraMode("pov");
      } else {
        const selNode = seatNodes.get(sel);
        targetFocus = selNode
          ? new THREE.Vector3(selNode.position.x * 0.45, 0, selNode.position.z * 0.45)
          : new THREE.Vector3(0, 0, 0);
      }
    };
    sync();

    // ---- interaction ----
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const pick = (clientX: number, clientY: number): string | null => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(hitMeshes, false);
      const firstHit = hits[0];
      return firstHit ? (firstHit.object.userData.seatId as string) : null;
    };

    let downX = 0;
    let downY = 0;
    let moved = false;
    let hoverId: string | null = null;
    const onDown = (e: PointerEvent) => {
      downX = e.clientX;
      downY = e.clientY;
      moved = false;
    };
    const onMove = (e: PointerEvent) => {
      if (Math.hypot(e.clientX - downX, e.clientY - downY) > 5 && e.buttons) moved = true;
      if (e.buttons) {
        if (hoverId) {
          hoverId = null;
          setHover(null);
        }
        return;
      }
      const id = pick(e.clientX, e.clientY);
      renderer.domElement.style.cursor = id ? "pointer" : "grab";
      if (id !== hoverId || id) {
        hoverId = id;
        const rect = mount.getBoundingClientRect();
        setHover(id ? { id, x: e.clientX - rect.left, y: e.clientY - rect.top } : null);
      }
    };
    const onUp = (e: PointerEvent) => {
      if (moved) return;
      const id = pick(e.clientX, e.clientY);
      if (id) live.current.onSelectSeat(id);
    };
    const onLeave = () => {
      hoverId = null;
      setHover(null);
    };
    const el = renderer.domElement;
    el.style.cursor = "grab";
    el.addEventListener("pointerdown", onDown);
    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerup", onUp);
    el.addEventListener("pointerleave", onLeave);

    // ---- sizing ----
    const resize = () => {
      const w = mount.clientWidth;
      const h = mount.clientHeight;
      if (!w || !h) return;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      // keep the whole hall in view on narrow screens
      camera.fov = w / h < 1.1 ? 58 : 42;
      camera.updateProjectionMatrix();
      // fit the whole hall: pull the camera back on narrow containers
      homeScale = Math.min(1.9, Math.max(1, 1.9 / (w / h)));
      if (!placed) {
        placed = true;
        camera.position.copy(homePos());
      }
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(mount);

    // ---- loop (paused when off-screen) ----
    let raf = 0;
    let running = true;
    let onScreen = true;
    const clock = new THREE.Clock();
    const reduceMotion =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const frame = () => {
      raf = 0;
      if (!running || !onScreen) return;
      const time = clock.getElapsedTime();
      if (cameraGoalPos) {
        camera.position.lerp(cameraGoalPos, reduceMotion ? 1 : 0.08);
        if (camera.position.distanceTo(cameraGoalPos) < 0.08) {
          cameraGoalPos = null;
        }
      }
      controls.target.lerp(targetFocus, reduceMotion ? 1 : 0.06);
      controls.update();
      for (const node of seatNodes.values()) {
        const selected = node.id === live.current.selectedSeatId;
        const bob = reduceMotion ? 0 : Math.sin(time * 2.2 + node.position.x) * 0.06;
        node.beacon.position.y = node.baseY + bob + (selected ? 0.18 : 0);
        node.beacon.rotation.y = reduceMotion ? 0 : time * 0.9;
        if (selected && !reduceMotion) {
          node.ring.scale.setScalar(1 + Math.sin(time * 3) * 0.04);
        } else {
          node.ring.scale.setScalar(1);
        }
      }
      renderer.render(scene, camera);
      raf = requestAnimationFrame(frame);
    };
    const kick = () => {
      if (!raf && running && onScreen) raf = requestAnimationFrame(frame);
    };
    const io = new IntersectionObserver(
      (entries) => {
        onScreen = entries.some((en) => en.isIntersecting);
        kick();
      },
      { threshold: 0.01 }
    );
    io.observe(mount);
    const onVisibility = () => {
      running = !document.hidden;
      kick();
    };
    document.addEventListener("visibilitychange", onVisibility);
    kick();

    apiRef.current = {
      sync: () => {
        sync();
        kick();
      },
      rebuildLabels: () => {
        buildStaticLabels();
        el.setAttribute(
          "aria-label",
          t("2-қабат залының 3D сұлбасы: айналдыру және үстелді таңдау")
        );
        kick();
      },
      resetView: () => {
        controls.minDistance = 9;
        controls.maxPolarAngle = Math.PI * 0.44;
        cameraGoalPos = homePos();
        targetFocus = new THREE.Vector3(0, 0, 0);
        setCameraMode("overview");
        kick();
      },
      setLightPreset: (preset: HallLightPreset) => {
        applyLightPreset(preset);
        kick();
      },
      setCameraMode: (mode: CameraViewMode) => {
        applyCameraMode(mode);
        kick();
      },
    };

    return () => {
      apiRef.current = null;
      running = false;
      if (raf) cancelAnimationFrame(raf);
      document.removeEventListener("visibilitychange", onVisibility);
      controls.removeEventListener("start", onControlStart);
      io.disconnect();
      ro.disconnect();
      el.removeEventListener("pointerdown", onDown);
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerup", onUp);
      el.removeEventListener("pointerleave", onLeave);
      controls.dispose();
      labelTextures.forEach((tx) => tx.dispose());
      disposables.forEach((d) => d.dispose());
      renderer.dispose();
      if (el.parentElement === mount) mount.removeChild(el);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // push seat/selection/filter changes into the scene
  const visibleKey = Array.from(visibleSeatIds).sort().join("|");
  const seatsKey = seats
    .map((s) => `${s.id}:${s.status}`)
    .join("|");
  useEffect(() => {
    apiRef.current?.sync();
  }, [seatsKey, selectedSeatId, visibleKey]);

  useEffect(() => {
    apiRef.current?.rebuildLabels();
  }, [lang]);

  useEffect(() => {
    apiRef.current?.setLightPreset(lightPreset);
  }, [lightPreset]);

  const handleTogglePov = () => {
    const next: CameraViewMode = cameraMode === "pov" ? "overview" : "pov";
    setCameraMode(next);
    apiRef.current?.setCameraMode(next);
  };

  const hoverSeat = hover ? seats.find((s) => s.id === hover.id) : null;

  return (
    <div
      className={`relative rounded-2xl overflow-hidden border border-orange-200/80 ${
        lightPreset === "evening"
          ? "bg-[#1C141A]"
          : lightPreset === "sunset"
            ? "bg-[#FDE6D2]"
            : "bg-[#FFF6EC]"
      }`}
    >
      <div
        ref={mountRef}
        className="w-full h-[360px] sm:h-[460px] lg:h-[520px]"
        data-lang={getLang()}
      />

      {/* Lighting presets + POV + Reset controls */}
      <div className="absolute top-3 right-3 flex flex-wrap items-center justify-end gap-1.5 max-w-[92%] sm:max-w-[68%]">
        <div
          role="group"
          aria-label={t("Зал жарығы")}
          className="inline-flex items-center gap-0.5 p-0.5 bg-white/95 border border-orange-200/80 rounded-full shadow-xs"
        >
          {(
            [
              { id: "morning", label: t("Таң"), icon: Sun },
              { id: "sunset", label: t("Кешкі арай"), icon: Sunrise },
              { id: "evening", label: t("Түнгі уют"), icon: Moon },
            ] as const
          ).map((preset) => {
            const Icon = preset.icon;
            const active = lightPreset === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                aria-pressed={active}
                onClick={() => setLightPreset(preset.id)}
                className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold rounded-full transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? "bg-[#F05A28] text-white"
                    : "text-[#231815] hover:bg-orange-50"
                }`}
              >
                <Icon className="w-3 h-3" />
                <span className="hidden sm:inline">{preset.label}</span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={handleTogglePov}
          aria-pressed={cameraMode === "pov"}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-bold border rounded-full shadow-xs cursor-pointer whitespace-nowrap ${
            cameraMode === "pov"
              ? "bg-[#231815] text-amber-200 border-[#231815]"
              : "bg-white/95 hover:bg-white text-[#231815] border-orange-200/80"
          }`}
        >
          <Eye className="w-3.5 h-3.5 text-[#F05A28]" />
          <span>
            {cameraMode === "pov"
              ? t("Жалпы көрініс")
              : t("Үстелден көрініс")}
          </span>
        </button>

        <button
          type="button"
          onClick={() => apiRef.current?.resetView()}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-bold text-[#231815] bg-white/95 hover:bg-white border border-orange-200/80 rounded-full shadow-xs cursor-pointer whitespace-nowrap"
        >
          <RotateCcw className="w-3.5 h-3.5 text-[#F05A28]" />
          <span className="hidden sm:inline">{t("Көрініс қалпына")}</span>
        </button>
      </div>

      <div className="absolute left-3 bottom-3 flex flex-wrap items-center gap-x-3 gap-y-1 px-3.5 py-1.5 text-[11px] font-semibold text-[#231815] bg-white/95 border border-orange-200/80 rounded-full">
        {(["free", "occupied", "leaving"] as SeatStatus[]).map((st) => (
          <span key={st} className="inline-flex items-center gap-1.5">
            <span
              className="w-2.5 h-2.5 rounded-full"
              style={{ background: `#${STATUS_COLOR[st].toString(16).padStart(6, "0")}` }}
            />
            {t(STATUS_LABEL[st])}
          </span>
        ))}
      </div>

      <p className="pointer-events-none absolute right-3 bottom-3 hidden lg:block max-w-[52%] text-[11px] font-medium text-[#231815]/80 bg-white/90 border border-orange-200/60 rounded-full px-3 py-1 truncate">
        {t("Айналдыру — тінтуірді басып сүйреңіз · Жақындату — дөңгелек · Үстелді басыңыз")}
      </p>

      {hover && hoverSeat && (
        <div
          className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full px-3.5 py-2 text-xs bg-[#231815] text-white rounded-xl shadow-lg whitespace-nowrap"
          style={{ left: hover.x, top: hover.y - 14 }}
        >
          <p className="font-bold">{t(hoverSeat.label)}</p>
          <p className="text-orange-200/85 mt-0.5">
            {t(STATUS_LABEL[hoverSeat.status])} · {hoverSeat.capacity} {t("орын")}
          </p>
        </div>
      )}
    </div>
  );
}
