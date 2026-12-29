import { useEffect, useRef, useState } from "react";
import "./DoctorPage.css";
import "./DoctorTable.css";
import { supabase } from "../utils/supabase-js";
import {
  normalizeArabic,
  normalizePhone,
  nutritionCaseKey,
} from "../utils/arabicMatch.js";
import DoctorNotes from "../DoctorNotes/DoctorNotes.jsx";
import DoctorReports from "./DoctorReports.jsx";
import logo from "../../assets/image.png";

const PATHS = {
  search: "M11 4a7 7 0 1 0 0 14a7 7 0 1 0 0-14 M20 20l-4-4",
  calendar: "M5 6h14v14H5z M5 10h14 M9 4v4 M15 4v4",
  clock: "M12 4a8 8 0 1 0 0 16a8 8 0 1 0 0-16 M12 8v4l3 2",
  file: "M7 3h7l4 4v14H7z M14 3v4h4 M10 12h5 M10 16h5",
};

const Icon = ({ name }) => (
  <svg className="dc-icon" viewBox="0 0 24 24" aria-hidden="true">
    <path d={PATHS[name]} />
  </svg>
);

// التقارير ممكن تكون نص JSON أو array
const parseReports = (value) => {
  if (!value) return [];
  try {
    const parsed = typeof value === "string" ? JSON.parse(value) : value;
    return Array.isArray(parsed) ? parsed : [parsed];
  } catch {
    return [value];
  }
};

