import { useEffect, useRef, useState } from "react";
import { supabase } from "../../utils/supabase-js";

export default function PasswordModal({ account, onClose, onDone }) {
  const ref = useRef(null);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [show, setShow] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!ref.current.open) ref.current.showModal();
  }, []);

  const submit = async (event) => {
    event.preventDefault();
    setError("");
    if (password !== confirm) {
      setError("كلمة المرور والتأكيد غير متطابقين");
      return;
    }
    setSaving(true);
    const { error: failed } = await supabase.functions.invoke("set-password", {
      body: { id: account.id, password },
    });
    setSaving(false);
    if (failed) {
      const body = await failed.context?.json?.().catch(() => null);
      setError(body?.error || failed.message);
      return;
    }
    onDone();
  };

  const field = (label, value, onChange) => (
    <label>
      {label}
      <input
        type={show ? "text" : "password"}
        autoComplete="new-password"
        dir="ltr"
        minLength={6}
        required
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  );

  return (
    <dialog ref={ref} className="pw-modal" onCancel={onClose}>
      <form onSubmit={submit}>
        <h3>تغيير كلمة المرور</h3>
        <p>{account.full_name}</p>
        <bdi>{account.email}</bdi>
        {field("كلمة المرور الجديدة", password, setPassword)}
        {field("تأكيد كلمة المرور", confirm, setConfirm)}
        <label className="pw-show">
          <input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} />
          إظهار كلمة المرور
        </label>
        {error && <p className="pw-error" role="alert">{error}</p>}
        <div className="pw-actions">
          <button type="submit" className="pw-save" disabled={saving}>
            {saving ? "جاري الحفظ..." : "حفظ"}
          </button>
          <button type="button" onClick={onClose}>إلغاء</button>
        </div>
      </form>
    </dialog>
  );
}
