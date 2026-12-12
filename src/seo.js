/**
 * MATHLAB v8.6 — Edge SEO, Server-Side Rendered Course/Exam Pages, Dynamic Sitemap & JSON-LD
 * -----------------------------------------------------------------------------------------------
 * Built for Google Search Central 2026 standards:
 *  - Dynamic `/robots.txt` (allows CSS/JS, blocks `/api/`, declares absolute Sitemap URL)
 *  - Dynamic `/sitemap.xml` from D1 (only canonical, indexable URLs with accurate `<lastmod>`)
 *  - True Edge SSR HTML pages for `/course/:id` and `/exam/:id` (with true HTTP 404 on missing IDs!)
 *  - Valid Schema.org JSON-LD: `EducationalOrganization`, `WebSite`, `ItemList` (Course List),
 *    individual `Course`, `LearningResource`, and `BreadcrumbList`
 *  - Open Graph & Twitter Card metadata + optional Google Search Console meta verification
 */

function escHtml(val) {
  return String(val ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function escXml(val) {
  return String(val ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function toFa(v) {
  return String(v ?? "").replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[Number(d)]);
}

function fmtToman(n) {
  const v = Math.floor(Number(n || 0));
  return v <= 0 ? "رایگان" : toFa(v.toLocaleString("en-US")) + " تومان";
}

function safeJsonLd(obj) {
  return JSON.stringify(obj).replace(/</g, "\\u003c");
}

function getOrgSchema(origin) {
  return {
    "@type": "EducationalOrganization",
    "@id": `${origin}/#organization`,
    name: "آکادمی ریاضی مثلب (MATHLAB)",
    alternateName: "MATHLAB Academy",
    url: `${origin}/`,
    logo: `${origin}/icons/icon-512.png`,
    sameAs: ["https://t.me/mathxlabb"],
    description:
      "آکادمی تخصصی آموزش ریاضی کنکور تجربی و ریاضی؛ شامل دوره‌های ویدیویی رایگان و ویژه، آزمون‌های آنلاین استاندارد با کارنامه تحلیلی مبحثی و جزوات PDF.",
  };
}

/**
 * Generates `/robots.txt` dynamically for the active host (supports both custom domain & workers.dev).
 */
export function buildRobotsTxt(origin) {
  return [
    "User-agent: *",
    "Allow: /",
    "Disallow: /api/",
    "",
    `Sitemap: ${origin}/sitemap.xml`,
    "",
  ].join("\n");
}

/**
 * Generates `/sitemap.xml` dynamically from D1 published courses & exams.
 */
export async function buildDynamicSitemapXml(db, origin) {
  const [coursesRes, examsRes] = await db.batch([
    db.prepare("SELECT id, created_at FROM courses WHERE status = 'published' ORDER BY created_at DESC LIMIT 500"),
    db.prepare("SELECT id, created_at FROM exams ORDER BY created_at DESC LIMIT 500"),
  ]);

  const nowIso = new Date().toISOString();
  const urls = [
    { loc: `${origin}/`, lastmod: nowIso },
  ];

  for (const c of coursesRes.results || []) {
    urls.push({
      loc: `${origin}/course/${encodeURIComponent(c.id)}`,
      lastmod: c.created_at || nowIso,
    });
  }
  for (const ex of examsRes.results || []) {
    urls.push({
      loc: `${origin}/exam/${encodeURIComponent(ex.id)}`,
      lastmod: ex.created_at || nowIso,
    });
  }

  const body = urls
    .map(
      (u) =>
        `  <url>\n    <loc>${escXml(u.loc)}</loc>\n    <lastmod>${escXml(u.lastmod)}</lastmod>\n  </url>`
    )
    .join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body}\n</urlset>\n`;
}

/**
 * Builds `<head>` SEO tags + JSON-LD (`EducationalOrganization`, `WebSite`, and `ItemList` of `Course`)
 * to inject into the homepage HTML at the Edge so Googlebot & AI crawlers see rich structured data immediately.
 */
export async function buildHomepageHeadInjection(db, env, origin) {
  const { results } = await db
    .prepare(
      "SELECT id, title, topic, description, is_paid, price_toman, discount_price_toman FROM courses WHERE status = 'published' ORDER BY featured DESC, created_at DESC LIMIT 30"
    )
    .all();
  const courses = results || [];

  const graph = [
    getOrgSchema(origin),
    {
      "@type": "WebSite",
      "@id": `${origin}/#website`,
      url: `${origin}/`,
      name: "آکادمی ریاضی مثلب | MATHLAB",
      inLanguage: "fa-IR",
      publisher: { "@id": `${origin}/#organization` },
    },
  ];

  if (courses.length > 0) {
    graph.push({
      "@type": "ItemList",
      name: "دوره‌های آموزش ریاضی کنکور آکادمی مثلب",
      numberOfItems: courses.length,
      itemListElement: courses.map((c, idx) => ({
        "@type": "ListItem",
        position: idx + 1,
        url: `${origin}/course/${encodeURIComponent(c.id)}`,
        item: {
          "@type": "Course",
          name: c.title,
          description:
            (c.description && c.description.length >= 20
              ? c.description
              : `دوره تخصصی آموزش ${c.topic || "ریاضی کنکور"} در آکادمی ریاضی مثلب همراه با تدریس ویدیویی و حل تست.`),
          url: `${origin}/course/${encodeURIComponent(c.id)}`,
          provider: { "@id": `${origin}/#organization` },
          inLanguage: "fa",
          isAccessibleForFree: Number(c.is_paid) === 0,
        },
      })),
    });
  }

  const gscToken = String(env.GSC_VERIFICATION_TOKEN || "").trim();
  const desc =
    "آکادمی ریاضی مثلب (MATHLAB): دوره‌های رایگان و تخصصی ریاضی کنکور تجربی و ریاضی، آزمون‌های آنلاین استاندارد با کارنامه تحلیلی مبحثی، تراز تخمینی و جزوات PDF.";

  const tags = [
    `<meta name="description" content="${escHtml(desc)}" />`,
    `<meta name="robots" content="index, follow, max-image-preview:large" />`,
    `<link rel="canonical" href="${escHtml(origin)}/" />`,
    gscToken ? `<meta name="google-site-verification" content="${escHtml(gscToken)}" />` : "",
    `<meta property="og:type" content="website" />`,
    `<meta property="og:locale" content="fa_IR" />`,
    `<meta property="og:site_name" content="آکادمی ریاضی مثلب" />`,
    `<meta property="og:title" content="آکادمی ریاضی مثلب | دوره‌های کنکور، آزمون آنلاین و کارنامه تحلیلی" />`,
    `<meta property="og:description" content="${escHtml(desc)}" />`,
    `<meta property="og:url" content="${escHtml(origin)}/" />`,
    `<meta property="og:image" content="${escHtml(origin)}/icons/icon-512.png" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:title" content="آکادمی ریاضی مثلب | دوره‌های کنکور و آزمون آنلاین" />`,
    `<meta name="twitter:description" content="${escHtml(desc)}" />`,
    `<script type="application/ld+json">${safeJsonLd({ "@context": "https://schema.org", "@graph": graph })}</script>`,
  ].filter(Boolean);

  return tags.join("\n  ");
}

