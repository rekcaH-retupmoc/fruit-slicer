/* eslint-disable no-console */
// Packs `npx expo export --platform web` output into ONE self-contained .html.
//
// The Expo web export is index.html + a JS bundle + hashed asset files, all
// referenced by absolute path (/assets/..., /_expo/...). That works behind a
// web server but not when the page is hosted as a single file. This inlines
// the bundle and rewrites every asset reference to a data: URI, so the result
// has zero external requests and can be dropped anywhere.
//
// Usage:
//   npx expo export --platform web
//   node scripts/bundle-single-file.js [outfile]

const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const DIST = path.join(ROOT, 'dist');
const OUT = process.argv[2] || path.join(ROOT, 'slice-frenzy-web.html');

if (!fs.existsSync(DIST)) {
  console.error('No dist/ found. Run `npx expo export --platform web` first.');
  process.exit(1);
}

const MIME = {
  '.wav': 'audio/wav',
  '.mp3': 'audio/mpeg',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.woff2': 'font/woff2',
};

/** Every file under dist/assets, keyed by the absolute URL the bundle uses. */
function collectAssets() {
  const assets = new Map();
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
        continue;
      }
      // dist/assets/assets/sfx/x.wav  ->  /assets/assets/sfx/x.wav
      const url = '/' + path.relative(DIST, full).split(path.sep).join('/');
      assets.set(url, full);
    }
  };
  walk(path.join(DIST, 'assets'));
  return assets;
}

function toDataUri(file) {
  const ext = path.extname(file).toLowerCase();
  const mime = MIME[ext] || 'application/octet-stream';
  return `data:${mime};base64,${fs.readFileSync(file).toString('base64')}`;
}

// --- locate the JS bundle -------------------------------------------------
const jsDir = path.join(DIST, '_expo', 'static', 'js', 'web');
const jsFile = fs.readdirSync(jsDir).find((f) => f.endsWith('.js'));
if (!jsFile) {
  console.error('No JS bundle found under dist/_expo/static/js/web');
  process.exit(1);
}

let js = fs.readFileSync(path.join(jsDir, jsFile), 'utf8');
const originalSize = js.length;

// --- inline every asset the bundle references -----------------------------
const assets = collectAssets();
let inlined = 0;
for (const [url, file] of assets) {
  if (!js.includes(url)) continue;
  const uri = toDataUri(file);
  js = js.split(url).join(uri);
  inlined += 1;
  console.log(`  inlined ${url}  (${(fs.statSync(file).size / 1024).toFixed(1)} KB)`);
}

// A closing script tag inside the bundle would terminate our inline <script>
// early. Escaping the slash is invisible to JS string/regex literals.
const breakouts = (js.match(/<\/script/gi) || []).length;
if (breakouts) js = js.replace(/<\/script/gi, '<\\/script');

// --- emit page content -----------------------------------------------------
// No <html>/<head>/<body> tags: the Artifact host supplies that skeleton and
// injects only what's below. The background is painted explicitly because the
// host composites the page over a ground in the VIEWER's theme — a transparent
// body would borrow it and wash out the game.
const page = `<title>Slice Frenzy</title>
<style>
  /* react-native-web's recommended reset, plus an explicit ground so this
     single-theme page holds on a light or dark host. */
  html, body {
    height: 100%;
    margin: 0;
    padding: 0;
    background: #2b1055;
    overflow: hidden;
    /* The game is a swipe surface: never let the browser scroll, zoom, or
       pull-to-refresh out from under a slice. */
    overscroll-behavior: none;
    touch-action: none;
    -webkit-user-select: none;
    user-select: none;
    -webkit-tap-highlight-color: transparent;
  }
  #root {
    display: flex;
    height: 100%;
    flex: 1;
    background: #2b1055;
  }
</style>

<div id="root"></div>

<script>
${js}
</script>
`;

fs.writeFileSync(OUT, page);

console.log(`\nbundle       ${(originalSize / 1024 / 1024).toFixed(2)} MB`);
console.log(`assets       ${inlined} inlined as data URIs`);
if (breakouts) console.log(`escaped      ${breakouts} </script sequence(s)`);
console.log(`wrote        ${path.relative(process.cwd(), OUT)}  (${(fs.statSync(OUT).size / 1024 / 1024).toFixed(2)} MB)`);
