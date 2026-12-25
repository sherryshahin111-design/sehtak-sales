// ملف PDF من صفحة واحدة فيه صورة التقرير كما هي، بدون أي مكتبة.

const hex = (text) => `<FEFF${[...Array(text.length).keys()].map((i) => text.charCodeAt(i).toString(16).padStart(4, '0')).join('')}>`;

export async function pdfFile(canvas, title) {
  const jpeg = await new Promise((ok) => { canvas.toBlob(ok, 'image/jpeg', 0.95); });
  const image = new Uint8Array(await jpeg.arrayBuffer());
  // عرض A4، والطول على قد التقرير.
  const [w, h] = [595, Math.round((595 * canvas.height) / canvas.width)];
  const draw = `q ${w} 0 0 ${h} 0 0 cm /I Do Q`;
  const enc = new TextEncoder();
  const parts = [];
  const starts = [];
  let at = 0;
  const put = (x) => { const bytes = typeof x === 'string' ? enc.encode(x) : x; parts.push(bytes); at += bytes.length; };
  const object = (head, stream) => {
    starts.push(at);
    put(`${starts.length} 0 obj\n${head}\n`);
    if (stream) { put('stream\n'); put(stream); put('\nendstream\n'); }
    put('endobj\n');
  };
  put('%PDF-1.4\n%');
  put(new Uint8Array([0xe2, 0xe3, 0xcf, 0xd3, 10]));
  object('<</Type/Catalog/Pages 2 0 R/ViewerPreferences<</DisplayDocTitle true>>>>');
  object('<</Type/Pages/Kids[3 0 R]/Count 1>>');
  object(`<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${w} ${h}]/Resources<</XObject<</I 5 0 R>>>>/Contents 4 0 R>>`);
  object(`<</Length ${draw.length}>>`, draw);
  object(`<</Type/XObject/Subtype/Image/Width ${canvas.width}/Height ${canvas.height}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${image.length}>>`, image);
  object(`<</Title ${hex(title)}>>`);
  const table = at;
  put(`xref\n0 ${starts.length + 1}\n0000000000 65535 f \n${starts.map((n) => `${String(n).padStart(10, '0')} 00000 n \n`).join('')}`);
  put(`trailer\n<</Size ${starts.length + 1}/Root 1 0 R/Info 6 0 R>>\nstartxref\n${table}\n%%EOF\n`);
  return new File(parts, `${title}.pdf`, { type: 'application/pdf' });
}

/** "25-12-2026" لليوم، و"12-2026" للشهر. */
export const stamp = (date, byMonth) => `${byMonth ? '' : `${date.getDate()}-`}${date.getMonth() + 1}-${date.getFullYear()}`;

/** التقرير صورة وملفاً، جاهزين قبل الضغط. */
export async function bothFiles(canvas, title) {
  const png = await new Promise((ok) => { canvas.toBlob(ok, 'image/png'); });
  return { png: new File([png], `${title}.png`, { type: 'image/png' }), pdf: await pdfFile(canvas, title) };
}
