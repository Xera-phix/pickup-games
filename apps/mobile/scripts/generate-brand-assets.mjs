import { fileURLToPath } from 'node:url';
import path from 'node:path';

import sharp from 'sharp';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const output = (name) => path.join(root, 'assets', 'images', name);

const palette = {
  ink: '#16233F',
  yellow: '#FFD84D',
  yellowSoft: '#FFF6C8',
  coral: '#F05A47',
  teal: '#087E8B',
  blue: '#3157D5',
  white: '#FFFFFF',
};

function tableMark({ monochrome = false, inset = 0 } = {}) {
  const color = (value) => monochrome ? palette.white : value;
  const scale = inset ? 0.72 : 1;
  const offset = inset ? 143 : 0;
  const transform = `translate(${offset} ${offset}) scale(${scale})`;
  return `
    <g transform="${transform}">
      <rect x="208" y="208" width="608" height="608" rx="140" fill="${color(palette.ink)}"/>
      <rect x="412" y="88" width="200" height="104" rx="52" fill="${color(palette.coral)}"/>
      <rect x="832" y="412" width="104" height="200" rx="52" fill="${color(palette.teal)}"/>
      <rect x="412" y="832" width="200" height="104" rx="52" fill="${color(palette.white)}"/>
      <rect x="88" y="412" width="104" height="200" rx="52" fill="${color(palette.blue)}"/>
      <rect x="336" y="336" width="104" height="104" rx="24" fill="${color(palette.yellowSoft)}"/>
      <rect x="460" y="336" width="104" height="104" rx="24" fill="${color(palette.coral)}"/>
      <rect x="584" y="336" width="104" height="104" rx="24" fill="${color(palette.yellowSoft)}"/>
      <rect x="336" y="460" width="104" height="104" rx="24" fill="${color(palette.teal)}"/>
      <rect x="460" y="460" width="104" height="104" rx="24" fill="${color(palette.white)}"/>
      <rect x="584" y="460" width="104" height="104" rx="24" fill="${color(palette.blue)}"/>
      <rect x="336" y="584" width="104" height="104" rx="24" fill="${color(palette.yellowSoft)}"/>
      <rect x="460" y="584" width="104" height="104" rx="24" fill="${color(palette.yellowSoft)}"/>
      <rect x="584" y="584" width="104" height="104" rx="24" fill="${color(palette.coral)}"/>
    </g>`;
}

function svg(mark, background) {
  return Buffer.from(`<svg width="1024" height="1024" viewBox="0 0 1024 1024" xmlns="http://www.w3.org/2000/svg">${background ? `<rect width="1024" height="1024" fill="${background}"/>` : ''}${mark}</svg>`);
}

const icon = sharp(svg(tableMark(), palette.yellow)).removeAlpha();
await icon.clone().png({ compressionLevel: 9 }).toFile(output('icon.png'));
await icon.clone().resize(64, 64).png({ compressionLevel: 9 }).toFile(output('favicon.png'));
await sharp(svg(tableMark({ inset: 1 }))).png({ compressionLevel: 9 }).toFile(output('android-icon-foreground.png'));
await sharp(svg(tableMark({ monochrome: true, inset: 1 }))).png({ compressionLevel: 9 }).toFile(output('android-icon-monochrome.png'));
await sharp(svg(tableMark({ inset: 1 }))).resize(512, 512).png({ compressionLevel: 9 }).toFile(output('splash-icon.png'));