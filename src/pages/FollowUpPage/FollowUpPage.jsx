import { useCallback, useEffect, useState } from "react";
import { supabase } from "../utils/supabase-js";
import "./FollowUpPage.css";
import ReceptionHeader from "../ReceptionPage/ReceptionHeaderFixed.jsx";
import SearchableDoctorSelect from "../SearchableDoctorSelect.jsx";

const BED_TIME = 60000; // مدة تجريبية (دقيقة واحدة) — عدّليها لمدة الجلسة الفعلية بالملي ثانية
const GROUPS = [
  {
    key: "bed-women",
    type: "bed",
    gender: "women",
    label: "أسرّة السيدات",
    initial: 5,
  },
  {
    key: "bed-men",
    type: "bed",
    gender: "men",
    label: "أسرّة الرجال",
    initial: 4,
  },
  {
    key: "chair-women",
    type: "chair",
    gender: "women",
    label: "كراسي السيدات",
    initial: 2,
  },
  {
    key: "chair-men",
    type: "chair",
    gender: "men",
    label: "كراسي الرجال",
    initial: 2,
  },
];
const SEATS = { bed: "سرير", chair: "كرسي" };
const INITIAL_COUNTS = Object.fromEntries(
  GROUPS.map((g) => [g.key, g.initial]),
);

const num = (value) => Number(value || 0).toLocaleString("ar-EG");

const isWoman = (gender) => String(gender || "").includes("أنث");

const startOfToday = () => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d.toISOString();
};

const formatTime = (value) =>
  new Date(value).toLocaleTimeString("ar-EG", {
    hour: "2-digit",
    minute: "2-digit",
  });

// بيحسب لكل متابعة: أنهي سرير أو كرسي، وهتدخل امتى، وهتطلع امتى
// نسخة احتياطية على الجهاز لو الحفظ في قاعدة البيانات فشل
const readLocalSeats = () => {
  try {
    return JSON.parse(localStorage.getItem("seatCounts")) || {};
  } catch {
    return {};
  }
};

function buildSchedule(sessions, counts) {
  const freeAt = {};
  GROUPS.forEach((g) => (freeAt[g.key] = Array(counts[g.key]).fill(0)));

  return sessions.map((s) => {
    const type = s.seat_type === "chair" ? "chair" : "bed";
    const group = `${type}-${isWoman(s.patient.gender) ? "women" : "men"}`;
    const seats = freeAt[group];
    const arrival = new Date(s.created_at).getTime();
    let seat = seats.findIndex((time) => time <= arrival);
    if (seat === -1) seat = seats.indexOf(Math.min(...seats));
    const start = Math.max(arrival, seats[seat]);
    const end = start + BED_TIME;
    seats[seat] = end;
    return { ...s, type, group, seat, start, end };
  });
}

const ICONS = {
  pulse: <path d="M3 12h4l3-7 4 14 3-7h4" />,
  bed: <path d="M3 18V6M3 10h15a3 3 0 0 1 3 3v5M3 15h18M7 10v5" />,
  check: <path d="M5 12l5 5L19 7" />,
  clock: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </>
  ),
  search: (
    <>
      <circle cx="11" cy="11" r="7" />
      <path d="M20 20l-4-4" />
    </>
  ),
  calendar: (
    <>
      <rect x="4" y="5" width="16" height="15" rx="2" />
      <path d="M8 3v4M16 3v4M4 10h16" />
    </>
  ),
  trash: <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" />,
  chair: (
    <path d="M7 12V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v7M5 12h14v4H5zM7 16v5M17 16v5" />
  ),
  arrow: <path d="M19 12H5M11 6l-6 6 6 6" />,
};

const Icon = ({ name }) => (
  <svg className="fu-icon" viewBox="0 0 24 24" aria-hidden="true">
    {ICONS[name]}
  </svg>
);

