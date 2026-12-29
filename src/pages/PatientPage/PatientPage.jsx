import { useEffect, useMemo, useState } from "react";
import "./PatientPage.css";
import { supabase } from "../utils/supabase-js";
import {
  findMatchingDoctor,
  hasTwoWordsDoctor,
  suggestDoctors,
} from "../utils/arabicMatch.js";
import ReceptionHeader from "../ReceptionPage/ReceptionHeaderFixed.jsx";
import SearchableDoctorSelect from "../SearchableDoctorSelect.jsx";

const complaints = [
  "ألم الظهر والرقبة",
  "ألم المفاصل",
  "ألم العضلات",
  "خشونة الركبة",
  "الانزلاق الغضروفي",
  "خلع أو جرح عضلي",
  "إصابة رياضية",
  "ألم الكتف",
  "التهاب أوتار",
  "تيبس المفاصل",
  "ضعف عضلات",
  "أعصاب الوجه",
  "شلل نصفي",
  "إعادة تأهيل ما بعد الجراحة",
  "علاج القدم المسطحة",
  "تمدد الأعصاب",
  "صداع ودوار",
];
const addresses = [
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
];
const PHONE = /^01[0125][0-9]{8}$/;
const PHONE_ERROR =
  "يجب أن يبدأ رقم الهاتف بـ 010 أو 011 أو 012 أو 015 ويتكون من 11 رقماً";

const initialForm = {
  name: "",
  age: "",
  address: "",
  phone: "",
  gender: "",
  complaint: "",
  doctor_name: "",
  sessions_count: "",
  electrical_stimulation: "",
};

