import {
  Award,
  CheckCircle2,
  Compass,
  Dices,
  Flame,
  HeartHandshake,
  Lock,
  ShoppingBag,
  Sparkles,
  Tag,
  Trophy,
  VolumeX,
} from "lucide-react";
import { t } from "../i18n";
import { CAMPUS_FACULTIES } from "../lib/gamification";
import type {
  AchievementId,
  FacultyId,
  GamificationSummary,
} from "../lib/gamification";

interface GamificationHubProps {
  summary: GamificationSummary;
  onSelectFaculty: (id: FacultyId) => void;
}

function AchievementIcon({ id }: { id: AchievementId }) {
  const cls = "w-4 h-4 shrink-0";
  switch (id) {
    case "first_order":
      return <ShoppingBag className={cls} />;
    case "silent_lecture":
      return <VolumeX className={cls} />;
    case "custom_barista":
      return <Sparkles className={cls} />;
    case "lucky_spinner":
      return <Dices className={cls} />;
    case "fresh_hunter":
      return <Tag className={cls} />;
    case "four_venues":
      return <Compass className={cls} />;
    case "courier_hero":
      return <HeartHandshake className={cls} />;
    case "streak_keeper":
      return <Flame className={cls} />;
  }
}

export function GamificationHub({
  summary,
  onSelectFaculty,
}: GamificationHubProps) {
  const maxLeaderboardPoints = Math.max(
    1,
    ...summary.leaderboard.map((row) => row.totalPoints)
  );
  const xpRemaining = summary.nextRank
    ? Math.max(0, summary.nextRank.minXp - summary.xp)
    : 0;

  return (
    <div className="space-y-5">
      {/* Rank + XP + Streak Hero Card */}
      <div className="bg-white border border-orange-200/70 rounded-3xl food-card p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-[#F05A28]">
              <Award className="w-3.5 h-3.5" />
              <span>{t("Кампус деңгейі және XP")}</span>
            </p>
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-full bg-[#231815] text-white text-xs font-mono font-bold">
                Lv.{summary.rank.level}
              </span>
              <h2 className="font-display text-lg sm:text-xl font-extrabold text-[#231815]">
                {t(summary.rank.title)}
              </h2>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-100/80 border border-amber-200 text-amber-900 text-xs font-bold">
              <Flame className="w-3.5 h-3.5 text-amber-600" />
              <span>
                {t("{days} күн стрик", { days: summary.state.streakDays })}
              </span>
            </span>
            <span className="px-3 py-1 rounded-full bg-orange-100 border border-orange-200 text-[#D94618] text-xs font-mono font-extrabold tabular-nums">
              {summary.xp} XP
            </span>
          </div>
        </div>

        {/* XP Bar */}
        <div className="space-y-1.5">
          <div className="h-3 w-full rounded-full bg-[#FFF3E6] overflow-hidden border border-orange-100">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#F05A28] via-[#FF7834] to-[#F59E0B] transition-all duration-500"
              style={{ width: `${summary.progressPercent}%` }}
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-stone-500">
            <span>
              {summary.nextRank
                ? t("Келесі деңгей: {title} ({remaining} XP қалды)", {
                    title: t(summary.nextRank.title),
                    remaining: xpRemaining,
                  })
                : t("Максималды деңгейге жеттіңіз!")}
            </span>
            <span className="font-mono font-semibold text-stone-700 tabular-nums">
              {t("Жетістіктер: {unlocked}/{total}", {
                unlocked: summary.unlockedCount,
                total: summary.totalAchievements,
              })}
            </span>
          </div>
        </div>

        {/* Activity Stats Strip */}
        <div className="grid grid-cols-3 gap-2 pt-1">
          <div className="rounded-2xl bg-[#FFF6EC] border border-orange-200/60 px-3 py-2.5 text-center">
            <p className="text-[11px] font-medium text-stone-600">
              {t("Авторлық сусын")}
            </p>
            <p className="text-sm font-mono font-extrabold text-[#231815] tabular-nums mt-0.5">
              {summary.state.customDrinksCreated}
            </p>
          </div>
          <div className="rounded-2xl bg-[#FFF6EC] border border-orange-200/60 px-3 py-2.5 text-center">
            <p className="text-[11px] font-medium text-stone-600">{t("Рулетка")}</p>
            <p className="text-sm font-mono font-extrabold text-[#231815] tabular-nums mt-0.5">
              {summary.state.rouletteSpins}
            </p>
          </div>
          <div className="rounded-2xl bg-[#FFF6EC] border border-orange-200/60 px-3 py-2.5 text-center">
            <p className="text-[11px] font-medium text-stone-600">
              {t("Курьерге рақмет")}
            </p>
            <p className="text-sm font-mono font-extrabold text-[#231815] tabular-nums mt-0.5">
              {summary.state.courierCheers}
            </p>
          </div>
        </div>
      </div>

      {/* Achievements Grid */}
      <div className="bg-white border border-orange-200/70 rounded-3xl food-card p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-base sm:text-lg font-extrabold text-[#231815]">
              {t("Кампус жетістіктері")}
            </h3>
            <p className="text-xs text-stone-500 mt-0.5">
              {t("Жетістіктерді ашып, факультетіңізге XP жинаңыз")}
            </p>
          </div>
          <span className="px-3 py-1 rounded-full bg-orange-100 text-[#D94618] text-xs font-mono font-bold tabular-nums">
            {summary.unlockedCount}/{summary.totalAchievements}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {summary.achievements.map((ach) => (
            <div
              key={ach.id}
              className={`rounded-2xl border p-3 flex items-start gap-3 transition-colors ${
                ach.unlocked
                  ? "bg-gradient-to-br from-emerald-50 to-teal-50/70 border-emerald-200 shadow-xs"
                  : "bg-[#FFF9F2] border-orange-200/60 opacity-85"
              }`}
            >
              <div
                className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                  ach.unlocked
                    ? "bg-emerald-500 text-white shadow-xs"
                    : "bg-orange-100 text-orange-500"
                }`}
              >
                <AchievementIcon id={ach.id} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-1.5">
                  <p className="text-xs font-bold text-[#231815] truncate">
                    {t(ach.title)}
                  </p>
                  {ach.unlocked ? (
                    <span className="inline-flex items-center gap-0.5 text-[10px] font-mono font-bold text-emerald-700 shrink-0">
                      <CheckCircle2 className="w-3 h-3" />+{ach.xp} XP
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-[10px] font-mono text-stone-500 shrink-0">
                      {ach.progressLabel ? (
                        <span>{ach.progressLabel}</span>
                      ) : (
                        <Lock className="w-3 h-3" />
                      )}
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-stone-500 mt-0.5 leading-snug">
                  {t(ach.description)}
                </p>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Faculty Battle Leaderboard */}
      <div className="bg-white border border-orange-200/70 rounded-3xl food-card p-5 sm:p-6 space-y-4">
        <div>
          <p className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-[#F05A28]">
            <Trophy className="w-3.5 h-3.5" />
            <span>{t("Факультеттер шайқасы")}</span>
          </p>
          <h3 className="font-display text-base sm:text-lg font-extrabold text-[#231815] mt-0.5">
            {t("Yessenov University мектептер рейтингі")}
          </h3>
          <p className="text-xs text-stone-500 mt-0.5">
            {t("Өз мектебіңізді таңдаңыз — сіздің барлық XP ортақ ұпайға қосылады")}
          </p>
        </div>

        {/* 1-click School Selector */}
        <div className="flex flex-wrap gap-1.5">
          {CAMPUS_FACULTIES.map((fac) => {
            const active = summary.state.facultyId === fac.id;
            return (
              <button
                key={fac.id}
                type="button"
                onClick={() => onSelectFaculty(fac.id)}
                className={`px-3.5 py-1.5 rounded-full border text-xs font-bold transition-colors cursor-pointer ${
                  active
                    ? "bg-[#F05A28] text-white border-[#F05A28] shadow-xs"
                    : "bg-[#FFF6EC] text-stone-700 border-orange-200/70 hover:border-orange-300"
                }`}
              >
                {t(fac.shortName)}
              </button>
            );
          })}
        </div>

        {/* Leaderboard Rows */}
        <div className="space-y-2.5">
          {summary.leaderboard.map((row) => {
            const widthPercent = Math.round(
              (row.totalPoints / maxLeaderboardPoints) * 100
            );
            const isLeader = row.rankIndex === 1;
            return (
              <div
                key={row.id}
                className={`rounded-2xl border p-3 space-y-1.5 ${
                  row.isUserFaculty
                    ? "bg-[#FFF3E6] border-orange-300"
                    : "bg-[#FFFBF5] border-orange-200/60"
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className={`w-6 h-6 rounded-lg flex items-center justify-center font-mono font-bold text-[11px] shrink-0 ${
                        isLeader
                          ? "bg-amber-400 text-[#231815]"
                          : "bg-white border border-orange-200/80 text-stone-700"
                      }`}
                    >
                      {isLeader ? "🏆" : `#${row.rankIndex}`}
                    </span>
                    <span className="font-bold text-[#231815] truncate">
                      {t(row.name)}
                    </span>
                    {row.isUserFaculty && (
                      <span className="px-2 py-0.5 rounded-full bg-[#F05A28] text-white text-[10px] font-bold shrink-0">
                        {t("Сіздің мектеп")}
                      </span>
                    )}
                  </div>
                  <span className="font-mono font-extrabold text-[#231815] tabular-nums shrink-0">
                    {row.totalPoints.toLocaleString("ru-RU")} pts
                  </span>
                </div>
                <div className="h-2.5 w-full rounded-full bg-white overflow-hidden border border-orange-100">
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{
                      width: `${widthPercent}%`,
                      backgroundColor: row.color,
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
