#!/usr/bin/env node
/**
 * Post-build：為公開頁面生成獨立 HTML（各自 title / description / canonical / JSON-LD + 靜態內容），
 * 另生成 app.html（SPA fallback，無 canonical）、404.html、sitemap.xml、llms.txt。
 * 內容來源：src/seo/siteSeo.json + src/i18n/locales/zh-TW.json（與 React 頁面同一份資料）。
 */
const fs = require('fs');
const path = require('path');

const BUILD_DIR = process.env.BUILD_PATH
  ? path.resolve(__dirname, '..', process.env.BUILD_PATH)
  : path.join(__dirname, '..', 'build');
const seo = require('../src/seo/siteSeo.json');
const zh = require('../src/i18n/locales/zh-TW.json');

const SITE = seo.siteUrl;
const IMAGE = `${SITE}${seo.defaultImage}`;

const esc = (s) =>
  String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const t = (key) => {
  const value = key.split('.').reduce((o, k) => (o == null ? undefined : o[k]), zh);
  if (typeof value !== 'string') throw new Error(`[prerender-seo] 缺少 i18n key: ${key}`);
  return value;
};

const fullTitle = (title) => (/picklevibes/i.test(title) ? title : `${title} | Picklevibes`);
const absUrl = (p) => (p === '/' ? `${SITE}/` : `${SITE}${p}`);
const jsonLd = (data) =>
  `<script data-rh="true" type="application/ld+json">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>`;

function storeStructuredData(store) {
  return {
    '@context': 'https://schema.org',
    '@type': 'SportsActivityLocation',
    name: store.name,
    description: store.description,
    url: absUrl(store.path),
    image: IMAGE,
    telephone: seo.phone,
    email: seo.email,
    sport: 'Pickleball',
    address: {
      '@type': 'PostalAddress',
      streetAddress: store.streetAddress,
      addressLocality: store.addressLocality,
      addressRegion: '香港',
      addressCountry: 'HK',
    },
    ...(store.geo ? { geo: { '@type': 'GeoCoordinates', ...store.geo } } : {}),
    ...(store.openingHours ? { openingHours: store.openingHours } : {}),
    amenityFeature: store.facilities.map((name) => ({
      '@type': 'LocationFeatureSpecification',
      name,
      value: true,
    })),
  };
}

function faqItems() {
  return seo.faqCategories.map((c) => ({
    heading: t(`faqPage.categories.${c.categoryKey}`),
    items: c.itemIds.map((id) => ({ q: t(`faqPage.items.${id}.q`), a: t(`faqPage.items.${id}.a`) })),
  }));
}

/* ---------- 靜態內容（React 掛載後會被取代） ---------- */

const list = (items) => `<ul>${items.map((i) => `<li>${esc(i)}</li>`).join('')}</ul>`;
const link = (href, text) => `<a href="${esc(href)}">${esc(text)}</a>`;

function navHtml() {
  const links = [
    ['/', '首頁'],
    ...seo.stores.map((s) => [s.path, s.name]),
    ['/courts', '場地及收費'],
    ['/pricing', '價格'],
    ['/activities', '活動及課程'],
    [seo.teamBuilding.path, '團建及派對包場'],
    ['/faq', '常見問題'],
    ['/about', '關於我們'],
  ];
  return `<nav aria-label="主要頁面"><ul>${links.map(([h, x]) => `<li>${link(h, x)}</li>`).join('')}</ul></nav>`;
}

function footerHtml() {
  const stores = seo.stores.map((s) => `<li>${link(s.path, s.name)}：${esc(s.address)}</li>`).join('');
  return `<footer><h2>PickleVibes 分店</h2><ul>${stores}</ul><p>電話：${esc(seo.phone)}｜電郵：${link(
    `mailto:${seo.email}`,
    seo.email
  )}</p></footer>`;
}

function wrap(inner) {
  return `<div class="max-w-4xl mx-auto px-4 py-12 text-gray-800">${navHtml()}<main>${inner}</main>${footerHtml()}</div>`;
}

function storeBody(store) {
  const others = seo.stores.filter((s) => s.slug !== store.slug);
  return wrap(
    `<h1>${esc(store.name)}</h1><p>${esc(store.intro)}</p>` +
      `<p>${link('/booking', '立即預約')}｜${link('/courts', '睇場地及收費')}</p>` +
      `<h2>地址</h2><p>${esc(store.address)}</p>` +
      `<h2>交通</h2><p>${esc(store.mtr)}${store.mtrExit ? ` ${esc(store.mtrExit)}出口` : ''}</p>` +
      `<h2>營業時間</h2><p>${esc(store.hours || '請於預約頁查看可預約時段')}</p>` +
      `<h2>場地</h2>${list(store.courts)}` +
      `<h2>設施</h2>${list(store.facilities)}` +
      `<h2>有冇提供球拍？</h2><p>${esc(store.rackets)}</p>` +
      `<h2>租場幾錢？</h2><p>採用積分制（HKD 1 = 1 積分），收費按場地類型同時段計算。最新價錢請睇${link(
        '/courts',
        '場地及收費'
      )}；VIP 會員享場租 8 折。</p>` +
      `<h2>公司團建、派對包場</h2><p>${link(seo.teamBuilding.path, '團建及派對包場')}</p>` +
      (others.length ? `<h2>其他分店</h2><ul>${others.map((s) => `<li>${link(s.path, s.name)}</li>`).join('')}</ul>` : '')
  );
}

