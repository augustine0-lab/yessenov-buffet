import { useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  Clock,
  ExternalLink,
  Loader2,
  QrCode,
  ShieldCheck,
  X,
} from "lucide-react";
import { t } from "../i18n";
import type { KaspiQrInfo, Order } from "../data/menu";

interface KaspiQrModalProps {
  order: Order | null;
  onClose: () => void;
  onPaymentConfirmed: (order: Order) => void;
}

/** Deterministic 25x25 QR-style visual matrix with standard finder/alignment patterns. */
function buildQrMatrix(seedText: string): boolean[][] {
  const size = 25;
  const matrix: Array<Array<boolean | null>> = Array.from(
    { length: size },
    () => Array<boolean | null>(size).fill(null)
  );

  const setCell = (r: number, c: number, val: boolean) => {
    const row = matrix[r];
    if (row && c >= 0 && c < size) {
      row[c] = val;
    }
  };
  const getCell = (r: number, c: number): boolean | null =>
    matrix[r]?.[c] ?? null;

  function placeFinder(top: number, left: number) {
    for (let r = -1; r <= 7; r++) {
      for (let c = -1; c <= 7; c++) {
        const rr = top + r;
        const cc = left + c;
        if (rr < 0 || rr >= size || cc < 0 || cc >= size) continue;
        if (r === -1 || r === 7 || c === -1 || c === 7) {
          setCell(rr, cc, false);
        } else if (
          r === 0 ||
          r === 6 ||
          c === 0 ||
          c === 6 ||
          (r >= 2 && r <= 4 && c >= 2 && c <= 4)
        ) {
          setCell(rr, cc, true);
        } else {
          setCell(rr, cc, false);
        }
      }
    }
  }

  placeFinder(0, 0);
  placeFinder(0, size - 7);
  placeFinder(size - 7, 0);

  // Alignment pattern (5x5 at 16,16)
  for (let r = 0; r < 5; r++) {
    for (let c = 0; c < 5; c++) {
      const rr = 16 + r;
      const cc = 16 + c;
      setCell(
        rr,
        cc,
        r === 0 || r === 4 || c === 0 || c === 4 || (r === 2 && c === 2)
      );
    }
  }

  // Timing patterns
  for (let i = 8; i <= size - 9; i++) {
    if (getCell(6, i) === null) setCell(6, i, i % 2 === 0);
    if (getCell(i, 6) === null) setCell(i, 6, i % 2 === 0);
  }

  // Deterministic bit stream from seedText
  let hash = 2166136261;
  for (let i = 0; i < seedText.length; i++) {
    hash ^= seedText.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }

  let state = hash >>> 0;
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (getCell(r, c) !== null) continue;
      state ^= state << 13;
      state ^= state >>> 17;
      state ^= state << 5;
      setCell(r, c, (state & 1) === 1);
    }
  }

  return matrix.map((row) => row.map(Boolean));
}

function QrCodeSvg({ value }: { value: string }) {
  const matrix = useMemo(() => buildQrMatrix(value), [value]);
  const size = matrix.length;
  return (
    <svg
      viewBox={`0 0 ${size + 2} ${size + 2}`}
      className="w-48 h-48 mx-auto rounded-2xl bg-white p-2 border border-orange-200/80 shadow-xs"
      role="img"
      aria-label="Kaspi QR"
    >
      <rect width={size + 2} height={size + 2} fill="#FFFFFF" />
      {matrix.map((row, r) =>
        row.map((dark, c) =>
          dark ? (
            <rect
              key={`${r}-${c}`}
              x={c + 1}
              y={r + 1}
              width={1}
              height={1}
              fill="#231815"
            />
          ) : null
        )
      )}
    </svg>
  );
}