// صور الهاتف الملتقطة بالكاميرا قد تكون أكبر من حد الرفع في Storage.
const prepareReportFile = (file) => {
  if (!file.type.startsWith("image/") || file.size <= 4 * 1024 * 1024) return Promise.resolve(file);
  return new Promise((resolve) => {
    const image = new Image();
    const url = URL.createObjectURL(file);
    image.onload = () => {
      const scale = Math.min(1, 1800 / Math.max(image.width, image.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(image.width * scale);
      canvas.height = Math.round(image.height * scale);
      canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);
      canvas.toBlob((blob) => {
        URL.revokeObjectURL(url);
        resolve(blob ? new File([blob], file.name.replace(/\.[^.]+$/, ".jpg"), { type: "image/jpeg" }) : file);
      }, "image/jpeg", 0.82);
    };
    image.onerror = () => { URL.revokeObjectURL(url); resolve(file); };
    image.src = url;
  });
};

function PatientPage({ onLogout, onBack }) {
  const [form, setForm] = useState(initialForm);
  const [submitted, setSubmitted] = useState(false);
  const [patientsBeforeToday, setPatientsBeforeToday] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [attempted, setAttempted] = useState(false);
  const [isFollowUp, setIsFollowUp] = useState(
    () => localStorage.getItem("fromFollowUp") === "1",
  );
  const [physioDoctor, setPhysioDoctor] = useState("");
  const [otherAddress, setOtherAddress] = useState("");
  const [otherDiagnosis, setOtherDiagnosis] = useState("");
  const [nursingName, setNursingName] = useState("");
  const [otherNurse, setOtherNurse] = useState("");
  const [nurses, setNurses] = useState([]);
  useEffect(() => {
    supabase
      .from("nurses")
      .select("*")
      .order("name")
      .then(({ data }) =>
        setNurses(
          (data || []).filter((n) => n.active !== false).map((n) => n.name),
        ),
      );
  }, []);
  const [attachments, setAttachments] = useState([]);
  const [doctors, setDoctors] = useState([]);
  const [referringDoctors, setReferringDoctors] = useState([]);
  const [doctorMenuOpen, setDoctorMenuOpen] = useState(false);
  useEffect(() => {
    supabase
      .from("patients")
      .select("doctor_name")
      .not("doctor_name", "is", null)
      .then(({ data }) => {
        const counts = new Map();
        (data || []).forEach((row) => {
          const name = String(row.doctor_name || "").trim();
          if (name) counts.set(name, (counts.get(name) || 0) + 1);
        });
        setReferringDoctors(
          [...counts.entries()]
            .sort((a, b) => b[1] - a[1])
            .map(([name]) => name),
        );
      });
  }, []);
  const allDoctorSuggestions = useMemo(
    () =>
      suggestDoctors(
        form.doctor_name,
        [...referringDoctors, ...doctors],
        6,
      ),
    [form.doctor_name, referringDoctors, doctors],
  );
  const matchedReferringDoctor = useMemo(
    () =>
      findMatchingDoctor(form.doctor_name, [...referringDoctors, ...doctors]),
    [form.doctor_name, referringDoctors, doctors],
  );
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

  const updateField = (event) => {
    const { name, value } = event.target;
    setForm((current) => ({ ...current, [name]: value }));
  };

  const reset = () => {
    setForm(initialForm);
    setSubmitted(false);
    setPatientsBeforeToday(0);
    setAttempted(false);
    setError("");
    setIsFollowUp(false);
    setPhysioDoctor("");
    setOtherAddress("");
    setOtherDiagnosis("");
    setNursingName("");
    setOtherNurse("");
    setAttachments([]);
  };

  const save = async () => {
    // احسب عدد الكشوفات المسجلة اليوم قبل إضافة هذا المريض.
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    const tomorrowStart = new Date(todayStart);
    tomorrowStart.setDate(tomorrowStart.getDate() + 1);
    const { count: todayCount, error: countError } = await supabase
      .from("patients")
      .select("id", { count: "exact", head: true })
      .gte("created_at", todayStart.toISOString())
      .lt("created_at", tomorrowStart.toISOString());
    if (countError) {
      setError(countError.message);
      return;
    }

    const attachmentUrls = [];
    for (const originalAttachment of attachments) {
      const attachment = await prepareReportFile(originalAttachment);
      const path = `${Date.now()}-${Math.random().toString(36).slice(2)}-${attachment.name.replace(/[^a-zA-Z0-9._-]/g, "-")}`;
      const { error: uploadError } = await supabase.storage
        .from("patient-files")
        .upload(path, attachment);
      if (uploadError) {
        setError(`تعذر رفع التقرير «${originalAttachment.name}»: ${uploadError.message}`);
        return;
      }
      const { data: publicFile } = supabase.storage
        .from("patient-files")
        .getPublicUrl(path);
      if (publicFile?.publicUrl)
        attachmentUrls.push({
          name: attachment.name,
          url: publicFile.publicUrl,
          path,
          bucket: "patient-files",
        });
    }

    const rawDoctorName = form.doctor_name.trim();
    const resolvedDoctorName = rawDoctorName
      ? findMatchingDoctor(rawDoctorName, [...referringDoctors, ...doctors]) ||
        rawDoctorName
      : null;

    const patient = {
      name: form.name.trim(),
      age: Number(form.age),
      address: (form.address === "__other__" ? otherAddress : form.address).trim(),
      phone: form.phone,
      gender: form.gender,
      complaint: (
        form.complaint === "__other__" ? otherDiagnosis : form.complaint
      ).trim(),
      nursing_name:
        (nursingName === "__other__" ? otherNurse.trim() : nursingName) || null,
      sessions_count: form.sessions_count ? Number(form.sessions_count) : null,
      electrical_stimulation: form.electrical_stimulation || null,
      doctor_name: resolvedDoctorName,
      reports: attachmentUrls.length ? JSON.stringify(attachmentUrls) : null,
    };
    const insert = (row) =>
      supabase.from("patients").insert(row).select("id").single();

    let { data: saved, error: saveError } = await insert(patient);
    if (saveError?.message.includes("Could not find the 'phone' column")) {
      const withoutPhone = { ...patient };
      delete withoutPhone.phone;
      ({ data: saved, error: saveError } = await insert(withoutPhone));
    }
    if (saveError) {
      setError(saveError.message);
      return;
    }

    if (isFollowUp) {
      const { error: sessionError } = await supabase
        .from("follow_up_sessions")
        .insert({
          patient_id: saved.id,
          session_number: 1,
          total_sessions: Number(form.sessions_count),
          doctor_name: physioDoctor,
        });
      if (sessionError) {
        setError(
          "المريض اتحفظ بس المتابعة لأ، سجليها من صفحة المتابعة: " +
            sessionError.message,
        );
        return;
      }
    }

    localStorage.removeItem("fromFollowUp");
    setPatientsBeforeToday(todayCount || 0);
    setSubmitted(true);
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (saving) return;
    setAttempted(true);
    setError("");
    if (!PHONE.test(form.phone)) {
      setError(PHONE_ERROR);
      return;
    }
    if (form.doctor_name.trim() && !hasTwoWordsDoctor(form.doctor_name)) {
      setError(
        "اسم الدكتور المحوِّل يجب أن يكون ثنائي على الأقل (مثال: د. أحمد محمد)",
      );
      return;
    }
    setSaving(true);
    try {
      await save();
    } finally {
      setSaving(false);
    }
  };

  return (
    <main className="pt-page" dir="rtl">
      <ReceptionHeader active="patient" onLogout={onLogout} onBack={onBack} />
      <div className="pt-wrap">
        <section className="pt-hero">
          <span>● استبيان الحالة</span>
          <h1>بيانات المريض {isFollowUp && "— تسجيل متابعة"}</h1>
          <p>سجّل بيانات الحالة والكشف وارفع التقارير.</p>
          {onBack && (
            <button
              type="button"
              className="pt-close"
              onClick={onBack}
              aria-label="رجوع"
            >
              ×
            </button>
          )}
        </section>

        {submitted ? (
          <section className="pt-card pt-success" role="status">
            <i>✓</i>
            <h2>تم حفظ بيانات المريض بنجاح</h2>
            <p>
              يوجد <strong>{patientsBeforeToday}</strong> مريض قبلك في كشف اليوم.
            </p>
            <p>ترتيبك في كشف اليوم: <strong>{patientsBeforeToday + 1}</strong></p>
            <p>يمكنك إضافة معلومات حالة مريض جديد.</p>
            <button type="button" className="pt-submit" onClick={reset}>
              إضافة مريض جديد
            </button>
          </section>
        ) : (
          <form
            className={`pt-form${attempted ? " attempted" : ""}${isFollowUp ? " follow-up" : ""}`}
            onSubmit={handleSubmit}
          >
            <fieldset className="pt-card">
              <legend>البيانات الشخصية</legend>
              <div className="pt-grid">
                <label className="full">
                  الاسم بالكامل
                  <input
                    name="name"
                    value={form.name}
                    onChange={updateField}
                    placeholder="اكتب اسم المريض"
                    required
                  />
                </label>
                <label>
                  السن
                  <input
                    name="age"
                    type="number"
                    min="1"
                    max="120"
                    value={form.age}
                    onChange={updateField}
                    placeholder="مثال: 35"
                    required
                  />
                </label>
                <label>
                  رقم الهاتف
                  <input
                    name="phone"
                    type="tel"
                    value={form.phone}
                    onChange={(e) =>
                      setForm((current) => ({
                        ...current,
                        phone: e.target.value.replace(/\D/g, "").slice(0, 11),
                      }))
                    }
                    required
                  />
                  {attempted && !PHONE.test(form.phone) && (
                    <small className="pt-field-error">{PHONE_ERROR}</small>
                  )}
                </label>
                <label className="full">
                  العنوان
                  <SearchableDoctorSelect
                    value={form.address}
                    onChange={(value) =>
                      setForm((current) => ({ ...current, address: value }))
                    }
                    options={[...addresses, "__other__"]}
                    placeholder="ابحث عن العنوان"
                    required
                  />
                  <select
                    className="legacy-search-select"
                    name="address"
                    value={form.address}
                    onChange={updateField}
                    required
                  >
                    <option value="" disabled>
                      اختر العنوان
                    </option>
                    {addresses.map((a) => (
                      <option key={a} value={a}>
                        {a}
                      </option>
                    ))}
                    <option value="__other__">أخرى</option>
                  </select>
                  {form.address === "__other__" && (
                    <input
                      value={otherAddress}
                      onChange={(e) => setOtherAddress(e.target.value)}
                      placeholder="اكتب العنوان"
                      required
                    />
                  )}
                </label>
                <div className="full pt-gender">
                  <span>النوع</span>
                  <div>
                    {[
                      ["ذكر", "♂"],
                      ["أنثى", "♀"],
                    ].map(([value, symbol]) => (
                      <label
                        key={value}
                        className={form.gender === value ? "selected" : ""}
                      >
                        <input
                          type="radio"
                          name="gender"
                          value={value}
                          checked={form.gender === value}
                          onChange={updateField}
                          required
                        />
                        <b aria-hidden="true">{symbol}</b> {value}
                      </label>
                    ))}
                  </div>
                </div>
              </div>
            </fieldset>

            <fieldset className="pt-card">
              <legend>بيانات الحالة</legend>
              <div className="pt-grid">
                <label className="full">
                  التشخيص
                  <SearchableDoctorSelect
                    value={form.complaint}
                    onChange={(value) =>
                      setForm((current) => ({ ...current, complaint: value }))
                    }
                    options={[...complaints, "__other__"]}
                    placeholder="ابحث عن التشخيص"
                    required
                  />
                  <select
                    className="legacy-search-select"
                    name="complaint"
                    value={form.complaint}
                    onChange={updateField}
                    required
                  >
                    <option value="" disabled>
                      اختر نوع التشخيص
                    </option>
                    {complaints.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                    <option value="__other__">أخرى</option>
                  </select>
                  {form.complaint === "__other__" && (
                    <input
                      value={otherDiagnosis}
                      onChange={(e) => setOtherDiagnosis(e.target.value)}
                      placeholder="اكتب التشخيص"
                      required
                    />
                  )}
                </label>
                {isFollowUp && (
                  <label className="full">
                    اسم دكتور العلاج الطبيعي
                    <SearchableDoctorSelect
                      value={physioDoctor}
                      onChange={setPhysioDoctor}
                      options={doctors}
                      placeholder="ابحث عن اسم دكتور العلاج الطبيعي"
                      required
                    />
                  </label>
                )}
                <label>
                  عدد الجلسات
                  <input
                    name="sessions_count"
                    type="number"
                    min="1"
                    value={form.sessions_count}
                    onChange={updateField}
                    placeholder="اكتب عدد الجلسات"
                    required={isFollowUp}
                  />
                </label>
                <label>
                  أجهزة التنبيه الكهربي
                  <SearchableDoctorSelect
                    value={form.electrical_stimulation}
                    onChange={(value) =>
                      setForm((current) => ({
                        ...current,
                        electrical_stimulation: value,
                      }))
                    }
                    options={["مستمر", "متقطع"]}
                    placeholder="اختر نوع التنبيه"
                  />
                </label>
                <label>
                  اسم التمريض
                  <SearchableDoctorSelect
                    value={nursingName}
                    onChange={setNursingName}
                    options={[...nurses, "__other__"]}
                    placeholder="ابحث عن اسم التمريض"
                  />
                  {nursingName === "__other__" && (
                    <input
                      value={otherNurse}
                      onChange={(e) => setOtherNurse(e.target.value)}
                      placeholder="اكتب اسم التمريض"
                      required
                    />
                  )}
                </label>
                <label className="full">
                  اسم الدكتور المحوِّل للحالة (اختياري)
                  <div className="searchable-doctor">
                    <input
                      name="doctor_name"
                      autoComplete="off"
                      value={form.doctor_name}
                      onFocus={() => setDoctorMenuOpen(true)}
                      onBlur={() =>
                        window.setTimeout(() => setDoctorMenuOpen(false), 150)
                      }
                      onChange={(e) => {
                        updateField(e);
                        setDoctorMenuOpen(true);
                      }}
                      placeholder="اكتب اسم الدكتور المحوِّل (أو اختر من المقترحات)"
                    />
                    {doctorMenuOpen && allDoctorSuggestions.length > 0 && (
                      <div className="searchable-doctor-options">
                        {allDoctorSuggestions.map((name) => (
                          <button
                            type="button"
                            key={name}
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={() => {
                              setForm((current) => ({
                                ...current,
                                doctor_name: name,
                              }));
                              setDoctorMenuOpen(false);
                            }}
                          >
                            {name}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                  {form.doctor_name.trim() &&
                    matchedReferringDoctor &&
                    matchedReferringDoctor !== form.doctor_name.trim() && (
                      <small style={{ color: "#176c5c", fontWeight: 600 }}>
                        سيتم توحيد الاسم مع:{" "}
                        <button
                          type="button"
                          onClick={() =>
                            setForm((current) => ({
                              ...current,
                              doctor_name: matchedReferringDoctor,
                            }))
                          }
                          style={{
                            border: 0,
                            background: "none",
                            color: "#163a30",
                            fontWeight: 700,
                            textDecoration: "underline",
                            padding: 0,
                            cursor: "pointer",
                          }}
                        >
                          {matchedReferringDoctor}
                        </button>
                      </small>
                    )}
                </label>
                <label className="full pt-upload">
                  رفع التقارير (اختياري)
                  <input
                    type="file"
                    multiple
                    accept="image/*,.pdf,application/pdf"
                    onChange={(e) =>
                      setAttachments(Array.from(e.target.files || []))
                    }
                  />
                  {attachments.length > 0 && (
                    <small>{attachments.length} ملف تم اختياره</small>
                  )}
                </label>
              </div>
            </fieldset>

            {error && (
              <p className="pt-error" role="alert">
                {error}
              </p>
            )}
            <button type="submit" className="pt-submit" disabled={saving}>
              {saving ? "جاري الحفظ..." : "حفظ بيانات المريض ←"}
            </button>
          </form>
        )}
      </div>
    </main>
  );
}

export default PatientPage;
