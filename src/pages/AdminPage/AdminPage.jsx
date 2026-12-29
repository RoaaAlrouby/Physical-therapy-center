import { useEffect, useState } from "react";
import { supabase } from "../utils/supabase-js";
import {
  hasTwoWordsDoctor,
  isSameDoctor,
  normalizeArabic,
} from "../utils/arabicMatch.js";
import "./AdminPage.css";
import logo from "../../assets/image.png";
import AdminStats from "./AdminStats.jsx";
import AdminAccounts from "./AdminAccounts/AdminAccounts.jsx";

// Supabase بيرجع ١٠٠٠ صف بس في المرة
const fetchPatients = async () => {
  const data = [];
  for (let from = 0; ; from += 1000) {
    const page = await supabase
      .from("patients")
      .select("gender, complaint, doctor_name, address, nursing_name, created_at")
      .order("id")
      .range(from, from + 999);
    if (page.error) return page;
    data.push(...page.data);
    if (page.data.length < 1000) return { data };
  }
};

const normalize = (v = "") => normalizeArabic(v);

// دمج الأسماء المتشابهة إملائيًا (وخصوصًا الدكاترة المحولين) واختيار أكثر صيغة تكرارًا للعرض
const ranked = (rows, key) => {
  const isDoctor = key === "doctor_name";
  const groups = [];

  for (const row of rows) {
    const raw = String(row[key] || "").trim() || "غير محدد";
    const match = groups.find((group) =>
      isDoctor
        ? isSameDoctor(group.sample, raw)
        : normalizeArabic(group.sample) === normalizeArabic(raw),
    );
    if (match) {
      match.count += 1;
      match.variants.set(raw, (match.variants.get(raw) || 0) + 1);
    } else {
      groups.push({
        sample: raw,
        count: 1,
        variants: new Map([[raw, 1]]),
      });
    }
  }

  return groups
    .map((group) => {
      // اختيار أكثر كتابة تكرارًا (وعند التساوي نفضّل اللي فيها "د." أو الأطول والأوضح)
      const [label] = [...group.variants.entries()].sort((a, b) => {
        if (b[1] !== a[1]) return b[1] - a[1];
        const aHasTitle = /^\s*(?:أ\s*\.?\s*د|ا\s*\.?\s*د|د\.?|دكتور)/.test(a[0]) ? 1 : 0;
        const bHasTitle = /^\s*(?:أ\s*\.?\s*د|ا\s*\.?\s*د|د\.?|دكتور)/.test(b[0]) ? 1 : 0;
        if (bHasTitle !== aHasTitle) return bHasTitle - aHasTitle;
        return b[0].length - a[0].length;
      })[0];
      return [label, group.count];
    })
    .sort((a, b) => b[1] - a[1]);
};

const tabs = {
  create: "إنشاء حساب",
  accounts: "الحسابات",
  stats: "الإحصائيات",
};
const domains = { admin: "admin.com", doctor: "doc.com", reception: "rec.com" };
const roleNames = {
  admin: "الأدمن",
  doctor: "الدكتور",
  reception: "الريسبشن",
};
const emptyForm = {
  email: "",
  password: "",
  full_name: "",
  role: "reception",
  followUpDoctor: false,
};

