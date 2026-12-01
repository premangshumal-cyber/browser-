import type { WebContents } from 'electron';
// Decode in the page sandbox under its origin and CSP. The toolbar receives only a small PNG.
export async function favicon(wc: WebContents, urls: string[]): Promise<string> {
  const candidate = urls.find((raw) => {
    try {
      return new URL(raw).origin === new URL(wc.getURL()).origin;
    } catch {
      return false;
    }
  });
  if (!candidate || candidate.length > 8192) return '';
  const code = `(async()=>{const i=new Image();i.src=${JSON.stringify(candidate)};await i.decode();const c=document.createElement('canvas');c.width=c.height=20;c.getContext('2d').drawImage(i,0,0,20,20);return c.toDataURL('image/png');})()`;
  const png = await wc.executeJavaScriptInIsolatedWorld(1001, [{ code }]).catch(() => null);
  return typeof png === 'string' && png.length < 8192 && png.startsWith('data:image/png;base64,')
    ? png
    : '';
}
