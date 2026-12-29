import { useMemo, useState } from "react";
import { normalizeArabic } from "../utils/arabicMatch.js";
import DatePickerModal, {
  formatArabicDate,
  toIsoDate,
} from "../utils/DatePickerModal.jsx";
import "./AdminStats.css";

const PER_PAGE = 5;
const num = (v) => Number(v || 0).toLocaleString("ar-EG");

const ICONS = {
  people:
    "M9 4a3.5 3.5 0 1 0 0 7a3.5 3.5 0 0 0 0-7 M3 20a6 6 0 0 1 12 0 M16 5a3 3 0 0 1 0 6 M18 14a5 5 0 0 1 3 5",
  man: "M10 9a5.5 5.5 0 1 0 0 11a5.5 5.5 0 0 0 0-11 M14 10.5l6-6 M15 4h5v5",
  woman: "M12 3a6 6 0 1 0 0 12a6 6 0 0 0 0-12 M12 15v7 M9 19h6",
  search: "M11 4a7 7 0 1 0 0 14a7 7 0 0 0 0-14 M20 20l-4-4",
  download: "M12 4v11 M7 11l5 5l5-5 M5 20h14",
};

const Icon = ({ name }) => (
  <svg className="db-icon" viewBox="0 0 24 24" aria-hidden="true">
    <path d={ICONS[name]} />
  </svg>
);

