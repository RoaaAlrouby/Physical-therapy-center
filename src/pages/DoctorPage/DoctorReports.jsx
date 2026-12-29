import { useState } from "react";
import { supabase } from "../utils/supabase-js";
import ConfirmModal from "./ConfirmModal.jsx";

const BUCKET = "patient-reports";
const MAX_SIZE = 10 * 1024 * 1024; // ١٠ ميجا

const FileIcon = () => (
  <svg className="dc-icon" viewBox="0 0 24 24" aria-hidden="true">
    <path d="M7 3h7l4 4v14H7z M14 3v4h4 M10 12h5 M10 16h5" />
  </svg>
);

export default function DoctorReports({ patient, reports, onChange }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(null);

  // بنقرأ أحدث قايمة علشان منمسحش تقرير اترفع من مكان تاني
  const saveList = async (change) => {
    const fresh = await supabase.from("patients")
      .select("reports").eq("id", patient.id).single();
    if (fresh.error) throw fresh.error;
    const old = fresh.data.reports;
    const isText = !old || typeof old === "string";
    let list = old || [];
    if (typeof old === "string") {
      try {
        list = JSON.parse(old);
      } catch {
        list = [old];
      }
    }
    const next = change(Array.isArray(list) ? list : [list]);
    const value = isText ? JSON.stringify(next) : next;

    const saved = await supabase.from("patients")
      .update({ reports: value }).eq("id", patient.id).select("id");
    if (saved.error) throw saved.error;
    if (!saved.data.length) throw new Error("التغيير ما اتحفظش، راجعي الصلاحيات");
    onChange(value);
  };

  const remove = async (report) => {
    setPending(null);
    setBusy(true);
    setError("");
    try {
      const target = JSON.stringify(report);
      await saveList((list) => list.filter((item) => JSON.stringify(item) !== target));
      if (report?.path) {
        const bucket = report.bucket || BUCKET;
        const removed = await supabase.storage.from(bucket).remove([report.path]);
        if (removed.error) throw removed.error;
      } else if (typeof report?.url === "string") {
        const marker = "/storage/v1/object/public/patient-files/";
        const idx = report.url.indexOf(marker);
        if (idx !== -1) {
          const storagePath = decodeURIComponent(
            report.url.slice(idx + marker.length).split("?")[0],
          );
          if (storagePath) {
            await supabase.storage.from("patient-files").remove([storagePath]);
          }
        }
      }
    } catch (failed) {
      setError(failed.message);
    } finally {
      setBusy(false);
    }
  };

  const upload = async (event) => {
    const input = event.target;
    const file = input.files?.[0];
    if (!file) return;
    input.value = "";
    if (file.size > MAX_SIZE) {
      setError("الملف أكبر من ١٠ ميجا");
      return;
    }
    setBusy(true);
    setError("");
    try {
      // اسم الملف في التخزين لازم يكون إنجليزي، والاسم الأصلي بنحفظه للعرض
      const ext = file.name.split(".").pop().replace(/[^a-z0-9]/gi, "");
      const path = `${patient.id}/${Date.now()}.${ext}`;
      const stored = await supabase.storage.from(BUCKET).upload(path, file);
      if (stored.error) throw stored.error;

      await saveList((list) => [...list, { name: file.name, path }]);
    } catch (failed) {
      setError(failed.message);
    } finally {
      setBusy(false);
    }
  };

  const open = async (path) => {
    // التاب بيتفتح الأول علشان المتصفح ميمنعوش
    const tab = window.open("", "_blank");
    const { data, error: failed } = await supabase.storage
      .from(BUCKET).createSignedUrl(path, 300);
    if (failed) {
      tab?.close();
      setError(failed.message);
      return;
    }
    if (tab) tab.location.href = data.signedUrl;
  };

  return (
    <section className="dc-card">
      <h2>التقارير</h2>
      {!reports.length && <p className="dc-muted">لا توجد تقارير مرفوعة.</p>}

      {reports.map((report, index) => {
        const link =
          typeof report === "string"
            ? report
            : report?.url || report?.publicUrl || report?.data || "";
        const name = report?.name || report?.fileName || `تقرير ${index + 1}`;
        return (
          <div className="dc-report dr-item" key={index}>
            {report?.path ? (
              <button type="button" className="dr-link" onClick={() => open(report.path)}>
                <FileIcon />
                {name}
              </button>
            ) : /^(https?:|data:)/.test(link) ? (
              <a className="dr-link" href={link} target="_blank" rel="noreferrer">
                <FileIcon />
                {name}
              </a>
            ) : (
              <span className="dr-link">{name} — لا يوجد رابط لفتحه</span>
            )}
            <button
              type="button"
              className="dn-icon danger"
              aria-label={`مسح ${name}`}
              disabled={busy}
              onClick={() => setPending(report)}
            >
              <svg className="dc-icon" viewBox="0 0 24 24" aria-hidden="true">
                <path d="M4 7h16 M9 7V4h6v3 M6 7l1 13h10l1-13" />
              </svg>
            </button>
          </div>
        );
      })}

      {pending !== null && (
        <ConfirmModal
          message="متأكدة إنك عاوزة تمسحي التقرير ده؟"
          onCancel={() => setPending(null)}
          onConfirm={() => remove(pending)}
        />
      )}

      {error && <p className="dc-error">{error}</p>}

      <label className="dn-save dr-upload">
        {busy ? "يتم رفع التقرير..." : "إضافة تقرير"}
        <input type="file" hidden accept="image/*,.pdf,.doc,.docx" onChange={upload} disabled={busy} />
      </label>
    </section>
  );
}