import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const root = process.cwd();
const source = path.join(root, 'public', 'assets', 'Logo Extension.png');
const res = path.join(root, 'android', 'app', 'src', 'main', 'res');

if (!fs.existsSync(source)) throw new Error('Official Daily Word logo asset was not found.');
if (!fs.existsSync(res)) throw new Error('Android resources folder was not created.');

const sizes = { mdpi: 48, hdpi: 72, xhdpi: 96, xxhdpi: 144, xxxhdpi: 192 };
for (const [density, size] of Object.entries(sizes)) {
  const dir = path.join(res, `mipmap-${density}`);
  fs.mkdirSync(dir, { recursive: true });
  const icon = await sharp(source).resize(size, size, { fit: 'contain', background: '#faf6ee' }).png().toBuffer();
  await fs.promises.writeFile(path.join(dir, 'ic_launcher.png'), icon);
  await fs.promises.writeFile(path.join(dir, 'ic_launcher_round.png'), icon);
  const foreground = await sharp(source)
    .resize(Math.round(size * 0.68), Math.round(size * 0.68), { fit: 'contain' })
    .png().toBuffer();
  await sharp({ create: { width: size, height: size, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([{ input: foreground, gravity: 'centre' }])
    .png()
    .toFile(path.join(dir, 'ic_launcher_foreground.png'));
}

const adaptive = path.join(res, 'mipmap-anydpi-v26');
fs.mkdirSync(adaptive, { recursive: true });
const xml = `<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@color/ic_launcher_background"/>
    <foreground android:drawable="@mipmap/ic_launcher_foreground"/>
</adaptive-icon>
`;
await fs.promises.writeFile(path.join(adaptive, 'ic_launcher.xml'), xml);
await fs.promises.writeFile(path.join(adaptive, 'ic_launcher_round.xml'), xml);
const values = path.join(res, 'values');
fs.mkdirSync(values, { recursive: true });
await fs.promises.writeFile(path.join(values, 'ic_launcher_background.xml'),
  `<?xml version="1.0" encoding="utf-8"?>\n<resources><color name="ic_launcher_background">#FAF6EE</color></resources>\n`);
console.log('Applied the existing 365 Daily Word logo to Android launcher icons.');
