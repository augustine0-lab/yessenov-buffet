import { useEffect, useState } from "react";
import { Star } from "lucide-react";
import { t } from "../i18n";
import type { Review } from "../data/menu";

export function Stars({ value, size = "w-3.5 h-3.5" }: { value: number; size?: string }) {
  return (
    <span className="inline-flex items-center gap-0.5" aria-label={`${value} / 5`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Star
          key={n}
          className={`${size} ${
            n <= Math.round(value) ? "fill-amber-400 text-amber-400" : "text-stone-300"
          }`}
        />
      ))}
    </span>
  );
}

function readName(): string {
  try {
    return localStorage.getItem("silo-name") || "";
  } catch {
    return "";
  }
}

/** Reviews list + "leave a review" form for one dish. */
export function DishReviews({
  dishId,
  defaultAuthor,
  onPosted,
}: {
  dishId: string;
  defaultAuthor?: string;
  onPosted: () => void;
}) {
  const [reviews, setReviews] = useState<Review[]>([]);
  const [author, setAuthor] = useState(
    () => defaultAuthor?.trim() || readName()
  );
  const [rating, setRating] = useState(0);
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!author.trim() && defaultAuthor?.trim()) {
      setAuthor(defaultAuthor.trim());
    }
  }, [defaultAuthor, author]);

  async function load() {
    try {
      const res = await fetch(`/api/menu/${encodeURIComponent(dishId)}/reviews`);
      if (res.ok) setReviews((await res.json()).reviews);
    } catch {
      // ignore: reviews are optional
    }
  }

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dishId]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (rating === 0) {
      setError(t("Бағаны 1-ден 5-ке дейін таңдаңыз."));
      return;
    }
    setBusy(true);
    try {
      const res = await fetch(`/api/menu/${encodeURIComponent(dishId)}/reviews`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ author, rating, text }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(t(data.error || "") || t("Пікір жіберілмеді."));
      try {
        localStorage.setItem("silo-name", author);
      } catch {
        // ignore
      }
      setRating(0);
      setText("");
      await load();
      onPosted();
    } catch (err) {
      setError(err instanceof Error ? err.message : t("Пікір жіберілмеді."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-6 pt-5 border-t border-orange-100">
      <h3 className="text-xs font-bold text-[#231815] mb-3">
        {t("Пікірлер")} ({reviews.length})
      </h3>

      {reviews.length === 0 ? (
        <p className="text-sm text-stone-500">{t("Әзірге пікір жоқ. Бірінші болыңыз!")}</p>
      ) : (
        <ul className="space-y-3 max-h-48 overflow-y-auto pr-1">
          {reviews.map((r) => (
            <li key={r.id} className="text-sm">
              <div className="flex items-center gap-2">
                <span className="font-bold text-[#231815]">{r.author}</span>
                <Stars value={r.rating} />
                <span className="text-xs text-stone-400">
                  {new Date(r.createdAt).toLocaleDateString("ru-RU")}
                </span>
              </div>
              {r.text && <p className="mt-0.5 text-stone-600">{r.text}</p>}
            </li>
          ))}
        </ul>
      )}

      <form onSubmit={submit} className="mt-4 space-y-2.5">
        <div className="flex items-center gap-1" role="radiogroup" aria-label={t("Баға")}>
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              type="button"
              role="radio"
              aria-checked={rating === n}
              aria-label={`${n}`}
              onClick={() => setRating(n)}
              className="p-0.5 cursor-pointer"
            >
              <Star
                className={`w-6 h-6 ${
                  n <= rating ? "fill-amber-400 text-amber-400" : "text-stone-300 hover:text-amber-300"
                }`}
              />
            </button>
          ))}
        </div>
        <input
          value={author}
          onChange={(e) => setAuthor(e.target.value)}
          placeholder={t("Атыңыз")}
          required
          maxLength={40}
          className="w-full px-3.5 py-2 text-sm bg-[#FFF6EC] border border-orange-200/80 rounded-2xl focus:outline-none focus:bg-white focus:border-[#F05A28]"
        />
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={t("Пікіріңіз (міндетті емес)")}
          maxLength={300}
          rows={2}
          className="w-full px-3.5 py-2 text-sm bg-[#FFF6EC] border border-orange-200/80 rounded-2xl focus:outline-none focus:bg-white focus:border-[#F05A28]"
        />
        {error && <p className="text-xs text-red-700">{error}</p>}
        <button
          type="submit"
          disabled={busy}
          className="px-5 py-2 text-sm font-bold text-[#F05A28] border border-[#F05A28]/35 rounded-full hover:bg-[#F05A28] hover:text-white disabled:opacity-50 cursor-pointer transition-colors"
        >
          {t("Пікір қалдыру")}
        </button>
      </form>
    </div>
  );
}