const readList = (key) => {
  try {
    const parsed = JSON.parse(localStorage.getItem(key) || "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

function AdminPage({ onLogout }) {
  const [tab, setTab] = useState("create");
  const [menuOpen, setMenuOpen] = useState(false);
  const [profiles, setProfiles] = useState([]);
  const [patients, setPatients] = useState([]);
  const [form, setForm] = useState(emptyForm);
  const [showPassword, setShowPassword] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [loadError, setLoadError] = useState("");
  const [modal, setModal] = useState("");
  const [nurses, setNurses] = useState([]);

  const load = async () => {
    const [users, people, nursing] = await Promise.all([
      supabase
        .from("profiles")
        .select("*")
        .order("created_at", { ascending: false }),
      fetchPatients(),
      supabase.from("nurses").select("*").order("name"),
    ]);
    setLoadError(
      users.error?.message ||
        people.error?.message ||
        nursing.error?.message ||
        "",
    );
    setNurses(nursing.data || []);
    setProfiles(users.data || []);
    setPatients(people.data || []);
  };

  useEffect(() => {
    load();
  }, []);

  const update = (key) => (e) => {
    const value = e.target.value;
    setForm((current) => ({
      ...current,
      [key]: value,
      ...(key === "role" && value !== "doctor"
        ? { followUpDoctor: false }
        : {}),
    }));
    if (key === "role") setError("");
  };

  const manageUser = async (action, account) => {
    const previousName = profiles.find(
      (profile) => profile.id === account.id,
    )?.full_name;
    if (action === "delete") {
      const { data: deletedRows, error: deleteError } = await supabase
        .from("profiles")
        .delete()
        .eq("id", account.id)
        .select("id");
      if (deleteError) {
        setModal(`تعذر حذف الحساب: ${deleteError.message}`);
        return;
      }
      if (!deletedRows?.length) {
        setModal(
          "لم يتم الحذف: سياسة RLS تمنع حذف الحساب. شغّل سياسة admins can delete profiles في Supabase SQL Editor.",
        );
        return;
      }
      if (account.role === "doctor") {
        const doctors = readList("followUpDoctors");
        localStorage.setItem(
          "followUpDoctors",
          JSON.stringify(doctors.filter((name) => name !== account.full_name)),
        );
        const excluded = readList("excludedFollowUpDoctors");
        localStorage.setItem(
          "excludedFollowUpDoctors",
          JSON.stringify(excluded.filter((name) => name !== account.full_name)),
        );
      }
      setModal("تم حذف الحساب بنجاح");
      load();
      return;
    }
    if (action === "update") {
      const expectedDomain = domains[account.role];
      const rawEmail = String(account.email || "").trim();
      const parts = rawEmail.split("@");
      const username = parts[0]?.trim() || "";
      const enteredDomain = parts.length === 2 ? parts[1].trim().toLowerCase() : "";
      if (
        expectedDomain &&
        (parts.length !== 2 ||
          !username ||
          /\s/.test(username) ||
          enteredDomain !== expectedDomain)
      ) {
        setModal(
          `البريد الإلكتروني لحساب ${roleNames[account.role]} يجب أن ينتهي بـ @${expectedDomain}`,
        );
        return;
      }
      account = { ...account, email: `${username}@${expectedDomain}` };
    }
    const { error: actionError } = await supabase.functions.invoke(
      "manage-user",
      {
        body: {
          action,
          id: account.id,
          email: account.email,
          full_name: account.full_name,
        },
      },
    );
    if (actionError && action === "update") {
      const { error: directError } = await supabase
        .from("profiles")
        .update({ email: account.email, full_name: account.full_name })
        .eq("id", account.id);
      if (directError) {
        setModal(`تعذر تنفيذ العملية: ${directError.message}`);
        return;
      }
    } else if (actionError) {
      setModal(`تعذر تنفيذ العملية: ${actionError.message}`);
      return;
    }
    if (action === "delete" && account.role === "doctor") {
      const doctors = readList("followUpDoctors");
      localStorage.setItem(
        "followUpDoctors",
        JSON.stringify(doctors.filter((name) => name !== account.full_name)),
      );
      const excluded = readList("excludedFollowUpDoctors");
      localStorage.setItem(
        "excludedFollowUpDoctors",
        JSON.stringify(excluded.filter((name) => name !== account.full_name)),
      );
    }
    if (
      action === "update" &&
      account.role === "doctor" &&
      previousName &&
      previousName !== account.full_name
    ) {
      const nextName = account.full_name.trim();
      const doctors = readList("followUpDoctors");
      localStorage.setItem(
        "followUpDoctors",
        JSON.stringify(
          doctors.map((name) => (name === previousName ? nextName : name)),
        ),
      );
      const excluded = readList("excludedFollowUpDoctors");
      localStorage.setItem(
        "excludedFollowUpDoctors",
        JSON.stringify(
          excluded.map((name) => (name === previousName ? nextName : name)),
        ),
      );
    }
    setModal(action === "delete" ? "تم حذف الحساب بنجاح" : "تم التعديل بنجاح");
    load();
  };

  const nurseError = (failed) =>
    failed?.code === "23505"
      ? "الاسم ده موجود بالفعل"
      : failed?.message || "التغيير ما اتحفظش، راجع الصلاحيات";

  const create = async (e) => {
    e.preventDefault();
    if (saving) return;
    setMessage("");
    setError("");
    // التمريض اسم بس، من غير إيميل ولا باسورد
    if (form.role === "nurse") {
      const name = form.full_name.trim();
      if (!name) return;
      setSaving(true);
      const { error: failed } = await supabase.from("nurses").insert({ name });
      setSaving(false);
      if (failed) {
        setError(nurseError(failed));
        return;
      }
      setMessage(`تم إضافة ${name} للتمريض`);
      setForm({ ...emptyForm, role: "nurse" });
      load();
      return;
    }
    if (form.role === "doctor" && !hasTwoWordsDoctor(form.full_name)) {
      setError("اسم الدكتور يجب أن يكون ثنائي على الأقل (مثال: د. أحمد محمد)");
      return;
    }
    const rawEmail = form.email.trim();
    const expectedDomain = domains[form.role];
    const parts = rawEmail.split("@");
    const username = parts[0]?.trim() || "";
    const enteredDomain = parts.length === 2 ? parts[1].trim().toLowerCase() : "";
    if (
      parts.length !== 2 ||
      !username ||
      /\s/.test(username) ||
      enteredDomain !== expectedDomain
    ) {
      setError(
        `البريد الإلكتروني لحساب ${roleNames[form.role]} يجب أن ينتهي بـ @${expectedDomain}`,
      );
      return;
    }
    const email = `${username}@${expectedDomain}`;
    setSaving(true);
    const { error: x } = await supabase.functions.invoke("create-user", {
      body: {
        ...form,
        email,
        is_follow_up: form.role === "doctor" ? form.followUpDoctor : true,
      },
    });
    setSaving(false);
    if (x) {
      let backendMessage = "";
      try {
        if (x.context?.json) {
          const body = await x.context.json();
          backendMessage = body?.error || body?.message || "";
        }
      } catch {}
      const duplicate = /already|exist|duplicate|مستخدم|موجود/i.test(
        `${x.message} ${backendMessage}`,
      );
      setError(
        duplicate
          ? "هذا البريد الإلكتروني مستخدم بالفعل، اختار بريد الكتروني آخر."
          : backendMessage || x.message,
      );
      return;
    }
    setMessage(`تم إنشاء الحساب بالبريد ${email}`);
    if (form.role === "doctor") {
      // مزامنة حالة دكتور المتابعة في Supabase عشان تظهر على كل الأجهزة
      await supabase
        .from("profiles")
        .update({ is_follow_up: form.followUpDoctor })
        .eq("email", email);
      const doctorName = form.full_name.trim();
      const doctors = readList("followUpDoctors");
      const excluded = readList("excludedFollowUpDoctors");
      if (form.followUpDoctor) {
        if (!doctors.includes(doctorName)) {
          localStorage.setItem(
            "followUpDoctors",
            JSON.stringify([...doctors, doctorName]),
          );
        }
        localStorage.setItem(
          "excludedFollowUpDoctors",
          JSON.stringify(excluded.filter((name) => name !== doctorName)),
        );
      } else {
        localStorage.setItem(
          "followUpDoctors",
          JSON.stringify(doctors.filter((name) => name !== doctorName)),
        );
        if (!excluded.includes(doctorName)) {
          localStorage.setItem(
            "excludedFollowUpDoctors",
            JSON.stringify([...excluded, doctorName]),
          );
        }
      }
    }
    setForm(emptyForm);
    load();
  };

  const men = patients.filter(
    (p) => normalize(p.gender) === normalize("ذكر"),
  ).length;
  const women = patients.filter(
    (p) => normalize(p.gender) === normalize("أنثى"),
  ).length;

  return (
    <main className="ad-page" dir="rtl">
      <header className={`ad-top${menuOpen ? " menu-open" : ""}`}>
        <div className="ad-wrap">
          <div className="ad-brand">
            <img src={logo} alt="شعار مركز التقوى" />
            <div>
              <b>مركز التقوى</b>
              <small>للعلاج الطبيعي والتخسيس</small>
            </div>
          </div>
          <button
            type="button"
            className="ad-menu-btn"
            aria-label="القائمة"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((value) => !value)}
          >
            {menuOpen ? "✕" : "☰"}
          </button>
          <nav>
            {Object.entries(tabs).map(([key, name]) => (
              <button
                type="button"
                key={key}
                className={tab === key ? "active" : ""}
                onClick={() => {
                  setTab(key);
                  setMenuOpen(false);
                }}
              >
                {name}
              </button>
            ))}
          </nav>
          <button type="button" className="ad-logout" onClick={onLogout}>
            تسجيل الخروج
          </button>
        </div>
      </header>

      <div className="ad-wrap">
        <section className={tab !== "create" ? "ad-hero has-chart" : "ad-hero"}>
          {tab !== "create" && (
            <svg className="ad-chart" viewBox="0 0 380 180" aria-hidden="true">
              {[
                [20, 60],
                [90, 95],
                [160, 82],
                [230, 125],
                [300, 145],
              ].map(([x, h]) => (
                <rect
                  key={x}
                  x={x}
                  y={180 - h}
                  width="44"
                  height={h + 10}
                  rx="8"
                  fill="#ffffff26"
                />
              ))}
              <path
                d="M10 112L98 66L180 79L260 36L350 8"
                fill="none"
                stroke="#e9f1b5"
                strokeWidth="2.5"
              />
              {[
                [98, 66],
                [180, 79],
                [260, 36],
                [350, 8],
              ].map(([x, y]) => (
                <circle key={x} cx={x} cy={y} r="5" fill="#e9f1b5" />
              ))}
            </svg>
          )}
          <span>● لوحة الأدمن</span>
          <h1>{tabs[tab]}</h1>
          <p>
            {tab === "stats"
              ? "نظرة على أعداد المرضى وتقارير الحالات في المركز."
              : tab === "accounts"
                ? "فعّل أو أوقف الحساب من غير حذف بياناته."
                : "إدارة حسابات الفريق ومتابعة إحصائيات المركز من مكان واحد."}
          </p>
        </section>

        {loadError && (
          <p className="ad-error" role="alert">
            {loadError}
          </p>
        )}

        {tab === "create" && (
          <section className="ad-card">
            <h2>إنشاء حساب جديد</h2>
            <form className="ad-form" onSubmit={create}>
              <label>
                الاسم
                <input
                  required
                  value={form.full_name}
                  onChange={update("full_name")}
                />
              </label>
              {form.role !== "nurse" && (
                <>
                  <label>
                    البريد الإلكتروني
                    <input
                      required
                      placeholder={`example@${domains[form.role]}`}
                      value={form.email}
                      onChange={update("email")}
                    />
                  </label>
                  <label>
                    كلمة المرور
                    <div className="ad-password">
                      <input
                        type={showPassword ? "text" : "password"}
                        required
                        minLength={6}
                        placeholder="6 أحرف على الأقل"
                        value={form.password}
                        onChange={update("password")}
                      />
                      <button
                        type="button"
                        aria-label={
                          showPassword
                            ? "إخفاء كلمة المرور"
                            : "إظهار كلمة المرور"
                        }
                        onClick={() => setShowPassword(!showPassword)}
                      >
                        <svg viewBox="0 0 24 24" aria-hidden="true">
                          <path d="M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6Z" />
                          <circle cx="12" cy="12" r="2.5" />
                          {showPassword && <path d="M4 4l16 16" />}
                        </svg>
                      </button>
                    </div>
                  </label>
                </>
              )}
              <label>
                نوع الحساب
                <select value={form.role} onChange={update("role")}>
                  <option value="reception">ريسبشن</option>
                  <option value="doctor">دكتور</option>
                  <option value="admin">أدمن</option>
                  <option value="nurse">تمريض</option>
                </select>
              </label>
              {form.role === "doctor" && (
                <label className="ad-checkbox">
                  <input
                    type="checkbox"
                    checked={form.followUpDoctor}
                    onChange={(e) =>
                      setForm((current) => ({
                        ...current,
                        followUpDoctor: e.target.checked,
                      }))
                    }
                  />
                  إضافة الدكتور إلى دكاترة المتابعة عند الريسبشن
                </label>
              )}
              <button className="ad-submit" disabled={saving}>
                {saving ? "جاري الإنشاء..." : "إنشاء الحساب"}
              </button>
            </form>
            {message && (
              <p className="ad-success" role="status">
                {message}
              </p>
            )}
            {error && (
              <p className="ad-error" role="alert">
                {error}
              </p>
            )}
          </section>
        )}

        {tab === "accounts" && (
          <AdminAccounts
            profiles={profiles}
            nurses={nurses}
            onSaveUser={(account) => manageUser("update", account)}
            onReload={load}
            onMessage={setModal}
          />
        )}

        {tab === "stats" && (
          <AdminStats
            patients={patients}
            nurses={nurses}
            men={men}
            women={women}
            ranked={ranked}
          />
        )}
      </div>
      {modal && (
        <div className="ad-modal-backdrop" role="dialog">
          <div className="ad-modal">
            <h2>{modal}</h2>
            <button type="button" onClick={() => setModal("")}>
              حسنًا
            </button>
          </div>
        </div>
      )}
    </main>
  );
}

export default AdminPage;
