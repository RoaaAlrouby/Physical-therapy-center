import { useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "../utils/supabase-js";
import { normalizeArabic, normalizePhone } from "../utils/arabicMatch.js";
import DatePickerModal, { toIsoDate } from "../utils/DatePickerModal.jsx";
import {
  absentOn,
  addDays,
  buildCases,
  clinicDaysInRange,
  pastClinicDays,
  remaining,
  upcomingReminderDays,
} from "./attendance.js";
import "./AttendanceSheets.css";

const PAGE_SIZE_OPTIONS = [
  { value: "10", label: "١٠ سجلات", keywords: "10" },
  { value: "20", label: "٢٠ سجل", keywords: "20" },
  { value: "50", label: "٥٠ سجل", keywords: "50" },
];

const num = (v) => Number(v || 0).toLocaleString("ar-EG");

// Supabase بيرجع ١٠٠٠ صف بس في المرة
const fetchAll = async (table, columns) => {
  const rows = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase
      .from(table)
      .select(columns)
      .order("id")
      .range(from, from + 999);
    if (error) throw error;
    rows.push(...data);
    if (data.length < 1000) return rows;
  }
};

const formatDay = (date) =>
  date.toLocaleDateString("ar-EG", { weekday: "long" });

const formatDate = (date) =>
  date.toLocaleDateString("ar-EG", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });

const formatLabel = (date) =>
  date.toLocaleDateString("ar-EG", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });

