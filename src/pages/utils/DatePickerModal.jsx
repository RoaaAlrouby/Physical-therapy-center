import { useMemo, useState } from "react";
import "./DatePickerModal.css";

const WEEKDAYS_SHORT = ["ح", "ن", "ث", "ر", "خ", "ج", "س"];
const num = (v) => Number(v || 0).toLocaleString("ar-EG");

export const toIsoDate = (date) => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
};

export const formatArabicDate = (iso) => {
  if (!iso) return "";
  const parsed = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleDateString("ar-EG", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
};

export default function DatePickerModal({
  title,
  value,
  min,
  max,
  onSelect,
  onClose,
}) {
  const [todayIso] = useState(() => toIsoDate(new Date()));

  const initialDate = useMemo(() => {
    const base = value || max || todayIso;
    const parsed = new Date(`${base}T00:00:00`);
    return Number.isNaN(parsed.getTime()) ? new Date() : parsed;
  }, [value, max, todayIso]);

  const [viewYear, setViewYear] = useState(() => initialDate.getFullYear());
  const [viewMonth, setViewMonth] = useState(() => initialDate.getMonth());

  const firstDayOfWeek = new Date(viewYear, viewMonth, 1).getDay();
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const monthLabel = new Date(viewYear, viewMonth, 1).toLocaleDateString(
    "ar-EG",
    { month: "long", year: "numeric" },
  );

  const shiftMonth = (step) => {
    const next = new Date(viewYear, viewMonth + step, 1);
    setViewYear(next.getFullYear());
    setViewMonth(next.getMonth());
  };

  const isDisabled = (iso) =>
    Boolean((min && iso < min) || (max && iso > max));

  const cells = [];
  for (let i = 0; i < firstDayOfWeek; i += 1) cells.push(null);
  for (let day = 1; day <= daysInMonth; day += 1) {
    const iso = toIsoDate(new Date(viewYear, viewMonth, day));
    cells.push({ day, iso, disabled: isDisabled(iso) });
  }

  return (
    <div
      className="dp-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={onClose}
    >
      <div className="dp-modal" onClick={(e) => e.stopPropagation()}>
        <button
          type="button"
          className="dp-close"
          aria-label="إغلاق"
          onClick={onClose}
        >
          ×
        </button>
        <h3>{title}</h3>
        <div className="dp-nav">
          <button
            type="button"
            aria-label="الشهر السابق"
            onClick={() => shiftMonth(-1)}
          >
            ‹
          </button>
          <strong>{monthLabel}</strong>
          <button
            type="button"
            aria-label="الشهر التالي"
            onClick={() => shiftMonth(1)}
          >
            ›
          </button>
        </div>

        <div className="dp-grid dp-weekdays" aria-hidden="true">
          {WEEKDAYS_SHORT.map((w) => (
            <span key={w}>{w}</span>
          ))}
        </div>

        <div className="dp-grid">
          {cells.map((cell, idx) =>
            cell ? (
              <button
                type="button"
                key={cell.iso}
                disabled={cell.disabled}
                className={[
                  "dp-day",
                  cell.iso === value ? "selected" : "",
                  cell.iso === todayIso ? "today" : "",
                ]
                  .filter(Boolean)
                  .join(" ")}
                onClick={() => {
                  onSelect(cell.iso);
                  onClose();
                }}
              >
                {num(cell.day)}
              </button>
            ) : (
              <span key={`empty-${idx}`} />
            ),
          )}
        </div>

        <div className="dp-actions">
          <button
            type="button"
            className="dp-secondary"
            disabled={isDisabled(todayIso)}
            onClick={() => {
              onSelect(todayIso);
              onClose();
            }}
          >
            اليوم
          </button>
          <button
            type="button"
            className="dp-secondary"
            disabled={!value}
            onClick={() => {
              onSelect("");
              onClose();
            }}
          >
            مسح
          </button>
        </div>
      </div>
    </div>
  );
}
