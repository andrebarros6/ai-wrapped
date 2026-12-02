// A carousel PDF (one card per page) for LinkedIn document posts, made in the browser.
// A minimal PDF writer: each page is one full-bleed JPEG, so no PDF library is needed.

const enc = new TextEncoder();

/** One PDF holding each JPEG as a full page of `width`×`height` points (the image's pixel size). */
export function jpegsToPdf(jpegs: Uint8Array[], width: number, height: number, title = "AI Wrapped 2026"): Blob {
  const chunks: Uint8Array[] = [];
  const offsets: number[] = [];
  let length = 0;
  const push = (part: string | Uint8Array) => {
    const bytes = typeof part === "string" ? enc.encode(part) : part;
    chunks.push(bytes);
    length += bytes.length;
  };
  const object = (id: number, body: () => void) => {
    offsets[id] = length;
    push(`${id} 0 obj\n`);
    body();
    push("\nendobj\n");
  };

  // Objects: 1 catalog, 2 page tree, 3 info, then per page: page, image, content stream.
  const pageId = (i: number) => 4 + i * 3;
  const count = jpegs.length;
  const safeTitle = title.replace(/[\\()]/g, "\\$&").replace(/[^\x20-\x7e]/g, "");

  push("%PDF-1.4\n%\xe2\xe3\xcf\xd3\n");
  object(1, () => push("<< /Type /Catalog /Pages 2 0 R >>"));
  object(2, () =>
    push(`<< /Type /Pages /Count ${count} /Kids [${jpegs.map((_, i) => `${pageId(i)} 0 R`).join(" ")}] >>`),
  );
  object(3, () => push(`<< /Title (${safeTitle}) /Producer (barrosbuilds.com/wrapped) >>`));
  jpegs.forEach((jpeg, i) => {
    const page = pageId(i);
    object(page, () =>
      push(
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${width} ${height}] ` +
          `/Resources << /XObject << /Im0 ${page + 1} 0 R >> >> /Contents ${page + 2} 0 R >>`,
      ),
    );
    object(page + 1, () => {
      push(
        `<< /Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /DeviceRGB ` +
          `/BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`,
      );
      push(jpeg);
      push("\nendstream");
    });
    const draw = `q ${width} 0 0 ${height} 0 0 cm /Im0 Do Q`;
    object(page + 2, () => push(`<< /Length ${draw.length} >>\nstream\n${draw}\nendstream`));
  });

  const total = 4 + count * 3;
  const xref = length;
  push(`xref\n0 ${total}\n0000000000 65535 f \n`);
  for (let id = 1; id < total; id++) push(`${String(offsets[id]).padStart(10, "0")} 00000 n \n`);
  push(`trailer\n<< /Size ${total} /Root 1 0 R /Info 3 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return new Blob(chunks as BlobPart[], { type: "application/pdf" });
}

/** PNG → JPEG bytes (PDF embeds JPEG directly; it's also much smaller for these cards). */
export async function pngToJpeg(png: Blob, quality = 0.92): Promise<Uint8Array> {
  const bitmap = await createImageBitmap(png);
  const canvas = document.createElement("canvas");
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("no canvas");
  ctx.drawImage(bitmap, 0, 0);
  bitmap.close();
  const jpeg = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
  if (!jpeg) throw new Error("could not encode JPEG");
  return new Uint8Array(await jpeg.arrayBuffer());
}
