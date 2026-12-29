// السبت والاتنين والأربع (getDay: الأحد = 0)
export const CLINIC_DAYS = [6, 1, 3];
// الأحد والتلات والجمعة: اليوم اللي قبل أيام الجلسات
export const REMINDER_DAYS = [0, 2, 5];

const startOfDay = (value) => {
  const d = new Date(value);
  d.setHours(0, 0, 0, 0);
  return d;
};

export const addDays = (date, n) => {
  const d = startOfDay(date);
  d.setDate(d.getDate() + n);
  return d;
};

// بيجهز لكل مريض: عدد جلساته، وأيام حضوره
export function buildCases(patients, sessions) {
  const byPatient = new Map();
  [...sessions]
    .sort((a, b) => new Date(a.created_at) - new Date(b.created_at))
    .forEach((s) => {
      if (!byPatient.has(s.patient_id)) byPatient.set(s.patient_id, []);
      byPatient.get(s.patient_id).push(s);
    });

  return patients
    .map((p) => {
      const rows = byPatient.get(p.id) || [];
      const total =
        Number(rows.at(-1)?.total_sessions) || Number(p.sessions_count) || 0;
      const days = [
        ...new Set(rows.map((r) => startOfDay(r.created_at).getTime())),
      ];
      return { ...p, total, days, start: startOfDay(p.created_at).getTime() };
    })
    .filter((c) => c.total > 0);
}

export const remaining = (c) => Math.max(c.total - c.days.length, 0);

// غاب يوم date: كان مسجل قبلها، ولسه عليه جلسات، ومجاش
export const absentOn = (c, date) => {
  const time = startOfDay(date).getTime();
  return (
    c.start < time &&
    c.days.filter((d) => d < time).length < c.total &&
    !c.days.includes(time)
  );
};

// أيام الجلسات اللي فاتت (من غير النهارده) خلال آخر ٣٠ يوم
export const pastClinicDays = (today = new Date()) =>
  Array.from({ length: 30 }, (_, i) => addDays(today, -(i + 1))).filter((d) =>
    CLINIC_DAYS.includes(d.getDay()),
  );

// أيام التذكير الجاية (الجمعة والثلاثاء والأحد) خلال ٣٠ يوم قدام
export const upcomingReminderDays = (today = new Date()) =>
  Array.from({ length: 30 }, (_, i) => addDays(today, i)).filter((d) =>
    REMINDER_DAYS.includes(d.getDay()),
  );

// أيام الجلسات بين تاريخين من الأحدث إلى الأقدم (بدون تعديل منطق الغياب الأساسي)
export const clinicDaysInRange = (fromDate, toDate, today = new Date()) => {
  if (!fromDate && !toDate) return pastClinicDays(today);
  const yesterday = addDays(today, -1);
  const parsedTo = toDate ? startOfDay(`${toDate}T00:00:00`) : yesterday;
  const end = parsedTo > yesterday ? yesterday : parsedTo;
  const start = fromDate
    ? startOfDay(`${fromDate}T00:00:00`)
    : addDays(end, -29);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || start > end) {
    return [];
  }
  const days = [];
  for (let d = new Date(end); d >= start; d = addDays(d, -1)) {
    if (CLINIC_DAYS.includes(d.getDay())) days.push(d);
  }
  return days;
};
