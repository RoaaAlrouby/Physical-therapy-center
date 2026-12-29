import { useState } from "react";
import { supabase } from "../../utils/supabase-js";
import PasswordModal from "./PasswordModal.jsx";
import "./AdminAccounts.css";

const ROLES = { admin: "الأدمن", doctor: "الأطباء", reception: "الريسبشن", nurse: "التمريض" };

export default function AdminAccounts({ profiles, nurses, onSaveUser, onReload, onMessage }) {
  const [role, setRole] = useState("admin");
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("all");
  const [editing, setEditing] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [passwordFor, setPasswordFor] = useState(null);

  const isNurse = role === "nurse";
  const nameKey = isNurse ? "name" : "full_name";
  const list = isNurse ? nurses : profiles.filter((p) => p.role === role);
  const term = query.trim().toLowerCase();
  const shown = list.filter((a) => {
    const active = a.active !== false;
    if (status !== "all" && active !== (status === "active")) return false;
    return `${a[nameKey] || ""} ${a.email || ""}`.toLowerCase().includes(term);
  });

  const update = async (account, changes) => {
    setBusyId(account.id);
    const { data, error } = await supabase
      .from(isNurse ? "nurses" : "profiles")
      .update(changes)
      .eq("id", account.id)
      .select("id");
    setBusyId(null);
    if (error || !data?.length) {
      onMessage(
        error?.code === "23505"
          ? "الاسم ده موجود بالفعل"
          : error?.message || "التغيير ما اتحفظش، راجع الصلاحيات",
      );
      return false;
    }
    await onReload();
    return true;
  };

  const toggle = async (account) => {
    // منع الأدمن إنه يوقف حسابه هو بالغلط
    const { data } = await supabase.auth.getUser();
    if (account.id === data?.user?.id) {
      onMessage("مينفعش توقف حسابك اللي داخل بيه");
      return;
    }
    update(account, { active: account.active === false });
  };

  const save = async (event) => {
    event.preventDefault();
    const name = editing[nameKey]?.trim();
    if (!name) return;
    if (isNurse) {
      if (!(await update(editing, { name }))) return;
    } else {
      await onSaveUser({ ...editing, full_name: name });
    }
    setEditing(null);
  };

  return (
    <section className="ad-card ac">
      <header className="ac-head">
        <h2>دليل الحسابات</h2>
        <p>اختار فئة لعرض حساباتها وإدارة حالتها.</p>
      </header>

      <div className="ac-tabs">
        {Object.entries(ROLES).map(([key, name]) => (
          <button
            type="button"
            key={key}
            className={role === key ? "active" : ""}
            aria-pressed={role === key}
            onClick={() => {
              setRole(key);
              setEditing(null);
              setQuery("");
            }}
          >
            {name}
          </button>
        ))}
      </div>

      <div className="ac-tools">
        <input
          type="search"
          aria-label="بحث في الحسابات"
          placeholder={isNurse ? "الاسم" : "الاسم أو البريد الإلكتروني"}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <select aria-label="فلتر الحالة" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="all">كل الحالات</option>
          <option value="active">نشط</option>
          <option value="inactive">غير نشط</option>
        </select>
      </div>

      <div className={`ac-row ac-titles${isNurse ? " nurse" : ""}`} aria-hidden="true">
        <span>الاسم</span>
        {!isNurse && <span>البريد الإلكتروني</span>}
        <span>الحالة</span>
        <span>إجراءات</span>
      </div>

      {shown.map((a) => {
        const active = a.active !== false;
        const open = editing?.id === a.id;
        return open ? (
          <form className="ac-edit" key={a.id} onSubmit={save}>
            <input
              required
              aria-label="الاسم"
              value={editing[nameKey] || ""}
              onChange={(e) => setEditing({ ...editing, [nameKey]: e.target.value })}
            />
            {!isNurse && (
              <input
                required
                type="email"
                dir="ltr"
                aria-label="الإيميل"
                value={editing.email || ""}
                onChange={(e) => setEditing({ ...editing, email: e.target.value })}
              />
            )}
            <button type="submit" className="ac-save">حفظ</button>
            <button type="button" onClick={() => setEditing(null)}>إلغاء</button>
          </form>
        ) : (
          <div className={`ac-row${isNurse ? " nurse" : ""}`} key={a.id}>
            <b className="ac-name">{a[nameKey]}</b>
            {!isNurse && <bdi className="ac-email">{a.email}</bdi>}
            <button
              type="button"
              role="switch"
              aria-checked={active}
              aria-label={`حالة ${a[nameKey]}`}
              className="ac-switch"
              disabled={busyId === a.id}
              onClick={() => toggle(a)}
            >
              <i />
              {active ? "نشط" : "غير نشط"}
            </button>
            <div className="ac-actions">
              <button type="button" className="ac-pencil" aria-label={`تعديل ${a[nameKey]}`} onClick={() => setEditing({ ...a })}>
                ✎
              </button>
              {!isNurse && (
                <button type="button" className="ac-password" onClick={() => setPasswordFor(a)}>
                  تغيير كلمة المرور
                </button>
              )}
            </div>
          </div>
        );
      })}

      {!shown.length && <p className="ac-empty">لا توجد حسابات</p>}
      <footer className="ac-foot">{shown.length.toLocaleString("ar-EG")} حساب</footer>

      {passwordFor && (
        <PasswordModal
          account={passwordFor}
          onClose={() => setPasswordFor(null)}
          onDone={() => {
            setPasswordFor(null);
            onMessage("تم تغيير كلمة المرور بنجاح");
          }}
        />
      )}
    </section>
  );
}