// تصدير Excel CSV
const exportCsv = (column, rows) => {
  const cell = (v) => {
    let text = String(v);
    if (/^[=+\-@]/.test(text)) text = `'${text}`;
    return `"${text.replace(/"/g, '""')}"`;
  };
  const lines = [
    ["الترتيب", column, "عدد الحالات"],
    ...rows.map((r) => [r.rank, r.name, r.count]),
  ].map((line) => line.map(cell).join(","));
  const url = URL.createObjectURL(
    new Blob(["\uFEFF" + lines.join("\r\n")], { type: "text/csv" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = `${column}.csv`;
  link.click();
  URL.revokeObjectURL(url);
};

// كارت Bar Chart أفقي لكل فئة (الصف: الترتيب | الاسم | الشريط | العدد) مع بحث وPagination وتصدير
function BarCategoryCard({ title, subtitle, badge, column, items }) {
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(0);

  const totalCount = useMemo(
    () => items.reduce((sum, [, count]) => sum + count, 0),
    [items],
  );
  const maxCount = items[0]?.[1] || 1;

  const rows = useMemo(
    () =>
      items.map(([name, count]) => ({
        name,
        count,
        rank: items.findIndex(([, c]) => c === count) + 1,
      })),
    [items],
  );

  const nq = normalizeArabic(query);
  const filtered = useMemo(
    () =>
      nq
        ? rows.filter((r) => normalizeArabic(r.name).includes(nq))
        : rows,
    [rows, nq],
  );

  const pages = Math.max(Math.ceil(filtered.length / PER_PAGE), 1);
  const current = Math.min(page, pages - 1);
  const from = current * PER_PAGE;
  const shown = filtered.slice(from, from + PER_PAGE);

  return (
    <section className="db-card db-bar-card">
      <header className="db-card-head">
        <div>
          <h3>{title}</h3>
          <p>{subtitle}</p>
        </div>
        <div className="db-card-actions">
          <span className="db-pill">
            {num(totalCount)} {badge}
          </span>
          <button
            type="button"
            className="db-export"
            onClick={() => exportCsv(column, filtered)}
            disabled={!filtered.length}
            aria-label={`تصدير ${title}`}
          >
            <Icon name="download" /> تصدير
          </button>
        </div>
      </header>

      <label className="db-search">
        <Icon name="search" />
        <input
          type="search"
          aria-label={`بحث في ${title}`}
          placeholder={`ابحث في ${title}...`}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setPage(0);
          }}
        />
      </label>

      {shown.length ? (
        <ul className="db-bars">
          {shown.map((r) => {
            const width = Math.max(
              Math.round((r.count / maxCount) * 100),
              r.count ? 8 : 0,
            );
            const isTop = r.rank === 1 && r.count > 0;
            return (
              <li className={isTop ? "is-top" : ""} key={r.name}>
                <em className="db-rank">{num(r.rank)}</em>
                <b className="db-bar-name" title={r.name}>
                  {r.name}
                </b>
                <div className="db-bar-track" aria-hidden="true">
                  <i style={{ width: `${width}%` }} />
                </div>
                <strong className="db-bar-num">{num(r.count)}</strong>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="db-empty">لا توجد بيانات مطابقة</p>
      )}

      <footer className="db-card-foot">
        <span>
          عرض {num(filtered.length ? from + 1 : 0)}–{num(from + shown.length)} من{" "}
          {num(filtered.length)}
        </span>
        <div className="db-pager">
          <button
            type="button"
            aria-label="السابق"
            disabled={current === 0}
            onClick={() => setPage(current - 1)}
          >
            ›
          </button>
          <button
            type="button"
            aria-label="التالي"
            disabled={current >= pages - 1}
            onClick={() => setPage(current + 1)}
          >
            ‹
          </button>
        </div>
      </footer>
    </section>
  );
}

// رسم بياني لتدفق المرضى عبر الوقت (مع زر تراكمي / يومي + Tooltip)
function PatientsTimelineChart({ patients }) {
  const [cumulative, setCumulative] = useState(false);
  const [hovered, setHovered] = useState(null);

  const series = useMemo(() => {
    const byDay = new Map();
    patients.forEach((p) => {
      if (!p.created_at) return;
      const d = new Date(p.created_at);
      if (Number.isNaN(d.getTime())) return;
      const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      byDay.set(iso, (byDay.get(iso) || 0) + 1);
    });
    const sorted = [...byDay.entries()].sort((a, b) => a[0].localeCompare(b[0]));
    let running = 0;
    return sorted.map(([iso, count]) => {
      running += count;
      const d = new Date(`${iso}T00:00:00`);
      return {
        iso,
        short: d.toLocaleDateString("ar-EG", { day: "numeric", month: "short" }),
        full: d.toLocaleDateString("ar-EG", {
          day: "numeric",
          month: "long",
          year: "numeric",
        }),
        daily: count,
        total: running,
        value: cumulative ? running : count,
      };
    });
  }, [patients, cumulative]);

  const width = 560;
  const height = 210;
  const padX = 28;
  const padTop = 22;
  const padBottom = 30;
  const plotW = width - padX * 2;
  const plotH = height - padTop - padBottom;
  const maxVal = Math.max(...series.map((s) => s.value), 1);

  const points = series.map((s, idx) => {
    const x =
      series.length > 1
        ? padX + (idx / (series.length - 1)) * plotW
        : padX + plotW / 2;
    const y = padTop + plotH - (s.value / maxVal) * plotH;
    return { ...s, x, y };
  });

  const polyline = points.map((p) => `${p.x},${p.y}`).join(" ");
  const area =
    points.length > 1
      ? `${points[0].x},${padTop + plotH} ${polyline} ${points.at(-1).x},${padTop + plotH}`
      : "";

  const ticks = [0, 0.5, 1].map((ratio) => ({
    y: padTop + plotH - ratio * plotH,
    label: num(Math.round(ratio * maxVal)),
  }));

  const labelStep = Math.max(Math.ceil(points.length / 6), 1);

  return (
    <section className="db-card db-timeline">
      <header className="db-card-head">
        <div>
          <h3>تدفق تسجيل المرضى</h3>
          <p>
            {cumulative
              ? "الإجمالي التراكمي للحالات المسجلة عبر الوقت"
              : "عدد الحالات المسجلة يوميًا حسب التاريخ"}
          </p>
        </div>
        <div className="db-card-actions">
          {points.length > 0 && (
            <span className="db-pill">الذروة: {num(maxVal)}</span>
          )}
          <div className="db-mode-switch" role="group" aria-label="نمط عرض المخطط">
            <button
              type="button"
              aria-pressed={!cumulative}
              className={!cumulative ? "active" : ""}
              onClick={() => setCumulative(false)}
            >
              يومي
            </button>
            <button
              type="button"
              aria-pressed={cumulative}
              className={cumulative ? "active" : ""}
              onClick={() => setCumulative(true)}
            >
              تراكمي
            </button>
          </div>
        </div>
      </header>

      {points.length ? (
        <div className="db-chart-wrap">
          <svg
            viewBox={`0 0 ${width} ${height}`}
            role="img"
            aria-label="مخطط تسجيل المرضى عبر الوقت"
          >
            <defs>
              <linearGradient id="dbAreaGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#176c5c" stopOpacity="0.28" />
                <stop offset="100%" stopColor="#176c5c" stopOpacity="0.01" />
              </linearGradient>
            </defs>

            {ticks.map((t) => (
              <g key={t.y}>
                <line
                  x1={padX}
                  x2={width - padX}
                  y1={t.y}
                  y2={t.y}
                  stroke="#e8efea"
                  strokeDasharray="3 3"
                />
                <text
                  x={padX - 6}
                  y={t.y + 4}
                  textAnchor="end"
                  fontSize="10"
                  fill="#7c8f88"
                >
                  {t.label}
                </text>
              </g>
            ))}

            {area && <polygon points={area} fill="url(#dbAreaGrad)" />}
            {points.length > 1 && (
              <polyline
                points={polyline}
                fill="none"
                stroke="#176c5c"
                strokeWidth="2.6"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            )}

            {points.map((p, idx) => (
              <g
                key={p.iso}
                tabIndex="0"
                aria-label={`${p.full}: ${num(p.value)} حالة`}
                onMouseEnter={() => setHovered(idx)}
                onMouseLeave={() => setHovered(null)}
                onFocus={() => setHovered(idx)}
                onBlur={() => setHovered(null)}
                onClick={() => setHovered((prev) => (prev === idx ? null : idx))}
                style={{ cursor: "pointer", outline: "none" }}
              >
                <circle cx={p.x} cy={p.y} r="13" fill="transparent" />
                {hovered === idx && (
                  <circle cx={p.x} cy={p.y} r="9" fill="#176c5c22" />
                )}
                <circle
                  cx={p.x}
                  cy={p.y}
                  r={hovered === idx ? 5.5 : 3.5}
                  fill={hovered === idx ? "#163a30" : "#fff"}
                  stroke="#176c5c"
                  strokeWidth="2.2"
                />
                {(idx % labelStep === 0 || idx === points.length - 1) && (
                  <text
                    x={p.x}
                    y={height - 8}
                    textAnchor="middle"
                    fontSize="10"
                    fill="#6d817a"
                  >
                    {p.short}
                  </text>
                )}
              </g>
            ))}

            {points[hovered] &&
              (() => {
                const p = points[hovered];
                const boxW = 148;
                const boxH = cumulative ? 48 : 38;
                const boxX = Math.min(
                  Math.max(p.x - boxW / 2, padX),
                  width - padX - boxW,
                );
                const boxY = p.y > boxH + 22 ? p.y - (boxH + 12) : p.y + 12;
                return (
                  <g pointerEvents="none">
                    <line
                      x1={p.x}
                      x2={p.x}
                      y1={padTop}
                      y2={padTop + plotH}
                      stroke="#176c5c55"
                      strokeDasharray="3 3"
                    />
                    <rect
                      x={boxX}
                      y={boxY}
                      width={boxW}
                      height={boxH}
                      rx="9"
                      fill="#163a30"
                    />
                    <text
                      x={boxX + boxW / 2}
                      y={boxY + 15}
                      textAnchor="middle"
                      fontSize="10"
                      fill="#dce8e1"
                    >
                      {p.full}
                    </text>
                    <text
                      x={boxX + boxW / 2}
                      y={boxY + 30}
                      textAnchor="middle"
                      fontSize="11.5"
                      fontWeight="700"
                      fill="#fff"
                    >
                      {cumulative
                        ? `الإجمالي: ${num(p.total)} حالة`
                        : `${num(p.daily)} حالة مسجلة`}
                    </text>
                    {cumulative && (
                      <text
                        x={boxX + boxW / 2}
                        y={boxY + 42}
                        textAnchor="middle"
                        fontSize="9"
                        fill="#b8d4c5"
                      >
                        تسجيل اليوم: {num(p.daily)}
                      </text>
                    )}
                  </g>
                );
              })()}
          </svg>
        </div>
      ) : (
        <p className="db-empty">لا توجد تواريخ مسجلة لعرض المخطط</p>
      )}
    </section>
  );
}

export default function AdminStats({ patients, nurses, ranked }) {
  const [genderFilter, setGenderFilter] = useState("all");
  const [periodFilter, setPeriodFilter] = useState("all");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [activeDateModal, setActiveDateModal] = useState(null);
  const [today] = useState(() => new Date());

  // تصفية المرضى حسب الفلاتر المختارة
  const filteredPatients = useMemo(() => {
    const cutoff =
      periodFilter === "7"
        ? new Date(today.getTime() - 7 * 86400000)
        : periodFilter === "30"
          ? new Date(today.getTime() - 30 * 86400000)
          : periodFilter === "month"
            ? new Date(today.getFullYear(), today.getMonth(), 1)
            : null;
    const fromStart = fromDate ? new Date(`${fromDate}T00:00:00`) : null;
    const toEnd = toDate ? new Date(`${toDate}T23:59:59.999`) : null;

    return patients.filter((p) => {
      if (genderFilter !== "all") {
        const g = normalizeArabic(p.gender);
        const target = normalizeArabic(genderFilter === "men" ? "ذكر" : "أنثى");
        if (g !== target) return false;
      }
      if (cutoff || fromStart || toEnd) {
        if (!p.created_at) return false;
        const d = new Date(p.created_at);
        if (Number.isNaN(d.getTime())) return false;
        if (cutoff && d < cutoff) return false;
        if (fromStart && d < fromStart) return false;
        if (toEnd && d > toEnd) return false;
      }
      return true;
    });
  }, [patients, genderFilter, periodFilter, fromDate, toDate, today]);

  const menCount = useMemo(
    () =>
      filteredPatients.filter(
        (p) => normalizeArabic(p.gender) === normalizeArabic("ذكر"),
      ).length,
    [filteredPatients],
  );
  const womenCount = useMemo(
    () =>
      filteredPatients.filter(
        (p) => normalizeArabic(p.gender) === normalizeArabic("أنثى"),
      ).length,
    [filteredPatients],
  );

  // كل التمريض المسجلين يظهروا حتى لو لسه صفر
  const nursingItems = useMemo(() => {
    const counts = new Map(nurses.map((n) => [n.name.trim(), 0]));
    filteredPatients.forEach((p) => {
      const name = p.nursing_name?.trim();
      if (name) counts.set(name, (counts.get(name) || 0) + 1);
    });
    return [...counts].sort((a, b) => b[1] - a[1]);
  }, [nurses, filteredPatients]);

  const addressItems = useMemo(
    () => ranked(filteredPatients, "address"),
    [filteredPatients, ranked],
  );
  const complaintItems = useMemo(
    () => ranked(filteredPatients, "complaint"),
    [filteredPatients, ranked],
  );
  const doctorItems = useMemo(
    () =>
      ranked(
        filteredPatients.filter((p) => p.doctor_name),
        "doctor_name",
      ),
    [filteredPatients, ranked],
  );

  const gendersTotal = menCount + womenCount;
  const menShare = gendersTotal ? Math.round((menCount / gendersTotal) * 100) : 0;
  const womenShare = gendersTotal ? 100 - menShare : 0;

  const hasFilters =
    genderFilter !== "all" ||
    periodFilter !== "all" ||
    Boolean(fromDate || toDate);

  const todayIso = toIsoDate(today);

  return (
    <div className="db">
      {/* شريط الفلاتر التفاعلي */}
      <section className="db-card db-toolbar" aria-label="تصفية الإحصائيات">
        <label className="db-select-field">
          <span>الجنس</span>
          <select
            aria-label="فلتر الجنس"
            value={genderFilter}
            onChange={(e) => setGenderFilter(e.target.value)}
          >
            <option value="all">الكل</option>
            <option value="men">الرجال</option>
            <option value="women">السيدات</option>
          </select>
        </label>

        <label className="db-select-field">
          <span>الفترة</span>
          <select
            aria-label="فلتر الفترة"
            value={periodFilter}
            onChange={(e) => {
              setPeriodFilter(e.target.value);
              if (e.target.value !== "all") {
                setFromDate("");
                setToDate("");
              }
            }}
          >
            <option value="all">كل الفترات</option>
            <option value="7">آخر ٧ أيام</option>
            <option value="30">آخر ٣٠ يوم</option>
            <option value="month">هذا الشهر</option>
          </select>
        </label>

        <div className="db-select-field">
          <span>من تاريخ</span>
          <button
            type="button"
            className="db-date-trigger"
            onClick={() => setActiveDateModal("from")}
          >
            <span>{fromDate ? formatArabicDate(fromDate) : "اختر التاريخ"}</span>
            <i aria-hidden="true">📅</i>
          </button>
        </div>

        <div className="db-select-field">
          <span>إلى تاريخ</span>
          <button
            type="button"
            className="db-date-trigger"
            onClick={() => setActiveDateModal("to")}
          >
            <span>{toDate ? formatArabicDate(toDate) : "اختر التاريخ"}</span>
            <i aria-hidden="true">📅</i>
          </button>
        </div>

        {hasFilters && (
          <button
            type="button"
            className="db-reset"
            onClick={() => {
              setGenderFilter("all");
              setPeriodFilter("all");
              setFromDate("");
              setToDate("");
            }}
          >
            إعادة تعيين
          </button>
        )}
        <span className="db-scope-badge">
          يعرض {num(filteredPatients.length)} من {num(patients.length)} حالة
        </span>
      </section>

      {/* شريط المؤشرات الرئيسية (KPIs) */}
      <section className="db-kpis">
        <article className="db-card db-kpi">
          <div className="db-kpi-body">
            <span>إجمالي المرضى</span>
            <strong>{num(filteredPatients.length)}</strong>
            <small>إجمالي الحالات المطابقة</small>
          </div>
          <i>
            <Icon name="people" />
          </i>
        </article>
        <article className="db-card db-kpi">
          <div className="db-kpi-body">
            <span>عدد الرجال</span>
            <strong>{num(menCount)}</strong>
            <small>{num(menShare)}٪ من الحالات</small>
          </div>
          <i>
            <Icon name="man" />
          </i>
        </article>
        <article className="db-card db-kpi">
          <div className="db-kpi-body">
            <span>عدد السيدات</span>
            <strong>{num(womenCount)}</strong>
            <small>{num(womenShare)}٪ من الحالات</small>
          </div>
          <i>
            <Icon name="woman" />
          </i>
        </article>
      </section>

      {/* صف الرسوم البيانية: تدفق المرضى + توزيع الجنس */}
      <div className="db-charts-row">
        <PatientsTimelineChart patients={filteredPatients} />

        <section className="db-card db-donut">
          <header className="db-card-head">
            <div>
              <h3>توزيع المرضى</h3>
              <p>النسبة بين الرجال والسيدات</p>
            </div>
          </header>
          <div className="db-ring">
            <svg viewBox="0 0 120 120" aria-hidden="true">
              <circle className="track" cx="60" cy="60" r="46" />
              {menShare > 0 && (
                <circle
                  className="men"
                  cx="60"
                  cy="60"
                  r="46"
                  pathLength="100"
                  strokeDasharray={`${menShare} ${100 - menShare}`}
                />
              )}
              {womenShare > 0 && (
                <circle
                  className="women"
                  cx="60"
                  cy="60"
                  r="46"
                  pathLength="100"
                  strokeDasharray={`${womenShare} ${100 - womenShare}`}
                  strokeDashoffset={-menShare}
                />
              )}
            </svg>
            <div>
              <strong>{num(filteredPatients.length)}</strong>
              <small>مريض</small>
            </div>
          </div>
          <ul className="db-legend">
            <li>
              <i className="men" />
              <span>الرجال</span>
              <b>{num(menCount)}</b>
              <small>{num(menShare)}٪</small>
            </li>
            <li>
              <i className="women" />
              <span>السيدات</span>
              <b>{num(womenCount)}</b>
              <small>{num(womenShare)}٪</small>
            </li>
          </ul>
        </section>
      </div>

      {/* شبكة التصنيفات الأربعة بنظام Bar Charts أفقية */}
      <div className="db-bars-grid">
        <BarCategoryCard
          title="الأطباء الأكثر إحالة"
          subtitle="حسب عدد الحالات المحوَّلة من كل دكتور"
          badge="إحالة"
          column="الدكتور"
          items={doctorItems}
        />
        <BarCategoryCard
          title="التمريض الأكثر مشاركة"
          subtitle="حسب عدد الحالات التي شارك فيها كل فرد تمريض"
          badge="حالة"
          column="اسم التمريض"
          items={nursingItems}
        />
        <BarCategoryCard
          title="الشكاوى الأكثر تكراراً"
          subtitle="حسب عدد الشكاوى والتشخيصات المسجلة"
          badge="شكوى"
          column="الشكوى"
          items={complaintItems}
        />
        <BarCategoryCard
          title="الأماكن الأكثر تسجيلاً للحالات"
          subtitle="حسب عدد الحالات المحوَّلة من كل منطقة"
          badge="حالة"
          column="المكان"
          items={addressItems}
        />
      </div>

      {activeDateModal && (
        <DatePickerModal
          title={activeDateModal === "from" ? "من تاريخ" : "إلى تاريخ"}
          value={activeDateModal === "from" ? fromDate : toDate}
          min={activeDateModal === "to" ? fromDate || undefined : undefined}
          max={
            activeDateModal === "from" ? toDate || todayIso : todayIso
          }
          onSelect={(iso) => {
            if (activeDateModal === "from") setFromDate(iso);
            else setToDate(iso);
            setPeriodFilter("all");
          }}
          onClose={() => setActiveDateModal(null)}
        />
      )}
    </div>
  );
}
