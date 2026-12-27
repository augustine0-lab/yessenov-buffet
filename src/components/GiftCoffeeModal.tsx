import { useEffect, useMemo, useState } from "react";
import { Download, Gift, Heart, MapPin, Send, X } from "lucide-react";
import { t } from "../i18n";
import {
  CAMPUS_BUILDINGS,
  formatClassroomAddress,
  getBuildingById,
  parseAddressToClassroom,
} from "../data/classrooms";
import type { CampusBuildingId } from "../data/classrooms";
import { getEffectiveDishPrice } from "../data/menu";
import type { MenuItem } from "../data/menu";
import {
  GIFT_MESSAGE_TEMPLATES,
  GIFT_THEMES,
  buildGiftOrderComment,
  downloadGiftCardPng,
  pickGiftCatalogItems,
  resolveGiftSenderLabel,
} from "../lib/giftCoffee";
import type { GiftThemeId } from "../lib/giftCoffee";
import type { SoundFxName } from "../lib/soundFx";
import type { CheckoutPrefill } from "./CartDrawer";
import { SafeImage } from "./SafeImage";

interface GiftCoffeeModalProps {
  isOpen: boolean;
  menuItems: MenuItem[];
  defaultSenderName: string;
  defaultAddress: string;
  onClose: () => void;
  onSendGiftToCheckout: (dish: MenuItem, prefill: CheckoutPrefill) => void;
  onPlaySound?: (name: SoundFxName) => void;
}