/**
 * Builds crawlable `<a href>` links for the homepage raw HTML so crawlers discover
 * every `/course/:id` and `/exam/:id` page without needing JavaScript execution.
 */
export async function buildHomepageCrawlLinksHtml(db, origin) {
  const [cRes, eRes] = await db.batch([
    db.prepare("SELECT id, title, topic FROM courses WHERE status = 'published' ORDER BY created_at DESC LIMIT 30"),
    db.prepare("SELECT id, title FROM exams ORDER BY created_at DESC LIMIT 30"),
  ]);
  const courses = cRes.results || [];
  const exams = eRes.results || [];
  if (!courses.length && !exams.length) return "";

  const cLinks = courses
    .map((c) => `<li><a href="/course/${encodeURIComponent(c.id)}">${escHtml(c.title)} (${escHtml(c.topic || "ریاضی")})</a></li>`)
    .join("");
  const eLinks = exams
    .map((e) => `<li><a href="/exam/${encodeURIComponent(e.id)}">${escHtml(e.title)}</a></li>`)
    .join("");

  return `
  <noscript>
    <section style="max-width:960px;margin:24px auto;padding:18px;font-family:Tahoma,sans-serif;direction:rtl;">
      <h2>دوره‌های آموزش ریاضی آکادمی مثلب</h2>
      <ul>${cLinks}</ul>
      <h2>آزمون‌های آنلاین ریاضی کنکور</h2>
      <ul>${eLinks}</ul>
    </section>
  </noscript>`;
}

