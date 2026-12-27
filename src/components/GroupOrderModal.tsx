import { useEffect, useMemo, useState } from "react";
import {
  Check,
  Copy,
  Link2,
  MapPin,
  Plus,
  RefreshCw,
  ShoppingBag,
  Sparkles,
  Trash2,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { t } from "../i18n";
import {
  CAMPUS_BUILDINGS,
  formatClassroomAddress,
  getBuildingById,
} from "../data/classrooms";
import {
  FREE_DELIVERY_THRESHOLD,
  getDefaultMenuOption,
  getEffectiveDishPrice,
} from "../data/menu";
import type { MenuItem, MenuOption } from "../data/menu";
import {
  computeGroupOrderSummary,
  createDemoClassmatePreset,
  createInitialGroupRoom,
  encodeGroupShareParam,
  formatKaspiSplitMessage,
  generateRoomCode,
  loadGroupRoom,
  saveGroupRoom,
} from "../lib/groupOrder";
import type { GroupOrderRoom } from "../lib/groupOrder";
import type { SoundFxName } from "../lib/soundFx";
import type { CheckoutPrefill } from "./CartDrawer";

interface GroupOrderModalProps {
  isOpen: boolean;
  menuItems: MenuItem[];
  studentName: string;
  defaultAddress: string;
  initialRoom?: GroupOrderRoom | null;
  onClose: () => void;
  onCheckoutGroupOrder: (
    items: Array<{ dish: MenuItem; quantity: number; option?: MenuOption }>,
    prefill: CheckoutPrefill
  ) => void;
  onPlaySound?: (name: SoundFxName) => void;
}

export function GroupOrderModal({
  isOpen,
  menuItems,
  studentName,
  defaultAddress,
  initialRoom,
  onClose,
  onCheckoutGroupOrder,
  onPlaySound,
}: GroupOrderModalProps) {
  const [room, setRoom] = useState<GroupOrderRoom>(() => {
    if (initialRoom) return initialRoom;
    const saved = loadGroupRoom();
    if (saved) return saved;
    return createInitialGroupRoom(studentName, defaultAddress);
  });
  const [memberInput, setMemberInput] = useState(() => studentName.trim() || "Мен");
  const [dishQuery, setDishQuery] = useState("");
  const [demoStep, setDemoStep] = useState(0);
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedKaspi, setCopiedKaspi] = useState(false);

  useEffect(() => {
    if (initialRoom) {
      setRoom(initialRoom);
      saveGroupRoom(initialRoom);
    }
  }, [initialRoom]);

  useEffect(() => {
    if (!isOpen) return;
    if (studentName.trim() && memberInput === "Мен") {
      setMemberInput(studentName.trim());
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen, onClose, studentName, memberInput]);

  const updateRoom = (updater: (prev: GroupOrderRoom) => GroupOrderRoom) => {
    setRoom((prev) => {
      const next = { ...updater(prev), updatedAt: new Date().toISOString() };
      saveGroupRoom(next);
      return next;
    });
  };

  const summary = useMemo(() => computeGroupOrderSummary(room), [room]);

  const quickDishes = useMemo(() => {
    const avail = menuItems.filter((d) => d.available !== false);
    const q = dishQuery.trim().toLowerCase();
    if (q) {
      return avail
        .filter((d) =>
          `${d.name} ${d.venue} ${d.category}`.toLowerCase().includes(q)
        )
        .slice(0, 6);
    }
    const picks: MenuItem[] = [];
    const seen = new Set<string>();
    const matchers = [/самса/i, /айс.*латте/i, /боба|тапиока|ірімшік көбік/i, /манго.*йогурт|йогурт/i, /круассан/i, /капучино/i];
    for (const rx of matchers) {
      const found = avail.find((d) => !seen.has(d.id) && rx.test(d.name));
      if (found) {
        seen.add(found.id);
        picks.push(found);
      }
    }
    return picks.length > 0 ? picks : avail.slice(0, 6);
  }, [menuItems, dishQuery]);

  if (!isOpen) return null;

  const building = getBuildingById(room.buildingId) ?? CAMPUS_BUILDINGS[0]!;
  const classroomAddress = formatClassroomAddress(
    room.buildingId,
    room.floor,
    room.room || "314"
  );

  const handleAddDish = (dish: MenuItem) => {
    const opt = getDefaultMenuOption(dish);
    const { price } = getEffectiveDishPrice(dish, Date.now(), opt?.price);
    const who = memberInput.trim() || t("Мен");
    updateRoom((prev) => ({
      ...prev,
      items: [
        ...prev.items,
        {
          id: `grp-${Date.now()}-${Math.floor(Math.random() * 999)}`,
          memberName: who,
          dishId: dish.id,
          dishName: dish.name,
          venue: dish.venue,
          ...(opt ? { optionLabel: opt.label } : {}),
          unitPrice: price,
          quantity: 1,
        },
      ],
    }));
    onPlaySound?.("pop");
  };

  const handleAddDemoClassmate = () => {
    const items = createDemoClassmatePreset(menuItems, demoStep);
    if (items.length === 0) return;
    setDemoStep((s) => s + 1);
    updateRoom((prev) => ({
      ...prev,
      items: [...prev.items, ...items],
    }));
    onPlaySound?.("coin");
  };

  const handleRemoveItem = (id: string) => {
    updateRoom((prev) => ({
      ...prev,
      items: prev.items.filter((it) => it.id !== id),
    }));
  };

  const handleResetRoom = () => {
    const fresh: GroupOrderRoom = {
      ...createInitialGroupRoom(studentName, defaultAddress),
      roomCode: generateRoomCode(),
    };
    setRoom(fresh);
    saveGroupRoom(fresh);
    setDemoStep(0);
    onPlaySound?.("whoosh");
  };

  const handleCopyShareLink = async () => {
    try {
      const encoded = encodeGroupShareParam(room);
      const url = new URL(window.location.href);
      url.searchParams.set("group", encoded);
      await navigator.clipboard?.writeText(url.toString());
    } catch {
      // clipboard unavailable in restricted mode; still show confirmation
    }
    setCopiedLink(true);
    onPlaySound?.("pop");
    window.setTimeout(() => setCopiedLink(false), 2200);
  };

  const handleCopyKaspiSplit = async () => {
    const text = formatKaspiSplitMessage(room, summary, t);
    try {
      await navigator.clipboard?.writeText(text);
    } catch {
      // ignore
    }
    setCopiedKaspi(true);
    onPlaySound?.("pop");
    window.setTimeout(() => setCopiedKaspi(false), 2200);
  };

  const handleCheckout = () => {
    const byId = new Map(menuItems.map((d) => [d.id, d]));
    const payload: Array<{
      dish: MenuItem;
      quantity: number;
      option?: MenuOption;
    }> = [];
    for (const item of room.items) {
      const dish = byId.get(item.dishId);
      if (!dish) continue;
      const opt = item.optionLabel
        ? dish.options?.find((o) => o.label === item.optionLabel)
        : getDefaultMenuOption(dish);
      payload.push({
        dish,
        quantity: item.quantity,
        ...(opt ? { option: opt } : {}),
      });
    }
    if (payload.length === 0) return;
    const comment = `👥 ${t("Топтық тапсырыс")} #${room.roomCode} (${summary.memberCount} ${t("адам")})`;
    onCheckoutGroupOrder(payload, {
      serviceMode: "delivery",
      buildingId: room.buildingId,
      floor: room.floor,
      room: room.room || "314",
      dropoffMode: "hallway_break",
      comment,
    });
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t("Топтық тапсырыс")}
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-[#231815]/60 backdrop-blur-sm animate-fade-in"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative w-full max-w-3xl bg-[#FFFBF5] rounded-3xl border border-teal-200 shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-5 py-4 bg-gradient-to-r from-[#0D9488] via-[#0284C7] to-[#2563EB] text-white">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-white/20 flex items-center justify-center shrink-0">
              <Users className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-base sm:text-lg font-extrabold truncate">
                {t("Топтық тапсырыс")} · #{room.roomCode}
              </h2>
              <p className="text-[11px] text-white/85 truncate">
                {t("3 000 ₸ жинасаңыздар — аудиторияға жеткізу 0 ₸ + Kaspi Split Bill")}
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

        <div className="p-4 sm:p-5 overflow-y-auto space-y-4">
          {/* Room actions + Classroom */}
          <div className="flex flex-wrap items-center justify-between gap-2 bg-white rounded-2xl border border-orange-200/80 p-3">
            <div className="flex items-center gap-2 text-xs font-bold text-[#231815] min-w-0">
              <MapPin className="w-4 h-4 text-[#0D9488] shrink-0" />
              <span className="truncate">{classroomAddress}</span>
              <select
                value={room.buildingId}
                aria-label={t("Корпус")}
                onChange={(e) => {
                  const nextB =
                    getBuildingById(e.target.value as GroupOrderRoom["buildingId"]) ??
                    CAMPUS_BUILDINGS[0]!;
                  updateRoom((prev) => ({
                    ...prev,
                    buildingId: nextB.id,
                    floor: nextB.floors[0] ?? 1,
                    room: nextB.quickRoomsByFloor[nextB.floors[0] ?? 1]?.[0] ?? "101",
                  }));
                }}
                className="ml-1 px-2 py-1 text-[11px] bg-[#FFF6EC] border border-orange-200 rounded-lg"
              >
                {CAMPUS_BUILDINGS.map((b) => (
                  <option key={b.id} value={b.id}>
                    {t(b.shortName)}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={room.room}
                onChange={(e) =>
                  updateRoom((prev) => ({ ...prev, room: e.target.value }))
                }
                aria-label={t("Аудитория")}
                className="w-16 px-2 py-1 text-[11px] font-mono bg-[#FFF6EC] border border-orange-200 rounded-lg"
              />
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => void handleCopyShareLink()}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-teal-50 hover:bg-teal-100 text-[#0D9488] text-[11px] font-bold border border-teal-200 cursor-pointer"
              >
                {copiedLink ? <Check className="w-3.5 h-3.5" /> : <Link2 className="w-3.5 h-3.5" />}
                <span>{copiedLink ? t("Көшірілді") : t("Сілтемені көшіру")}</span>
              </button>
              <button
                type="button"
                onClick={handleResetRoom}
                aria-label={t("Жаңа бөлме")}
                title={t("Жаңа бөлме")}
                className="w-8 h-8 rounded-full bg-stone-100 hover:bg-stone-200 flex items-center justify-center text-stone-600 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Free delivery animated progress */}
          <div
            className={`rounded-2xl p-3.5 border ${
              summary.freeDeliveryUnlocked
                ? "bg-emerald-50 border-emerald-200"
                : "bg-white border-orange-200/80"
            }`}
          >
            <div className="flex items-center justify-between gap-2 text-xs font-extrabold">
              <span
                className={
                  summary.freeDeliveryUnlocked ? "text-emerald-700" : "text-[#231815]"
                }
              >
                {summary.freeDeliveryUnlocked
                  ? t("🎉 Тегін аудиторияға жеткізу ашылды! (0 ₸)")
                  : t("Тегін жеткізуге тағы {n} ₸ қалды", {
                      n: summary.remainingForFreeDelivery.toLocaleString("ru-RU"),
                    })}
              </span>
              <span className="font-mono tabular-nums text-[11px] text-stone-500">
                {summary.itemsSubtotal.toLocaleString("ru-RU")} /{" "}
                {FREE_DELIVERY_THRESHOLD.toLocaleString("ru-RU")} ₸
              </span>
            </div>
            <div className="mt-2 h-2.5 rounded-full bg-orange-100 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  summary.freeDeliveryUnlocked
                    ? "bg-gradient-to-r from-emerald-500 to-teal-500"
                    : "bg-gradient-to-r from-[#0D9488] to-[#F59E0B]"
                }`}
                style={{ width: `${summary.freeDeliveryProgressPercent}%` }}
              />
            </div>
          </div>

          {/* Quick-add + Demo classmate button */}
          <div className="rounded-2xl bg-white border border-orange-200/80 p-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 flex-1 min-w-[200px]">
                <input
                  type="text"
                  value={memberInput}
                  onChange={(e) => setMemberInput(e.target.value)}
                  placeholder={t("Қатысушы аты")}
                  className="w-32 sm:w-40 px-3 py-1.5 text-xs font-bold bg-[#FFFBF5] border border-orange-200 rounded-xl"
                />
                <input
                  type="search"
                  value={dishQuery}
                  onChange={(e) => setDishQuery(e.target.value)}
                  placeholder={t("Тағам іздеу...")}
                  className="flex-1 min-w-[110px] px-3 py-1.5 text-xs bg-[#FFFBF5] border border-orange-200 rounded-xl"
                />
              </div>
              <button
                type="button"
                onClick={handleAddDemoClassmate}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-gradient-to-r from-[#0D9488] to-[#0284C7] text-white text-xs font-extrabold shadow-xs hover:opacity-95 cursor-pointer shrink-0"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>{t("+ Курстас қосу (демо)")}</span>
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {quickDishes.map((dish) => {
                const dp = getEffectiveDishPrice(dish, Date.now()).price;
                return (
                  <button
                    key={dish.id}
                    type="button"
                    onClick={() => handleAddDish(dish)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#FFF6EC] hover:bg-orange-100 border border-orange-200/80 text-[11px] font-semibold text-[#231815] cursor-pointer"
                  >
                    <Plus className="w-3 h-3 text-[#F05A28]" />
                    <span className="truncate max-w-[150px]">{t(dish.name)}</span>
                    <span className="font-mono text-[#F05A28]">{dp} ₸</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Member list + Kaspi Split Bill */}
          {summary.splits.length === 0 ? (
            <div className="text-center py-8 px-4 rounded-2xl border border-dashed border-orange-200 bg-white/70">
              <Sparkles className="w-7 h-7 text-teal-500 mx-auto mb-2" />
              <p className="text-sm font-bold text-[#231815]">
                {t("Бөлме әзірге бос")}
              </p>
              <p className="text-xs text-stone-500 mt-1">
                {t("Жоғарыдан тағам қосыңыз немесе «+ Курстас қосу (демо)» батырмасын басыңыз")}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5">
              <div className="md:col-span-7 space-y-2 max-h-60 overflow-y-auto pr-1">
                {summary.splits.map((member) => (
                  <div
                    key={member.memberName}
                    className="rounded-2xl bg-white border border-orange-200/80 p-3 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-extrabold text-[#231815]">
                        {member.memberName}
                      </span>
                      <span className="font-mono text-[11px] font-bold text-[#0D9488]">
                        {member.itemsSubtotal.toLocaleString("ru-RU")} ₸
                      </span>
                    </div>
                    {member.items.map((it) => (
                      <div
                        key={it.id}
                        className="flex items-center justify-between gap-2 text-[11px] text-stone-600"
                      >
                        <span className="truncate">
                          {t(it.dishName)} ×{it.quantity}
                        </span>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="font-mono">
                            {(it.unitPrice * it.quantity).toLocaleString("ru-RU")} ₸
                          </span>
                          <button
                            type="button"
                            onClick={() => handleRemoveItem(it.id)}
                            aria-label={t("Өшіру")}
                            className="text-stone-400 hover:text-rose-500 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                ))}
              </div>

              {/* Split Bill Card */}
              <div className="md:col-span-5 rounded-2xl bg-[#231815] text-white p-4 flex flex-col justify-between space-y-3">
                <div>
                  <p className="text-[11px] font-bold text-amber-300 uppercase tracking-wide">
                    Kaspi Split Bill
                  </p>
                  <div className="mt-2 space-y-1.5">
                    {summary.splits.map((s) => (
                      <div
                        key={s.memberName}
                        className="flex items-center justify-between gap-2 text-xs"
                      >
                        <span className="text-white/85 truncate">
                          {s.memberName}
                        </span>
                        <span className="font-mono font-extrabold text-amber-200 shrink-0">
                          {s.totalToPay.toLocaleString("ru-RU")} ₸
                        </span>
                      </div>
                    ))}
                  </div>
                  <div className="mt-3 pt-2.5 border-t border-white/15 space-y-1 text-[11px] text-white/75">
                    <div className="flex justify-between">
                      <span>{t("Жеткізу")}</span>
                      <span className="font-mono">
                        {summary.deliveryFee === 0
                          ? `0 ₸`
                          : `${summary.deliveryFee} ₸`}
                      </span>
                    </div>
                    <div className="flex justify-between text-sm font-extrabold text-white pt-1">
                      <span>{t("Барлығы")}</span>
                      <span className="font-mono">
                        {summary.grandTotal.toLocaleString("ru-RU")} ₸
                      </span>
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => void handleCopyKaspiSplit()}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-xs font-bold cursor-pointer"
                >
                  {copiedKaspi ? (
                    <Check className="w-3.5 h-3.5 text-emerald-300" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {copiedKaspi
                      ? t("Көшірілді")
                      : t("Kaspi бөлуді көшіру")}
                  </span>
                </button>
              </div>
            </div>
          )}

          {/* Primary Checkout CTA */}
          <div className="flex items-center justify-between gap-3 pt-2 border-t border-orange-100">
            <p className="text-[11px] text-stone-500 hidden sm:block">
              {t("Қатысушы: {m} · Өнім: {c} · #{code}", {
                m: summary.memberCount,
                c: summary.totalItemCount,
                code: room.roomCode,
              })}
            </p>
            <button
              type="button"
              disabled={summary.totalItemCount === 0}
              onClick={handleCheckout}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-2xl btn-juicy text-white text-xs sm:text-sm font-extrabold cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
            >
              <ShoppingBag className="w-4 h-4" />
              <span>
                {t("Бүкіл топты себетке қосу")} ·{" "}
                {summary.grandTotal.toLocaleString("ru-RU")} ₸
              </span>
            </button>
          </div>
          <p className="sr-only">{building.name}</p>
        </div>
      </div>
    </div>
  );
}
