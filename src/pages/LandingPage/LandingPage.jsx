import { useEffect, useRef, useState } from "react";
import doctors from "../../assets/doctors.png";
import physioSession from "../../assets/physio-session.webp";
import centerVideo from "../../assets/video.mp4";
import logo from "../../assets/image.png";
import "./LandingPage.css";

const Icon = ({ children }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.7"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    {children}
  </svg>
);
const Phone = () => (
  <Icon>
    <path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A15 15 0 0 1 3 6a2 2 0 0 1 2-2Z" />
  </Icon>
);
const Logo = () => (
  <a href="#home" className="brand">
    <img src={logo} alt="شعار مركز التقوى" />
    <div>
      <b>مركز التقوى</b>
      <small>للعلاج الطبيعي والتخسيس</small>
    </div>
  </a>
);
const links = [
  ["الرئيسية", "#home"],
  ["مجالات العلاج", "#services"],
  ["عن المركز", "#clinic"],
  ["فريقنا", "#team"],
  ["العنوان", "#location"],
];
// أيقونات الكروت: عمود فقري، جري، شنطة طبية
const icons = {
  spine: (
    <>
      <path d="M13 3c-4 3-4 6 0 9s4 6 0 9" />
      <path d="M8 5l3 1M15 8l3-1M8 11.500h3M14 14h4M8 18l3-1M13 19l3 1" />
    </>
  ),
  run: (
    <>
      <circle cx="15" cy="4" r="2" />
      <path d="M5 11l4-3 4 1-3 5 4 3-1 5M13 9l2 3 4 1M10 14l-2 4H3" />
    </>
  ),
  kit: (
    <>
      <rect x="3" y="7" width="18" height="13" rx="2" />
      <path d="M9 7V4h6v3M12 10v7M8.500 13.500h7" />
    </>
  ),
  apple: (
    <path d="M12 7c-2-2-7-2-7 4 0 5 3 10 5 10 1 0 1-1 2-1s1 1 2 1c2 0 5-5 5-10 0-6-5-6-7-4Zm0 0c0-2 1-4 3-4" />
  ),
  snow: (
    <path d="M12 3v18M4.200 7.500l15.600 9M19.800 7.500l-15.600 9M9 4l3 2 3-2M9 20l3-2 3 2" />
  ),
  spark: <path d="M13 3 5 13h6l-1 8 8-10h-6Z" />,
};
const services = [
  [
    "٠١",
    "spine",
    "آلام الظهر والمفاصل",
    "فهم أسباب الألم وتحسين الحركة تدريجيًا بتمارين تناسب حالتك وأنشطتك اليومية.",
  ],
  [
    "٠٢",
    "run",
    "تأهيل الإصابات الرياضية",
    "استعادة القوة والتوازن بعد الإصابة والرجوع للنشاط الرياضي تدريجيًا.",
  ],
  [
    "٠٣",
    "kit",
    "التأهيل بعد العمليات",
    "دعم التعافي بعد الجراحة بخطة تأهيل تركز على استعادة الحركة والوظيفة.",
  ],
  [
    "٠٤",
    "apple",
    "التغذية ومتابعة الدايت",
    "نظام غذائي يناسب حالتك وهدفك، ومتابعة منتظمة للوزن والقياسات.",
  ],
  [
    "٠٥",
    "snow",
    "كرايو وكافيتيشن",
    "جلسات ضمن برنامج التخسيس، وبنحدد المناسب ليك منها بعد التقييم.",
  ],
  [
    "٠٦",
    "spark",
    "ليزر و RF",
    "جلسات بالأجهزة يحدد المركز ملاءمتها لحالتك قبل ما تبدأ.",
  ],
];
const questions = [
  [
    "إزاي أعرف إيه المناسب لحالتي؟",
    "مش لازم تحدد بنفسك. ابدأ بالكشف، وبعد التقييم بنوضح لك الخيارات المناسبة لحالتك وهدفك.",
  ],
  [
    "الكشف والجلسات بكام؟",
    "السعر بيختلف حسب الخدمة والخطة. اتصل بالمركز على 01092425800 واعرف التفاصيل.",
  ],
  [
    "إيه اللي بيحصل في أول جلسة؟",
    "الدكتور بيسألك عن الأعراض وتاريخها، وبيقيّم حركتك وقدرتك على أداء الأنشطة، وبعدها بنحدد أهداف العلاج والخطوات المناسبة.",
  ],
  [
    "محتاج كام جلسة علاج طبيعي؟",
    "عدد الجلسات بيختلف حسب حالتك وأهدافك واستجابتك للعلاج، والطبيب بيحدد الخطة بعد التقييم.",
  ],
  [
    "أجيب معايا إيه أول زيارة؟",
    "يفضل تجيب أي تقارير أو أشعة متعلقة بالحالة، وتلبس ملابس مريحة تسهّل الحركة والتقييم.",
  ],
];

