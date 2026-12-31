const { writeFileSync } = require("fs");
const { author } = require("../package.json");

// Nur die Startseite: ?app= und ?url= zeigen auf / alle dieselbe 3D-Szene.
writeFileSync(
  "public/sitemap.xml",
  `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>${author.url}/</loc></url></urlset>`
);

writeFileSync(
  "public/robots.txt",
  `User-agent: *\nAllow: /\n\nSitemap: ${author.url}/sitemap.xml\n`
);