// ملف بيفتح في Excel
const downloadCsv = (fileName, headers, mapRow, rows) => {
  const cell = (v) => {
    let text = String(v ?? "");
    if (/^[=+\-@]/.test(text)) text = `'${text}`;
    return `"${text.replace(/"/g, '""')}"`;
  };
  const phoneCell = (phone) =>
    /^\d+$/.test(phone || "") ? `="${phone}"` : cell(phone || "-");
  const lines = [
    headers.map(cell).join(","),
    ...rows.map((r) => mapRow(r, cell, phoneCell).join(",")),
  ];
  const url = URL.createObjectURL(
    new Blob(["\uFEFF" + lines.join("\r\n")], { type: "text/csv" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = `${fileName}.csv`;
  link.click();
  URL.revokeObjectURL(url);
};

const DAY_SEARCH_ALIASES = {
  0: "احد حد",
  1: "اثنين اتنين",
  2: "ثلاثاء تلات",
  3: "اربعاء اربع",
  5: "جمعة جمعه",
  6: "سبت",
};

// Dropdown مزودة ببحث داخلي لأي قائمة في شيت الحضور
function SearchableSelect({
  options,
  value,
  onChange,
  placeholder = "ابحث واختر...",
  searchPlaceholder = "ابحث...",
  ariaLabel,
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const rootRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    const onOutside = (event) => {
      if (rootRef.current && !rootRef.current.contains(event.target)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onOutside);
    return () => document.removeEventListener("mousedown", onOutside);
  }, [open]);

  const selected = options.find((opt) => opt.value === String(value));
  const filtered = useMemo(() => {
    const nq = normalizeArabic(query);
    const rawQ = query.trim().toLowerCase();
    if (!nq && !rawQ) return options;
    return options.filter((opt) => {
      // لو searchText متحدد نبحث فيه بس (مثلاً باليوم فقط بدون التاريخ)
      const targetText =
        opt.searchText !== undefined ? opt.searchText : opt.label;
      const matchArabic = nq && normalizeArabic(targetText).includes(nq);
      const matchKeywords =
        opt.searchText === undefined &&
        rawQ &&
        `${opt.label} ${opt.keywords || ""}`.toLowerCase().includes(rawQ);
      return matchArabic || matchKeywords;
    });
  }, [options, query]);

  return (
    <div className="as-combo" ref={rootRef}>
      <button
        type="button"
        className="as-combo-btn"
        aria-label={ariaLabel}
        aria-expanded={open}
        onClick={() => {
          setOpen((prev) => !prev);
          setQuery("");
        }}
      >
        <span>{selected?.label || placeholder}</span>
        <i aria-hidden="true">{open ? "▴" : "▾"}</i>
      </button>
      {open && (
        <div className="as-combo-menu">
          <input
            type="search"
            autoFocus
            className="as-combo-search"
            placeholder={searchPlaceholder}
            aria-label={`بحث في ${ariaLabel || "القائمة"}`}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <div className="as-combo-list" role="listbox">
            {filtered.length ? (
              filtered.map((opt) => (
                <button
                  type="button"
                  role="option"
                  aria-selected={opt.value === String(value)}
                  key={opt.value}
                  className={opt.value === String(value) ? "active" : ""}
                  onClick={() => {
                    onChange(opt.value);
                    setOpen(false);
                    setQuery("");
                  }}
                >
                  {opt.label}
                </button>
              ))
            ) : (
              <p className="as-combo-empty">لا توجد نتائج مطابقة</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function PaginationBar({ page, totalPages, totalItems, perPage, onPageChange }) {
  if (!totalItems) return null;
  const from = page * perPage + 1;
  const to = Math.min((page + 1) * perPage, totalItems);
  return (
    <div className="as-pagination">
      <span className="as-page-info">
        عرض {num(from)}–{num(to)} من {num(totalItems)} • صفحة {num(page + 1)} من{" "}
        {num(totalPages)}
      </span>
      <div className="as-page-btns">
        <button
          type="button"
          disabled={page === 0}
          onClick={() => onPageChange(page - 1)}
        >
          السابق
        </button>
        <button
          type="button"
          disabled={page >= totalPages - 1}
          onClick={() => onPageChange(page + 1)}
        >
          التالي
        </button>
      </div>
    </div>
  );
}

const buildWaMessage = (target) => {
  if (!target) return "";
  const name = target.name?.trim() || "حالتنا الكريمة";
  const hours = "مواعيد العمل: السبت والإثنين والأربعاء من ١١ صباحًا إلى ٥ مساءً.";
  if (target.type === "expected") {
    return `السلام عليكم أ/ ${name}، نذكّركم بموعد جلسة العلاج الطبيعي في مركز التقوى للعلاج الطبيعي والتخسيس. في انتظار تشريفكم.\n${hours}`;
  }
  return `السلام عليكم أ/ ${name}، لاحظنا غياب حضرتك عن جلسة العلاج الطبيعي يوم ${target.dayName} (${target.dateText}) في مركز التقوى للعلاج الطبيعي والتخسيس. نرجو أن تكون بخير، وفي انتظارك في الجلسة القادمة.\n${hours}`;
};

const formatWaUrl = (target) => {
  const digits = String(target?.phone || "").replace(/\D/g, "");
  if (!digits) return "";
  const intl = digits.startsWith("0") ? `2${digits}` : digits;
  const text = buildWaMessage(target);
  return `https://wa.me/${intl}${text ? `?text=${encodeURIComponent(text)}` : ""}`;
};

function PhoneTrigger({ phone, onOpen }) {
  if (!phone) return <span>-</span>;
  return (
    <button
      type="button"
      className="as-phone-btn"
      dir="ltr"
      onClick={onOpen}
    >
      {phone}
    </button>
  );
}

function PhoneChoiceModal({ target, onClose }) {
  if (!target) return null;
  const waUrl = formatWaUrl(target);

  return (
    <div
      className="as-modal-backdrop as-phone-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="خيارات التواصل"
      onClick={onClose}
    >
      <div className="as-modal as-phone-modal" onClick={(e) => e.stopPropagation()}>
        <button
          type="button"
          className="as-modal-close"
          aria-label="إغلاق"
          onClick={onClose}
        >
          ×
        </button>
        <h3>التواصل مع {target.name || "المريض"}</h3>
        <p className="as-modal-phone" dir="ltr">
          {target.phone}
        </p>
        <p className="fu-muted">اختاري طريقة التواصل المطلوبة:</p>
        <div className="as-phone-options">
          <a
            href={`tel:${target.phone}`}
            className="as-opt-call"
            onClick={onClose}
          >
            اتصال
          </a>
          {waUrl && (
            <a
              href={waUrl}
              target="_blank"
              rel="noreferrer"
              className="as-opt-wa"
              onClick={onClose}
            >
              واتساب
            </a>
          )}
        </div>
        <button type="button" className="as-modal-cancel" onClick={onClose}>
          إلغاء
        </button>
      </div>
    </div>
  );
}

function PatientDetailsModal({
  patient,
  absenceDays,
  onClose,
  onOpenPhone,
}) {
  if (!patient) return null;

  return (
    <div
      className="as-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={`تفاصيل ${patient.name}`}
      onClick={onClose}
    >
      <div className="as-modal as-details-modal" onClick={(e) => e.stopPropagation()}>
        <button
          type="button"
          className="as-modal-close"
          aria-label="إغلاق"
          onClick={onClose}
        >
          ×
        </button>
        <div className="as-details-head">
          <h3>{patient.name}</h3>
          <div className="as-details-phone">
            <span>رقم الهاتف:</span>
            <PhoneTrigger
              phone={patient.phone}
              onOpen={() =>
                onOpenPhone({
                  phone: patient.phone,
                  name: patient.name,
                  type: "absent",
                  dayName: patient.dayName,
                  dateText: patient.dateText,
                })
              }
            />
          </div>
        </div>

        <div className="as-sessions-summary">
          <div>
            <span>الجلسات التي أخذها</span>
            <strong>
              {num(patient.attended)} من {num(patient.total)} جلسة
            </strong>
          </div>
          <div>
            <span>الجلسات المتبقية</span>
            <strong>{num(patient.remaining)} جلسة</strong>
          </div>
        </div>

        <div className="as-details-days">
          <h4>أيام الغياب ({num(absenceDays.length)})</h4>
          {absenceDays.length ? (
            <ul className="as-days-list">
              {absenceDays.map((d) => (
                <li key={d.key}>
                  <b>{d.dayName}</b>
                  <span>{d.dateText}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="fu-muted">لا توجد أيام غياب مسجلة</p>
          )}
        </div>

        <button type="button" className="fu-button as-modal-done" onClick={onClose}>
          إغلاق
        </button>
      </div>
    </div>
  );
}

export default function AttendanceSheets({ refresh }) {
  const [cases, setCases] = useState(null);
  const [error, setError] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [selectedDay, setSelectedDay] = useState("");
  const [selectedExpectedDay, setSelectedExpectedDay] = useState("");
  const [absentQuery, setAbsentQuery] = useState("");
  const [expectedQuery, setExpectedQuery] = useState("");
  const [activeTab, setActiveTab] = useState("absent");
  const [perPage, setPerPage] = useState(10);
  const [page, setPage] = useState(0);
  const [expectedPage, setExpectedPage] = useState(0);
  const [detailsPatient, setDetailsPatient] = useState(null);
  const [phoneTarget, setPhoneTarget] = useState(null);
  const [activeDateModal, setActiveDateModal] = useState(null);
  const [today] = useState(() => new Date());

  useEffect(() => {
    Promise.all([
      fetchAll("patients", "id,name,phone,sessions_count,created_at"),
      fetchAll("follow_up_sessions", "id,patient_id,total_sessions,created_at"),
    ])
      .then(([patients, sessions]) => {
        setCases(buildCases(patients, sessions));
        setError("");
      })
      .catch((failed) => setError(failed.message));
  }, [refresh]);

  const dayOptions = useMemo(() => {
    const clinicDays = pastClinicDays(today);
    return [
      { value: "", label: "كل الأيام", searchText: "كل الأيام" },
      ...clinicDays.map((d) => {
        const iso = toIsoDate(d);
        const dayName = formatDay(d);
        const dateText = formatDate(d);
        return {
          value: iso,
          label: `${dayName} — ${dateText}`,
          searchText: `${dayName} ${DAY_SEARCH_ALIASES[d.getDay()] || ""}`,
        };
      }),
    ];
  }, [today]);

  const upcomingDayOptions = useMemo(() => {
    return upcomingReminderDays(today).map((d) => {
      const iso = toIsoDate(d);
      const dayName = formatDay(d);
      const dateText = formatDate(d);
      return {
        value: iso,
        label: `${dayName} — ${dateText}`,
        searchText: `${dayName} ${DAY_SEARCH_ALIASES[d.getDay()] || ""}`,
      };
    });
  }, [today]);

  const absences = useMemo(() => {
    if (!cases) return [];
    const days = clinicDaysInRange(fromDate, toDate, today).filter(
      (d) => selectedDay === "" || toIsoDate(d) === selectedDay,
    );
    const list = [];
    for (const day of days) {
      const dayTime = day.getTime();
      const dayName = formatDay(day);
      const dateText = formatDate(day);
      const matches = cases
        .filter((c) => absentOn(c, day))
        .sort((a, b) => a.name.localeCompare(b.name, "ar"));
      for (const c of matches) {
        list.push({
          key: `${c.id}-${dayTime}`,
          patientId: c.id,
          name: c.name,
          phone: c.phone,
          dayName,
          dateText,
          attended: c.days.length,
          total: c.total,
          remaining: remaining(c),
        });
      }
    }
    return list;
  }, [cases, fromDate, toDate, selectedDay, today]);

  const patientAbsences = useMemo(() => {
    const map = new Map();
    for (const row of absences) {
      if (!map.has(row.patientId)) map.set(row.patientId, []);
      map.get(row.patientId).push({
        key: row.key,
        dayName: row.dayName,
        dateText: row.dateText,
      });
    }
    return map;
  }, [absences]);

  const expectedRows = useMemo(
    () => (cases ? cases.filter((c) => remaining(c) > 0) : []),
    [cases],
  );

  const matchesSearch = (item, query) => {
    const nq = normalizeArabic(query);
    const pq = normalizePhone(query);
    if (!nq && !pq) return true;
    const matchName = nq && normalizeArabic(item.name).includes(nq);
    const matchPhone = pq && normalizePhone(item.phone).includes(pq);
    return Boolean(matchName || matchPhone);
  };

  const filteredAbsences = useMemo(
    () =>
      absentQuery.trim()
        ? absences.filter((row) => matchesSearch(row, absentQuery))
        : absences,
    [absences, absentQuery],
  );

  const filteredExpected = useMemo(
    () =>
      expectedQuery.trim()
        ? expectedRows.filter((c) => matchesSearch(c, expectedQuery))
        : expectedRows,
    [expectedRows, expectedQuery],
  );

  if (error) {
    return (
      <p className="fu-message" role="alert">
        {error}
      </p>
    );
  }
  if (!cases) {
    return (
      <div className="fu-card as-loading" role="status">
        <p className="fu-muted">جاري تحميل بيانات الحضور والغياب...</p>
      </div>
    );
  }

  const hasFilters = Boolean(
    fromDate || toDate || selectedDay !== "" || absentQuery.trim(),
  );
  const totalPages = Math.max(Math.ceil(filteredAbsences.length / perPage), 1);
  const currentPage = Math.min(page, totalPages - 1);
  const pagedAbsences = filteredAbsences.slice(
    currentPage * perPage,
    (currentPage + 1) * perPage,
  );

  const expectedTotalPages = Math.max(
    Math.ceil(filteredExpected.length / perPage),
    1,
  );
  const currentExpectedPage = Math.min(expectedPage, expectedTotalPages - 1);
  const pagedExpected = filteredExpected.slice(
    currentExpectedPage * perPage,
    (currentExpectedPage + 1) * perPage,
  );

  const clearFilters = () => {
    setFromDate("");
    setToDate("");
    setSelectedDay("");
    setAbsentQuery("");
    setPage(0);
  };

  const activeExpectedIso =
    selectedExpectedDay || upcomingDayOptions[0]?.value || toIsoDate(today);
  const selectedReminderDate = new Date(`${activeExpectedIso}T00:00:00`);
  const targetClinicDay = addDays(selectedReminderDate, 1);
  const isTomorrowSelected = activeExpectedIso === toIsoDate(today);

  return (
    <div className="as-grid">
      <div className="as-tabs-bar" role="tablist" aria-label="أقسام شيت الحضور">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "absent"}
          className={activeTab === "absent" ? "active" : ""}
          onClick={() => setActiveTab("absent")}
        >
          سجل الغياب
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "expected"}
          className={activeTab === "expected" ? "active" : ""}
          onClick={() => setActiveTab("expected")}
        >
          الحضور المتوقع
        </button>
      </div>

      {activeTab === "absent" && (
        <section className="fu-card as-card">
        <div className="fu-row-head">
          <div>
            <h2>شيت الغياب</h2>
            <p className="fu-muted as-sub">
              جميع حالات الغياب مرتبة من الأحدث إلى الأقدم
            </p>
          </div>
          <span className="fu-badge">
            {num(filteredAbsences.length)} حالة غياب
          </span>
        </div>

        <div className="as-filters">
          <label className="as-search-field">
            <span>بحث بالاسم أو الهاتف</span>
            <input
              type="search"
              placeholder="اكتبي الاسم أو رقم الهاتف..."
              aria-label="بحث بالاسم أو رقم الهاتف في شيت الغياب"
              value={absentQuery}
              onChange={(e) => {
                setAbsentQuery(e.target.value);
                setPage(0);
              }}
            />
          </label>
          <div className="as-filter-field">
            <span>من تاريخ</span>
            <button
              type="button"
              className="as-date-trigger"
              onClick={() => setActiveDateModal("from")}
            >
              <span>
                {fromDate
                  ? formatDate(new Date(`${fromDate}T00:00:00`))
                  : "اختر التاريخ"}
              </span>
              <i aria-hidden="true">📅</i>
            </button>
          </div>
          <div className="as-filter-field">
            <span>إلى تاريخ</span>
            <button
              type="button"
              className="as-date-trigger"
              onClick={() => setActiveDateModal("to")}
            >
              <span>
                {toDate
                  ? formatDate(new Date(`${toDate}T00:00:00`))
                  : "اختر التاريخ"}
              </span>
              <i aria-hidden="true">📅</i>
            </button>
          </div>
          <div className="as-filter-field">
            <span>اليوم</span>
            <SearchableSelect
              options={dayOptions}
              value={selectedDay}
              ariaLabel="فلتر اليوم"
              placeholder="كل الأيام"
              searchPlaceholder="ابحث باليوم..."
              onChange={(val) => {
                setSelectedDay(val);
                setPage(0);
              }}
            />
          </div>
          <div className="as-filter-field">
            <span>عدد السجلات</span>
            <SearchableSelect
              options={PAGE_SIZE_OPTIONS}
              value={String(perPage)}
              ariaLabel="عدد السجلات في الصفحة"
              onChange={(val) => {
                setPerPage(Number(val));
                setPage(0);
                setExpectedPage(0);
              }}
            />
          </div>
          {hasFilters && (
            <button
              type="button"
              className="as-clear-btn"
              onClick={clearFilters}
            >
              مسح الفلاتر
            </button>
          )}
        </div>

        {pagedAbsences.length ? (
          <>
            <div className="as-scroll">
              <table className="as-absent-table">
                <thead>
                  <tr>
                    <th>الاسم</th>
                    <th>اليوم</th>
                    <th>تاريخ الغياب</th>
                    <th>رقم الهاتف</th>
                    <th>الجلسات المتبقية</th>
                  </tr>
                </thead>
                <tbody>
                  {pagedAbsences.map((row) => (
                    <tr key={row.key}>
                      <td data-label="الاسم">
                        <div className="as-patient-cell">
                          <span className="as-patient-name">{row.name}</span>
                          <button
                            type="button"
                            className="as-details-btn"
                            onClick={() => setDetailsPatient(row)}
                          >
                            إظهار التفاصيل
                          </button>
                        </div>
                      </td>
                      <td data-label="اليوم">{row.dayName}</td>
                      <td data-label="تاريخ الغياب">{row.dateText}</td>
                      <td data-label="رقم الهاتف">
                        <PhoneTrigger
                          phone={row.phone}
                          onOpen={() =>
                            setPhoneTarget({
                              phone: row.phone,
                              name: row.name,
                              type: "absent",
                              dayName: row.dayName,
                              dateText: row.dateText,
                            })
                          }
                        />
                      </td>
                      <td data-label="الجلسات المتبقية">
                        <span className="as-rem-pill">
                          {num(row.remaining)}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <PaginationBar
              page={currentPage}
              totalPages={totalPages}
              totalItems={filteredAbsences.length}
              perPage={perPage}
              onPageChange={setPage}
            />

            <button
              type="button"
              className="fu-button"
              onClick={() =>
                downloadCsv(
                  `absent-${today.toLocaleDateString("en-CA")}`,
                  [
                    "الاسم",
                    "اليوم",
                    "تاريخ الغياب",
                    "رقم الهاتف",
                    "الجلسات المتبقية",
                  ],
                  (r, cell, phoneCell) => [
                    cell(r.name),
                    cell(r.dayName),
                    cell(r.dateText),
                    phoneCell(r.phone),
                    cell(r.remaining),
                  ],
                  filteredAbsences,
                )
              }
            >
              تحميل الشيت
            </button>
          </>
        ) : (
          <div className="as-empty">
            <p className="fu-muted">
              {hasFilters
                ? "لا توجد حالات غياب مطابقة للفلاتر المحددة"
                : "لا توجد حالات غياب مسجلة"}
            </p>
            {hasFilters && (
              <button
                type="button"
                className="as-clear-btn"
                onClick={clearFilters}
              >
                عرض كل حالات الغياب
              </button>
            )}
          </div>
        )}
        </section>
      )}

      {activeTab === "expected" && (
        <section className="fu-card as-card">
          <div className="fu-row-head">
            <div>
              <h2>
                {isTomorrowSelected
                  ? `الحضور المتوقع — ${formatLabel(targetClinicDay)}`
                  : `الحضور المتوقع — ${formatLabel(targetClinicDay)}`}
              </h2>
              <p className="fu-muted as-sub">
                اختاري الجمعة أو الثلاثاء أو الأحد لعرض الحالات المتوقع حضورها في اليوم التالي.
              </p>
            </div>
            <span className="fu-badge">
              {num(filteredExpected.length)} حالات
            </span>
          </div>

          <div className="as-expected-controls">
            <label className="as-search-field">
              <span>بحث بالاسم أو الهاتف</span>
              <input
                type="search"
                placeholder="اكتبي الاسم أو رقم الهاتف..."
                aria-label="بحث بالاسم أو رقم الهاتف في الحضور المتوقع"
                value={expectedQuery}
                onChange={(e) => {
                  setExpectedQuery(e.target.value);
                  setExpectedPage(0);
                }}
              />
            </label>
            <div className="as-filter-field">
              <span>اختاري اليوم</span>
              <SearchableSelect
                options={upcomingDayOptions}
                value={activeExpectedIso}
                ariaLabel="اختيار اليوم القادم"
                placeholder="اختاري اليوم..."
                searchPlaceholder="ابحث باليوم..."
                onChange={(val) => {
                  setSelectedExpectedDay(val);
                  setExpectedPage(0);
                }}
              />
            </div>
          </div>

          {pagedExpected.length ? (
            <>
              <div className="as-scroll">
                <table className="as-expected-table">
                  <thead>
                    <tr>
                      <th>الاسم</th>
                      <th>رقم الهاتف</th>
                      <th>الجلسات المتبقية</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pagedExpected.map((c) => (
                      <tr key={c.id}>
                        <td data-label="الاسم">{c.name}</td>
                        <td data-label="رقم الهاتف">
                          <PhoneTrigger
                            phone={c.phone}
                            onOpen={() =>
                              setPhoneTarget({
                                phone: c.phone,
                                name: c.name,
                                type: "expected",
                                dayName: formatDay(targetClinicDay),
                                dateText: formatDate(targetClinicDay),
                              })
                            }
                          />
                        </td>
                        <td data-label="الجلسات المتبقية">
                          <span className="as-rem-pill">
                            {num(remaining(c))}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <PaginationBar
                page={currentExpectedPage}
                totalPages={expectedTotalPages}
                totalItems={filteredExpected.length}
                perPage={perPage}
                onPageChange={setExpectedPage}
              />

              <button
                type="button"
                className="fu-button"
                onClick={() =>
                  downloadCsv(
                    `expected-${toIsoDate(targetClinicDay)}`,
                    ["الاسم", "رقم الهاتف", "الجلسات المتبقية"],
                    (c, cell, phoneCell) => [
                      cell(c.name),
                      phoneCell(c.phone),
                      cell(remaining(c)),
                    ],
                    filteredExpected,
                  )
                }
              >
                تحميل الشيت
              </button>
            </>
          ) : (
            <p className="fu-muted">
              {expectedQuery.trim()
                ? "لا توجد حالات مطابقة للبحث"
                : "لا توجد حالات"}
            </p>
          )}
        </section>
      )}

      <PatientDetailsModal
        patient={detailsPatient}
        absenceDays={
          detailsPatient
            ? patientAbsences.get(detailsPatient.patientId) || []
            : []
        }
        onClose={() => setDetailsPatient(null)}
        onOpenPhone={setPhoneTarget}
      />

      <PhoneChoiceModal
        target={phoneTarget}
        onClose={() => setPhoneTarget(null)}
      />

      {activeDateModal && (
        <DatePickerModal
          title={activeDateModal === "from" ? "من تاريخ" : "إلى تاريخ"}
          value={activeDateModal === "from" ? fromDate : toDate}
          min={activeDateModal === "to" ? fromDate || undefined : undefined}
          max={
            activeDateModal === "from"
              ? toDate || toIsoDate(today)
              : toIsoDate(today)
          }
          onSelect={(iso) => {
            if (activeDateModal === "from") setFromDate(iso);
            else setToDate(iso);
            setPage(0);
          }}
          onClose={() => setActiveDateModal(null)}
        />
      )}
    </div>
  );
}
