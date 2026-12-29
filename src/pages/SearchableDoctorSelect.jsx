import { useMemo, useState } from "react";
import { normalizeArabic } from "./utils/arabicMatch.js";
export default function SearchableDoctorSelect({
  value,
  onChange,
  doctors = [],
  options,
  required = false,
  placeholder = "ابحث للاختيار",
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const values = options || doctors;
  const filtered = useMemo(() => {
    const nq = normalizeArabic(query);
    if (!nq) return values;
    return values.filter((name) => normalizeArabic(name).includes(nq));
  }, [values, query]);
  return (
    <div className="searchable-doctor">
      <input
        required={required && !value}
        value={open ? query : value}
        placeholder={placeholder}
        onFocus={() => {
          setOpen(true);
          setQuery("");
        }}
        onChange={(e) => {
          setQuery(e.target.value);
          setOpen(true);
        }}
      />
      {open && (
        <div className="searchable-doctor-options">
          {filtered.length ? (
            filtered.map((name) => (
              <button
                type="button"
                key={name}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  onChange(name);
                  setOpen(false);
                  setQuery("");
                }}
              >
                {name === "__other__" ? "أخرى" : name}
              </button>
            ))
          ) : (
            <span>لا توجد نتائج</span>
          )}
        </div>
      )}
    </div>
  );
}
