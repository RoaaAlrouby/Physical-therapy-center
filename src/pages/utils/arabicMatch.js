// أدوات توحيد ومطابقة النصوص العربية (الأسماء، الأماكن، الشكاوى، وأسماء الدكاترة)

const TASHKEEL_RE = /[\u064B-\u065F\u0670\u0640]/g;
const NON_WORD_RE = /[^\u0600-\u06FFa-z0-9\s]/gi;
const DOCTOR_PREFIX_RE =
  /^(?:ا\s*د|أ\s*د|دكتور|دكتوره|استاذ\s*دكتور|استشاري|اخصائي|استاذ|د|dr|prof)\.?\s*/i;

// أزواج أسماء عربية شائعة قريبة في الحروف لكنها أسماء مختلفة تمامًا
const DISTINCT_NAME_PAIRS = new Set([
  "محمد|محمود",
  "حسن|حسين",
  "سعد|سعيد",
  "خالد|خلود",
  "يوسف|يونس",
  "احمد|امجد",
  "احمد|حامد",
  "امير|امين",
  "سالم|سليم",
  "كريم|كريمه",
  "سمير|سميره",
  "عادل|عدلي",
  "ناصر|نصر",
  "طارق|طاهر",
  "مصطفي|مصطفا",
  "علي|علا",
  "هاني|هنا",
  "راضي|رياض",
  "صالح|صلاح",
]);

const isDistinctPair = (a, b) =>
  DISTINCT_NAME_PAIRS.has(`${a}|${b}`) || DISTINCT_NAME_PAIRS.has(`${b}|${a}`);

export const normalizeArabic = (value = "") =>
  String(value || "")
    .toLowerCase()
    .replace(TASHKEEL_RE, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/[ىئ]/g, "ي")
    .replace(/ة/g, "ه")
    .replace(NON_WORD_RE, " ")
    .replace(/\s+/g, " ")
    .trim();

export const normalizePhone = (value = "") =>
  String(value || "").replace(/\D/g, "");

