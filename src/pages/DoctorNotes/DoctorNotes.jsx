import { useCallback, useEffect, useState } from "react";
import { supabase } from "../utils/supabase-js";
import { isSameDoctor } from "../utils/arabicMatch.js";
import ConfirmModal from "../DoctorPage/ConfirmModal.jsx";
import "./DoctorNotes.css";

const formatDate = (value) =>
  value
    ? new Date(value).toLocaleDateString("ar-EG", {
        year: "numeric",
        month: "long",
        day: "numeric",
      })
    : "بدون تاريخ";

const Pencil = () => (
  <svg className="dc-icon" viewBox="0 0 24 24" aria-hidden="true">
    <path d="M4 20h4L19 9l-4-4L4 16z M13 7l4 4" />
  </svg>
);

const Trash = () => (
  <svg className="dc-icon" viewBox="0 0 24 24" aria-hidden="true">
    <path d="M4 7h16 M9 7V4h6v3 M6 7l1 13h10l1-13" />
  </svg>
);

export default function DoctorNotes({ patient, person }) {
  const [notes, setNotes] = useState([]);
  const [text, setText] = useState("");
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState(null);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState(null);
  const [currentUser, setCurrentUser] = useState(null);

  const patientId = patient?.id;
  const { name, phone } = person;
  const personKey = patientId ? `p-${patientId}` : `n-${name}|${phone}`;

  // تحديد هل الملاحظة دي تخص الدكتور الحالي (سواء من صفحة المتابعة أو من صفحة الدكتور)
  const canManage = (n) => {
    if (!currentUser) return false;
    if (n.table !== "doctor_notes" && n.table !== "follow_up_sessions") {
      return false;
    }
    if (n.doctorId && currentUser.id) return n.doctorId === currentUser.id;
    return Boolean(
      currentUser.fullName &&
        n.doctorName &&
        isSameDoctor(n.doctorName, currentUser.fullName),
    );
  };

  // بيجمع الملاحظات من كل الأماكن ويرتبها من الأقدم للأحدث
  const load = useCallback(async () => {
    const none = Promise.resolve({ data: [] });
    const [authRes, exam, sessions, nutrition, added] = await Promise.all([
      supabase.auth.getUser(),
      patientId
        ? supabase.from("patients").select("*").eq("id", patientId)
        : none,
      patientId
        ? supabase.from("follow_up_sessions").select("*").eq("patient_id", patientId)
        : none,
      phone
        ? supabase.from("nutrition_visits").select("*")
            .eq("phone", phone).eq("name", name)
            .order("created_at", { ascending: true })
        : none,
      supabase.from("doctor_notes").select("*").eq("person_key", personKey),
    ]);

    const userId = authRes?.data?.user?.id;
    if (userId) {
      const { data: profile } = await supabase
        .from("profiles")
        .select("id, full_name, role")
        .eq("id", userId)
        .maybeSingle();
      setCurrentUser(
        profile
          ? {
              id: profile.id,
              fullName: profile.full_name || "",
              role: profile.role,
            }
          : { id: userId, fullName: "", role: "" },
      );
    }

    const make = (table, column, row, label) => ({
      key: `${table}-${row.id}`,
      table,
      column,
      id: row.id,
      text: row[column],
      date: row.created_at,
      doctorName: row.doctor_name || "",
      doctorId: row.doctor_id || null,
      label: row.doctor_name ? `${label} — ${row.doctor_name}` : label,
    });

    const all = [
      ...(exam.data || []).map((r) => make("patients", "notes", r, "الكشف")),
      ...(sessions.data || []).map((r) =>
        make("follow_up_sessions", "diagnosis_note", r, `متابعة جلسة ${r.session_number}`),
      ),
      ...(nutrition.data || []).map((r, i) =>
        make("nutrition_visits", "notes", r, i ? "متابعة تغذية" : "كشف تغذية"),
      ),
      ...(added.data || []).map((r) => make("doctor_notes", "note", r, "ملاحظة الدكتور")),
    ];

    setNotes(
      all
        .filter((n) => n.text?.trim())
        .sort((a, b) => new Date(a.date) - new Date(b.date)),
    );
    setError((exam.error || sessions.error || nutrition.error || added.error)?.message || "");
  }, [patientId, name, phone, personKey]);

  useEffect(() => {
    load();
  }, [load]);

  // بينفذ الحفظ ويتأكد إن فيه صف اتغير فعلا
  const run = async (request) => {
    setBusy(true);
    setError("");
    const { data, error: failed } = await request.select("id");
    setBusy(false);
    if (failed || !data?.length) {
      setError(failed?.message || "التغيير ما اتحفظش، راجعي صلاحيات Supabase");
      return false;
    }
    await load();
    return true;
  };

  const add = async () => {
    const { data: auth } = await supabase.auth.getUser();
    const { data: profile } = await supabase.from("profiles")
      .select("full_name").eq("id", auth?.user?.id).maybeSingle();
    const ok = await run(
      supabase.from("doctor_notes").insert({
        person_key: personKey,
        note: text.trim(),
        doctor_name: profile?.full_name || null,
      }),
    );
    if (ok) {
      setText("");
      setAdding(false);
    }
  };

  const save = async (n) => {
    if (!canManage(n)) {
      setError("غير مسموح لك بتعديل ملاحظة دكتور آخر");
      return;
    }
    const ok = await run(
      supabase.from(n.table).update({ [n.column]: draft.trim() }).eq("id", n.id),
    );
    if (ok) setEditing(null);
  };

  const remove = (n) => {
    setPending(null);
    if (!canManage(n)) {
      setError("غير مسموح لك بمسح ملاحظة دكتور آخر");
      return;
    }
    // الملاحظة المضافة تتمسح، وغير كده نفضي خانة الملاحظة بس والزيارة تفضل
    run(
      n.table === "doctor_notes"
        ? supabase.from(n.table).delete().eq("id", n.id)
        : supabase.from(n.table).update({ [n.column]: null }).eq("id", n.id),
    );
  };

  return (
    <section className="dc-card">
      <h2>الملاحظات</h2>

      {error && <p className="dc-error">{error}</p>}
      {!notes.length && <p className="dc-muted">لا توجد ملاحظات.</p>}

      {notes.map((n) => (
        <article className="dc-note" key={n.key}>
          <div className="dn-head">
            <div>
              <b>{n.label}</b>
              <small>{formatDate(n.date)}</small>
            </div>
            {canManage(n) && (
              <div>
                <button
                  type="button"
                  className="dn-icon"
                  aria-label="تعديل"
                  onClick={() => {
                    setEditing(n.key);
                    setDraft(n.text);
                  }}
                >
                  <Pencil />
                </button>
                <button
                  type="button"
                  className="dn-icon danger"
                  aria-label="مسح"
                  disabled={busy}
                  onClick={() => setPending(n)}
                >
                  <Trash />
                </button>
              </div>
            )}
          </div>

          {editing === n.key ? (
            <div className="dn-form">
              <textarea
                rows="3"
                aria-label="تعديل الملاحظة"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
              />
              <button type="button" className="dn-save" onClick={() => save(n)} disabled={busy || !draft.trim()}>
                حفظ
              </button>
              <button type="button" className="dn-icon" onClick={() => setEditing(null)}>
                إلغاء
              </button>
            </div>
          ) : (
            <p className="dn-text">{n.text}</p>
          )}
        </article>
      ))}
      {adding ? (
        <div className="dn-form">
          <textarea
            rows="3"
            autoFocus
            aria-label="ملاحظة جديدة"
            placeholder="اكتب ملاحظة جديدة"
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
          <button type="button" className="dn-save" onClick={add} disabled={busy || !text.trim()}>
            إضافة ملاحظة
          </button>
          <button
            type="button"
            className="dn-icon"
            onClick={() => {
              setAdding(false);
              setText("");
            }}
          >
            إلغاء
          </button>
        </div>
      ) : (
        <div className="dn-form">
          <button type="button" className="dn-save" onClick={() => setAdding(true)}>
            إضافة ملاحظة
          </button>
        </div>
      )}

      {pending && (
        <ConfirmModal
          message="متأكدة إنك عاوزة تمسحي الملاحظة دي؟"
          onCancel={() => setPending(null)}
          onConfirm={() => remove(pending)}
        />
      )}
    </section>
  );
}