export function KaspiQrModal({
  order,
  onClose,
  onPaymentConfirmed,
}: KaspiQrModalProps) {
  const [qrInfo, setQrInfo] = useState<KaspiQrInfo | null>(null);
  const [loading, setLoading] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(15 * 60);

  useEffect(() => {
    if (!order) return;
    let active = true;
    setLoading(true);
    setError(null);
    setSecondsLeft(15 * 60);

    fetch(`/api/orders/${encodeURIComponent(order.id)}/kaspi-qr`)
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) {
          throw new Error(t(data.error || "") || t("Kaspi QR жүктелмеді."));
        }
        if (active) setQrInfo(data as KaspiQrInfo);
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : t("Kaspi QR жүктелмеді."));
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [order]);

  useEffect(() => {
    if (!order || qrInfo?.paymentStatus === "paid") return;
    const id = setInterval(() => {
      setSecondsLeft((s) => Math.max(0, s - 1));
    }, 1000);
    return () => clearInterval(id);
  }, [order, qrInfo?.paymentStatus]);

  useEffect(() => {
    if (!order) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [order, onClose]);

  if (!order) return null;

  const isPaid =
    qrInfo?.paymentStatus === "paid" || order.paymentStatus === "paid";
  const mins = Math.floor(secondsLeft / 60);
  const secs = secondsLeft % 60;

  async function handleConfirmPayment() {
    if (!order || !qrInfo) return;
    setConfirming(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/orders/${encodeURIComponent(order.id)}/confirm-payment`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ kaspiRef: qrInfo.kaspiRef }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        throw new Error(
          t(data.error || "") || t("Төлемді растау мүмкін болмады.")
        );
      }
      const updated = data.order as Order;
      setQrInfo((prev) =>
        prev
          ? {
              ...prev,
              paymentStatus: "paid",
              paidAt: updated.paidAt,
            }
          : prev
      );
      onPaymentConfirmed(updated);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : t("Төлемді растау мүмкін болмады.")
      );
    } finally {
      setConfirming(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#231815]/60 backdrop-blur-[2px] p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={t("Kaspi QR арқылы төлеу")}
    >
      <div
        className="bg-white w-full max-w-md rounded-3xl border border-orange-200/80 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="bg-[#F14635] text-white px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <QrCode className="w-5 h-5" />
            <div>
              <h2 className="font-display text-base font-bold leading-tight">
                {t("Kaspi QR арқылы төлеу")}
              </h2>
              <p className="text-xs text-white/90">
                #{order.id} · {qrInfo?.merchantName || "Yessenov Buffet"}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("Жабу")}
            className="w-8 h-8 rounded-full hover:bg-white/20 flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5 text-center">
          {loading ? (
            <div className="py-12 flex flex-col items-center gap-3 text-stone-500">
              <Loader2 className="w-7 h-7 animate-spin text-[#F14635]" />
              <span className="text-sm">{t("Kaspi QR дайындалуда...")}</span>
            </div>
          ) : isPaid ? (
            <div className="py-6 space-y-4">
              <div className="w-14 h-14 mx-auto rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center">
                <CheckCircle2 className="w-8 h-8" />
              </div>
              <div>
                <h3 className="font-display text-lg font-extrabold text-[#231815]">
                  {t("Төлем сәтті расталды!")}
                </h3>
                <p className="mt-1 text-sm text-stone-600">
                  {t("Тапсырыс #{id} бойынша {amount} ₸ төленді.", {
                    id: order.id,
                    amount: (qrInfo?.amount ?? order.total).toLocaleString(
                      "ru-RU"
                    ),
                  })}
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="w-full py-2.5 px-4 rounded-full btn-juicy text-white text-sm font-extrabold cursor-pointer"
              >
                {t("Тапсырысқа оралу")}
              </button>
            </div>
          ) : (
            <>
              <div>
                <p className="text-xs text-stone-500">{t("Төлем сомасы")}</p>
                <p className="font-mono tabular-nums text-3xl font-extrabold text-[#231815] mt-0.5">
                  {(qrInfo?.amount ?? order.total).toLocaleString("ru-RU")} ₸
                </p>
              </div>

              {qrInfo && <QrCodeSvg value={qrInfo.payUrl} />}

              <div className="bg-[#FFF6EC] border border-orange-200/80 rounded-2xl px-4 py-3 text-xs space-y-1">
                <div className="flex items-center justify-between text-stone-600">
                  <span>{t("Төлем коды:")}</span>
                  <span className="font-mono font-bold text-[#231815]">
                    {qrInfo?.kaspiRef}
                  </span>
                </div>
                <div className="flex items-center justify-between text-stone-600">
                  <span className="inline-flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5 text-[#F14635]" />
                    <span>{t("QR жарамдылығы:")}</span>
                  </span>
                  <span className="font-mono tabular-nums font-bold text-[#231815]">
                    {String(mins).padStart(2, "0")}:
                    {String(secs).padStart(2, "0")}
                  </span>
                </div>
              </div>

              {qrInfo && (
                <a
                  href={qrInfo.payUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-[#F14635] hover:underline"
                >
                  <span>{t("Kaspi.kz қосымшасында ашу")}</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}

              {error && (
                <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-2xl px-3 py-2">
                  {error}
                </p>
              )}

              <div className="space-y-2 pt-1">
                <button
                  type="button"
                  disabled={confirming || !qrInfo}
                  onClick={() => void handleConfirmPayment()}
                  className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 rounded-full bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-sm font-bold cursor-pointer transition-colors"
                >
                  {confirming ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <ShieldCheck className="w-4 h-4" />
                  )}
                  <span>{t("Төлемді растау (Kaspi демо)")}</span>
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="w-full py-2 px-4 rounded-full border border-orange-200/80 text-xs font-bold text-[#231815] hover:bg-[#FFF6EC] cursor-pointer transition-colors"
                >
                  {t("Кейінірек төлеймін")}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