/**
 * Renders a complete, ultra-fast Server-Side Rendered (SSR) HTML page for `/course/:id`.
 * Returns HTTP 404 if the course does not exist (no Soft-404!).
 */
export async function renderCourseSsrPage(db, env, origin, courseId) {
  const row = await db
    .prepare("SELECT * FROM courses WHERE id = ? AND status = 'published'")
    .bind(courseId)
    .first();

  if (!row) {
    return new Response(
      `<!DOCTYPE html><html lang="fa" dir="rtl"><head><meta charset="UTF-8"/><meta name="robots" content="noindex"/><title>دوره یافت نشد | آکادمی ریاضی مثلب</title><link rel="stylesheet" href="/styles.css"/></head><body style="padding:40px;text-align:center;"><h1>۴۰۴ — دوره مورد نظر یافت نشد</h1><p>این دوره حذف شده یا آدرس آن تغییر کرده است.</p><a class="btn" href="/">بازگشت به صفحه اصلی آکادمی مثلب</a></body></html>`,
      { status: 404, headers: { "Content-Type": "text/html; charset=utf-8", "X-Robots-Tag": "noindex" } }
    );
  }

  let syllabus = [];
  try { syllabus = JSON.parse(row.syllabus_json || "[]"); } catch {}
  const isPaid = Number(row.is_paid) === 1;
  const effPrice =
    isPaid && Number(row.discount_price_toman || 0) > 0 && Number(row.discount_price_toman) < Number(row.price_toman)
      ? Number(row.discount_price_toman)
      : isPaid
      ? Number(row.price_toman || 0)
      : 0;

  const pageUrl = `${origin}/course/${encodeURIComponent(row.id)}`;
  const desc =
    (row.description && row.description.trim().length >= 20
      ? row.description.trim()
      : `دوره تخصصی ${row.title} (${row.topic || "ریاضی کنکور"}) در آکادمی ریاضی مثلب همراه با تدریس ویدیویی و تست‌های استاندارد کنکور.`).slice(0, 160);

  const otherRes = await db
    .prepare("SELECT id, title, topic FROM courses WHERE status = 'published' AND id != ? ORDER BY created_at DESC LIMIT 6")
    .bind(row.id)
    .all();
  const others = otherRes.results || [];

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      getOrgSchema(origin),
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "آکادمی ریاضی مثلب", item: `${origin}/` },
          { "@type": "ListItem", position: 2, name: row.title, item: pageUrl },
        ],
      },
      {
        "@type": "Course",
        name: row.title,
        description: desc,
        url: pageUrl,
        inLanguage: "fa",
        educationalLevel: "کنکور سراسری",
        isAccessibleForFree: !isPaid,
        provider: { "@id": `${origin}/#organization` },
        hasCourseInstance: {
          "@type": "CourseInstance",
          courseMode: "online",
        },
        ...(effPrice > 0
          ? {
              offers: {
                "@type": "Offer",
                price: effPrice * 10,
                priceCurrency: "IRR",
                availability: "https://schema.org/InStock",
                url: pageUrl,
              },
            }
          : {}),
      },
    ],
  };

  const gscToken = String(env.GSC_VERIFICATION_TOKEN || "").trim();
  const sylHtml = syllabus.length
    ? `<section class="card mt-16"><h2 class="card-title">سرفصل‌های آموزشی دوره</h2><ul class="syllabus-list">${syllabus
        .map((s, i) => `<li><span class="badge neutral tnum">${toFa(i + 1)}</span><span>${escHtml(s)}</span></li>`)
        .join("")}</ul></section>`
    : "";

  const relatedHtml = others.length
    ? `<section class="card mt-16"><h2 class="card-title">سایر دوره‌های آکادمی ریاضی مثلب</h2><div class="btn-group mt-12">${others
        .map((o) => `<a class="btn secondary sm" href="/course/${encodeURIComponent(o.id)}">${escHtml(o.title)}</a>`)
        .join("")}</div></section>`
    : "";

  const html = `<!DOCTYPE html>
<html lang="fa" dir="rtl">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escHtml(row.title)} | آکادمی ریاضی مثلب</title>
  <meta name="description" content="${escHtml(desc)}" />
  <meta name="robots" content="index, follow, max-image-preview:large" />
  <link rel="canonical" href="${escHtml(pageUrl)}" />
  ${gscToken ? `<meta name="google-site-verification" content="${escHtml(gscToken)}" />` : ""}
  <meta property="og:type" content="website" />
  <meta property="og:locale" content="fa_IR" />
  <meta property="og:site_name" content="آکادمی ریاضی مثلب" />
  <meta property="og:title" content="${escHtml(row.title)} | آکادمی ریاضی مثلب" />
  <meta property="og:description" content="${escHtml(desc)}" />
  <meta property="og:url" content="${escHtml(pageUrl)}" />
  <meta property="og:image" content="${escHtml(origin)}/icons/icon-512.png" />
  <link rel="icon" type="image/png" href="/icons/icon-192.png" />
  <link rel="stylesheet" href="/styles.css" />
  <script type="application/ld+json">${safeJsonLd(jsonLd)}</script>
</head>
<body>
  <main style="max-width:860px;margin:0 auto;padding:24px 16px 64px;">
    <nav aria-label="مسیر صفحه" class="card-sub" style="margin-bottom:14px;">
      <a href="/">صفحه اصلی آکادمی مثلب</a> &nbsp;/&nbsp; <span>${escHtml(row.topic || "دوره‌ها")}</span> &nbsp;/&nbsp; <strong>${escHtml(row.title)}</strong>
    </nav>

    <article class="card">
      <div class="btn-group" style="margin-bottom:10px;">
        <span class="badge">${escHtml(row.topic || "ریاضی کنکور")}</span>
        <span class="badge ${isPaid ? "warn" : "ok"}">${isPaid ? "دوره ویژه" : "دوره رایگان"}</span>
        <span class="badge neutral tnum">اعتبار: ${toFa(row.valid_days || 180)} روز</span>
      </div>
      <h1 style="margin:0 0 10px;font-size:1.5rem;line-height:1.4;">${escHtml(row.title)}</h1>
      <p style="font-size:0.95rem;color:var(--text-2);line-height:1.9;">${escHtml(row.description || desc)}</p>
      <div class="price-row mt-16">
        <span style="font-weight:700;">شهریه دوره:</span>
        <span class="price-main ${isPaid ? "" : "free"}">${isPaid ? fmtToman(effPrice) : "کاملاً رایگان"}</span>
      </div>
      <div class="btn-group mt-12">
        <a class="btn lg" href="/?course=${encodeURIComponent(row.id)}">${isPaid ? "مشاهده و ثبت‌نام در این دوره" : "شروع رایگان این دوره"}</a>
        <a class="btn secondary" href="/">بازگشت به همه دوره‌ها</a>
      </div>
    </article>

    ${sylHtml}
    ${relatedHtml}
  </main>
</body>
</html>`;

  return new Response(html, {
    status: 200,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "public, max-age=60, s-maxage=300, stale-while-revalidate=3600",
    },
  });
}