export default function FollowUpPage({ onLogout, onBack, onCreatePatient }) {
  const [query, setQuery] = useState("");
  const [patients, setPatients] = useState([]);
  const [selected, setSelected] = useState(null);
  const [session, setSession] = useState("");
  const [message, setMessage] = useState("");
  const [registered, setRegistered] = useState(false);
  const [sessions, setSessions] = useState([]);
  const [now, setNow] = useState(() => Date.now());
  const [queueLoading, setQueueLoading] = useState(true);
  const [doctorName, setDoctorName] = useState("");
  const [diagnosisNote, setDiagnosisNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [viewId, setViewId] = useState(null);
  const [doctors, setDoctors] = useState([]);
  const [seatType, setSeatType] = useState("");
  const [counts, setCounts] = useState(INITIAL_COUNTS);
  const [adding, setAdding] = useState("");
  const [removing, setRemoving] = useState(null);
  const [totalRemainingSessions, setTotalRemainingSessions] = useState(0);
  useEffect(() => {
    supabase
      .from("profiles")
      .select("*")
      .eq("role", "doctor")
      .then(({ data }) => {
        const availableDoctors = (data || [])
          .filter((d) => d.active !== false && d.is_follow_up !== false)
          .map((doctor) => doctor.full_name)
          .filter(Boolean);
        let excluded = [];
        try {
          const parsed = JSON.parse(
            localStorage.getItem("excludedFollowUpDoctors") || "[]",
          );
          if (Array.isArray(parsed)) excluded = parsed;
        } catch {}
        setDoctors(
          availableDoctors.filter((name) => !excluded.includes(name.trim())),
        );
      });
  }, []);

  // متابعات النهارده بس، بترتيب التسجيل
  const loadQueue = useCallback(async () => {
    // عدد السراير والكراسي المتسجل
    const seats = await supabase.from("center_seats").select("key, total");
    const storedCounts =
      seats.error || !seats.data?.length
        ? readLocalSeats()
        : Object.fromEntries(seats.data.map((r) => [r.key, Number(r.total)]));
    setCounts({ ...INITIAL_COUNTS, ...storedCounts });
    const { data: rows, error } = await supabase
      .from("follow_up_sessions")
      .select("*")
      .gte("created_at", startOfToday())
      .order("created_at", { ascending: true });
    if (error) {
      setMessage(error.message);
      setQueueLoading(false);
      return;
    }
    const ids = (rows || []).map((r) => r.patient_id);
    let list = [];
    if (ids.length) {
      const result = await supabase
        .from("patients")
        .select("id, name, gender")
        .in("id", ids);
      if (result.error) {
        setMessage(result.error.message);
        setQueueLoading(false);
        return;
      }
      list = result.data || [];
    }
    const byId = new Map(list.map((p) => [p.id, p]));
    setSessions(
      (rows || [])
        .filter((r) => byId.has(r.patient_id))
        .map((r) => ({ ...r, patient: byId.get(r.patient_id) })),
    );
    // حساب إجمالي الجلسات المتبقية لكل حالات المركز (مش فقط اللي على السراير الآن)
    const [allPatientsRes, allSessionsRes] = await Promise.all([
      supabase.from("patients").select("id, sessions_count"),
      supabase
        .from("follow_up_sessions")
        .select("patient_id, total_sessions, created_at"),
    ]);
    if (allPatientsRes.data && allSessionsRes.data) {
      const doneByPatient = new Map();
      const totalByPatient = new Map();
      allSessionsRes.data
        .sort((a, b) => new Date(a.created_at) - new Date(b.created_at))
        .forEach((s) => {
          doneByPatient.set(
            s.patient_id,
            (doneByPatient.get(s.patient_id) || 0) + 1,
          );
          if (Number(s.total_sessions) > 0) {
            totalByPatient.set(s.patient_id, Number(s.total_sessions));
          }
        });
      const sum = allPatientsRes.data.reduce((acc, p) => {
        const total = totalByPatient.get(p.id) || Number(p.sessions_count) || 0;
        const done = doneByPatient.get(p.id) || 0;
        return acc + Math.max(total - done, 0);
      }, 0);
      setTotalRemainingSessions(sum);
    }
    setNow(Date.now());
    setQueueLoading(false);
  }, []);

  useEffect(() => {
    loadQueue();
    const clock = window.setInterval(() => setNow(Date.now()), 1000);
    const refresh = window.setInterval(loadQueue, 5000);
    return () => {
      window.clearInterval(clock);
      window.clearInterval(refresh);
    };
  }, [loadQueue]);

  useEffect(() => {
    const search = async () => {
      if (!query.trim()) {
        setPatients([]);
        return;
      }
      const safeQuery = query.trim().replace(/[,()%]/g, "");
      if (!safeQuery) {
        setPatients([]);
        return;
      }
      let result = await supabase
        .from("patients")
        .select("*")
        .or(`name.ilike.%${safeQuery}%,phone.ilike.%${safeQuery}%`)
        .limit(10);
      if (result.error?.message.includes("phone"))
        result = await supabase
          .from("patients")
          .select("*")
          .ilike("name", `%${safeQuery}%`)
          .limit(10);
      setPatients(result.data || []);
    };
    search();
  }, [query]);

  const schedule = buildSchedule(sessions, counts);
  const occupied = schedule.filter((s) => s.start <= now && now < s.end);
  const inBeds = occupied.filter((s) => s.type === "bed");
  const totalBeds = counts["bed-women"] + counts["bed-men"];
  const remainingSessions = totalRemainingSessions;
  const waiting = schedule.filter((s) => now < s.start);
  const mine = selected && schedule.find((s) => s.patient_id === selected.id);
  const viewed = schedule.find((s) => s.id === viewId);

  const choose = (p) => {
    setSelected(p);
    setSeatType("");
    setSession("");
    setMessage("");
  };

  const reset = () => {
    setRegistered(false);
    setSelected(null);
    setSeatType("");
    setQuery("");
    setPatients([]);
    setSession("");
    setMessage("");
  };

  const [seatError, setSeatError] = useState("");

  const changeSeats = async (key, step) => {
    setSeatError("");
    setRemoving(null);
    setAdding(key);
    const total = Math.max(1, Number(counts[key] || 0) + step);
    // حدّث الشاشة فورًا، ثم احفظ القيمة في Supabase.
    setCounts((current) => ({ ...current, [key]: total }));
    const { error } = await supabase
      .from("center_seats")
      .upsert({ key, total }, { onConflict: "key" })
      .select("key");
    if (error) {
      try {
        localStorage.setItem(
          "seatCounts",
          JSON.stringify({ ...counts, [key]: total }),
        );
      } catch {}
      setSeatError(
        `تم تغيير العدد على الشاشة، لكن لم يُحفظ في قاعدة البيانات: ${error.message}`,
      );
    }
    setAdding("");
  };

  const register = async () => {
    if (saving) return;
    if (!doctorName) {
      setMessage("اختاري اسم الدكتور أولاً");
      return;
    }
    if (!seatType) {
      setMessage("اختاري المريض عاوز سرير ولا كرسي");
      return;
    }
    setSaving(true);
    setMessage("");
    try {
      // كل جلسات المريض مش بتاعت النهارده بس
      const { data: previous, error: previousError } = await supabase
        .from("follow_up_sessions")
        .select("total_sessions, created_at")
        .eq("patient_id", selected.id)
        .order("created_at", { ascending: false });
      if (previousError) {
        setMessage(previousError.message);
        return;
      }
      if (
        previous.some((r) => new Date(r.created_at) >= new Date(startOfToday()))
      ) {
        setMessage("تم تسجيل متابعة لهذا المريض بالفعل اليوم");
        return;
      }
      const totalSessions =
        Number(previous[0]?.total_sessions) ||
        Number(selected.sessions_count) ||
        0;
      const currentSession = previous.length + 1;
      if (currentSession > totalSessions) {
        setMessage("لا يوجد عدد جلسات متبقية لهذا المريض");
        return;
      }
      const row = {
        patient_id: selected.id,
        session_number: currentSession,
        total_sessions: totalSessions,
        diagnosis_note: diagnosisNote.trim() || null,
        created_at: new Date().toISOString(),
        seat_type: seatType,
      };
      let { error } = await supabase
        .from("follow_up_sessions")
        .insert({ ...row, doctor_name: doctorName });
      // يسمح بتسجيل الجلسة في النسخ القديمة إلى أن يتم تشغيل migration قاعدة البيانات.
      if (
        error?.message.includes("doctor_name") &&
        error?.message.includes("schema cache")
      ) {
        ({ error } = await supabase.from("follow_up_sessions").insert(row));
      }
      if (error) {
        setMessage(error.message);
        return;
      }
      setSession(String(currentSession));
      setDiagnosisNote("");
      await loadQueue();
      setRegistered(true);
    } finally {
      setSaving(false);
    }
  };

  const statusText = () => {
    if (!mine) return "";
    if (now < mine.start)
      return `${mine.type === "chair" ? "الكراسي" : "السراير"} كلها مشغولة، المريض في قائمة الانتظار`;
    if (now < mine.end)
      return `المريض على ${SEATS[mine.type]} ${num(mine.seat + 1)}`;
    return "المريض خلص الدقيقة وخرج";
  };

  return (
    <main className="fu-page" dir="rtl">
      <ReceptionHeader active="follow-up" onLogout={onLogout} onBack={onBack} />
      <div className="fu-wrap">
        <section className="fu-hero">
          <button
            type="button"
            className="fu-close"
            aria-label="إغلاق"
            onClick={onBack}
          >
            ×
          </button>
          <div>
            <span className="fu-eyebrow">● لوحة فريق المركز</span>
            <h1>متابعة الحالات</h1>
            <p>
              تابع إشغال الأسرّة والكراسي، راجع قائمة الانتظار، وسجّل ملاحظات
              الجلسات من مكان واحد.
            </p>
          </div>
          <span className="fu-date">
            <Icon name="calendar" />
            {new Date().toLocaleDateString("ar-EG", {
              weekday: "long",
              day: "numeric",
              month: "long",
              year: "numeric",
            })}
          </span>
        </section>

        <section className="fu-stats">
          <div className="fu-card fu-stat">
            <i className="blue">
              <Icon name="clock" />
            </i>
            <div>
              <b>الجلسات المتبقية</b>
              <p>
                <strong>{num(remainingSessions)}</strong> جلسة في السنتر
              </p>
            </div>
          </div>
          <div className="fu-card fu-stat">
            <i className="warm">
              <Icon name="bed" />
            </i>
            <div>
              <b>أسرّة مشغولة</b>
              <p>
                <strong>{num(inBeds.length)}</strong> من أصل {num(totalBeds)}{" "}
                أسرّة
              </p>
            </div>
          </div>
          <div className="fu-card fu-stat">
            <i className="green">
              <Icon name="check" />
            </i>
            <div>
              <b>أسرّة متاحة</b>
              <p>
                <strong>{num(totalBeds - inBeds.length)}</strong> جاهزة لاستقبال
                الحالات
              </p>
            </div>
          </div>
          <div className="fu-card fu-stat">
            <i className="blue">
              <Icon name="clock" />
            </i>
            <div>
              <b>قائمة الانتظار</b>
              <p>
                <strong>{num(waiting.length)}</strong> حسب أولوية التسجيل
              </p>
            </div>
          </div>
        </section>

        <div className="fu-layout">
          <section className="fu-card fu-cases">
            <h2>الحالات الموجودة حاليًا</h2>
            <p className="fu-muted">
              متابعة الإشغال في أقسام السيدات والرجال. اختاري مكان مشغول لعرض
              تفاصيله.
            </p>

            {seatError && (
              <p className="fu-message" role="alert">
                {seatError}
              </p>
            )}

            {queueLoading ? (
              <p className="fu-muted">جاري تحميل الحالات...</p>
            ) : (
              <div className="fu-groups">
                {GROUPS.map(({ key, type, gender, label }) => {
                  const group = occupied.filter((s) => s.group === key);
                  return (
                    <div className={`fu-group ${gender}`} key={key}>
                      <div className="fu-group-head">
                        <h3>
                          <Icon name={type} /> {label}
                        </h3>
                        <small>
                          {num(group.length)} من {num(counts[key])} مشغول
                        </small>
                      </div>
                      <div className="fu-beds">
                        {Array.from({ length: counts[key] }, (_, index) => {
                          const item = group.find((s) => s.seat === index);
                          return (
                            <div className="fu-seat-row" key={index}>
                              <button
                                type="button"
                                className="fu-bed"
                                disabled={!item}
                                onClick={() => setViewId(item.id)}
                              >
                                <Icon name={type} />
                                <span className="fu-bed-name">
                                  <b>
                                    {SEATS[type]} {num(index + 1)}
                                  </b>
                                  {item && <small>{item.patient.name}</small>}
                                </span>
                                <em className={item ? "busy" : "free"}>
                                  ● {item ? "مشغول" : "متاح"}
                                </em>
                              </button>
                              <button
                                type="button"
                                className="fu-delete"
                                aria-label={`مسح ${SEATS[type]} ${index + 1}`}
                                disabled={
                                  !!item || counts[key] <= 1 || adding === key
                                }
                                onClick={() =>
                                  setRemoving({ key, type, label })
                                }
                              >
                                <Icon name="trash" />
                              </button>
                            </div>
                          );
                        })}
                        <button
                          type="button"
                          className="fu-add"
                          disabled={adding === key}
                          onClick={() => changeSeats(key, 1)}
                        >
                          + إضافة {SEATS[type]}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          <aside className="fu-side">
            <section className="fu-card">
              {registered ? (
                <div className="fu-success">
                  <i>
                    <Icon name="check" />
                  </i>
                  <h2>تم تسجيل المتابعة بنجاح</h2>
                  <p>
                    تم تسجيل الجلسة رقم {num(session)} للمريض {selected.name}
                  </p>
                  <p>{statusText()}</p>
                  <button type="button" className="fu-button" onClick={reset}>
                    متابعة مريض آخر
                  </button>
                </div>
              ) : (
                <>
                  <h2>تسجيل متابعة</h2>
                  <p className="fu-muted">ابحثي باسم المريض أو رقم الهاتف.</p>
                  <div className="fu-search">
                    <Icon name="search" />
                    <input
                      aria-label="ابحث باسم المريض أو رقم الهاتف"
                      value={query}
                      onChange={(e) => {
                        setQuery(e.target.value);
                        setSelected(null);
                        setMessage("");
                      }}
                      placeholder="مثال: مريم أحمد"
                    />
                  </div>

                  {patients.length > 0 && !selected && (
                    <div className="fu-results">
                      {patients.map((p) => (
                        <button
                          type="button"
                          key={p.id}
                          onClick={() => choose(p)}
                        >
                          <b>{p.name}</b>
                          <small>{p.phone}</small>
                        </button>
                      ))}
                    </div>
                  )}

                  {selected && (
                    <div className="fu-form">
                      <label>
                        اسم المريض
                        <input value={selected.name} readOnly />
                      </label>
                      <label>
                        اسم دكتور العلاج الطبيعي
                        <SearchableDoctorSelect
                          value={doctorName}
                          onChange={setDoctorName}
                          doctors={doctors}
                          placeholder="ابحث عن اسم الدكتور"
                        />
                      </label>
                      <fieldset className="fu-seat">
                        <legend>المريض عاوز</legend>
                        {Object.entries(SEATS).map(([value, label]) => (
                          <label
                            key={value}
                            className={seatType === value ? "selected" : ""}
                          >
                            <input
                              type="radio"
                              name="seat"
                              value={value}
                              checked={seatType === value}
                              onChange={() => {
                                setSeatType(value);
                                setMessage("");
                              }}
                            />
                            <Icon name={value} />
                            {label}
                          </label>
                        ))}
                      </fieldset>
                      <label>
                        ملاحظات
                        <textarea
                          rows="3"
                          value={diagnosisNote}
                          onChange={(e) => setDiagnosisNote(e.target.value)}
                          placeholder="اكتب ملاحظة الدكتور عن حالة المريض"
                        />
                      </label>
                      <button
                        type="button"
                        className="fu-button"
                        onClick={register}
                        disabled={saving}
                      >
                        {saving ? "جاري التسجيل..." : "تسجيل المتابعة"}
                      </button>
                      <button type="button" className="fu-link" onClick={reset}>
                        مسح واختيار مريض آخر
                      </button>
                    </div>
                  )}

                  {message && (
                    <p className="fu-message" role="alert">
                      {message}
                    </p>
                  )}
                  <p className="fu-muted fu-create">
                    ليس لديك حساب؟{" "}
                    <button
                      type="button"
                      className="fu-link"
                      onClick={onCreatePatient}
                    >
                      إنشاء حساب
                    </button>
                  </p>
                </>
              )}
            </section>

            {viewed && (
              <section className="fu-card">
                <div className="fu-row-head">
                  <h2>{viewed.patient.name}</h2>
                  <button
                    type="button"
                    className="fu-link"
                    onClick={() => setViewId(null)}
                    aria-label="إغلاق"
                  >
                    ×
                  </button>
                </div>
                <p>
                  الجلسة {num(viewed.session_number)} من{" "}
                  {num(viewed.total_sessions)}
                </p>
                <p>
                  {SEATS[viewed.type]} —{" "}
                  {GROUPS.find((g) => g.key === viewed.group).label}
                </p>
                <p className="fu-muted">
                  وقت التسجيل: {formatTime(viewed.created_at)}
                </p>
              </section>
            )}

            <section className="fu-card">
              <div className="fu-row-head">
                <h2>قائمة الانتظار</h2>
                <span className="fu-badge">{num(waiting.length)} حالات</span>
              </div>
              {waiting.length ? (
                waiting.map((s, index) => (
                  <button
                    type="button"
                    className="fu-wait"
                    key={s.id}
                    onClick={() => setViewId(s.id)}
                  >
                    <b>{num(index + 1)}</b>
                    <span>
                      <strong>{s.patient.name}</strong>
                      <small>
                        {GROUPS.find((g) => g.key === s.group).label}
                      </small>
                    </span>
                    <Icon name="arrow" />
                  </button>
                ))
              ) : (
                <p className="fu-muted">لا توجد حالات في قائمة الانتظار</p>
              )}
            </section>
          </aside>
        </div>
      </div>
      {removing && (
        <dialog
          className="fu-modal"
          ref={(node) => node && !node.open && node.showModal()}
          onCancel={() => setRemoving(null)}
        >
          <h2>تأكيد المسح</h2>
          <p>
            متأكدة إنك عاوزة تمسحي {SEATS[removing.type]} من {removing.label}؟
          </p>
          <div>
            <button type="button" onClick={() => setRemoving(null)}>
              إلغاء
            </button>
            <button
              type="button"
              className="danger"
              onClick={() => changeSeats(removing.key, -1)}
            >
              مسح
            </button>
          </div>
        </dialog>
      )}
    </main>
  );
}
