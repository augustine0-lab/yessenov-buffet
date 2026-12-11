import { useEffect, useState } from "react";
import { Navigation, RotateCcw, Sparkles } from "lucide-react";
import { t } from "../i18n";
import type { Order } from "../data/menu";
import { CAMPUS_BUILDINGS, parseAddressToClassroom } from "../data/classrooms";
import type { CampusBuildingId } from "../data/classrooms";

interface CampusDeliveryMapProps {
  order: Order;
  onCheerCourier?: () => void;
}

interface BuildingMapCoord {
  id: CampusBuildingId;
  shortLabel: string;
  x: number;
  y: number;
  w: number;
  h: number;
  doorX: number;
  doorY: number;
  waypoints: Array<[number, number]>;
}

const HUB = { x: 310, y: 236 };

const BUILDING_COORDS: ReadonlyArray<BuildingMapCoord> = [
  {
    id: "main",
    shortLabel: "Бас корпус",
    x: 235,
    y: 118,
    w: 150,
    h: 52,
    doorX: 310,
    doorY: 170,
    waypoints: [
      [310, 224],
      [310, 170],
    ],
  },
  {
    id: "technopark",
    shortLabel: "Технопарк",
    x: 28,
    y: 44,
    w: 150,
    h: 54,
    doorX: 103,
    doorY: 98,
    waypoints: [
      [310, 224],
      [190, 185],
      [103, 98],
    ],
  },
  {
    id: "lab",
    shortLabel: "Зертханалық",
    x: 235,
    y: 22,
    w: 150,
    h: 50,
    doorX: 310,
    doorY: 72,
    waypoints: [
      [310, 224],
      [310, 145],
      [310, 72],
    ],
  },
  {
    id: "maritime",
    shortLabel: "Теңіз акад.",
    x: 454,
    y: 42,
    w: 154,
    h: 54,
    doorX: 531,
    doorY: 96,
    waypoints: [
      [310, 224],
      [430, 175],
      [531, 96],
    ],
  },
  {
    id: "dorm",
    shortLabel: "Студ. үйі",
    x: 454,
    y: 194,
    w: 154,
    h: 54,
    doorX: 454,
    doorY: 221,
    waypoints: [
      [310, 224],
      [405, 224],
      [454, 221],
    ],
  },
];

function interpolatePath(
  points: ReadonlyArray<[number, number]>,
  progress: number
): { x: number; y: number } {
  const first = points[0] ?? [HUB.x, HUB.y];
  if (points.length <= 1 || progress <= 0) {
    return { x: first[0], y: first[1] };
  }
  const last = points[points.length - 1] ?? first;
  if (progress >= 1) {
    return { x: last[0], y: last[1] };
  }

  const segLengths: number[] = [];
  let total = 0;
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i]!;
    const b = points[i + 1]!;
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    segLengths.push(len);
    total += len;
  }
  if (total === 0) return { x: first[0], y: first[1] };

  let target = progress * total;
  for (let i = 0; i < segLengths.length; i++) {
    const segLen = segLengths[i] ?? 0;
    const a = points[i]!;
    const b = points[i + 1]!;
    if (target <= segLen || i === segLengths.length - 1) {
      const tRatio = segLen > 0 ? Math.min(1, Math.max(0, target / segLen)) : 0;
      return {
        x: a[0] + (b[0] - a[0]) * tRatio,
        y: a[1] + (b[1] - a[1]) * tRatio,
      };
    }
    target -= segLen;
  }
  return { x: last[0], y: last[1] };
}

const CONFETTI_PIECES = [
  { tx: "-38px", ty: "-44px", rot: "-140deg", color: "#6B1D2F" },
  { tx: "-18px", ty: "-54px", rot: "120deg", color: "#F59E0B" },
  { tx: "0px", ty: "-58px", rot: "200deg", color: "#10B981" },
  { tx: "22px", ty: "-50px", rot: "-170deg", color: "#EC4899" },
  { tx: "42px", ty: "-38px", rot: "150deg", color: "#3B82F6" },
  { tx: "-28px", ty: "-26px", rot: "90deg", color: "#F97316" },
  { tx: "28px", ty: "-28px", rot: "-95deg", color: "#14B8A6" },
];