/**
 * Renders a complete Server-Side Rendered (SSR) HTML page for `/exam/:id`.
 * Returns HTTP 404 if the exam does not exist (no Soft-404!).
 */
export async function renderExamSsrPage(db, env, origin, examId) {
  const row = await db.prepare("SELECT * FROM exams WHERE id = ?").bind(examId).first();
  if (!row) {
    return new Response(
      `<!DOCTYPE html><html lang="fa" dir="rtl"><head><meta charset="UTF-8"/><meta name="robots" content="noindex"/><title>آزمون یافت نشد | آکادمی ریاضی مثلب</title><link rel="stylesheet" href="/styles.css"/></head><body style="padding:40px;text-align:center;"><h1>۴۰۴ — آزمون مورد نظر یافت نشد</h1><a class="btn" href="/">بازگشت به صفحه اصلی آکادمی مثلب</a></body></html>`,
      { status: 404, headers: { "Content-Type": "text/html; charset=utf-8", "X-Robots-Tag": "noindex" } }
    );
  }

  let questions = [];
  try { questions = JSON.parse(row.questions_json || "[]"); } catch {}
  const topics = Array.from(new Set(questions.map((q) => q.topic).filter(Boolean)));
  const pageUrl = `${origin}/exam/${encodeURIComponent(row.id)}`;
  const desc = `آزمون آنلاین رایگان ${row.title} با ${toFa(questions.length)} سوال تستی، زمان ${toFa(row.duration_minutes)} دقیقه، محاسبه درصد نمره منفی، تراز تخمینی و کارنامه مبحثی در آکادمی ریاضی مثلب.`;

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      getOrgSchema(origin),
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "آکادمی ریاضی مثلب", item: `${origin}/` },
          { "@type": "ListItem", position: 2, name: row.title, item: pageUrl },
        ],
      },
      {
        "@type": "LearningResource",
        name: row.title,
        description: desc,
        url: pageUrl,
        inLanguage: "fa",
        educationalUse: "assessment",
        isAccessibleForFree: true,
        timeRequired: `PT${Math.max(1, Number(row.duration_minutes || 20))}M`,
        provider: { "@id": `${origin}/#organization` },
      },
    ],
  };

  const gscToken = String(env.GSC_VERIFICATION_TOKEN || "").trim();
  const html = `<!DOCTYPE html>
<html lang="fa" dir="rtl">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escHtml(row.title)} | آزمون آنلاین آکادمی ریاضی مثلب</title>
  <meta name="description" content="${escHtml(desc)}" />
  <meta name="robots" content="index, follow" />
  <link rel="canonical" href="${escHtml(pageUrl)}" />
  ${gscToken ? `<meta name="google-site-verification" content="${escHtml(gscToken)}" />` : ""}
  <meta property="og:type" content="website" />
  <meta property="og:locale" content="fa_IR" />
  <meta property="og:title" content="${escHtml(row.title)} | آکادمی ریاضی مثلب" />
  <meta property="og:description" content="${escHtml(desc)}" />
  <meta property="og:url" content="${escHtml(pageUrl)}" />
  <meta property="og:image" content="${escHtml(origin)}/icons/icon-512.png" />
  <link rel="icon" type="image/png" href="/icons/icon-192.png" />
  <link rel="stylesheet" href="/styles.css" />
  <script type="application/ld+json">${safeJsonLd(jsonLd)}</script>
</head>
<body>
  <main style="max-width:860px;margin:0 auto;padding:24px 16px 64px;">
    <nav aria-label="مسیر صفحه" class="card-sub" style="margin-bottom:14px;">
      <a href="/">صفحه اصلی آکادمی مثلب</a> &nbsp;/&nbsp; <span>آزمون‌های آنلاین</span> &nbsp;/&nbsp; <strong>${escHtml(row.title)}</strong>
    </nav>

    <article class="card">
      <div class="btn-group" style="margin-bottom:10px;">
        <span class="badge ok">آزمون آنلاین رایگان</span>
        <span class="badge neutral tnum">${toFa(questions.length)} سوال تستی</span>
        <span class="badge neutral tnum">زمان: ${toFa(row.duration_minutes)} دقیقه</span>
      </div>
      <h1 style="margin:0 0 10px;font-size:1.5rem;line-height:1.4;">${escHtml(row.title)}</h1>
      <p style="font-size:0.95rem;color:var(--text-2);line-height:1.9;">${escHtml(row.subtitle || desc)}</p>
      ${topics.length ? `<div class="btn-group mt-12">${topics.map((t) => `<span class="badge">${escHtml(t)}</span>`).join("")}</div>` : ""}
      <div class="btn-group mt-20">
        <a class="btn lg" href="/?exam=${encodeURIComponent(row.id)}">شروع فوری آزمون و دریافت کارنامه</a>
        <a class="btn secondary" href="/">بازگشت به صفحه اصلی</a>
      </div>
    </article>
  </main>
</body>
</html>`;

  return new Response(html, {
    status: 200,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "public, max-age=60, s-maxage=300, stale-while-revalidate=3600",
    },
  });
}
