import { ImageResponse } from 'next/og';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

/* iOS home-screen icon: the same 技 seal as app/icon.svg, on paper so the stamp keeps its rough edge */
export const size = { width: 180, height: 180 };
export const contentType = 'image/png';
export const dynamic = 'force-static';

export default async function AppleIcon() {
  const svg = await readFile(join(process.cwd(), 'app/icon.svg'), 'utf8');
  const src = `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;
  return new ImageResponse(
    <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#ece7dd' }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} width={136} height={136} alt="" />
    </div>,
    size,
  );
}
