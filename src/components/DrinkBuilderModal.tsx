import { useEffect, useState } from "react";
import { Shuffle, Sparkles, X } from "lucide-react";
import { t } from "../i18n";
import { getEffectiveDishPrice } from "../data/menu";
import type { MenuItem } from "../data/menu";
import {
  DRINK_BASES,
  DRINK_ICE_OPTIONS,
  DRINK_MILKS,
  DRINK_SWEETNESS_OPTIONS,
  DRINK_SYRUPS,
  DRINK_TOPPINGS,
  calculateCustomDrinkSpec,
  getDrinkBaseById,
  getDrinkIceLabel,
  getDrinkMilkById,
  getDrinkSyrupById,
  pickRandomDrinkSpec,
} from "../data/drinkBuilder";
import type {
  CustomDrinkOrderData,
  DrinkBaseId,
  DrinkIceLevel,
  DrinkMilkId,
  DrinkSweetness,
  DrinkSyrupId,
  DrinkToppingId,
} from "../data/drinkBuilder";

interface DrinkBuilderModalProps {
  isOpen: boolean;
  menuItems: MenuItem[];
  onClose: () => void;
  onAddCustomDrink: (dish: MenuItem, customDrink: CustomDrinkOrderData) => void;
}

export function DrinkBuilderModal({
  isOpen,
  menuItems,
  onClose,
  onAddCustomDrink,
}: DrinkBuilderModalProps) {
  const [baseId, setBaseId] = useState<DrinkBaseId>("coffee_latte");
  const [milkId, setMilkId] = useState<DrinkMilkId>("classic");
  const [syrupId, setSyrupId] = useState<DrinkSyrupId>("none");
  const [toppingIds, setToppingIds] = useState<DrinkToppingId[]>([]);
  const [iceLevel, setIceLevel] = useState<DrinkIceLevel>("normal");
  const [sweetness, setSweetness] = useState<DrinkSweetness>(75);
  const [customName, setCustomName] = useState("");

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const base = getDrinkBaseById(baseId) ?? DRINK_BASES[0]!;
  const milk = getDrinkMilkById(milkId) ?? DRINK_MILKS[0]!;
  const syrup = getDrinkSyrupById(syrupId) ?? DRINK_SYRUPS[0]!;
  const matchedDish =
    menuItems.find((m) => m.id === base.dishId) ?? menuItems[0];
  const baseDishPrice = matchedDish
    ? getEffectiveDishPrice(matchedDish).price
    : 1190;

  const calc = calculateCustomDrinkSpec(
    {
      baseId,
      milkId,
      syrupId,
      toppingIds,
      iceLevel,
      sweetness,
      customName,
    },
    baseDishPrice
  );
  const preview = calc.ok
    ? calc.data
    : {
        baseId,
        milkId,
        syrupId,
        toppingIds,
        iceLevel,
        sweetness,
        customName: "",
        recipeSummary: "",
        extraPrice: 0,
        totalCalories: base.baseCalories,
      };
  const totalPrice = calc.ok ? calc.totalPrice : baseDishPrice;

  function toggleTopping(id: DrinkToppingId) {
    setToppingIds((prev) => {
      if (prev.includes(id)) return prev.filter((tId) => tId !== id);
      if (prev.length >= 3) return [...prev.slice(1), id];
      return [...prev, id];
    });
  }

  function handleRandomize() {
    const rnd = pickRandomDrinkSpec();
    setBaseId(rnd.baseId);
    setMilkId(rnd.milkId);
    setSyrupId(rnd.syrupId);
    setToppingIds(rnd.toppingIds);
    setIceLevel(rnd.iceLevel);
    setSweetness(rnd.sweetness);
    setCustomName(rnd.customName);
  }

  function handleAdd() {
    if (!matchedDish || !calc.ok) return;
    onAddCustomDrink(matchedDish, calc.data);
    onClose();
  }

  const cupDisplayName = customName.trim() || t(base.defaultName);
  const hasCheeseFoam = toppingIds.includes("cheese_foam");
  const hasTapioca = toppingIds.includes("tapioca");
  const hasStrawberry = toppingIds.includes("strawberry_bits");
  const hasOreo = toppingIds.includes("oreo_crumb");

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-[#231815]/55 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t("Авторлық сусын конструкторы")}
        className="relative w-full max-w-4xl max-h-[92vh] overflow-y-auto bg-white border border-orange-200/80 rounded-3xl shadow-2xl p-4 sm:p-5 animate-fade-in"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 pb-3 border-b border-orange-200/60">
          <div>
            <p className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-[#F05A28]">
              <Sparkles className="w-3.5 h-3.5" />
              <span>URBO coffee · WeDrink · YoGood</span>
            </p>
            <h2 className="font-display text-lg sm:text-xl font-extrabold text-[#231815] mt-0.5">
              {t("Авторлық сусын конструкторы (2D стақан)")}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("Жабу")}
            className="p-2 rounded-full text-stone-500 hover:bg-[#FFF3E6] hover:text-[#231815] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 pt-3.5">
          {/* Left: Live 2D SVG Cup Preview */}
          <div className="md:col-span-5 bg-gradient-to-b from-[#FFF3E6] to-[#FFE7D4] border border-orange-200/70 rounded-3xl p-3.5 sm:p-4 flex flex-col items-center justify-between gap-3">
            <div className="w-full flex items-center justify-between text-xs">
              <span className="px-2.5 py-1 rounded-full bg-white border border-orange-200/70 font-bold text-[#231815]">
                {base.venue}
              </span>
              <span className="font-mono font-bold text-[#D94618] bg-white/80 px-2.5 py-1 rounded-full tabular-nums">
                {preview.totalCalories} {t("ккал")}
              </span>
            </div>

            <svg
              viewBox="0 0 220 265"
              className="w-40 h-48 sm:w-44 sm:h-52 drop-shadow-sm"
              role="img"
              aria-label={cupDisplayName}
            >
              <defs>
                <clipPath id="custom-cup-clip">
                  <path d="M 52 72 L 168 72 L 152 238 Q 150 248 138 248 L 82 248 Q 70 248 68 238 Z" />
                </clipPath>
                <linearGradient
                  id="custom-cup-liquid"
                  x1="0"
                  y1="0"
                  x2="0"
                  y2="1"
                >
                  <stop offset="0%" stopColor={base.liquidTop} />
                  <stop offset="100%" stopColor={base.liquidBottom} />
                </linearGradient>
              </defs>

              {/* Rising hot steam */}
              {iceLevel === "hot" && (
                <g
                  fill="none"
                  stroke="#9C8F89"
                  strokeWidth="3"
                  strokeLinecap="round"
                >
                  <path
                    d="M 88 48 Q 82 34 90 22"
                    className="animate-steam-rise"
                  />
                  <path
                    d="M 110 44 Q 116 30 108 16"
                    className="animate-steam-rise"
                    style={{ animationDelay: "0.5s" }}
                  />
                  <path
                    d="M 132 48 Q 126 34 134 22"
                    className="animate-steam-rise"
                    style={{ animationDelay: "1.0s" }}
                  />
                </g>
              )}

              {/* Angled Cafe Straw */}
              <g transform="rotate(11 124 72)">
                <rect
                  x="118"
                  y="14"
                  width="10"
                  height="160"
                  rx="5"
                  fill="#F05A28"
                />
                <rect
                  x="120"
                  y="16"
                  width="2.5"
                  height="156"
                  rx="1.2"
                  fill="#FFFFFF"
                  fillOpacity="0.35"
                />
              </g>

              {/* Cup Inner Layers */}
              <g clipPath="url(#custom-cup-clip)">
                {/* Liquid Base */}
                <rect
                  x="48"
                  y="92"
                  width="124"
                  height="160"
                  fill="url(#custom-cup-liquid)"
                />

                {/* Milk Swirl */}
                {milkId !== "classic" && (
                  <path
                    d="M 55 130 Q 110 112 165 138 L 165 168 Q 110 144 55 162 Z"
                    fill={milk.tint}
                    fillOpacity="0.65"
                  />
                )}

                {/* Syrup Layer at Bottom */}
                {syrup.id !== "none" && (
                  <path
                    d="M 50 202 Q 110 190 170 206 L 170 255 L 50 255 Z"
                    fill={syrup.color}
                    fillOpacity="0.88"
                  />
                )}

                {/* Strawberry Fruit Chunks */}
                {hasStrawberry && (
                  <g fill="#BE123C" fillOpacity="0.88">
                    <rect
                      x="78"
                      y="175"
                      width="11"
                      height="11"
                      rx="3"
                      transform="rotate(14 83 180)"
                    />
                    <rect
                      x="122"
                      y="160"
                      width="10"
                      height="10"
                      rx="3"
                      transform="rotate(-18 127 165)"
                    />
                    <rect
                      x="98"
                      y="138"
                      width="11"
                      height="11"
                      rx="3"
                      transform="rotate(24 103 143)"
                    />
                  </g>
                )}

                {/* Ice Cubes */}
                {iceLevel !== "hot" && (
                  <g
                    fill="#FFFFFF"
                    fillOpacity="0.34"
                    stroke="#FFFFFF"
                    strokeOpacity="0.55"
                    strokeWidth="1.5"
                  >
                    <rect
                      x="72"
                      y="108"
                      width="24"
                      height="24"
                      rx="5"
                      transform="rotate(-12 84 120)"
                    />
                    <rect
                      x="114"
                      y="112"
                      width="24"
                      height="24"
                      rx="5"
                      transform="rotate(16 126 124)"
                    />
                    {iceLevel === "normal" && (
                      <>
                        <rect
                          x="92"
                          y="136"
                          width="22"
                          height="22"
                          rx="5"
                          transform="rotate(8 103 147)"
                        />
                        <rect
                          x="68"
                          y="148"
                          width="20"
                          height="20"
                          rx="5"
                          transform="rotate(-22 78 158)"
                        />
                      </>
                    )}
                  </g>
                )}

                {/* Tapioca Boba Pearls */}
                {hasTapioca && (
                  <g>
                    <circle cx="80" cy="236" r="7" fill="#1C1917" />
                    <circle cx="96" cy="238" r="7.5" fill="#1C1917" />
                    <circle cx="112" cy="235" r="7" fill="#1C1917" />
                    <circle cx="128" cy="238" r="7" fill="#1C1917" />
                    <circle cx="142" cy="235" r="6.5" fill="#1C1917" />
                    <circle
                      cx="88"
                      cy="218"
                      r="6.5"
                      fill="#292524"
                      className="animate-boba-float"
                    />
                    <circle
                      cx="120"
                      cy="214"
                      r="6.5"
                      fill="#292524"
                      className="animate-boba-float"
                      style={{ animationDelay: "0.7s" }}
                    />
                  </g>
                )}

                {/* Cheese Foam Top Layer */}
                {hasCheeseFoam && (
                  <path
                    d="M 48 80 L 172 80 L 172 114 Q 140 122 110 112 Q 80 104 48 114 Z"
                    fill="#FFFBEB"
                  />
                )}

                {/* Oreo Crumbles */}
                {hasOreo && (
                  <g fill="#292524">
                    <circle cx="76" cy="100" r="3" />
                    <circle cx="94" cy="96" r="3.5" />
                    <circle cx="112" cy="103" r="3" />
                    <circle cx="130" cy="97" r="3.5" />
                    <circle cx="146" cy="102" r="2.8" />
                  </g>
                )}

                {/* Cafe Printed Sticker Label on Cup */}
                <g>
                  <rect
                    x="68"
                    y="152"
                    width="84"
                    height="46"
                    rx="7"
                    fill="#FFFFFF"
                    fillOpacity="0.94"
                    stroke="#E7E5E4"
                    strokeWidth="1"
                  />
                  <text
                    x="110"
                    y="165"
                    textAnchor="middle"
                    fill="#F05A28"
                    fontSize="7"
                    fontWeight="800"
                    letterSpacing="0.8"
                  >
                    YESSENOV CUSTOM
                  </text>
                  <text
                    x="110"
                    y="179"
                    textAnchor="middle"
                    fill="#231815"
                    fontSize="9"
                    fontWeight="800"
                  >
                    {cupDisplayName.slice(0, 15)}
                  </text>
                  <text
                    x="110"
                    y="191"
                    textAnchor="middle"
                    fill="#78716C"
                    fontSize="7"
                  >
                    {`${sweetness}% · ${t(getDrinkIceLabel(iceLevel)).slice(0, 14)}`}
                  </text>
                </g>
              </g>

              {/* Outer Glass Cup Outline & Dome Rim */}
              <path
                d="M 52 72 L 168 72 L 152 238 Q 150 248 138 248 L 82 248 Q 70 248 68 238 Z"
                fill="none"
                stroke="#44403C"
                strokeWidth="2.5"
              />
              <rect
                x="47"
                y="65"
                width="126"
                height="9"
                rx="4.5"
                fill="#FFFFFF"
                stroke="#44403C"
                strokeWidth="2.2"
              />
            </svg>

            <div className="w-full flex items-center justify-between gap-2 pt-2 border-t border-orange-200/70">
              <button
                type="button"
                onClick={handleRandomize}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white border border-orange-200/80 hover:border-[#F05A28] text-xs font-bold text-[#231815] hover:text-[#F05A28] cursor-pointer transition-colors"
              >
                <Shuffle className="w-3.5 h-3.5" />
                <span>{t("Кездейсоқ рецепт")}</span>
              </button>
              <span className="font-mono font-extrabold text-lg text-[#F05A28] tabular-nums">
                {totalPrice.toLocaleString("ru-RU")} ₸
              </span>
            </div>
          </div>

          {/* Right: Customization Controls */}
          <div className="md:col-span-7 space-y-2.5">
            {/* Base */}
            <div>
              <p className="text-xs font-bold text-stone-600 mb-1.5">
                {t("1. Негізгі сусын")}
              </p>
              <div className="grid grid-cols-2 gap-2">
                {DRINK_BASES.map((b) => {
                  const active = baseId === b.id;
                  return (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => {
                        setBaseId(b.id);
                        if (!b.supportsHot && iceLevel === "hot") {
                          setIceLevel("normal");
                        }
                      }}
                      className={`text-left px-3 py-2 rounded-2xl border transition-colors cursor-pointer ${
                        active
                          ? "bg-[#F05A28] text-white border-[#F05A28] shadow-xs"
                          : "bg-[#FFF6EC] text-[#231815] border-orange-200/70 hover:border-orange-300"
                      }`}
                    >
                      <p className="text-xs font-bold">{t(b.label)}</p>
                      <p
                        className={`text-[10px] ${
                          active ? "text-white/85" : "text-stone-500"
                        }`}
                      >
                        {b.venue}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Milk */}
            <div>
              <p className="text-xs font-bold text-stone-600 mb-1.5">
                {t("2. Сүт түрі")}
              </p>
              <div className="flex flex-wrap gap-1.5">
                {DRINK_MILKS.map((m) => {
                  const active = milkId === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setMilkId(m.id)}
                      className={`px-3 py-1.5 rounded-full border text-xs font-bold cursor-pointer transition-colors ${
                        active
                          ? "bg-[#231815] text-white border-[#231815]"
                          : "bg-[#FFF6EC] text-stone-700 border-orange-200/70 hover:border-orange-300"
                      }`}
                    >
                      {t(m.label)}
                      {m.extraPrice > 0 ? ` +${m.extraPrice} ₸` : ""}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Syrup */}
            <div>
              <p className="text-xs font-bold text-stone-600 mb-1.5">
                {t("3. Сироп")}
              </p>
              <div className="flex flex-wrap gap-1.5">
                {DRINK_SYRUPS.map((s) => {
                  const active = syrupId === s.id;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => setSyrupId(s.id)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-bold cursor-pointer transition-colors ${
                        active
                          ? "bg-[#F05A28] text-white border-[#F05A28]"
                          : "bg-[#FFF6EC] text-stone-700 border-orange-200/70 hover:border-orange-300"
                      }`}
                    >
                      {s.id !== "none" && (
                        <span
                          className="w-2.5 h-2.5 rounded-full border border-white/60 shrink-0"
                          style={{ backgroundColor: s.color }}
                        />
                      )}
                      <span>
                        {t(s.label)}
                        {s.extraPrice > 0 ? ` +${s.extraPrice} ₸` : ""}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Toppings */}
            <div>
              <p className="text-xs font-bold text-stone-600 mb-1.5">
                {t("4. Топпингтер (3-ке дейін)")}
              </p>
              <div className="flex flex-wrap gap-1.5">
                {DRINK_TOPPINGS.map((top) => {
                  const active = toppingIds.includes(top.id);
                  return (
                    <button
                      key={top.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => toggleTopping(top.id)}
                      className={`px-3 py-1.5 rounded-full border text-xs font-bold cursor-pointer transition-colors ${
                        active
                          ? "bg-pink-50 text-[#E11D74] border-pink-300"
                          : "bg-[#FFF6EC] text-stone-700 border-orange-200/70 hover:border-orange-300"
                      }`}
                    >
                      {t(top.label)} +{top.extraPrice} ₸
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Ice & Sweetness */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <p className="text-xs font-bold text-stone-600 mb-1.5">
                  {t("Мұз / Температура")}
                </p>
                <div className="flex flex-wrap gap-1">
                  {DRINK_ICE_OPTIONS.map((opt) => {
                    const active = iceLevel === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setIceLevel(opt.id)}
                        className={`px-2.5 py-1 rounded-full border text-[11px] font-bold cursor-pointer ${
                          active
                            ? "bg-[#231815] text-white border-[#231815]"
                            : "bg-[#FFF6EC] text-stone-700 border-orange-200/70"
                        }`}
                      >
                        {t(opt.label)}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div>
                <p className="text-xs font-bold text-stone-600 mb-1.5">
                  {t("Тәттілік")}
                </p>
                <div className="flex gap-1.5">
                  {DRINK_SWEETNESS_OPTIONS.map((lvl) => {
                    const active = sweetness === lvl;
                    return (
                      <button
                        key={lvl}
                        type="button"
                        onClick={() => setSweetness(lvl)}
                        className={`flex-1 py-1 rounded-full border text-xs font-mono font-bold cursor-pointer ${
                          active
                            ? "bg-[#231815] text-white border-[#231815]"
                            : "bg-[#FFF6EC] text-stone-700 border-orange-200/70"
                        }`}
                      >
                        {lvl}%
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Custom Name on Cup Label */}
            <div>
              <label
                htmlFor="custom-drink-name"
                className="block text-xs font-bold text-stone-600 mb-1"
              >
                {t("Стақандағы атауы (міндетті емес)")}
              </label>
              <input
                id="custom-drink-name"
                type="text"
                maxLength={28}
                value={customName}
                onChange={(e) => setCustomName(e.target.value)}
                placeholder={t("Мысалы: Сессия құтқарушы")}
                className="w-full px-3.5 py-2 text-sm bg-[#FFF6EC] border border-orange-200/80 rounded-2xl focus:outline-none focus:bg-white focus:border-[#F05A28]"
              />
            </div>

            <button
              type="button"
              onClick={handleAdd}
              className="btn-juicy w-full py-3 rounded-full text-white text-sm font-bold cursor-pointer"
            >
              {t("Себетке қосу · {price} ₸", {
                price: totalPrice.toLocaleString("ru-RU"),
              })}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
