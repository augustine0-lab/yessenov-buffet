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
      <div className="bg-white border border-stone-200 rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-[#6B1D2F]">
              <Award className="w-3.5 h-3.5" />
              <span>{t("Кампус деңгейі және XP")}</span>
            </p>
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-lg bg-[#181416] text-white text-xs font-mono font-bold">
                Lv.{summary.rank.level}
              </span>
              <h2 className="font-display text-lg sm:text-xl font-bold text-[#181416]">
                {t(summary.rank.title)}
              </h2>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-xs font-bold">
              <Flame className="w-3.5 h-3.5 text-amber-600" />
              <span>
                {t("{days} күн стрик", { days: summary.state.streakDays })}
              </span>
            </span>
            <span className="px-3 py-1 rounded-full bg-[#6B1D2F]/10 border border-[#6B1D2F]/20 text-[#6B1D2F] text-xs font-mono font-extrabold tabular-nums">
              {summary.xp} XP
            </span>
          </div>
        </div>

        {/* XP Bar */}
        <div className="space-y-1.5">
          <div className="h-2.5 w-full rounded-full bg-stone-100 overflow-hidden">
            <div
              className="h-full rounded-full bg-[#6B1D2F] transition-all duration-500"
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
          <div className="rounded-xl bg-[#F7F5F4] border border-stone-200/80 px-3 py-2 text-center">
            <p className="text-[11px] text-stone-500">
              {t("Авторлық сусын")}
            </p>
            <p className="text-sm font-mono font-bold text-[#181416] tabular-nums mt-0.5">
              {summary.state.customDrinksCreated}
            </p>
          </div>
          <div className="rounded-xl bg-[#F7F5F4] border border-stone-200/80 px-3 py-2 text-center">
            <p className="text-[11px] text-stone-500">{t("Рулетка")}</p>
            <p className="text-sm font-mono font-bold text-[#181416] tabular-nums mt-0.5">
              {summary.state.rouletteSpins}
            </p>
          </div>
          <div className="rounded-xl bg-[#F7F5F4] border border-stone-200/80 px-3 py-2 text-center">
            <p className="text-[11px] text-stone-500">
              {t("Курьерге рақмет")}
            </p>
            <p className="text-sm font-mono font-bold text-[#181416] tabular-nums mt-0.5">
              {summary.state.courierCheers}
            </p>
          </div>
        </div>
      </div>

      {/* Achievements Grid */}
      <div className="bg-white border border-stone-200 rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-base sm:text-lg font-bold text-[#181416]">
              {t("Кампус жетістіктері")}
            </h3>
            <p className="text-xs text-stone-500 mt-0.5">
              {t("Жетістіктерді ашып, факультетіңізге XP жинаңыз")}
            </p>
          </div>
          <span className="px-2.5 py-1 rounded-full bg-stone-100 text-stone-700 text-xs font-mono font-bold tabular-nums">
            {summary.unlockedCount}/{summary.totalAchievements}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {summary.achievements.map((ach) => (
            <div
              key={ach.id}
              className={`rounded-xl border p-3 flex items-start gap-3 transition-colors ${
                ach.unlocked
                  ? "bg-emerald-50/70 border-emerald-200"
                  : "bg-[#F7F5F4] border-stone-200 opacity-85"
              }`}
            >
              <div
                className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                  ach.unlocked
                    ? "bg-emerald-600 text-white"
                    : "bg-stone-200 text-stone-500"
                }`}
              >
                <AchievementIcon id={ach.id} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-1.5">
                  <p className="text-xs font-bold text-[#181416] truncate">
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
      <div className="bg-white border border-stone-200 rounded-2xl p-5 sm:p-6 space-y-4">
        <div>
          <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-[#6B1D2F]">
            <Trophy className="w-3.5 h-3.5" />
            <span>{t("Факультеттер шайқасы")}</span>
          </p>
          <h3 className="font-display text-base sm:text-lg font-bold text-[#181416] mt-0.5">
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
                className={`px-3 py-1.5 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
                  active
                    ? "bg-[#6B1D2F] text-white border-[#6B1D2F]"
                    : "bg-[#F7F5F4] text-stone-700 border-stone-200 hover:border-stone-300"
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
                className={`rounded-xl border p-3 space-y-1.5 ${
                  row.isUserFaculty
                    ? "bg-[#FAF5F6] border-[#6B1D2F]/40"
                    : "bg-[#F7F5F4] border-stone-200/80"
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className={`w-6 h-6 rounded-lg flex items-center justify-center font-mono font-bold text-[11px] shrink-0 ${
                        isLeader
                          ? "bg-amber-400 text-[#181416]"
                          : "bg-white border border-stone-200 text-stone-700"
                      }`}
                    >
                      {isLeader ? "🏆" : `#${row.rankIndex}`}
                    </span>
                    <span className="font-semibold text-[#181416] truncate">
                      {t(row.name)}
                    </span>
                    {row.isUserFaculty && (
                      <span className="px-2 py-0.5 rounded-full bg-[#6B1D2F] text-white text-[10px] font-bold shrink-0">
                        {t("Сіздің мектеп")}
                      </span>
                    )}
                  </div>
                  <span className="font-mono font-bold text-[#181416] tabular-nums shrink-0">
                    {row.totalPoints.toLocaleString("ru-RU")} pts
                  </span>
                </div>
                <div className="h-2 w-full rounded-full bg-white overflow-hidden">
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
