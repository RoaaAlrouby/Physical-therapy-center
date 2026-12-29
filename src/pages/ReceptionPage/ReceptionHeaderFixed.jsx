import { useState } from "react";
import "./ReceptionPage.css";
import "./ReceptionHeader.css";
import logo from "../../assets/image.png";
export default function ReceptionHeader({ active = "reception", onLogout, onBack }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const items = [["patient", "كشف", "/patient"], ["follow-up", "متابعة", "/follow-up"], ["nutrition", "تغذية"], ["attendance", "الحضور"]];
  const open = (key, path) => { setMenuOpen(false); if (path) { window.location.hash = `#${path}`; return; } if (window.location.hash.startsWith("#/reception")) { window.dispatchEvent(new Event(`open-${key}`)); return; } sessionStorage.setItem(key === "nutrition" ? "openNutrition" : "openAttendance", "1"); window.location.hash = "#/reception"; };
  const goHome = () => { setMenuOpen(false); if (onBack) onBack(); else window.location.hash = "#/reception"; };
  return <header className={`rc-top rh-top${menuOpen ? " menu-open" : ""}`}><div className="rc-wrap"><button type="button" className="rc-brand" onClick={goHome} style={{ border: 0, background: "none", padding: 0, textAlign: "right", color: "inherit" }}><img src={logo} alt="شعار مركز التقوى" /><div><b>مركز التقوى</b><small>للعلاج الطبيعي والتخسيس</small></div></button><button type="button" className="rc-menu-btn" aria-label="القائمة" aria-expanded={menuOpen} onClick={() => setMenuOpen((value) => !value)}>{menuOpen ? "✕" : "☰"}</button><nav className={menuOpen ? "open" : ""}>{items.map(([key, label, path]) => <button key={key} type="button" className={active === key ? "active" : ""} onClick={() => open(key, path)}>{label}</button>)}</nav><div className="rc-actions"><button type="button" onClick={onLogout}>تسجيل الخروج</button></div></div></header>;
}