function teamBody() {
  const tb = seo.teamBuilding;
  const sections = tb.sections
    .map(
      (s) =>
        `<h2>${esc(s.h2)}</h2>` +
        (s.paragraphs || []).map((p) => `<p>${esc(p)}</p>`).join('') +
        (s.list ? list(s.list) : '')
    )
    .join('');
  return wrap(
    `<h1>${esc(tb.h1)}</h1><p>${esc(tb.intro)}</p>${sections}` +
      `<p>${link(`tel:${seo.phone.replace(/\s/g, '')}`, '致電查詢包場')}｜${link(`mailto:${seo.email}`, '電郵查詢')}</p>`
  );
}

function pageBody(page) {
  let inner = `<h1>${esc(page.h1)}</h1>`;
  if (page.intro) inner += `<p>${esc(page.intro)}</p>`;
  if (page.faq) {
    inner += `<p>${esc(t('faqPage.subtitle'))}</p>`;
    inner += faqItems()
      .map((c) => `<h2>${esc(c.heading)}</h2>${c.items.map((i) => `<h3>${esc(i.q)}</h3><p>${esc(i.a)}</p>`).join('')}`)
      .join('');
  }
  if (page.path === '/' || page.path === '/courts') {
    inner += `<h2>分店</h2><ul>${seo.stores
      .map((s) => `<li>${link(s.path, s.name)}：${esc(s.address)}</li>`)
      .join('')}</ul>`;
  }
  if (page.path === '/') {
    inner += `<p>${link('/booking', '立即預約場地')}｜${link('/courts', '場地及收費')}｜${link(
      seo.teamBuilding.path,
      '團建及派對包場'
    )}</p>`;
  }
  return wrap(inner);
}

/* ---------- head ---------- */

const MANAGED_TAG_RE = new RegExp(
  [
    '<title>[\\s\\S]*?</title>',
    '<meta[^>]*\\b(?:name|property)="(?:description|keywords|robots|og:[^"]+|twitter:[^"]+)"[^>]*>',
    '<link[^>]*\\brel="canonical"[^>]*>',
    '<script[^>]*type="application/ld\\+json"[^>]*>[\\s\\S]*?</script>',
  ].join('|'),
  'g'
);

function extractDefaultJsonLd(html) {
  const m = html.match(/<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/);
  return m ? JSON.parse(m[1]) : null;
}

function headTags({ title, description, path: pagePath, noindex, structuredData }) {
  const ft = fullTitle(title);
  const tags = [
    `<title>${esc(ft)}</title>`,
    `<meta data-rh="true" name="description" content="${esc(description)}">`,
    `<meta data-rh="true" name="robots" content="${noindex ? 'noindex, nofollow' : 'index, follow'}">`,
    `<meta data-rh="true" property="og:title" content="${esc(ft)}">`,
    `<meta data-rh="true" property="og:description" content="${esc(description)}">`,
    `<meta data-rh="true" property="og:type" content="website">`,
    `<meta data-rh="true" property="og:image" content="${IMAGE}">`,
    `<meta data-rh="true" property="og:site_name" content="Picklevibes">`,
    `<meta data-rh="true" property="og:locale" content="zh_HK">`,
    `<meta data-rh="true" name="twitter:card" content="summary_large_image">`,
    `<meta data-rh="true" name="twitter:title" content="${esc(ft)}">`,
    `<meta data-rh="true" name="twitter:description" content="${esc(description)}">`,
    `<meta data-rh="true" name="twitter:image" content="${IMAGE}">`,
  ];
  if (pagePath) {
    tags.push(`<meta data-rh="true" property="og:url" content="${absUrl(pagePath)}">`);
    tags.push(`<link data-rh="true" rel="canonical" href="${absUrl(pagePath)}">`);
  }
  if (structuredData) tags.push(jsonLd(structuredData));
  return tags.join('');
}

function render(template, head, body) {
  let html = template.replace(MANAGED_TAG_RE, '');
  html = html.replace(/<html[^>]*>/, '<html lang="zh-HK">');
  html = html.replace('</head>', `${head}</head>`);
  if (body) html = html.replace(/<div id="root"><\/div>/, `<div id="root">${body}</div>`);
  return html;
}

