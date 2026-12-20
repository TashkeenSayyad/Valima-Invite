// Renders video/reel.html into valima-reel.mp4 (or valima-reel-bridal.mp4 with --bridal): a 9:16 video made for phones
// (WhatsApp status, Instagram reel), with the Valima music.
//   node tools/build-reel.js            (needs Playwright and ffmpeg)
// Every frame is rendered with all animations set to the exact time, so motion is smooth and text sharp.
const { chromium } = require('playwright');
const { execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const FPS = 30;
const DURATION = 42;            // seconds
// --bridal: the same video sent by the bride's parents (Anusha first)
const BRIDAL = process.argv.includes('--bridal');
const OUT = path.join(ROOT, BRIDAL ? 'valima-reel-bridal.mp4' : 'valima-reel.mp4');
const A = '<span class="cap-a">A</span>';
const BRIDAL_TEXT = [
  ['Jallal Hyder Shah<br>Bukhari Syed', 'Barkat Ali<br>Nizamani'],
  ['✦ at the Valima of their son ✦', '✦ at the Valima ✦<br>of their daughter'],
  [`<p class="name foil" data-in="13.3" data-fx="left">Tashkeen</p>`, `<p class="name foil" data-in="13.3" data-fx="left">${A}nusha</p>`],
  [`<p class="name foil" data-in="14.7" data-fx="right">${A}nusha</p>`, `<p class="name foil" data-in="14.7" data-fx="right">Tashkeen</p>`],
  ['<em>daughter of</em>Barkat Ali Nizamani', '<em>son of</em>Jallal Hyder Shah Bukhari Syed'],
  ['تاشقين ۽ انوشا', 'انوشا ۽ تاشقين'],
  [`Tashkeen &amp; ${A}nusha`, `${A}nusha &amp; Tashkeen`],
  ['Tashkeen &amp; Anusha', 'Anusha &amp; Tashkeen'],
  ['tashkeensayyad.github.io/Valima-Invite', 'tashkeensayyad.github.io/Valima-Invite/bridal'],
];

// Reuse the website's own artwork: the SVG sprite (garland, monogram, lantern, gradients) and pattern variables
const index = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const spriteStart = index.indexOf('<svg width="0" height="0" style="position:absolute" aria-hidden="true">');
const spriteBody = index.slice(index.indexOf('>', spriteStart) + 1, index.indexOf('</svg>\n\n  <script', spriteStart));
const css = fs.readFileSync(path.join(ROOT, 'styles.css'), 'utf8');
const siteVars = ['--jaali', '--ajrak-border'].map((v) => css.match(new RegExp(`\\s${v}:[^;]+;`))[0].trim()).join('\n  ');

// Seeded randomness so every build looks the same
let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const specks = Array.from({ length: 14 }, () =>
  `<span class="speck" style="left:${(8 + rnd() * 84).toFixed(1)}%;--dx:${((rnd() - .5) * 60).toFixed(0)}px;animation-duration:${(9 + rnd() * 6).toFixed(1)}s;animation-delay:${(-rnd() * 12).toFixed(1)}s"></span>`).join('\n  ');
const colors = ['#d4af37', '#f1d98a', '#b8862b', '#c8233a', '#e3a21e', '#fbe7a1'];
const petals = Array.from({ length: 34 }, (_, i) =>
  `<span class="petal" style="left:${(rnd() * 100).toFixed(1)}%;background:${colors[i % colors.length]};--dx:${((rnd() - .5) * 180).toFixed(0)}px;--spin:${(360 + rnd() * 540).toFixed(0)}deg;animation-duration:${(4.5 + rnd() * 3.5).toFixed(1)}s;animation-delay:${(3.5 + rnd() * 2.2).toFixed(2)}s;scale:${(0.6 + rnd() * 0.7).toFixed(2)}"></span>`).join('\n  ');

let template = fs.readFileSync(path.join(ROOT, 'video', 'reel.html'), 'utf8');
if (BRIDAL) for (const [from, to] of BRIDAL_TEXT) {
  if (!template.includes(from)) throw new Error('bridal text not found: ' + from);
  template = template.split(from).join(to);
}
const html = template
  .replace('{{SPRITE}}', spriteBody).replace('{{SITE_VARS}}', siteVars)
  .replace('{{SPECKS}}', specks).replace('{{PETALS}}', petals);
const built = path.join(ROOT, 'video', '.reel.built.html');
fs.writeFileSync(built, html);

(async () => {
  const frames = fs.mkdtempSync(path.join(os.tmpdir(), 'reel-'));
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 540, height: 960 }, deviceScaleFactor: 2 });
  await page.goto('file://' + built);
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(() => Promise.all([...document.images].map((i) => i.decode())));
  await page.waitForTimeout(300);
  // PREVIEW="2,5,10" PREVIEW_DIR=dir renders only those seconds as PNGs (for checking a layout)
  if (process.env.PREVIEW) {
    for (const t of process.env.PREVIEW.split(',').map(Number)) {
      await page.evaluate((ms) => document.getAnimations().forEach((a) => { a.pause(); a.currentTime = ms; }), t * 1000);
      await page.screenshot({ path: path.join(process.env.PREVIEW_DIR, `t${t}.png`) });
    }
    await browser.close(); fs.unlinkSync(built); return;
  }
  const total = DURATION * FPS;
  for (let f = 0; f < total; f++) {
    await page.evaluate((ms) => document.getAnimations().forEach((a) => { a.pause(); a.currentTime = ms; }), (f / FPS) * 1000);
    await page.screenshot({ path: path.join(frames, `f${String(f).padStart(4, '0')}.jpg`), type: 'jpeg', quality: 93 });
    if (f % 150 === 0) process.stdout.write(`${f}/${total} `);
  }
  await browser.close();
  fs.unlinkSync(built);

  // Music: music.mp3 starts with the soft vocal; its rhythm comes in at 3.5 s
  execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-framerate', String(FPS), '-i', path.join(frames, 'f%04d.jpg'),
    '-i', path.join(ROOT, 'music.mp3'),
    '-af', `afade=t=in:d=0.6,afade=t=out:st=${DURATION - 3.5}:d=3.5,loudnorm=I=-15:TP=-1.5`,
    '-t', String(DURATION), '-vf', 'format=yuv420p', '-c:v', 'libx264', '-profile:v', 'high', '-crf', '19', '-preset', 'slow',
    '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', OUT]);
  fs.rmSync(frames, { recursive: true, force: true });
  console.log('\nwrote', path.relative(ROOT, OUT));
})();
