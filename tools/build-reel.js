// Renders video/reel.html into valima-reel.mp4 (or valima-reel-bridal.mp4 with --bridal): the invitation as a 9:16 video
// for phones (WhatsApp status, Instagram reel), with the Valima music. It uses the website's own design (styles.css,
// palace doors, arch, garland); only the pacing is a video's.
//   node tools/build-reel.js [--bridal]      (needs Playwright and ffmpeg)
// Every frame is rendered with all animations set to the exact time, so motion is smooth and text sharp.
const { chromium } = require('playwright');
const { execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const FPS = 30;
const DURATION = 47;            // seconds
// --bridal: the same video sent by the bride's parents (Anusha first)
const BRIDAL = process.argv.includes('--bridal');
const OUT = path.join(ROOT, BRIDAL ? 'valima-reel-bridal.mp4' : 'valima-reel.mp4');
const A = '<span class="cap-a">A</span>';
const BRIDAL_TEXT = [
  // the welcome card on the doors
  ['Mr &amp; Mrs<br>Syed Jallal Hyder Shah Bukhari', 'Mr &amp; Mrs<br>Barkat Ali Nizamani'],
  [`Tashkeen <span class="amp">&amp;</span> ${A}nusha`, `${A}nusha <span class="amp">&amp;</span> Tashkeen`],
  [`<span>T</span><i>✦</i>${A}`, `${A}<i>✦</i><span>T</span>`],
  // the scenes
  ['Syed Jallal Hyder<br>Shah Bukhari', 'Barkat Ali<br>Nizamani'],
  ['at the Valima of their son', 'at the Valima of their daughter'],
  [`data-in="15.6" data-fx="write">Tashkeen</p>`, `data-in="15.6" data-fx="write">${A}nusha</p>`],
  [`data-in="17.4" data-fx="write">${A}nusha</p>`, `data-in="17.4" data-fx="write">Tashkeen</p>`],
  ['<em>daughter of</em> Barkat Ali Nizamani', '<em>son of</em> Syed Jallal Hyder Shah Bukhari'],
  ['تاشقين ۽ انوشا', 'انوشا ۽ تاشقين'],
  [`Tashkeen &amp; ${A}nusha`, `${A}nusha &amp; Tashkeen`],
  ['Tashkeen &amp; Anusha', 'Anusha &amp; Tashkeen'],
  ['tashkeensayyad.github.io/Valima-Invite', 'tashkeensayyad.github.io/Valima-Invite/bridal'],
];

// Reuse the website's own artwork: the SVG sprite (monogram, garland, marigold string, paisley, lantern, gradients)
const index = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const spriteStart = index.indexOf('<svg width="0" height="0" style="position:absolute" aria-hidden="true">');
const spriteBody = index.slice(index.indexOf('>', spriteStart) + 1, index.indexOf('</svg>\n\n  <script', spriteStart));

// Seeded randomness so every build looks the same
let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const n = (v, d = 1) => v.toFixed(d);
// Fine gold dust rising behind the arch
const dust = Array.from({ length: 22 }, () =>
  `<span class="gold-dust" style="left:${n(4 + rnd() * 92)}%;--dx:${n((rnd() - .5) * 80, 0)}px;--s:${n(0.5 + rnd() * 0.9, 2)};animation:dust-rise ${n(9 + rnd() * 9)}s linear ${n(-rnd() * 18)}s infinite"></span>`).join('\n    ');
// Marigold, rose and gold petals (the site's colours): a burst as the doors open, and a softer one at the end
const colors = ['#d4af37', '#f1d98a', '#b8862b', '#c8233a', '#e3a21e', '#fbe7a1'];
const petal = (i, t0, spread) => `<span class="rpetal" style="left:${n(rnd() * 100)}%;background:${colors[i % colors.length]};--dx:${n((rnd() - .5) * 180, 0)}px;--spin:${n(360 + rnd() * 540, 0)}deg;--s:${n(0.6 + rnd() * 0.7, 2)};animation:rfall ${n(4.5 + rnd() * 3.5)}s linear ${n(t0 + rnd() * spread, 2)}s both"></span>`;
const petals = [...Array.from({ length: 34 }, (_, i) => petal(i, 3.45, 2.2)), ...Array.from({ length: 18 }, (_, i) => petal(i, 39.6, 3))].join('\n  ');

let template = fs.readFileSync(path.join(ROOT, 'video', 'reel.html'), 'utf8');
if (BRIDAL) for (const [from, to] of BRIDAL_TEXT) {
  if (!template.includes(from)) throw new Error('bridal text not found: ' + from);
  template = template.split(from).join(to);
}
const html = template
  .replace('{{SPRITE}}', spriteBody).replace('{{DUST}}', dust).replace('{{PETALS}}', petals);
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
    '-t', String(DURATION), '-vf', 'format=yuv420p', '-c:v', 'libx264', '-profile:v', 'high', '-crf', '20', '-maxrate', '2500k', '-bufsize', '5000k', '-preset', 'slow',  // stays under ~15 MB for WhatsApp
    '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', OUT]);
  fs.rmSync(frames, { recursive: true, force: true });
  console.log('\nwrote', path.relative(ROOT, OUT));
})();