export const normalizeDoctorName = (value = "") => {
  let text = String(value || "")
    .toLowerCase()
    .replace(TASHKEEL_RE, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/[ىئ]/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/[/\\\-_:,.()]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  // إزالة الألقاب مثل: د. / د/ / دكتور / أ.د / Dr.
  let previous;
  do {
    previous = text;
    text = text.replace(DOCTOR_PREFIX_RE, "").trim();
  } while (text !== previous);

  // توحيد المسافات في الأسماء المركبة: عبد الله -> عبدالله، ابو بكر -> ابوبكر
  // (ملاحظة: \b في JS لا يدعم الحروف العربية، لذلك نستخدم (^|\s))
  text = text
    .replace(/(^|\s)عبد\s+/g, "$1عبد")
    .replace(/(^|\s)ابو\s+/g, "$1ابو")
    .replace(/\s+/g, " ")
    .trim();

  return text;
};

export const editDistance = (a, b) => {
  const m = a.length;
  const n = b.length;
  if (!m) return n;
  if (!n) return m;
  const prev = Array.from({ length: n + 1 }, (_, i) => i);
  const curr = new Array(n + 1);
  for (let i = 1; i <= m; i += 1) {
    curr[0] = i;
    for (let j = 1; j <= n; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(curr[j - 1] + 1, prev[j] + 1, prev[j - 1] + cost);
    }
    for (let j = 0; j <= n; j += 1) prev[j] = curr[j];
  }
  return prev[n];
};

export const similarity = (a, b) => {
  if (!a || !b) return 0;
  if (a === b) return 1;
  const maxLen = Math.max(a.length, b.length);
  return 1 - editDistance(a, b) / maxLen;
};

// التحقق من إن اسم الدكتور ثنائي على الأقل (بعد حذف الألقاب)
export const hasTwoWordsDoctor = (value = "") => {
  const normalized = normalizeDoctorName(value);
  if (!normalized) return false;
  return normalized.split(" ").filter(Boolean).length >= 2;
};

// مطابقة اسمين دكتور (بعد حذف الألقاب وتوحيد الحروف والتسامح مع خطأ إملائي بسيط)
// لو اسم ثنائي ("احمد محمد") واسم ثلاثي ("احمد محمد محمود") بيتعتبروا نفس الشخص
export const isSameDoctor = (a, b) => {
  const na = normalizeDoctorName(a);
  const nb = normalizeDoctorName(b);
  if (!na || !nb) return false;
  if (na === nb) return true;

  const ta = na.split(" ").filter(Boolean);
  const tb = nb.split(" ").filter(Boolean);

  if (ta.length !== tb.length) {
    // في حالة دمج كلمتين عن طريق الخطأ (مثلاً "أحمدعلى" vs "أحمد على")
    if (na.replace(/\s/g, "") === nb.replace(/\s/g, "")) return true;
    // لو الاتنين ثنائي على الأقل، نطابق أول كلمتين/أقصر طول مشترك (مثلاً: احمد محمد == احمد محمد محمود)
    const minLen = Math.min(ta.length, tb.length);
    if (minLen < 2) return false;
    return isTokenSequenceMatch(ta.slice(0, minLen), tb.slice(0, minLen));
  }

  return isTokenSequenceMatch(ta, tb);
};

const isTokenSequenceMatch = (ta, tb) => {
  let totalEdits = 0;
  for (let i = 0; i < ta.length; i += 1) {
    const wa = ta[i];
    const wb = tb[i];
    if (wa === wb) continue;
    if (isDistinctPair(wa, wb)) return false;
    const dist = editDistance(wa, wb);
    const maxLen = Math.max(wa.length, wb.length);
    // الأسماء القصيرة (أقل من 4 حروف) لازم تتطابق تمامًا
    if (maxLen < 4) return false;
    // نسمح بخطأ إملائي واحد فقط في الكلمة الواحدة الطويلة (5 حروف فأكثر)
    if (dist > 1 || maxLen < 5) return false;
    totalEdits += dist;
  }

  const sa = ta.join(" ");
  const sb = tb.join(" ");
  return totalEdits <= 1 && similarity(sa, sb) >= 0.85;
};

// إيجاد أقرب تطابق لاسم دكتور من قائمة أسماء موجودة مسبقًا
export const findMatchingDoctor = (input, existingNames = []) => {
  const normalized = normalizeDoctorName(input);
  if (!normalized) return null;

  // أولوية للتطابق التام بعد التوحيد
  for (const name of existingNames) {
    if (normalizeDoctorName(name) === normalized) return name;
  }

  let best = null;
  let bestScore = 0;
  for (const name of existingNames) {
    if (!isSameDoctor(input, name)) continue;
    const score = similarity(normalized, normalizeDoctorName(name));
    if (score > bestScore) {
      best = name;
      bestScore = score;
    }
  }
  return best;
};

// اقتراحات ذكية أثناء الكتابة (بتتطابق مع الألقاب والأخطاء البسيطة)
export const suggestDoctors = (query, existingNames = [], limit = 6) => {
  const unique = [];
  for (const name of existingNames) {
    const trimmed = String(name || "").trim();
    if (!trimmed) continue;
    if (!unique.some((item) => normalizeDoctorName(item) === normalizeDoctorName(trimmed))) {
      unique.push(trimmed);
    }
  }

  const nq = normalizeDoctorName(query);
  if (!nq) return unique.slice(0, limit);

  return unique
    .map((name) => {
      const nn = normalizeDoctorName(name);
      if (nn === nq) return { name, score: 3 };
      if (nn.startsWith(nq)) return { name, score: 2.5 };
      if (nn.includes(nq)) return { name, score: 2 };
      const sim = similarity(nq, nn);
      const tokenMatch = nn
        .split(" ")
        .some((token) => nq.split(" ").some((q) => q.length >= 3 && similarity(q, token) >= 0.72));
      if (sim >= 0.65 || tokenMatch) return { name, score: sim };
      return null;
    })
    .filter(Boolean)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((item) => item.name);
};

export const nutritionCaseKey = (item) =>
  `${normalizePhone(item?.phone)}|${normalizeArabic(item?.name)}`;