function DoctorPage({ onLogout }) {
  const [query, setQuery] = useState("");
  const [patients, setPatients] = useState([]);
  const [nutritionPatients, setNutritionPatients] = useState([]);
  const [selected, setSelected] = useState(null);
  const [error, setError] = useState("");
  const [loadError, setLoadError] = useState("");
  const searchId = useRef(0);
  const chooseId = useRef(0);

  const search = async (value) => {
    const id = ++searchId.current;
    const term = value.trim().replace(/[,()%]/g, "");
    if (!term) {
      setPatients([]);
      setNutritionPatients([]);
      setError("");
      return;
    }
    const filter = `name.ilike.%${term}%,phone.ilike.%${term}%`;
    const [main, nutrition] = await Promise.all([
      supabase
        .from("patients")
        .select("*")
        .or(filter)
        .order("created_at", { ascending: false }),
      supabase
        .from("nutrition_visits")
        .select("name,phone")
        .or(filter)
        .order("created_at", { ascending: false }),
    ]);
    // نتجاهل الرد القديم
    if (id !== searchId.current) return;
    setPatients(main.data || []);
    setNutritionPatients([
      ...new Map(
        (nutrition.data || []).map((p) => [nutritionCaseKey(p), p]),
      ).values(),
    ]);
    setError(main.error?.message || nutrition.error?.message || "");
  };

  useEffect(() => {
    const timer = setTimeout(() => search(query), 250);
    return () => clearTimeout(timer);
  }, [query]);

  // بيانات الجلسات لأي مريض
  const loadSessions = (patientId) =>
    supabase
      .from("follow_up_sessions")
      .select("session_number,total_sessions,created_at")
      .eq("patient_id", patientId)
      .order("created_at", { ascending: false })
      .limit(1);

  const choosePatient = async (patient) => {
    const id = ++chooseId.current;
    setLoadError("");
    setSelected(null);
    const { data, error: failed } = await loadSessions(patient.id);
    if (id !== chooseId.current) return;
    setLoadError(failed?.message || "");
    setSelected({
      key: `patient-${patient.id}`,
      patient,
      session: data?.[0] || null,
      visits: null,
    });
  };

  const chooseNutrition = async (person) => {
    const id = ++chooseId.current;
    setLoadError("");
    setSelected(null);
    const targetPhone = normalizePhone(person.phone);
    const targetName = normalizeArabic(person.name);
    const [visits, match] = await Promise.all([
      supabase
        .from("nutrition_visits")
        .select(
          "id,name,phone,weight,waist,chest,thigh,session_type,diet_system,created_at",
        )
        .eq("phone", person.phone)
        .order("created_at", { ascending: true }),
      // علشان ملاحظات ملفه التاني تظهر كمان (مع تجاهل اختلاف الهمزات والمسافات)
      supabase.from("patients").select("*").eq("phone", person.phone),
    ]);
    if (id !== chooseId.current) return;
    setLoadError((visits.error || match.error)?.message || "");
    const matchedVisits = (visits.data || []).filter(
      (v) =>
        normalizePhone(v.phone) === targetPhone &&
        normalizeArabic(v.name) === targetName,
    );
    const matchedPatient =
      (match.data || []).find(
        (p) =>
          normalizePhone(p.phone) === targetPhone &&
          normalizeArabic(p.name) === targetName,
      ) || null;
    setSelected({
      key: `nutrition-${nutritionCaseKey(person)}`,
      person,
      patient: matchedPatient,
      visits: matchedVisits,
    });
  };

  const updateReports = (patientId, value) => {
    const apply = (p) => (p?.id === patientId ? { ...p, reports: value } : p);
    setPatients((list) => list.map(apply));
    setSelected((s) => s && { ...s, patient: apply(s.patient) });
  };

  const patient = selected?.patient;
  const session = selected?.session;
  const reports = parseReports(patient?.reports);
  const current = session
    ? `${session.session_number} من ${session.total_sessions}`
    : "لم تسجل بعد";
  const remaining = session
    ? Math.max(
        Number(session.total_sessions) - Number(session.session_number),
        0,
      )
    : Number(patient?.sessions_count) || 0;

  const stats = [
    { label: "الجلسة الحالية", value: current, icon: "calendar", tone: "" },
    {
      label: "الجلسات المتبقية",
      value: remaining,
      icon: "clock",
      tone: "warm",
    },
    { label: "التقارير", value: reports.length, icon: "file", tone: "blue" },
  ];

  return (
    <main className="dc-page" dir="rtl">
      <header className="dc-top">
        <div className="dc-wrap">
          <div className="dc-brand">
            <img src={logo} alt="مركز التقوى" />
            <div>
              <b>مركز التقوى</b>
              <small>للعلاج الطبيعي والتخسيس</small>
            </div>
          </div>
          <button type="button" className="dc-logout" onClick={onLogout}>
            تسجيل الخروج
          </button>
        </div>
      </header>

      <div className="dc-wrap">
        <section className="dc-hero">
          <h1>صفحة الدكتور</h1>
          <p>ابحث عن المريض وراجع بياناته وتقاريره وملاحظات المتابعة.</p>
        </section>

        <div className="dc-layout">
          <div className="dc-main">
            {loadError && <p className="dc-error">{loadError}</p>}

            {!selected ? (
              <section className="dc-card dc-empty">
                <h2>لم يتم اختيار مريض</h2>
                <p className="dc-muted">
                  ابحث بالاسم أو رقم الهاتف ثم اختر المريض من النتائج.
                </p>
              </section>
            ) : (
              <>
                {!selected.visits && (
                  <div className="dc-stats">
                    {stats.map((s) => (
                      <section className="dc-card dc-stat" key={s.label}>
                        <i className={s.tone}>
                          <Icon name={s.icon} />
                        </i>
                        <div>
                          <b>{s.label}</b>
                          <p>{s.value}</p>
                        </div>
                      </section>
                    ))}
                  </div>
                )}

                {patient && !selected.visits && (
                  <section className="dc-card">
                    <h2>{patient.name}</h2>
                    <dl className="dc-details">
                      <div>
                        <dt>الهاتف</dt>
                        <dd>{patient.phone || "-"}</dd>
                      </div>
                      <div>
                        <dt>السن</dt>
                        <dd>{patient.age || "-"}</dd>
                      </div>
                      <div>
                        <dt>اسم التمريض</dt>
                        <dd>{patient.nursing_name || "-"}</dd>
                      </div>
                      <div>
                        <dt>العنوان</dt>
                        <dd>{patient.address || "-"}</dd>
                      </div>
                      <div className="full">
                        <dt>التشخيص</dt>
                        <dd>{patient.complaint || "-"}</dd>
                      </div>
                    </dl>
                  </section>
                )}

                {selected.visits && (
                  <section className="dc-card">
                    <h2>متابعة التغذية — {selected.person.name}</h2>
                    <div className="nutrition-table">
                      <table>
                        <thead>
                          <tr>
                            <th>التاريخ</th>
                            <th>الوزن</th>
                            <th>محيط البطن</th>
                            <th>محيط الصدر</th>
                            <th>محيط الفخذ</th>
                            <th>نوع الجلسة</th>
                            <th>نظام المتابعة</th>
                          </tr>
                        </thead>
                        <tbody>
                          {selected.visits.map((v) => (
                            <tr key={v.id}>
                              <td data-label="التاريخ">
                                {new Date(v.created_at).toLocaleDateString(
                                  "ar-EG",
                                )}
                              </td>
                              <td data-label="الوزن">{v.weight}</td>
                              <td data-label="محيط البطن">{v.waist}</td>
                              <td data-label="محيط الصدر">{v.chest}</td>
                              <td data-label="محيط الفخذ">{v.thigh}</td>
                              <td data-label="نوع الجلسة">
                                {v.session_type || "-"}
                              </td>
                              <td data-label="نظام المتابعة">
                                {v.diet_system || "-"}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </section>
                )}

                {!selected.visits && (
                  <>
                    {patient && (
                      <DoctorReports
                        key={patient.id}
                        patient={patient}
                        reports={reports}
                        onChange={(value) => updateReports(patient.id, value)}
                      />
                    )}
                  </>
                )}

                <DoctorNotes
                  key={selected.key}
                  patient={patient}
                  person={selected.person || patient}
                />
              </>
            )}
          </div>

          <aside className="dc-card dc-side">
            <h2>البحث عن مريض</h2>
            <p className="dc-muted">ابحث باسم المريض أو رقم الهاتف.</p>
            <div className="dc-search">
              <Icon name="search" />
              <input
                aria-label="البحث باسم المريض أو رقم الهاتف"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="اكتب الاسم أو رقم الهاتف"
              />
            </div>
            {error && <p className="dc-error">{error}</p>}
            <div className="dc-results">
              {patients.map((p) => (
                <button
                  type="button"
                  key={p.id}
                  className={
                    selected?.key === `patient-${p.id}` ? "active" : ""
                  }
                  onClick={() => choosePatient(p)}
                >
                  <b>{p.name}</b>
                  <small>{p.phone || "بدون هاتف"}</small>
                </button>
              ))}
              {nutritionPatients.map((p) => {
                const key = `nutrition-${nutritionCaseKey(p)}`;
                return (
                  <button
                    type="button"
                    key={key}
                    className={selected?.key === key ? "active" : ""}
                    onClick={() => chooseNutrition(p)}
                  >
                    <b>{p.name}</b>
                    <small>{p.phone} — تغذية</small>
                  </button>
                );
              })}
            </div>
          </aside>
        </div>
      </div>
    </main>
  );
}

export default DoctorPage;
