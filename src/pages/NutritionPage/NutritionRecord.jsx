import { useState } from "react";

const num = (value) => Number(value).toLocaleString("ar-EG");

const date = (value) =>
  new Date(value).toLocaleDateString("ar-EG", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });

const COLUMNS = [
  ["weight", "الوزن", "كجم"],
  ["waist", "محيط البطن", "سم"],
  ["chest", "محيط الصدر", "سم"],
  ["thigh", "محيط الفخذ", "سم"],
];

const DETAILS = [
  ["session_type", "نوع الجلسة"],
  ["diet_system", "نظام المتابعة"],
];

// visits جاية من الأقدم للأحدث
export default function NutritionRecord({ visits }) {
  const [hovered, setHovered] = useState(null);
  const newestFirst = [...visits].reverse();
  const latest = newestFirst[0];
  const weights = visits.map((v) => Number(v.weight));
  const min = Math.min(...weights);
  const range = Math.max(...weights) - min || 1;
  const change = Math.round((weights.at(-1) - weights[0]) * 10) / 10;
  // الأقدم على اليمين
  const points = weights.map((w, i) => [
    weights.length > 1 ? 230 - (i * 220) / (weights.length - 1) : 120,
    85 - ((w - min) / range) * 65,
  ]);
  const line = points.map((p) => p.join(",")).join(" ");

  return (
    <div className="nf-body">
      <section className="nf-card">
        <header className="nf-head">
          <div>
            <h2>سجل المتابعات</h2>
            <p>القياسات المسجلة لـ {latest.name}</p>
          </div>
          <span className="nf-pill">{num(visits.length)} زيارات</span>
        </header>
        <table>
          <thead>
            <tr>
              <th>التاريخ</th>
              {COLUMNS.map(([key, title, unit]) => (
                <th key={key}>
                  {title}
                  <small>({unit})</small>
                </th>
              ))}
              {DETAILS.map(([key, title]) => (
                <th key={key}>{title}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {visits.map((visit) => (
              <tr key={visit.id}>
                <td>{date(visit.created_at)}</td>
                {COLUMNS.map(([key, title]) => (
                  <td key={key} data-label={title}>
                    <span className={key === "weight" ? "nf-weight" : ""}>
                      {num(visit[key])}
                    </span>
                  </td>
                ))}
                {DETAILS.map(([key, title]) => (
                  <td key={key} data-label={title}>
                    {visit[key] || "-"}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="nf-card nf-summary">
        <header className="nf-head">
          <div>
            <h2>ملخص القياسات</h2>
            <p>{latest.name}</p>
          </div>
        </header>
        <div className="nf-chart">
          <span>آخر وزن مسجل</span>
          <strong>{num(latest.weight)} كجم</strong>
          <svg
            viewBox="0 0 240 100"
            role="img"
            aria-label="تغير الوزن بين الزيارات"
          >
            {points.length > 1 && (
              <>
                <polygon
                  points={`${points[0][0]},95 ${line} ${points.at(-1)[0]},95`}
                  fill="#176c5c1a"
                />
                <polyline
                  points={line}
                  fill="none"
                  stroke="#2f8566"
                  strokeWidth="2"
                />
              </>
            )}
            {points.map(([x, y], i) => (
              <g
                key={visits[i].id}
                tabIndex="0"
                aria-label={`${date(visits[i].created_at)}: ${num(weights[i])} كجم`}
                onMouseEnter={() => setHovered(i)}
                onMouseLeave={() => setHovered(null)}
                onFocus={() => setHovered(i)}
                onBlur={() => setHovered(null)}
                style={{ cursor: "pointer", outline: "none" }}
              >
                {/* مساحة أكبر علشان الهافر واللمس */}
                <circle cx={x} cy={y} r="11" fill="transparent" />
                <circle
                  cx={x}
                  cy={y}
                  r={hovered === i ? 5 : 3.5}
                  fill={hovered === i ? "#2f8566" : "#fff"}
                  stroke="#2f8566"
                  strokeWidth="2"
                />
              </g>
            ))}
            {points[hovered] &&
              (() => {
                const [x, y] = points[hovered];
                const left = Math.min(Math.max(x - 50, 0), 140);
                const top = y >= 42 ? y - 40 : y + 10;
                return (
                  <g pointerEvents="none" textAnchor="middle" fill="#fff">
                    <rect
                      x={left}
                      y={top}
                      width="100"
                      height="32"
                      rx="7"
                      fill="#163a30"
                    />
                    <text
                      x={left + 50}
                      y={top + 14}
                      fontSize="11"
                      fontWeight="700"
                      direction="rtl"
                    >
                      {num(weights[hovered])} كجم
                    </text>
                    <text
                      x={left + 50}
                      y={top + 26}
                      fontSize="8"
                      direction="rtl"
                    >
                      {date(visits[hovered].created_at)}
                    </text>
                  </g>
                );
              })()}
          </svg>
          {points.length > 1 && (
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                fontSize: "0.8rem",
              }}
            >
              <span>أول زيارة</span>
              <span>آخر زيارة</span>
            </div>
          )}
        </div>
        <p className="nf-diff">
          <span>الفرق من أول زيارة</span>
          <b>
            <bdi dir="ltr">
              {change > 0 ? "+" : ""}
              {num(change)}
            </bdi>{" "}
            كجم
          </b>
        </p>
      </section>
    </div>
  );
}