function write(relPath, content) {
  const out = path.join(BUILD_DIR, relPath);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, content);
}

function main() {
  const templatePath = path.join(BUILD_DIR, 'index.html');
  if (!fs.existsSync(templatePath)) throw new Error('[prerender-seo] build/index.html 不存在，請先 build');
  const appTemplatePath = path.join(BUILD_DIR, 'app.html');
  // 重跑時以 app.html（未被覆寫的模板）為準
  const template = fs.readFileSync(fs.existsSync(appTemplatePath) ? appTemplatePath : templatePath, 'utf8');
  if (!/<div id="root"><\/div>/.test(template)) throw new Error('[prerender-seo] 模板找不到 <div id="root"></div>');
  const defaultLd = extractDefaultJsonLd(template);

  const entries = [];

  for (const page of seo.pages) {
    const title = page.title || t(page.titleKey);
    const description = page.description || t(page.descriptionKey);
    const structuredData = page.faq
      ? {
          '@context': 'https://schema.org',
          '@type': 'FAQPage',
          mainEntity: faqItems().flatMap((c) =>
            c.items.map((i) => ({ '@type': 'Question', name: i.q, acceptedAnswer: { '@type': 'Answer', text: i.a } }))
          ),
        }
      : defaultLd;
    entries.push({
      path: page.path,
      priority: page.priority,
      changefreq: page.changefreq,
      title,
      description,
      html: render(template, headTags({ title, description, path: page.path, structuredData }), pageBody(page)),
    });
  }

  for (const store of seo.stores) {
    entries.push({
      path: store.path,
      priority: '0.9',
      changefreq: 'monthly',
      title: store.title,
      description: store.description,
      html: render(
        template,
        headTags({ title: store.title, description: store.description, path: store.path, structuredData: storeStructuredData(store) }),
        storeBody(store)
      ),
    });
  }

  const tb = seo.teamBuilding;
  entries.push({
    path: tb.path,
    priority: '0.8',
    changefreq: 'monthly',
    title: tb.title,
    description: tb.description,
    html: render(template, headTags({ title: tb.title, description: tb.description, path: tb.path, structuredData: defaultLd }), teamBody()),
  });

  // SPA fallback：無 canonical / og:url，交由 Helmet 按實際路徑設定
  const home = seo.pages.find((p) => p.path === '/');
  write(
    'app.html',
    render(template, headTags({ title: home.title, description: home.description, structuredData: defaultLd }))
  );

  write(
    '404.html',
    render(
      template,
      headTags({ title: '找不到頁面 | Picklevibes', description: '你要找的頁面不存在。', noindex: true }),
      wrap('<h1>找不到頁面</h1><p>你要找的頁面不存在或已移除。</p>')
    )
  );

  for (const e of entries) write(e.path === '/' ? 'index.html' : `${e.path.slice(1)}.html`, e.html);

  const today = new Date().toISOString().slice(0, 10);
  write(
    'sitemap.xml',
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
      entries
        .map(
          (e) =>
            `  <url>\n    <loc>${absUrl(e.path)}</loc>\n    <lastmod>${today}</lastmod>\n    <changefreq>${e.changefreq}</changefreq>\n    <priority>${e.priority}</priority>\n  </url>`
        )
        .join('\n') +
      '\n</urlset>\n'
  );

  const pageLine = (e) => `- [${fullTitle(e.title)}](${absUrl(e.path)}): ${e.description}`;
  const storeEntries = entries.filter((e) => seo.stores.some((s) => s.path === e.path));
  const otherEntries = entries.filter((e) => !storeEntries.includes(e));
  write(
    'llms.txt',
    [
      '# PickleVibes',
      '',
      '> 香港 24 小時智能匹克球室，於荔枝角及尖沙咀 iSQUARE 設有室內冷氣匹克球場，提供網上即時預約、自助入場、球拍租借、發球機訓練場、教練課程及團建包場。',
      '',
      `- 電話：${seo.phone}`,
      `- 電郵：${seo.email}`,
      '- 收費：積分制（HKD 1 = 1 積分），按分店、場地類型及時段計算，最新價錢見場地頁。',
      '',
      '## 分店',
      '',
      ...storeEntries.map((e) => {
        const s = seo.stores.find((x) => x.path === e.path);
        return `${pageLine(e)}（地址：${s.address}）`;
      }),
      '',
      '## 主要頁面',
      '',
      ...otherEntries.map(pageLine),
      '',
    ].join('\n')
  );

  console.log(`[prerender-seo] 生成 ${entries.length} 個頁面 + app.html / 404.html / sitemap.xml / llms.txt`);
}

main();
