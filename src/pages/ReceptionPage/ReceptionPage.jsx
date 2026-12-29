import { useEffect, useState } from "react";
import NutritionPage from "../NutritionPage/NutritionPage.jsx";
import AttendancePage from "../Attendance/AttendancePage.jsx";
import "./ReceptionPage.css";
import logo from "../../assets/image.png";
import "./ReceptionHeader.css";
const ICONS = {
  pulse: <path d="M3 12h4l3-7 4 14 3-7h4" />,
  file: (
    <>
      <path d="M6 3h8l4 4v14H6z" />
      <path d="M14 3v4h4M9 12h6M9 16h6" />
    </>
  ),
  clock: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </>
  ),
  leaf: (
    <>
      <path d="M5 19c-2-8 4-15 15-14 1 10-6 17-15 14z" />
      <path d="M4 20l9-9" />
    </>
  ),
  calendar: (
    <>
      <rect x="4" y="5" width="16" height="15" rx="2" />
      <path d="M8 3v4M16 3v4M4 10h16M9 15l2 2 4-4" />
    </>
  ),
  arrow: <path d="M19 12H5M11 6l-6 6 6 6" />,
};

const Icon = ({ name }) => (
  <svg className="rc-icon" viewBox="0 0 24 24" aria-hidden="true">
    {ICONS[name]}
  </svg>
);

function ReceptionPage({ onLogout, onPatient, onFollowUp, onDoctor }) {
  const [showNutrition, setShowNutrition] = useState(false);
  const [showAttendance, setShowAttendance] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  useEffect(() => {
    if (sessionStorage.getItem("openNutrition") === "1") {
      sessionStorage.removeItem("openNutrition");
      setShowNutrition(true);
    }
    if (sessionStorage.getItem("openAttendance") === "1") {
      sessionStorage.removeItem("openAttendance");
      setShowAttendance(true);
    }
  }, []);
  useEffect(() => {
    const nutrition = () => {
      setShowAttendance(false);
      setShowNutrition(true);
    };
    const attendance = () => {
      setShowNutrition(false);
      setShowAttendance(true);
    };
    window.addEventListener("open-nutrition", nutrition);
    window.addEventListener("open-attendance", attendance);
    return () => {
      window.removeEventListener("open-nutrition", nutrition);
      window.removeEventListener("open-attendance", attendance);
    };
  }, []);
  const services = [
    {
      title: "كشف",
      text: "سجّل بيانات الحالة والكشف والتقارير.",
      icon: "file",
      color: "green",
      action: onPatient,
    },
    {
      title: "متابعة",
      text: "راجع الأسرّة والانتظار وسجّل ملاحظات الجلسة.",
      icon: "clock",
      color: "blue",
      action: onFollowUp,
    },
    {
      title: "تغذية",
      text: "سجّل بيانات زيارة التغذية وهدف المتابعة.",
      icon: "leaf",
      color: "warm",
      action: () => setShowNutrition(true),
    },
    {
      title: "الحضور",
      text: "شيت الغياب والحالات المتوقعة بكرة.",
      icon: "calendar",
      color: "green",
      action: () => setShowAttendance(true),
    },
  ];

  if (showNutrition)
    return (
      <NutritionPage
        onBack={() => setShowNutrition(false)}
        onLogout={onLogout}
      />
    );
  if (showAttendance)
    return (
      <AttendancePage
        onBack={() => setShowAttendance(false)}
        onLogout={onLogout}
      />
    );

  return (
    <main className="rc-page" dir="rtl">
      <header className={`rc-top rh-top${menuOpen ? " menu-open" : ""}`}>
        <div className="rc-wrap">
          <div className="rc-brand">
            <img src={logo} alt="مركز التقوى للعلاج الطبيعي والتخسيس" />
            <div>
              <b>مركز التقوى</b>
              <small>للعلاج الطبيعي والتخسيس</small>
            </div>
          </div>
          <button
            type="button"
            className="rc-menu-btn"
            aria-label="القائمة"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((value) => !value)}
          >
            {menuOpen ? "✕" : "☰"}
          </button>
          <nav className={menuOpen ? "open" : ""}>
            {services.map((s) => (
              <button
                type="button"
                key={s.title}
                onClick={() => {
                  setMenuOpen(false);
                  s.action?.();
                }}
                disabled={!s.action}
              >
                {s.title}
              </button>
            ))}
            {onDoctor && (
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onDoctor();
                }}
              >
                صفحة الدكتور
              </button>
            )}
          </nav>
          <div className="rc-actions">
            <button type="button" onClick={onLogout}>
              تسجيل الخروج
            </button>
          </div>
        </div>
      </header>

      <div className="rc-wrap">
        <section className="rc-hero">
          <h1>صفحة الاستقبال</h1>
          <p>اختار الخدمة المطلوبة لتسجيل حالة أو متابعة جلسة.</p>
        </section>

        <h2>اختار الخدمة المطلوبة</h2>
        <div className="rc-cards">
          {services.map((s) => (
            <button
              type="button"
              className="rc-card"
              key={s.title}
              onClick={s.action}
              disabled={!s.action}
            >
              <i className={s.color}>
                <Icon name={s.icon} />
              </i>
              <span className="rc-arrow">
                <Icon name="arrow" />
              </span>
              <strong>{s.title}</strong>
              <small>{s.text}</small>
            </button>
          ))}
        </div>
      </div>
    </main>
  );
}

export default ReceptionPage;
