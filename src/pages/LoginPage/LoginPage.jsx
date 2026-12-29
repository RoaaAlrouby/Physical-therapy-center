import { useState } from "react";
import "./LoginPage.css";
import { supabase } from "../utils/supabase-js";
import logo from "../../assets/image.png";

function LoginPage() {
  const [credentials, setCredentials] = useState({ email: "", password: "" });
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState(() => {
    const saved = sessionStorage.getItem("disabledAccountError") || "";
    if (saved) sessionStorage.removeItem("disabledAccountError");
    return saved;
  });
  const [submitting, setSubmitting] = useState(false);

  const updateField = (event) => {
    const { name, value } = event.target;
    const nextValue = name === "email" ? value.replace(/\s/g, "") : value;
    setCredentials((current) => ({ ...current, [name]: nextValue }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setSubmitting(true);
    setError("");
    const { data, error: loginError } =
      await supabase.auth.signInWithPassword(credentials);
    if (loginError) {
      setSubmitting(false);
      setError(
        loginError.message === "Invalid login credentials"
          ? "البريد الإلكتروني أو كلمة المرور غير صحيحة"
          : loginError.message,
      );
      return;
    }
    const { data: userProfile } = await supabase
      .from("profiles")
      .select("role, active")
      .eq("id", data.user.id)
      .single();
    setSubmitting(false);
    if (userProfile?.active === false) {
      await supabase.auth.signOut();
      setError("هذا الحساب موقوف، تواصل مع الأدمن.");
      return;
    }
    const target =
      userProfile?.role === "admin"
        ? "/admin"
        : userProfile?.role === "doctor"
          ? "/doctor"
          : "/reception";
    window.location.hash = target;
  };

  return (
    <main className="login-page" dir="rtl">
      <section className="login-card" aria-labelledby="login-title">
        <button
          type="button"
          className="login-close"
          aria-label="العودة للرئيسية"
          onClick={() => {
            window.location.hash = "/";
          }}
        >
          ×
        </button>
        <div className="login-side">
          <div className="login-brand">
            <img src={logo} alt="مركز التقوى للعلاج الطبيعي والتخسيس" />
          </div>
          <h2>مركز التقوى</h2>
          <p>للعلاج الطبيعي والتخسيس</p>
        </div>

        <div className="login-body">
          <header className="login-header">
            <h1 id="login-title">تسجيل الدخول</h1>
            <p>أهلاً بيك، ادخل بياناتك للمتابعة.</p>
          </header>

          <form className="login-form" onSubmit={handleSubmit}>
            <div className="login-field">
              <label htmlFor="email">البريد الإلكتروني</label>
              <div className="input-wrap">
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <rect x="3" y="5" width="18" height="14" rx="2" />
                  <path d="m4 7 8 6 8-6" />
                </svg>
                <input
                  id="email"
                  name="email"
                  type="email"
                  className="email-input"
                  value={credentials.email}
                  onChange={updateField}
                  placeholder="name@example.com"
                  autoComplete="email"
                  required
                />
              </div>
            </div>

            <div className="login-field">
              <label htmlFor="password">كلمة المرور</label>
              <div className="input-wrap">
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <rect x="4" y="10" width="16" height="11" rx="2" />
                  <path d="M8 10V7a4 4 0 0 1 8 0v3" />
                </svg>
                <input
                  id="password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  value={credentials.password}
                  onChange={updateField}
                  placeholder="ادخل كلمة المرور"
                  autoComplete="current-password"
                  required
                />
                <button
                  type="button"
                  className="password-toggle"
                  onClick={() => setShowPassword((visible) => !visible)}
                  aria-label={
                    showPassword ? "إخفاء كلمة المرور" : "إظهار كلمة المرور"
                  }
                >
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6Z" />
                    <circle cx="12" cy="12" r="2.5" />
                    {showPassword && <path d="M4 4l16 16" />}
                  </svg>
                </button>
              </div>
            </div>

            {error && (
              <p className="login-error" role="alert">
                {error}
              </p>
            )}
            <button
              type="submit"
              className="login-button"
              disabled={submitting}
            >
              {submitting ? "جاري الدخول..." : "دخول ←"}
            </button>
          </form>
        </div>
      </section>
    </main>
  );
}

export default LoginPage;
