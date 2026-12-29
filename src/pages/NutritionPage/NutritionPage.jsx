import { useEffect, useRef, useState } from "react";
import { supabase } from "../utils/supabase-js";
import { normalizeArabic, nutritionCaseKey } from "../utils/arabicMatch.js";
import "./NutritionPage.css";
import ReceptionHeader from "../ReceptionPage/ReceptionHeaderFixed.jsx";
import SearchableDoctorSelect from "../SearchableDoctorSelect.jsx";
import NutritionRecord from "./NutritionRecord.jsx";

const empty = {
  name: "",
  phone: "",
  age: "",
  weight: "",
  height: "",
  waist: "",
  chest: "",
  thigh: "",
  goal: "",
  notes: "",
  address: "",
  session_type: "",
  diet_system: "",
};
const ADDRESSES = [
  "الشواشنة",
  "بطن هريت",
  "كحك",
  "النزلة",
  "المشرك",
  "غيضان",
  "ابشواي",
  "الفيوم",
  "قصر الجبالي",
  "قارون",
  "النجار",
  "أخرى",
];
const GOALS = ["إنقاص الوزن", "زيادة الوزن", "تثبيت الوزن", "تغذية علاجية"];

const SESSION_TYPES = ["كرايو", "كافيتيشن", "ليزر", "RF", "أخرى"];
const DIET_SYSTEMS = [
  "السعرات المحسوبة",
  "قليل الكربوهيدرات (لو كارب)",
  "الكيتو",
  "الصيام المتقطع",
  "عالي البروتين",
  "قليل الدهون",
  "البحر المتوسط",
  "داش (DASH)",
  "النباتي",
  "النباتي الصرف (فيجن)",
  "الباليو",
  "أتكنز",
  "دوكان",
  "الرجيم الكيميائي",
  "فصل الأطعمة",
  "قليل المؤشر الجلايسيمي",
  "قليل الفودماب",
  "خالي من الجلوتين",
  "خالي من اللاكتوز",
  "نظام مرضى السكر",
  "نظام مرضى الضغط",
  "نظام مرضى الكلى",
  "نظام مرضى الكوليسترول",
  "نظام الكبد الدهني",
  "نظام تكيس المبايض",
  "نظام الحمل والرضاعة",
  "زيادة الوزن",
  "تثبيت الوزن",
  "أخرى",
];

// مفتاح بيميز كل حالة عن التانية (مع تجاهل الهمزات والمسافات الزيادة)
const caseKey = (item) => nutritionCaseKey(item);
const isOther = (value) => normalizeArabic(value) === normalizeArabic("أخرى");
const matchOption = (list, value) =>
  list.find((item) => normalizeArabic(item) === normalizeArabic(value)) || "";