export function GiftCoffeeModal({
  isOpen,
  menuItems,
  defaultSenderName,
  defaultAddress,
  onClose,
  onSendGiftToCheckout,
  onPlaySound,
}: GiftCoffeeModalProps) {
  const catalog = useMemo(() => pickGiftCatalogItems(menuItems, 12), [menuItems]);
  const initialAddr = useMemo(
    () => parseAddressToClassroom(defaultAddress),
    [defaultAddress]
  );

  const [recipientName, setRecipientName] = useState("Аружан (ИС-23)");
  const [senderName, setSenderName] = useState(defaultSenderName);
  const [anonymous, setAnonymous] = useState(false);
  const [buildingId, setBuildingId] = useState<CampusBuildingId>(
    initialAddr.buildingId
  );
  const [floor, setFloor] = useState<number>(initialAddr.floor);
  const [room, setRoom] = useState<string>(initialAddr.room || "314");
  const [selectedDishId, setSelectedDishId] = useState<string>(
    () => catalog[0]?.id ?? ""
  );
  const [message, setMessage] = useState<string>(GIFT_MESSAGE_TEMPLATES[0]!);
  const [themeId, setThemeId] = useState<GiftThemeId>("peach_love");
  const [downloaded, setDownloaded] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    if (defaultSenderName && !senderName) setSenderName(defaultSenderName);
    if (!selectedDishId && catalog[0]) setSelectedDishId(catalog[0].id);
    setDownloaded(false);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen, onClose, catalog, selectedDishId, defaultSenderName, senderName]);

  if (!isOpen || catalog.length === 0) return null;

  const selectedDish = catalog.find((d) => d.id === selectedDishId) ?? catalog[0]!;
  const building = getBuildingById(buildingId) ?? CAMPUS_BUILDINGS[0]!;
  const quickRooms = building.quickRoomsByFloor[floor] ?? [];
  const theme = GIFT_THEMES.find((th) => th.id === themeId) ?? GIFT_THEMES[0]!;
  const { price } = getEffectiveDishPrice(selectedDish, Date.now());
  const senderLabel = resolveGiftSenderLabel(senderName, anonymous, t);
  const classroomAddress = formatClassroomAddress(buildingId, floor, room || "314");

  const payload = {
    recipientName: recipientName.trim() || t("Досым"),
    senderName,
    anonymous,
    buildingId,
    floor,
    room: room.trim() || "314",
    dish: selectedDish,
    message,
    themeId,
  };

  const handleDownload = () => {
    const ok = downloadGiftCardPng(payload, t);
    if (ok) {
      setDownloaded(true);
      onPlaySound?.("crack");
      window.setTimeout(() => setDownloaded(false), 2400);
    }
  };

  const handleSend = () => {
    const comment = buildGiftOrderComment(payload, t);
    onSendGiftToCheckout(selectedDish, {
      serviceMode: "delivery",
      buildingId,
      floor,
      room: room.trim() || "314",
      dropoffMode: "silent_door",
      comment,
    });
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t("Досыңа кофе сыйла")}
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-[#231815]/60 backdrop-blur-sm animate-fade-in"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative w-full max-w-4xl bg-[#FFFBF5] rounded-3xl border border-rose-200 shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-5 py-4 bg-gradient-to-r from-[#E11D74] via-[#F05A28] to-[#F59E0B] text-white">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-white/20 flex items-center justify-center shrink-0">
              <Gift className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-base sm:text-lg font-extrabold truncate">
                {t("Досыңа кофе сыйла")}
              </h2>
              <p className="text-[11px] text-white/85 truncate">
                {t("Аудиторияға құпия немесе атыңыздан тәтті сыйлық & PNG открытка")}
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

        <div className="p-4 sm:p-6 overflow-y-auto grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left: Form controls */}
          <div className="lg:col-span-7 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-stone-600 mb-1">
                  {t("Кімге (аты-жөні / тобы)")}
                </label>
                <input
                  type="text"
                  value={recipientName}
                  onChange={(e) => setRecipientName(e.target.value)}
                  placeholder={t("Мысалы: Аружан (ИС-23)")}
                  className="w-full px-3.5 py-2 text-sm bg-white border border-orange-200 rounded-xl focus:outline-none focus:border-[#E11D74]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-stone-600 mb-1">
                  {t("Кімнен")}
                </label>
                <input
                  type="text"
                  value={senderName}
                  disabled={anonymous}
                  onChange={(e) => setSenderName(e.target.value)}
                  placeholder={t("Сіздің атыңыз")}
                  className="w-full px-3.5 py-2 text-sm bg-white border border-orange-200 rounded-xl focus:outline-none focus:border-[#E11D74] disabled:bg-stone-100 disabled:text-stone-400"
                />
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                setAnonymous((v) => !v);
                onPlaySound?.("pop");
              }}
              aria-pressed={anonymous}
              className={`w-full flex items-center justify-between gap-3 px-4 py-2.5 rounded-2xl border text-xs sm:text-sm font-bold transition-colors cursor-pointer ${
                anonymous
                  ? "bg-rose-50 border-rose-300 text-[#E11D74]"
                  : "bg-white border-orange-200 text-[#231815] hover:border-rose-300"
              }`}
            >
              <span className="inline-flex items-center gap-2">
                <Heart
                  className={`w-4 h-4 ${anonymous ? "fill-[#E11D74] text-[#E11D74]" : "text-stone-400"}`}
                />
                {t("Құпия жанкүйер ❤️")}
              </span>
              <span className="text-[11px] font-mono">
                {anonymous ? t("ҚОСУЛЫ") : t("ӨШІРУЛІ")}
              </span>
            </button>

            {/* Classroom selector */}
            <div className="rounded-2xl bg-white border border-orange-200/80 p-3.5 space-y-2.5">
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#231815]">
                <MapPin className="w-4 h-4 text-[#F05A28]" />
                <span>{t("Қай аудиторияға жеткіземіз?")}</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {CAMPUS_BUILDINGS.map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => {
                      setBuildingId(b.id);
                      const nextFloor = b.floors.includes(floor)
                        ? floor
                        : b.floors[0] ?? 1;
                      setFloor(nextFloor);
                      const nextRoom = b.quickRoomsByFloor[nextFloor]?.[0] ?? "";
                      if (nextRoom) setRoom(nextRoom);
                    }}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-bold cursor-pointer border ${
                      buildingId === b.id
                        ? "bg-[#F05A28] text-white border-[#F05A28]"
                        : "bg-[#FFF6EC] text-stone-700 border-orange-200"
                    }`}
                  >
                    {t(b.shortName)}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-3 gap-2">
                <select
                  value={floor}
                  onChange={(e) => {
                    const nextFloor = Number(e.target.value);
                    setFloor(nextFloor);
                    const suggested = building.quickRoomsByFloor[nextFloor]?.[0];
                    if (suggested) setRoom(suggested);
                  }}
                  aria-label={t("Қабат")}
                  className="px-2.5 py-2 text-xs font-bold bg-[#FFFBF5] border border-orange-200 rounded-xl"
                >
                  {building.floors.map((f) => (
                    <option key={f} value={f}>
                      {f}-{t("қабат")}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={room}
                  onChange={(e) => setRoom(e.target.value)}
                  placeholder="314"
                  aria-label={t("Аудитория нөмірі")}
                  className="col-span-2 px-3 py-2 text-xs font-bold bg-[#FFFBF5] border border-orange-200 rounded-xl"
                />
              </div>
              {quickRooms.length > 0 && (
                <div className="flex flex-wrap gap-1">
                  {quickRooms.slice(0, 4).map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setRoom(r)}
                      className="px-2 py-0.5 rounded-lg bg-orange-50 hover:bg-orange-100 text-[10px] font-semibold text-stone-700 cursor-pointer"
                    >
                      {r}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Gift item picker */}
            <div>
              <p className="text-[11px] font-bold text-stone-600 mb-2">
                {t("Сыйлықты таңдаңыз")}
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-48 overflow-y-auto pr-1">
                {catalog.map((dish) => {
                  const active = dish.id === selectedDish.id;
                  const dp = getEffectiveDishPrice(dish, Date.now()).price;
                  return (
                    <button
                      key={dish.id}
                      type="button"
                      onClick={() => {
                        setSelectedDishId(dish.id);
                        onPlaySound?.("pop");
                      }}
                      className={`text-left rounded-2xl p-2 border transition-all cursor-pointer flex items-center gap-2 ${
                        active
                          ? "bg-rose-50 border-[#E11D74] ring-1 ring-[#E11D74]/30"
                          : "bg-white border-orange-200/80 hover:border-[#F05A28]"
                      }`}
                    >
                      <SafeImage
                        src={dish.image}
                        alt={t(dish.name)}
                        fallbackTitle={t(dish.name)}
                        className="w-10 h-10 rounded-xl object-cover shrink-0 bg-orange-50"
                      />
                      <div className="min-w-0">
                        <p className="text-[11px] font-bold text-[#231815] line-clamp-2 leading-tight">
                          {t(dish.name)}
                        </p>
                        <p className="text-[10px] font-mono text-[#F05A28] font-bold mt-0.5">
                          {dp.toLocaleString("ru-RU")} ₸
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Message templates */}
            <div>
              <p className="text-[11px] font-bold text-stone-600 mb-1.5">
                {t("Тілек мәтіні")}
              </p>
              <div className="flex flex-wrap gap-1.5 mb-2">
                {GIFT_MESSAGE_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl}
                    type="button"
                    onClick={() => setMessage(t(tpl))}
                    className="px-2.5 py-1 rounded-full bg-white border border-orange-200 hover:border-[#E11D74] text-[10px] font-semibold text-stone-700 cursor-pointer"
                  >
                    {t(tpl)}
                  </button>
                ))}
              </div>
              <textarea
                rows={2}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                maxLength={140}
                className="w-full px-3.5 py-2 text-xs sm:text-sm bg-white border border-orange-200 rounded-xl focus:outline-none focus:border-[#E11D74] resize-none"
              />
            </div>

            {/* Theme swatches */}
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-bold text-stone-600">
                {t("Открытка стилі")}:
              </span>
              {GIFT_THEMES.map((th) => (
                <button
                  key={th.id}
                  type="button"
                  onClick={() => setThemeId(th.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold border cursor-pointer ${
                    themeId === th.id
                      ? "border-[#231815] bg-white shadow-xs"
                      : "border-orange-200/80 bg-white/60 text-stone-600"
                  }`}
                >
                  <span
                    className="w-3 h-3 rounded-full"
                    style={{
                      background: `linear-gradient(135deg, ${th.bgTop}, ${th.bgBottom})`,
                    }}
                  />
                  {t(th.label)}
                </button>
              ))}
            </div>
          </div>

          {/* Right: Live Postcard Preview + CTAs */}
          <div className="lg:col-span-5 flex flex-col items-center gap-3">
            <div
              className="w-full max-w-[300px] aspect-[4/5] rounded-3xl p-4 shadow-xl flex flex-col justify-between text-center relative overflow-hidden"
              style={{
                background: `linear-gradient(160deg, ${theme.bgTop}, ${theme.bgBottom})`,
              }}
            >
              <div className="inline-flex items-center justify-center self-center px-3 py-1 rounded-full bg-white/25 text-white text-[10px] font-extrabold tracking-wide">
                🎁 YESSENOV · {t("СЫЙЛЫҚ")}
              </div>

              <div className="bg-[#FFFBF5] rounded-2xl p-4 shadow-lg space-y-2.5">
                <div>
                  <p className="text-[9px] uppercase tracking-wider font-bold text-stone-400">
                    {t("Кімге арналған")}
                  </p>
                  <p className="font-display text-lg font-extrabold text-[#231815] truncate">
                    {recipientName.trim() || t("Досым")}
                  </p>
                </div>

                <div
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold max-w-full"
                  style={{ background: theme.chipBg, color: theme.accent }}
                >
                  <MapPin className="w-3 h-3 shrink-0" />
                  <span className="truncate">{classroomAddress}</span>
                </div>

                <div className="flex items-center gap-2.5 p-2 rounded-xl bg-white border border-orange-200/80 text-left">
                  <SafeImage
                    src={selectedDish.image}
                    alt={t(selectedDish.name)}
                    fallbackTitle={t(selectedDish.name)}
                    className="w-11 h-11 rounded-lg object-cover shrink-0 bg-orange-50"
                  />
                  <div className="min-w-0">
                    <p className="text-[9px] font-extrabold text-[#F05A28] uppercase">
                      {selectedDish.venue}
                    </p>
                    <p className="text-[11px] font-bold text-[#231815] truncate">
                      {t(selectedDish.name)}
                    </p>
                    <p className="text-[10px] font-mono text-stone-500">
                      {price.toLocaleString("ru-RU")} ₸
                    </p>
                  </div>
                </div>

                <p className="text-xs font-semibold italic text-[#231815] leading-snug line-clamp-3">
                  «{message.trim() || t(GIFT_MESSAGE_TEMPLATES[0]!)}»
                </p>

                <div className="pt-2 border-t border-orange-100">
                  <p className="text-[9px] font-bold text-stone-400">
                    {t("Кімнен")}
                  </p>
                  <p
                    className="text-xs font-extrabold truncate"
                    style={{ color: theme.accent }}
                  >
                    {senderLabel}
                  </p>
                </div>
              </div>

              <p className="text-[10px] font-bold text-white/85">
                Yessenov Buffet · #ЮсикСыйлығы
              </p>
            </div>

            <div className="w-full max-w-[300px] space-y-2">
              <button
                type="button"
                onClick={handleSend}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-2xl btn-juicy text-white text-xs sm:text-sm font-extrabold cursor-pointer"
              >
                <Send className="w-4 h-4" />
                <span>
                  {t("Себетке қосу және жіберу")} · {price.toLocaleString("ru-RU")} ₸
                </span>
              </button>

              <button
                type="button"
                onClick={handleDownload}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-2xl bg-white border border-orange-200 hover:border-[#F05A28] text-[#231815] text-xs font-bold cursor-pointer"
              >
                <Download className="w-4 h-4 text-[#E11D74]" />
                <span>
                  {downloaded
                    ? t("PNG жүктелді ✓")
                    : t("Открытканы жүктеу (PNG)")}
                </span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
