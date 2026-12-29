import "../FollowUpPage/FollowUpPage.css";
import ReceptionHeader from "../ReceptionPage/ReceptionHeaderFixed.jsx";
import AttendanceSheets from "./AttendanceSheets.jsx";

function AttendancePage({ onLogout, onBack }) {
  return (
    <main className="fu-page" dir="rtl">
      <ReceptionHeader
        active="attendance"
        onLogout={onLogout}
        onBack={onBack}
      />
      <div className="fu-wrap attendance-wrap">
        <section className="fu-hero">
          <button
            type="button"
            className="fu-close"
            aria-label="إغلاق"
            onClick={onBack}
          >
            ×
          </button>
          <div>
            <h1>الحضور</h1>
            <p>شيت الغياب وشيت الحالات المتوقع حضورها بكرة.</p>
          </div>
        </section>
        <AttendanceSheets />
      </div>
    </main>
  );
}

export default AttendancePage;