function NutritionPage({ onBack, onLogout }) {
  const [form, setForm] = useState(empty);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [otherAddress, setOtherAddress] = useState("");
  const [otherSession, setOtherSession] = useState("");
  const [otherDiet, setOtherDiet] = useState("");
  const [mode, setMode] = useState("new");
  const [searchTerm, setSearchTerm] = useState("");
  const [history, setHistory] = useState([]);
  const [selected, setSelected] = useState("");
  const [searchError, setSearchError] = useState("");
  const [addingFollowUp, setAddingFollowUp] = useState(false);
  const [lastTerm, setLastTerm] = useState("");
  const [notice, setNotice] = useState("");
  const requestId = useRef(0);

  const resetForm = () => {
    setForm(empty);
    setOtherAddress("");
    setOtherSession("");
    setOtherDiet("");
    setError("");
    setNotice("");
    setSaved(false);
    setAddingFollowUp(false);
  };

  const changeMode = (next) => {
    resetForm();
    setSelected("");
    setMode(next);
  };

  // من الأقدم للأحدث
  const searchHistory = async (term = searchTerm.trim()) => {
    const id = ++requestId.current;
    resetForm();
    setLastTerm(term);
    // الرموز دي بتبوظ فلتر or في Supabase
    const safeTerm = term.replace(/[,()%]/g, "");
    const rows = [];
    let loadError = null;
    // Supabase بيرجع ١٠٠٠ صف بس في المرة
    for (let from = 0; ; from += 1000) {
      let request = supabase.from("nutrition_visits").select("*");
      if (safeTerm)
        request = request.or(
          `name.ilike.%${safeTerm}%,phone.ilike.%${safeTerm}%`,
        );
      const page = await request
        .order("created_at", { ascending: true })
        .range(from, from + 999);
      // لو كتبتي حرف جديد قبل ما الرد ده يوصل، نتجاهله
      if (id !== requestId.current) return;
      loadError = page.error;
      rows.push(...(page.data || []));
      if (loadError || page.data.length < 1000) break;
    }
    setSearchError(loadError?.message || "");
    setHistory(rows);
  };

  // البحث بيشتغل لوحده مع الكتابة
  useEffect(() => {
    const timer = setTimeout(() => searchHistory(searchTerm.trim()), 250);
    return () => clearTimeout(timer);
  }, [searchTerm]);

  // نتيجة واحدة لكل حالة
  const cases = [
    ...new Map(history.map((item) => [caseKey(item), item])).entries(),
  ];
  // لو البحث رجع حالة واحدة بتتختار لوحدها
  const activeKey =
    selected || (searchTerm.trim() && cases.length === 1 ? cases[0][0] : "");
  // زيارات الحالة المختارة بس
  const visits = history.filter((item) => caseKey(item) === activeKey);

  const startFollowUp = () => {
    // آخر قيمة متسجلة لكل خانة ثابتة، والوزن والمحيطات والملاحظات بيتكتبوا من جديد
    const newestFirst = [...visits].reverse();
    const latest = newestFirst[0];
    const last = (key) => newestFirst.find((item) => item[key])?.[key] || "";
    const address = last("address");
    const matchedAddress = address ? matchOption(ADDRESSES, address) : "";
    const isListed = !address || Boolean(matchedAddress);
    const diet = last("diet_system");
    const matchedDiet = diet ? matchOption(DIET_SYSTEMS, diet) : "";
    const isListedDiet = !diet || Boolean(matchedDiet);
    resetForm();
    setForm({
      ...empty,
      name: latest.name,
      phone: latest.phone,
      age: last("age"),
      height: last("height"),
      goal: last("goal"),
      diet_system: isListedDiet ? matchedDiet : "أخرى",
      address: isListed ? matchedAddress : "أخرى",
    });
    setOtherAddress(isListed ? "" : address);
    setOtherDiet(isListedDiet ? "" : diet);
    setAddingFollowUp(true);
  };

  const update = (e) => {
    const { name, value } = e.target;
    setForm((current) => ({ ...current, [name]: value }));
  };

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    if (!/^01[0125][0-9]{8}$/.test(form.phone)) {
      setError("رقم الهاتف لازم يكون ١١ رقم ويبدأ بـ 010 أو 011 أو 012 أو 015");
      return;
    }
    const address = isOther(form.address) ? otherAddress.trim() : form.address;
    if (!address) {
      setError("اختار العنوان");
      return;
    }
    setSaving(true);
    const { error: saveError } = await supabase
      .from("nutrition_visits")
      .insert({
        name: form.name.trim(),
        phone: form.phone,
        age: Number(form.age),
        weight: Number(form.weight),
        height: Number(form.height),
        waist: Number(form.waist),
        chest: Number(form.chest),
        thigh: Number(form.thigh),
        goal: form.goal,
        address,
        notes: form.notes.trim() || null,
        session_type:
          (isOther(form.session_type)
            ? otherSession.trim()
            : form.session_type) || null,
        diet_system:
          (isOther(form.diet_system)
            ? otherDiet.trim()
            : form.diet_system) || null,
      });
    setSaving(false);
    if (saveError) {
      setError(saveError.message);
      return;
    }
    if (mode === "follow") {
      // الجدول يتحدث على طول بعد الحفظ
      setSelected(caseKey(form));
      await searchHistory(lastTerm);
      setNotice("تم حفظ المتابعة بنجاح");
      return;
    }
    setForm(empty);
    setOtherAddress("");
    setSaved(true);
  };

  const input = (name, label, props) => (
    <label>
      {label}
      <input
        name={name}
        value={form[name]}
        onChange={update}
        required
        {...props}
      />
    </label>
  );

  const measure = (name, label, max) =>
    input(name, label, { type: "number", min: 1, max, step: "0.1" });

  const modes = (
    <div className="nutrition-modes">
      <button
        type="button"
        className={mode === "new" ? "active" : ""}
        onClick={() => changeMode("new")}
      >
        كشف
      </button>
      <button
        type="button"
        className={mode === "follow" ? "active" : ""}
        onClick={() => changeMode("follow")}
      >
        متابعة أو جلسة
      </button>
    </div>
  );

  return (
    <main className="rc-page" dir="rtl">
      <ReceptionHeader active="nutrition" onLogout={onLogout} onBack={onBack} />
      <div className="rc-wrap">
        <section className="rc-hero">
          <button
            type="button"
            className="nf-close"
            aria-label="إغلاق"
            onClick={onBack}
          >
            ×
          </button>
          <h1>التغذية</h1>
          <p>سجّل بيانات زيارة التغذية وهدف المتابعة.</p>
        </section>

        {mode === "new" && modes}

        {mode === "follow" && (
          <div className="nutrition-history">
            <section className="rc-panel nf-toolbar">
              <div className="nf-top">
                {modes}
                {visits.length > 0 && !addingFollowUp && (
                  <button
                    type="button"
                    className="rc-submit"
                    onClick={startFollowUp}
                  >
                    إضافة متابعة جديدة
                  </button>
                )}
              </div>

              <div className="nf-fields">
                <label>
                  البحث عن مريض
                  <input
                    type="search"
                    placeholder="اسم المريض أو رقم الهاتف"
                    value={searchTerm}
                    onChange={(e) => {
                      setSelected("");
                      setSearchTerm(e.target.value);
                    }}
                  />
                </label>
                <label>
                  المريض المحدد
                  <select
                    value={activeKey}
                    onChange={(e) => {
                      resetForm();
                      setSelected(e.target.value);
                    }}
                  >
                    <option value="">اختار المريض</option>
                    {cases.map(([key, item]) => (
                      <option key={key} value={key}>
                        {item.name} — {item.phone}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              {searchError && (
                <p className="rc-error" role="alert">
                  {searchError}
                </p>
              )}
              {notice && <p role="status">✓ {notice}</p>}

              {searchTerm.trim() && !activeKey && cases.length > 0 && (
                <ul className="nutrition-results">
                  {cases.map(([key, item]) => (
                    <li key={key}>
                      <button
                        type="button"
                        onClick={() => {
                          resetForm();
                          setSelected(key);
                        }}
                      >
                        <strong>{item.name}</strong>
                        <span dir="ltr">{item.phone}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {visits.length > 0 && <NutritionRecord visits={visits} />}
          </div>
        )}

        {(mode === "new" || addingFollowUp) &&
          (saved ? (
            <section className="rc-panel rc-done" role="status">
              <h2>تم حفظ زيارة التغذية بنجاح</h2>
              <button type="button" className="rc-submit" onClick={resetForm}>
                تسجيل زيارة جديدة
              </button>
            </section>
          ) : (
            <form className="rc-panel rc-form" onSubmit={submit}>
              {input("name", "الاسم بالكامل")}
              {input("phone", "رقم الهاتف", { type: "tel", maxLength: 11 })}
              {input("age", "السن", { type: "number", min: 1, max: 120 })}
              {measure("weight", "الوزن (كجم)", 400)}
              {input("height", "الطول (سم)", {
                type: "number",
                min: 30,
                max: 250,
                step: "any",
              })}
              {measure("waist", "محيط البطن (سم)", 300)}
              {measure("chest", "محيط الصدر (سم)", 300)}
              {measure("thigh", "محيط الفخذ (سم)", 200)}
              <label>
                هدف المتابعة
                <SearchableDoctorSelect
                  value={form.goal}
                  onChange={(value) =>
                    setForm((current) => ({ ...current, goal: value }))
                  }
                  options={GOALS}
                  placeholder="ابحث عن هدف المتابعة"
                  required
                />
              </label>
              <label>
                العنوان
                <SearchableDoctorSelect
                  value={form.address}
                  onChange={(value) =>
                    setForm((current) => ({ ...current, address: value }))
                  }
                  options={ADDRESSES}
                  placeholder="ابحث عن العنوان"
                  required
                />
                {isOther(form.address) && (
                  <input
                    value={otherAddress}
                    onChange={(e) => setOtherAddress(e.target.value)}
                    placeholder="اكتب العنوان"
                    required
                  />
                )}
              </label>
              {mode === "follow" && (
                <>
                  <label>
                    نوع الجلسة
                    <SearchableDoctorSelect
                      value={form.session_type}
                      onChange={(value) =>
                        setForm((current) => ({
                          ...current,
                          session_type: value,
                        }))
                      }
                      options={SESSION_TYPES}
                      placeholder="ابحث عن نوع الجلسة"
                      required={false}
                    />
                    {isOther(form.session_type) && (
                      <input
                        value={otherSession}
                        onChange={(e) => setOtherSession(e.target.value)}
                        placeholder="اكتب نوع الجلسة"
                      />
                    )}
                  </label>
                  <label>
                    نوع نظام المتابعة
                    <SearchableDoctorSelect
                      value={form.diet_system}
                      onChange={(value) =>
                        setForm((current) => ({
                          ...current,
                          diet_system: value,
                        }))
                      }
                      options={DIET_SYSTEMS}
                      placeholder="ابحث عن نظام المتابعة"
                      required={false}
                    />
                    {isOther(form.diet_system) && (
                      <input
                        value={otherDiet}
                        onChange={(e) => setOtherDiet(e.target.value)}
                        placeholder="اكتب نظام المتابعة"
                      />
                    )}
                  </label>
                </>
              )}
              <label className="full">
                ملاحظات
                <textarea
                  name="notes"
                  rows="3"
                  value={form.notes}
                  onChange={update}
                />
              </label>
              {error && (
                <p className="rc-error full" role="alert">
                  {error}
                </p>
              )}
              <button
                type="submit"
                className="rc-submit full"
                disabled={saving}
              >
                {saving ? "جاري الحفظ..." : "حفظ الزيارة"}
              </button>
            </form>
          ))}
      </div>
    </main>
  );
}

export default NutritionPage;