export function CampusDeliveryMap({
  order,
  onCheerCourier,
}: CampusDeliveryMapProps) {
  const cd = order.classroomDelivery;
  const fallback = parseAddressToClassroom(order.address);
  const buildingId = cd?.buildingId ?? fallback.buildingId;
  const floor = cd?.floor ?? fallback.floor;
  const room = cd?.room ?? fallback.room;
  const buildingMeta =
    CAMPUS_BUILDINGS.find((b) => b.id === buildingId) ?? CAMPUS_BUILDINGS[0]!;
  const targetCoord =
    BUILDING_COORDS.find((c) => c.id === buildingId) ?? BUILDING_COORDS[0]!;

  const targetProgress =
    order.status === "delivered"
      ? 1
      : order.status === "delivering"
        ? 0.9
        : order.status === "packing"
          ? 0.42
          : order.status === "preparing"
            ? 0.2
            : 0.05;

  const startProgress =
    order.status === "delivering"
      ? 0.38
      : order.status === "delivered"
        ? 0.85
        : targetProgress;

  const [animProgress, setAnimProgress] = useState(targetProgress);
  const [replayNonce, setReplayNonce] = useState(0);
  const [confettiBurstKey, setConfettiBurstKey] = useState(0);
  const [cheeredCount, setCheeredCount] = useState(0);

  useEffect(() => {
    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (prefersReduced || startProgress === targetProgress) {
      setAnimProgress(targetProgress);
      return;
    }

    let rafId = 0;
    const duration = 2000;
    const startTs = performance.now();
    const tick = (now: number) => {
      const elapsed = Math.min(1, (now - startTs) / duration);
      const eased = 1 - Math.pow(1 - elapsed, 3);
      setAnimProgress(
        startProgress + (targetProgress - startProgress) * eased
      );
      if (elapsed < 1) {
        rafId = requestAnimationFrame(tick);
      }
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [order.id, order.status, replayNonce, startProgress, targetProgress]);

  const runnerPos = interpolatePath(targetCoord.waypoints, animProgress);
  const polylinePoints = targetCoord.waypoints
    .map(([px, py]) => `${px},${py}`)
    .join(" ");

  function handleCheer() {
    setConfettiBurstKey((k) => k + 1);
    setCheeredCount((c) => c + 1);
    onCheerCourier?.();
  }

  return (
    <div className="mb-6 bg-white border border-stone-200 rounded-xl p-4 space-y-3 overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Navigation className="w-4 h-4 text-[#6B1D2F] shrink-0" />
          <p className="text-xs sm:text-sm font-bold text-[#181416] truncate">
            {t("Кампус картасы · Тікелей маршрут")}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setReplayNonce((n) => n + 1)}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#F7F5F4] border border-stone-200 hover:border-[#6B1D2F]/40 text-[11px] font-semibold text-stone-700 hover:text-[#6B1D2F] cursor-pointer transition-colors shrink-0"
        >
          <RotateCcw className="w-3 h-3" />
          <span>{t("Қайта ойнату")}</span>
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-stretch">
        {/* Interactive Campus Map SVG */}
        <div className="md:col-span-9 bg-[#F7F5F4] border border-stone-200/80 rounded-xl p-2 flex items-center">
          <svg
            viewBox="0 0 640 278"
            className="w-full h-auto block"
            role="img"
            aria-label={t("Кампус картасы · Тікелей маршрут")}
          >
            {/* Subtle campus pathways grid */}
            <path
              d="M 103 98 L 190 185 L 310 224 L 430 175 L 531 96 M 310 224 L 310 72 M 310 224 L 454 221"
              fill="none"
              stroke="#E7E3DF"
              strokeWidth="12"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M 103 98 L 190 185 L 310 224 L 430 175 L 531 96 M 310 224 L 310 72 M 310 224 L 454 221"
              fill="none"
              stroke="#FFFFFF"
              strokeWidth="6"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeDasharray="6 6"
            />

            {/* Active Target Route Highlight */}
            <polyline
              points={polylinePoints}
              fill="none"
              stroke={order.status === "delivered" ? "#059669" : "#6B1D2F"}
              strokeWidth="5"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeDasharray="7 5"
            />

            {/* Campus Buildings */}
            {BUILDING_COORDS.map((b) => {
              const isTarget = b.id === buildingId;
              return (
                <g key={b.id}>
                  <rect
                    x={b.x}
                    y={b.y}
                    width={b.w}
                    height={b.h}
                    rx="11"
                    fill={
                      isTarget
                        ? order.status === "delivered"
                          ? "#ECFDF5"
                          : "#FDF2F4"
                        : "#FFFFFF"
                    }
                    stroke={
                      isTarget
                        ? order.status === "delivered"
                          ? "#059669"
                          : "#6B1D2F"
                        : "#D6D3D1"
                    }
                    strokeWidth={isTarget ? 2.5 : 1.25}
                  />
                  <text
                    x={b.x + b.w / 2}
                    y={b.y + b.h / 2 - 2}
                    textAnchor="middle"
                    fill={isTarget ? "#181416" : "#57534E"}
                    fontSize="12"
                    fontWeight={isTarget ? "700" : "600"}
                  >
                    {t(b.shortLabel)}
                  </text>
                  {isTarget && (
                    <text
                      x={b.x + b.w / 2}
                      y={b.y + b.h / 2 + 15}
                      textAnchor="middle"
                      fill={order.status === "delivered" ? "#047857" : "#6B1D2F"}
                      fontSize="10"
                      fontWeight="700"
                    >
                      {`${t("{n}-қабат", { n: floor })} · ${room}`.slice(0, 22)}
                    </text>
                  )}
                </g>
              );
            })}

            {/* Buffet Hub Pill at bottom center */}
            <g>
              <rect
                x="230"
                y="214"
                width="160"
                height="44"
                rx="12"
                fill="#181416"
              />
              <text
                x="310"
                y="233"
                textAnchor="middle"
                fill="#FFFFFF"
                fontSize="11.5"
                fontWeight="700"
              >
                {t("2-қабат буфет")}
              </text>
              <text
                x="310"
                y="248"
                textAnchor="middle"
                fill="#E7D1D6"
                fontSize="9.5"
              >
                CANTEEN · URBO · YoGood
              </text>
            </g>

            {/* Target door pulse ring */}
            <circle
              cx={targetCoord.doorX}
              cy={targetCoord.doorY}
              r="7"
              fill={order.status === "delivered" ? "#059669" : "#6B1D2F"}
              fillOpacity="0.22"
            />

            {/* Animated Courier Runner Marker */}
            <g transform={`translate(${runnerPos.x}, ${runnerPos.y})`}>
              <g className="animate-runner-bob">
                <circle
                  r="14"
                  fill={order.status === "delivered" ? "#059669" : "#6B1D2F"}
                  stroke="#FFFFFF"
                  strokeWidth="2.5"
                />
                <text
                  x="0"
                  y="4.5"
                  textAnchor="middle"
                  fill="#FFFFFF"
                  fontSize="12"
                >
                  {order.status === "delivered" ? "✓" : "🏃"}
                </text>
              </g>
            </g>
          </svg>
        </div>

        {/* Elevator Floor Indicator Scale */}
        <div className="md:col-span-3 bg-[#F7F5F4] border border-stone-200/80 rounded-xl p-3 flex flex-col justify-between gap-2">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wide text-stone-500">
              {t("Қабат шкаласы")}
            </p>
            <p className="text-xs font-bold text-[#181416] truncate mt-0.5">
              {t(buildingMeta.shortName)}
            </p>
          </div>
          <div className="grid grid-cols-5 md:flex md:flex-col-reverse gap-1">
            {buildingMeta.floors.map((f) => {
              const active = f === floor;
              return (
                <div
                  key={f}
                  className={`px-1 sm:px-2 py-1 rounded-md text-[10px] sm:text-[11px] font-mono font-semibold flex items-center justify-center md:justify-between border min-w-0 ${
                    active
                      ? order.status === "delivered"
                        ? "bg-emerald-600 text-white border-emerald-600"
                        : "bg-[#6B1D2F] text-white border-[#6B1D2F]"
                      : "bg-white text-stone-500 border-stone-200"
                  }`}
                >
                  <span className="truncate">{t("{n}-қабат", { n: f })}</span>
                  {active && <span className="hidden md:inline shrink-0">●</span>}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Interactive Courier Cheer Bar with Confetti */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <div className="text-xs text-stone-600">
          <span className="font-semibold text-[#181416]">
            {cd?.runnerName || order.courierName}
          </span>
          {" · "}
          <span>
            {order.status === "delivered"
              ? t("Аудиторияға сәтті жеткізілді")
              : order.status === "delivering"
                ? t("Курьер сіздің корпусқа бет алды")
                : t("Тапсырыс жинақталған соң курьер жолға шығады")}
          </span>
        </div>

        <div className="relative">
          {confettiBurstKey > 0 && (
            <div
              key={confettiBurstKey}
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 flex items-center justify-center"
            >
              {CONFETTI_PIECES.map((piece, idx) => (
                <span
                  key={idx}
                  className="absolute w-2 h-2 rounded-xs animate-confetti-burst"
                  style={
                    {
                      backgroundColor: piece.color,
                      "--tx": piece.tx,
                      "--ty": piece.ty,
                      "--rot": piece.rot,
                    } as React.CSSProperties
                  }
                />
              ))}
            </div>
          )}
          <button
            type="button"
            onClick={handleCheer}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#6B1D2F]/10 hover:bg-[#6B1D2F] text-[#6B1D2F] hover:text-white border border-[#6B1D2F]/25 text-xs font-semibold transition-colors cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>
              {t("Курьерге рақмет 🎉")}
              {cheeredCount > 0 ? ` (${cheeredCount})` : ""}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
