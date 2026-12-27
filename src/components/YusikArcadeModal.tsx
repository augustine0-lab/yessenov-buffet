import { useEffect, useRef, useState } from "react";
import { Gamepad2, Heart, Play, RotateCcw, Sparkles, Trophy, X } from "lucide-react";
import { t } from "../i18n";
import type { SoundFxName } from "../lib/soundFx";
import {
  ARCADE_DURATION_SEC,
  ARCADE_MAX_LIVES,
  ARCADE_PROMO_CODE,
  ARCADE_WIN_SCORE,
  applyCatchOutcome,
  loadArcadeStats,
  pickRandomArcadeItem,
  recordArcadeGameResult,
  saveArcadeStats,
} from "../lib/yusikArcade";
import type { ArcadeItemDef, ArcadeStats } from "../lib/yusikArcade";

interface YusikArcadeModalProps {
  isOpen: boolean;
  onClose: () => void;
  onWinPromo: (code: string, score: number) => void;
  onPlaySound?: (name: SoundFxName) => void;
}

interface FallingEntity {
  id: number;
  x: number;
  y: number;
  vy: number;
  swayPhase: number;
  item: ArcadeItemDef;
}

interface FloatingText {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

const LOGICAL_W = 520;
const LOGICAL_H = 400;
const PLAYER_Y = LOGICAL_H - 54;
const PLAYER_HALF_W = 46;

type Phase = "ready" | "playing" | "finished";

export function YusikArcadeModal({
  isOpen,
  onClose,
  onWinPromo,
  onPlaySound,
}: YusikArcadeModalProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [phase, setPhase] = useState<Phase>("ready");
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(0);
  const [lives, setLives] = useState(ARCADE_MAX_LIVES);
  const [timeLeft, setTimeLeft] = useState(ARCADE_DURATION_SEC);
  const [caughtCount, setCaughtCount] = useState(0);
  const [stats, setStats] = useState<ArcadeStats>(() => loadArcadeStats());

  const engineRef = useRef({
    running: false,
    playerX: LOGICAL_W / 2,
    score: 0,
    combo: 0,
    lives: ARCADE_MAX_LIVES,
    caught: 0,
    elapsed: 0,
    spawnTimer: 0.35,
    nextEntityId: 1,
    entities: [] as FallingEntity[],
    floats: [] as FloatingText[],
    keys: { left: false, right: false },
    hurtFlash: 0,
  });

  useEffect(() => {
    if (!isOpen) return;
    setStats(loadArcadeStats());
    setPhase("ready");
    engineRef.current.running = false;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A" || e.key === "ф" || e.key === "Ф") {
        engineRef.current.keys.left = true;
      }
      if (e.key === "ArrowRight" || e.key === "d" || e.key === "D" || e.key === "в" || e.key === "В") {
        engineRef.current.keys.right = true;
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A" || e.key === "ф" || e.key === "Ф") {
        engineRef.current.keys.left = false;
      }
      if (e.key === "ArrowRight" || e.key === "d" || e.key === "D" || e.key === "в" || e.key === "В") {
        engineRef.current.keys.right = false;
      }
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      engineRef.current.running = false;
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, [isOpen, onClose]);

  const startGame = () => {
    const e = engineRef.current;
    e.running = true;
    e.playerX = LOGICAL_W / 2;
    e.score = 0;
    e.combo = 0;
    e.lives = ARCADE_MAX_LIVES;
    e.caught = 0;
    e.elapsed = 0;
    e.spawnTimer = 0.2;
    e.entities = [];
    e.floats = [];
    e.hurtFlash = 0;
    setScore(0);
    setCombo(0);
    setLives(ARCADE_MAX_LIVES);
    setCaughtCount(0);
    setTimeLeft(ARCADE_DURATION_SEC);
    setPhase("playing");
    onPlaySound?.("whoosh");
  };

  useEffect(() => {
    if (!isOpen) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = LOGICAL_W * dpr;
    canvas.height = LOGICAL_H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    let rafId = 0;
    let lastMs = performance.now();
    let hudSyncTimer = 0;

    const drawYusik = (x: number, y: number, hurt: number) => {
      ctx.save();
      ctx.translate(x, y);

      // Floor shadow
      ctx.fillStyle = "rgba(35, 24, 21, 0.14)";
      ctx.beginPath();
      ctx.ellipse(0, 38, 44, 9, 0, 0, Math.PI * 2);
      ctx.fill();

      // Seal body
      ctx.fillStyle = hurt > 0 ? "#FCA5A5" : "#E5E7EB";
      ctx.strokeStyle = "#374151";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.ellipse(0, 14, 34, 24, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Warm Yessenov scarf
      ctx.fillStyle = "#F05A28";
      ctx.beginPath();
      ctx.roundRect(-24, 1, 48, 10, 5);
      ctx.fill();
      ctx.fillStyle = "#F59E0B";
      ctx.fillRect(10, 9, 9, 13);

      // Cute head
      ctx.fillStyle = hurt > 0 ? "#FECACA" : "#F3F4F6";
      ctx.beginPath();
      ctx.arc(0, -10, 21, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Eyes
      ctx.fillStyle = "#1F2937";
      ctx.beginPath();
      ctx.arc(-8, -13, 3.2, 0, Math.PI * 2);
      ctx.arc(8, -13, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#FFFFFF";
      ctx.beginPath();
      ctx.arc(-7, -14, 1.1, 0, Math.PI * 2);
      ctx.arc(9, -14, 1.1, 0, Math.PI * 2);
      ctx.fill();

      // Cheeks
      ctx.fillStyle = "rgba(244, 114, 182, 0.45)";
      ctx.beginPath();
      ctx.ellipse(-13, -7, 4.5, 2.8, 0, 0, Math.PI * 2);
      ctx.ellipse(13, -7, 4.5, 2.8, 0, 0, Math.PI * 2);
      ctx.fill();

      // Nose & smile
      ctx.fillStyle = "#111827";
      ctx.beginPath();
      ctx.ellipse(0, -8, 3.5, 2.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#374151";
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(-3, -5, 3, 0, Math.PI);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(3, -5, 3, 0, Math.PI);
      ctx.stroke();

      // Cafeteria tray held high
      ctx.fillStyle = "#F05A28";
      ctx.strokeStyle = "#9A3412";
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.roundRect(-PLAYER_HALF_W, -4, PLAYER_HALF_W * 2, 11, 6);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "rgba(255,255,255,0.45)";
      ctx.fillRect(-PLAYER_HALF_W + 8, -2, PLAYER_HALF_W * 2 - 16, 3);

      ctx.restore();
    };

    const drawBackground = (timeSec: number) => {
      const grad = ctx.createLinearGradient(0, 0, 0, LOGICAL_H);
      grad.addColorStop(0, "#FFF7ED");
      grad.addColorStop(0.65, "#FFEDD5");
      grad.addColorStop(1, "#FED7AA");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);

      // Soft decorative café awnings/arches
      ctx.fillStyle = "rgba(240, 90, 40, 0.08)";
      for (let i = 0; i < 6; i++) {
        ctx.beginPath();
        ctx.arc(i * 104 + 26, 26, 48, 0, Math.PI);
        ctx.fill();
      }
      // Subtle floating crumbs
      ctx.fillStyle = "rgba(245, 158, 11, 0.22)";
      for (let i = 0; i < 10; i++) {
        const px = ((i * 63 + timeSec * 12) % (LOGICAL_W + 20)) - 10;
        const py = 55 + ((i * 47) % 240);
        ctx.beginPath();
        ctx.arc(px, py, (i % 3) + 2, 0, Math.PI * 2);
        ctx.fill();
      }

      // Floor strip
      ctx.fillStyle = "#FDBA74";
      ctx.fillRect(0, LOGICAL_H - 18, LOGICAL_W, 18);
      ctx.fillStyle = "rgba(255,255,255,0.35)";
      ctx.fillRect(0, LOGICAL_H - 18, LOGICAL_W, 3);
    };

    const finishGame = () => {
      const e = engineRef.current;
      e.running = false;
      const updated = recordArcadeGameResult(loadArcadeStats(), e.score, e.caught);
      saveArcadeStats(updated);
      setStats(updated);
      setScore(e.score);
      setCombo(e.combo);
      setLives(e.lives);
      setCaughtCount(e.caught);
      setPhase("finished");
      if (e.score >= ARCADE_WIN_SCORE) {
        onPlaySound?.("fanfare");
      }
    };

    const step = (nowMs: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (nowMs - lastMs) / 1000));
      lastMs = nowMs;
      const e = engineRef.current;

      drawBackground(nowMs / 1000);

      if (e.running) {
        e.elapsed += dt;
        e.hurtFlash = Math.max(0, e.hurtFlash - dt);

        // Keyboard movement
        const speed = 380;
        if (e.keys.left) e.playerX -= speed * dt;
        if (e.keys.right) e.playerX += speed * dt;
        e.playerX = Math.max(PLAYER_HALF_W + 8, Math.min(LOGICAL_W - PLAYER_HALF_W - 8, e.playerX));

        // Spawn logic (ramps slightly over time)
        e.spawnTimer -= dt;
        if (e.spawnTimer <= 0) {
          const item = pickRandomArcadeItem();
          const difficulty = 1 + (e.elapsed / ARCADE_DURATION_SEC) * 0.65;
          e.entities.push({
            id: e.nextEntityId++,
            x: 34 + Math.random() * (LOGICAL_W - 68),
            y: -26,
            vy: (132 + Math.random() * 55) * item.speedScale * difficulty,
            swayPhase: Math.random() * Math.PI * 2,
            item,
          });
          e.spawnTimer = Math.max(0.32, 0.72 - (e.elapsed / ARCADE_DURATION_SEC) * 0.28);
        }

        // Update entities & collision
        const nextEntities: FallingEntity[] = [];
        for (const ent of e.entities) {
          ent.y += ent.vy * dt;
          ent.x += Math.sin(e.elapsed * 2.4 + ent.swayPhase) * 18 * dt;

          const hitY = ent.y + ent.item.radius >= PLAYER_Y - 10 && ent.y - ent.item.radius <= PLAYER_Y + 18;
          const hitX = Math.abs(ent.x - e.playerX) <= PLAYER_HALF_W + ent.item.radius * 0.65;

          if (hitX && hitY) {
            const out = applyCatchOutcome(
              { score: e.score, combo: e.combo, lives: e.lives },
              ent.item
            );
            e.score = out.score;
            e.combo = out.combo;
            e.lives = out.lives;
            if (out.lostLife) {
              e.hurtFlash = 0.28;
              onPlaySound?.("hit");
              e.floats.push({
                x: ent.x,
                y: ent.y - 10,
                vy: -48,
                text: "-1 ❤️",
                color: "#DC2626",
                life: 0,
                maxLife: 0.85,
              });
            } else {
              e.caught += 1;
              onPlaySound?.(ent.item.kind === "golden_samsa" ? "fanfare" : "coin");
              e.floats.push({
                x: ent.x,
                y: ent.y - 12,
                vy: -56,
                text: out.comboBoosted ? `+${out.deltaPoints} x2!` : `+${out.deltaPoints}`,
                color: ent.item.kind === "golden_samsa" ? "#B45309" : "#15803D",
                life: 0,
                maxLife: 0.9,
              });
            }
            setScore(e.score);
            setCombo(e.combo);
            setLives(e.lives);
            setCaughtCount(e.caught);
            if (e.lives <= 0) {
              finishGame();
              break;
            }
            continue;
          }

          if (ent.y < LOGICAL_H + 40) {
            nextEntities.push(ent);
          }
        }
        e.entities = nextEntities;

        hudSyncTimer += dt;
        if (hudSyncTimer >= 0.12) {
          hudSyncTimer = 0;
          setTimeLeft(Math.max(0, Math.ceil(ARCADE_DURATION_SEC - e.elapsed)));
        }

        if (e.running && e.elapsed >= ARCADE_DURATION_SEC) {
          setTimeLeft(0);
          finishGame();
        }
      }

      // Draw falling items
      for (const ent of e.entities) {
        ctx.save();
        ctx.translate(ent.x, ent.y);
        ctx.fillStyle = ent.item.color;
        ctx.strokeStyle = ent.item.ringColor;
        ctx.lineWidth = ent.item.kind === "golden_samsa" ? 3.5 : 2.5;
        ctx.beginPath();
        ctx.arc(0, 0, ent.item.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.font = ent.item.isHazard ? "800 18px system-ui, sans-serif" : "22px system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        if (ent.item.kind === "exam_f") {
          ctx.fillStyle = "#B91C1C";
          ctx.fillText("F", 0, 1);
        } else {
          ctx.fillText(ent.item.emoji, 0, 1);
        }
        ctx.restore();
      }

      // Draw Yusik
      drawYusik(e.playerX, PLAYER_Y, e.hurtFlash);

      // Draw floating score popups
      const nextFloats: FloatingText[] = [];
      for (const fl of e.floats) {
        fl.life += dt;
        if (fl.life >= fl.maxLife) continue;
        fl.y += fl.vy * dt;
        const alpha = 1 - fl.life / fl.maxLife;
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.font = "900 16px system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.fillStyle = fl.color;
        ctx.fillText(fl.text, fl.x, fl.y);
        ctx.restore();
        nextFloats.push(fl);
      }
      e.floats = nextFloats;

      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [isOpen, onPlaySound]);

  if (!isOpen) return null;

  const movePlayerToClientX = (clientX: number) => {
    const canvas = canvasRef.current;
    if (!canvas || !engineRef.current.running) return;
    const rect = canvas.getBoundingClientRect();
    const scaleX = LOGICAL_W / Math.max(1, rect.width);
    const localX = (clientX - rect.left) * scaleX;
    engineRef.current.playerX = Math.max(
      PLAYER_HALF_W + 8,
      Math.min(LOGICAL_W - PLAYER_HALF_W - 8, localX)
    );
  };

  const wonPromo = score >= ARCADE_WIN_SCORE;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t("Юсик самса аулайды!")}
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-[#231815]/60 backdrop-blur-sm animate-fade-in"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative w-full max-w-xl bg-[#FFFBF5] rounded-3xl border border-orange-200 shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-5 py-4 bg-gradient-to-r from-[#4F46E5] via-[#7C3AED] to-[#E11D74] text-white">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-white/20 flex items-center justify-center shrink-0">
              <Gamepad2 className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-base sm:text-lg font-extrabold truncate">
                {t("Юсик самса аулайды!")}
              </h2>
              <p className="text-[11px] text-white/85 truncate">
                {t("120+ ұпай жинап, {code} (−7%) промокодын алыңыз", {
                  code: ARCADE_PROMO_CODE,
                })}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("Жабу")}
            className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 sm:p-5 overflow-y-auto space-y-3">
          {/* HUD Bar */}
          <div className="grid grid-cols-4 gap-2 text-center">
            <div className="rounded-2xl bg-white border border-orange-200/80 py-2 px-1">
              <p className="text-[10px] font-bold text-stone-500">{t("Ұпай")}</p>
              <p className="font-mono tabular-nums text-base sm:text-lg font-extrabold text-[#F05A28]">
                {score}
              </p>
            </div>
            <div className="rounded-2xl bg-white border border-orange-200/80 py-2 px-1">
              <p className="text-[10px] font-bold text-stone-500">{t("Уақыт")}</p>
              <p className="font-mono tabular-nums text-base sm:text-lg font-extrabold text-[#231815]">
                {timeLeft}s
              </p>
            </div>
            <div className="rounded-2xl bg-white border border-orange-200/80 py-2 px-1">
              <p className="text-[10px] font-bold text-stone-500">{t("Жан")}</p>
              <p className="flex items-center justify-center gap-0.5 mt-0.5 h-6">
                {Array.from({ length: ARCADE_MAX_LIVES }).map((_, idx) => (
                  <Heart
                    key={idx}
                    className={`w-4 h-4 ${
                      idx < lives
                        ? "fill-rose-500 text-rose-500"
                        : "text-stone-300"
                    }`}
                  />
                ))}
              </p>
            </div>
            <div className="rounded-2xl bg-white border border-orange-200/80 py-2 px-1">
              <p className="text-[10px] font-bold text-stone-500">{t("Рекорд")}</p>
              <p className="font-mono tabular-nums text-base sm:text-lg font-extrabold text-[#7C3AED]">
                {stats.highScore}
              </p>
            </div>
          </div>

          {/* Progress toward YUSIK7 */}
          <div className="flex items-center gap-2.5 text-[11px] font-bold text-stone-600">
            <span className="shrink-0">
              {combo >= 3 ? `🔥 x2 ${t("КОМБО")}` : `🎯 ${ARCADE_WIN_SCORE}`}
            </span>
            <div className="flex-1 h-2 rounded-full bg-orange-100 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#4F46E5] via-[#F05A28] to-[#F59E0B] transition-all duration-150"
                style={{ width: `${Math.min(100, Math.round((score / ARCADE_WIN_SCORE) * 100))}%` }}
              />
            </div>
            <span className="font-mono tabular-nums shrink-0 text-[#F05A28]">
              {Math.min(score, ARCADE_WIN_SCORE)}/{ARCADE_WIN_SCORE}
            </span>
          </div>

          {/* Canvas Arena */}
          <div className="relative rounded-2xl overflow-hidden border-2 border-orange-200/90 shadow-inner bg-[#FFF7ED] select-none">
            <canvas
              ref={canvasRef}
              onPointerMove={(e) => movePlayerToClientX(e.clientX)}
              onPointerDown={(e) => movePlayerToClientX(e.clientX)}
              onTouchMove={(e) => {
                if (e.touches[0]) movePlayerToClientX(e.touches[0].clientX);
              }}
              className="w-full h-auto block touch-none cursor-ew-resize"
            />

            {phase === "ready" && (
              <div className="absolute inset-0 flex flex-col items-center justify-center p-5 text-center bg-[#231815]/35 backdrop-blur-[2px]">
                <div className="bg-[#FFFBF5]/95 rounded-3xl px-6 py-5 shadow-xl max-w-sm border border-orange-200">
                  <p className="text-2xl mb-1">🦭 🥟 🧋</p>
                  <h3 className="font-display text-lg font-extrabold text-[#231815]">
                    {t("Самса мен бобаны қағып ал!")}
                  </h3>
                  <p className="text-xs text-stone-600 mt-1.5 leading-relaxed">
                    {t("«F» пересдачасы мен төгілген кофеден қаш. Тінтуірмен, саусақпен немесе ← → пернелерімен басқар.")}
                  </p>
                  <button
                    type="button"
                    onClick={startGame}
                    className="mt-4 inline-flex items-center gap-2 px-6 py-2.5 rounded-full btn-juicy text-white text-sm font-extrabold cursor-pointer"
                  >
                    <Play className="w-4 h-4 fill-white" />
                    <span>{t("Бастау")}</span>
                  </button>
                </div>
              </div>
            )}

            {phase === "finished" && (
              <div className="absolute inset-0 flex flex-col items-center justify-center p-4 text-center bg-[#231815]/45 backdrop-blur-[2px]">
                <div className="bg-[#FFFBF5]/95 rounded-3xl px-6 py-5 shadow-xl max-w-sm border border-orange-200">
                  <div className="w-12 h-12 rounded-2xl mx-auto flex items-center justify-center bg-amber-100 text-amber-600 mb-2">
                    {wonPromo ? (
                      <Trophy className="w-6 h-6" />
                    ) : (
                      <Sparkles className="w-6 h-6" />
                    )}
                  </div>
                  <h3 className="font-display text-lg font-extrabold text-[#231815]">
                    {wonPromo
                      ? t("Жеңіс! {code} ашылды!", { code: ARCADE_PROMO_CODE })
                      : t("Жақсы ойын! Тағы көріңіз")}
                  </h3>
                  <p className="text-xs text-stone-600 mt-1">
                    {t("Ұпай: {score} · Ұсталған өнім: {count}", {
                      score,
                      count: caughtCount,
                    })}
                  </p>
                  <div className="mt-4 flex flex-col gap-2">
                    {wonPromo && (
                      <button
                        type="button"
                        onClick={() => {
                          onWinPromo(ARCADE_PROMO_CODE, score);
                          onClose();
                        }}
                        className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full btn-juicy text-white text-xs sm:text-sm font-extrabold cursor-pointer"
                      >
                        <Trophy className="w-4 h-4" />
                        <span>
                          {t("{code} (−7%) промокодын қолдану", {
                            code: ARCADE_PROMO_CODE,
                          })}
                        </span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={startGame}
                      className="inline-flex items-center justify-center gap-2 px-5 py-2 rounded-full bg-white border border-orange-200 hover:border-[#F05A28] text-[#231815] text-xs font-bold cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>{t("Қайта ойнау")}</span>
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Legend */}
          <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-[11px] text-stone-600">
            <span>🥟 +15</span>
            <span>🧋 +18</span>
            <span>🍦 +20</span>
            <span>🌟 +45</span>
            <span className="text-red-600 font-bold">F / 💦 −1 {t("жан")}</span>
            <span className="text-[#7C3AED] font-bold">3+ {t("қатарынан = x2")}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
