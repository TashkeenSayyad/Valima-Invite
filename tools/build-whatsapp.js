// Renders cards/whatsapp.html into one portrait image with the whole invitation, for sending on WhatsApp:
//   cards/valima-invitation.jpg          (from Tashkeen's parents)
//   cards/valima-invitation-bridal.jpg   (from Anusha's parents, Anusha first)
// Usage: node tools/build-whatsapp.js      (needs Playwright)
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const A = '<span class="cap-a">A</span>';
const BRIDAL_TEXT = [
  ['<p class="inviters-name">Syed Jallal Hyder Shah Bukhari</p>', '<p class="inviters-name">Barkat Ali Nizamani</p>'],
  ['at the Valima of their son', 'at the Valima of their daughter'],
  ['data-n="1">Tashkeen</p>', `data-n="1">${A}nusha</p>`],
  [`data-n="2">${A}nusha</p>`, 'data-n="2">Tashkeen</p>'],
  ['<em>daughter of</em> Barkat Ali Nizamani', '<em>son of</em> Syed Jallal Hyder Shah Bukhari'],
  ['تاشقين ۽ انوشا', 'انوشا ۽ تاشقين'],
  ['tashkeensayyad.github.io/Valima-Invite', 'tashkeensayyad.github.io/Valima-Invite/bridal'],
];

// The website's own artwork (garland, marigold string, lantern, paisley, gradients)
const index = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const spriteStart = index.indexOf('<svg width="0" height="0" style="position:absolute" aria-hidden="true">');
const sprite = index.slice(index.indexOf('>', spriteStart) + 1, index.indexOf('</svg>\n\n  <script', spriteStart));
const template = fs.readFileSync(path.join(ROOT, 'cards', 'whatsapp.html'), 'utf8').replace('{{SPRITE}}', sprite);

(async () => {
  const browser = await chromium.launch();
  for (const bridal of [false, true]) {
    let html = template;
    if (bridal) for (const [from, to] of BRIDAL_TEXT) {
      if (!html.includes(from)) throw new Error('bridal text not found: ' + from);
      html = html.split(from).join(to);
    }
    const built = path.join(ROOT, 'cards', '.whatsapp.built.html');
    fs.writeFileSync(built, html);
    const page = await browser.newPage({ viewport: { width: 540, height: 960 }, deviceScaleFactor: 2 });
    await page.goto('file://' + built);
    await page.evaluate(() => document.fonts.ready);
    // Hold every gentle motion of the site (lantern sway, gold shimmer) at one moment
    await page.evaluate(() => document.getAnimations().forEach((a) => { a.pause(); a.currentTime = 1500; }));
    await page.waitForTimeout(200);
    const out = path.join(ROOT, 'cards', bridal ? 'valima-invitation-bridal.jpg' : 'valima-invitation.jpg');
    await page.screenshot({ path: out, type: 'jpeg', quality: 92 });
    console.log('wrote', path.relative(ROOT, out));
    await page.close();
    fs.unlinkSync(built);
  }
  await browser.close();
})();
