const fs = require('fs');
const path = require('path');

const indexPath = path.join(__dirname, '..', 'dist', 'index.html');
let html = fs.readFileSync(indexPath, 'utf8');

const seoHead = `
  <title>BS Diary — Smart Farm Diary, Khata &amp; Google Drive Backup | BhoomiShakti</title>
  <link rel="icon" type="image/svg+xml" href="/favicon.svg?v=2" />
  <link rel="icon" type="image/png" sizes="512x512" href="/favicon.png?v=2" />
  <link rel="apple-touch-icon" href="/apple-touch-icon.png?v=2" />
  <link rel="manifest" href="/site.webmanifest" />
  <meta name="theme-color" content="#14532d" />
  <meta name="description" content="BS Diary (BhoomiShakti Diary) is a smart digital farm diary, voice log, crop schedule, khata billing, and Google Drive backup app founded by Akshay Kumar K N." />
  <meta name="keywords" content="BS Diary, BhoomiShakti Diary, BS Diary app, BhoomiShakti, Akshay Kumar K N, farm diary app India, farmer khata app, agriculture diary" />
  <meta name="author" content="Akshay Kumar K N" />
  <meta name="robots" content="index, follow" />
  <link rel="canonical" href="https://app.bhoomishakti.in/" />

  <meta property="og:type" content="website" />
  <meta property="og:site_name" content="BS Diary" />
  <meta property="og:title" content="BS Diary — Smart Farm Diary &amp; Agri Management App" />
  <meta property="og:description" content="Manage daily farm records, multilingual voice logs, quick billing, and Google Drive backups with BS Diary by BhoomiShakti (Founded by Akshay Kumar K N)." />
  <meta property="og:url" content="https://app.bhoomishakti.in/" />
  <meta property="og:image" content="https://app.bhoomishakti.in/images/akshay-kumar-kn.jpg" />

  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="BS Diary — BhoomiShakti Smart Farm Diary" />
  <meta name="twitter:description" content="Smart farm diary, voice log, khata &amp; Google Drive backup app founded by Akshay Kumar K N." />
  <meta name="twitter:image" content="https://app.bhoomishakti.in/images/akshay-kumar-kn.jpg" />

  <script type="application/ld+json">
  {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    "name": "BS Diary",
    "alternateName": ["BhoomiShakti Diary", "BS Diary App"],
    "applicationCategory": "BusinessApplication",
    "operatingSystem": "Android, Web",
    "url": "https://app.bhoomishakti.in/",
    "offers": {
      "@type": "Offer",
      "price": "0",
      "priceCurrency": "INR"
    },
    "author": {
      "@type": "Person",
      "name": "Akshay Kumar K N",
      "url": "https://app.bhoomishakti.in/founder.html",
      "image": "https://app.bhoomishakti.in/images/akshay-kumar-kn.jpg"
    },
    "publisher": {
      "@type": "Organization",
      "name": "BhoomiShakti",
      "url": "https://www.bhoomishakti.in/"
    },
    "description": "BS Diary (BhoomiShakti Diary) helps farmers and agri-businesses track daily diary records, crop schedules, voice logs, billing, and Google Drive backups."
  }
  </script>
`;

const crawlableFallback = `
  <noscript>
    <div style="font-family:sans-serif;max-width:720px;margin:40px auto;padding:16px;">
      <h1>BS Diary — BhoomiShakti Smart Farm Diary</h1>
      <p>BS Diary is a farm record, crop schedule, multilingual voice log, customer khata, and Google Drive backup app built by BhoomiShakti.</p>
      <p>Founded by <a href="https://app.bhoomishakti.in/founder.html">Akshay Kumar K N</a>.</p>
      <p><a href="https://app.bhoomishakti.in/privacy-policy.html">Privacy Policy</a></p>
    </div>
  </noscript>
`;

html = html.replace(/<title>[\s\S]*?<\/title>/i, '');
if (!html.includes('application/ld+json')) {
  html = html.replace('</head>', `${seoHead}\n</head>`);
}
if (!html.includes('https://app.bhoomishakti.in/founder.html')) {
  html = html.replace(/<body([^>]*)>/i, `<body$1>\n${crawlableFallback}`);
}

fs.writeFileSync(indexPath, html, 'utf8');
console.log('SEO injected cleanly into dist/index.html');