const ADDRESS = "الشواشنة، أول طريق بطن هريت";
const PHONE = "01092425800";
const HOURS = "السبت والاتنين والأربع، من ١١ الصبح لـ ٥ العصر";

const MAP_LINK =
  "https://www.bing.com/maps/search?v=2&q=%D8%A7%D9%84%D8%B4%D9%88%D8%A7%D8%B4%D9%86%D8%A9+%D8%A7%D9%88%D9%84+%D8%B7%D8%B1%D9%8A%D9%82+%D8%A8%D8%B7%D9%86+%D9%87%D8%B1%D9%8A%D8%AA&cp=29.317583%7E30.868551&lvl=15.9&style=r";
const MAP_EMBED = `https://www.google.com/maps?q=${encodeURIComponent(
  "الشواشنة طريق بطن هريت الفيوم",
)}&hl=ar&z=15&output=embed`;

const REVEAL = [
  "#services > div:first-child",
  "#services article",
  "#clinic > div > *",
  "#team > div > *",
  "#team article",
  '[aria-labelledby="faq-title"] > div:first-child',
  "details",
  "#location > *",
  "#contact > div",
].join(",");

export default function LandingPage({ onLogin }) {
  const [menu, setMenu] = useState(false);
  const [contactOpen, setContactOpen] = useState(false);
  const page = useRef(null);

  useEffect(() => {
    const items = page.current.querySelectorAll(REVEAL);
    const observer = new IntersectionObserver(
      (entries) =>
        entries
          .filter((entry) => entry.isIntersecting)
          .forEach((entry, index) => {
            entry.target.style.setProperty("--delay", `${index * 90}ms`);
            entry.target.classList.add("shown");
            observer.unobserve(entry.target);
          }),
      { threshold: 0.12 },
    );
    items.forEach((item) => {
      item.classList.add("reveal");
      observer.observe(item);
    });
    return () => observer.disconnect();
  }, []);
  const navLinks = links.map(([name, href]) => (
    <a href={href} key={href}>
      {name}
    </a>
  ));

  return (
    <div className="landing" id="home" ref={page}>
      <header>
        <div>
          <Logo />
          <nav>{navLinks}</nav>
          <button
            type="button"
            className="book-btn"
            onClick={() => setContactOpen(true)}
          >
            <Phone /> احجز موعدك
          </button>
          <button
            className="menu-btn"
            onClick={() => setMenu(!menu)}
            aria-label="القائمة"
          >
            ☰
          </button>
        </div>
        {menu && <nav>{navLinks}</nav>}
      </header>

      <main>
        <section>
          <div>
            <div>
              <p>● مركز العلاج الطبيعي والتخسيس</p>
              <h1>
                حركة أحسن،<span>حياة أسهل.</span>
              </h1>
              <p>
                سواء الألم مأثر على يومك أو عاوز تنزل وزنك، نبدأ بتقييم حالتك
                ونحط خطة تناسبك.
              </p>
              <div>
                <a href={`tel:${PHONE}`}>
                  احجز كشفك <span>←</span>
                </a>
                <a href="#clinic" className="play-link">
                  <span className="play-circle">
                    <Icon>
                      <path d="M9 6l9 6-9 6Z" />
                    </Icon>
                  </span>
                  تعرّف على المركز
                </a>
              </div>
              <p className="hero-hours">{HOURS}</p>
            </div>
            <figure>
              <img src={physioSession} alt="جلسة علاج طبيعي" />
            </figure>
          </div>
        </section>

        <section>
          {[
            "تقييم للحركة والألم",
            "خطة تأهيل تناسبك",
            "متابعة من أول خطوة",
          ].map((x) => (
            <div key={x}>
              <span>✓</span>
              {x}
            </div>
          ))}
        </section>

        <section id="services">
          <div>
            <div>
              <small>٠١ / مجالات العلاج</small>
              <h2>بنساعدك في إيه؟</h2>
            </div>
            <p>
              علاج طبيعي وتأهيل، وتغذية وجلسات تخسيس. دي المجالات اللي بنشتغل
              فيها في المركز.
            </p>
          </div>
          <div>
            {services.map((s) => (
              <article key={s[0]}>
                <div>
                  <span>
                    <Icon>{icons[s[1]]}</Icon>
                  </span>
                  <small>{s[0]}</small>
                </div>
                <h3>{s[2]}</h3>
                <p>{s[3]}</p>
              </article>
            ))}
          </div>
        </section>

        <section id="clinic">
          <div>
            <div>
              <small>٠٢ / عن المركز</small>
              <h2>
                خد فكرة عن المكان
                <br />
                قبل أول زيارة.
              </h2>
              <p>
                أول زيارة بتبدأ بالكلام عن الألم أو الحركة اللي حابب ترجع لها.
                بعدها بنقيّم حالتك ونتكلم معاك عن أهداف التأهيل والخطوات اللي
                تناسبك.
              </p>
              <a href="#team">تعرّف على الفريق ←</a>
            </div>
            <figure>
              <video controls src={centerVideo} />
              <figcaption>▶ فيديو جولة داخل المركز</figcaption>
            </figure>
          </div>
        </section>

        <section id="team">
          <div>
            <div>
              <small>٠٣ / فريقنا</small>
              <h2>تعرّف على الدكاتره</h2>
              <article>
                <span>♙</span>
                <h3>د. رحمة عبدالوهاب الروبي</h3>
              </article>
              <article>
                <span>♙</span>
                <h3>د. علي زين العوفي</h3>
              </article>
            </div>
            <figure>
              <img src={doctors} alt="فريق الأطباء" />
            </figure>
          </div>
        </section>

        <section aria-labelledby="faq-title">
          <div>
            <small>٠٤ / قبل زيارتك</small>
            <h2 id="faq-title">أسئلة شائعة</h2>
          </div>
          <div>
            {questions.map((q) => (
              <details key={q[0]}>
                <summary>
                  {q[0]} <b aria-hidden="true">+</b>
                </summary>
                <p>{q[1]}</p>
              </details>
            ))}
          </div>
        </section>

        <section id="location">
          <div>
            <small>٠٥ / مكاننا</small>
            <h2>زورنا في المركز</h2>
            <p>📍 {ADDRESS}</p>
            <p>🕚 {HOURS}</p>
            <a href={MAP_LINK} target="_blank" rel="noreferrer">
              افتح اللوكيشن ↖
            </a>
          </div>
          <iframe
            title="خريطة موقع المركز"
            src={MAP_EMBED}
            loading="lazy"
            referrerPolicy="no-referrer-when-downgrade"
          />
        </section>

        <section id="contact">
          <div>
            <div>
              <small>٠٦ / تواصل معنا</small>
              <h2>ابدأ أول خطوة.</h2>
              <p>للاستفسار أو حجز أول كشف. مواعيدنا {HOURS}.</p>
            </div>
            <div className="contact-actions">
              <a href={`tel:${PHONE}`}>
                <Phone /> اتصل بالمركز <bdi>{PHONE}</bdi>
              </a>
              <a
                className="fb-btn"
                href="https://www.facebook.com/profile.php?id=100066891776474"
                target="_blank"
                rel="noreferrer"
              >
                صفحة الفيسبوك ↖
              </a>
            </div>
          </div>
        </section>
      </main>

      <footer>
        <div>
          <Logo />
          <p>المحتوى للتعريف بخدمات المركز، ومش بديل عن التقييم الطبي.</p>
          <div className="footer-actions">
            <button type="button" onClick={onLogin}>
              دخول الفريق
            </button>
            <a href="#home">الرجوع للأعلى ↑</a>
          </div>{" "}
        </div>
      </footer>

      {contactOpen && (
        <div
          className="lp-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="حجز موعد"
          onClick={() => setContactOpen(false)}
        >
          <div className="lp-modal" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              className="lp-modal-close"
              aria-label="إغلاق"
              onClick={() => setContactOpen(false)}
            >
              ×
            </button>
            <h3>احجز موعدك</h3>
            <p className="lp-modal-phone" dir="ltr">
              {PHONE}
            </p>
            <p className="lp-modal-sub">اختار طريقة التواصل المناسبة ليك:</p>
            <div className="lp-modal-options">
              <a
                href={`tel:${PHONE}`}
                className="lp-opt-call"
                onClick={() => setContactOpen(false)}
              >
                اتصال
              </a>
              <a
                href={`https://wa.me/2${PHONE}?text=${encodeURIComponent(
                  "السلام عليكم، أرغب في حجز موعد في مركز التقوى للعلاج الطبيعي والتخسيس.",
                )}`}
                target="_blank"
                rel="noreferrer"
                className="lp-opt-wa"
                onClick={() => setContactOpen(false)}
              >
                واتساب
              </a>
            </div>
            <button
              type="button"
              className="lp-modal-cancel"
              onClick={() => setContactOpen(false)}
            >
              إلغاء
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
