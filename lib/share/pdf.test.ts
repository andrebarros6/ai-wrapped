import { describe, expect, it } from "vitest";

import { jpegsToPdf } from "./pdf";

// Not real JPEGs: the writer copies the bytes as they are, which is all this checks.
const fakeJpeg = (n: number) => new Uint8Array([0xff, 0xd8, ...Array.from({ length: n }, (_, i) => i % 256), 0xff, 0xd9]);

async function bytes(blob: Blob): Promise<Uint8Array> {
  return new Uint8Array(await blob.arrayBuffer());
}
const latin1 = (b: Uint8Array) => Array.from(b, (c) => String.fromCharCode(c)).join("");

describe("carousel PDF", () => {
  it("has one full-bleed page per card, in order", async () => {
    const pdf = latin1(await bytes(jpegsToPdf([fakeJpeg(10), fakeJpeg(20), fakeJpeg(30)], 1080, 1350)));
    expect(pdf.startsWith("%PDF-1.4\n")).toBe(true);
    expect(pdf.trimEnd().endsWith("%%EOF")).toBe(true);
    expect(pdf).toContain("/Type /Pages /Count 3 /Kids [4 0 R 7 0 R 10 0 R]");
    expect(pdf.match(/\/Type \/Page /g)).toHaveLength(3);
    expect(pdf.match(/\/MediaBox \[0 0 1080 1350\]/g)).toHaveLength(3);
    expect(pdf).toContain("/Width 1080 /Height 1350 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length 14");
    expect(pdf).toContain("q 1080 0 0 1350 0 0 cm /Im0 Do Q");
  });

  it("has a cross-reference table whose offsets point at each object", async () => {
    const pdf = latin1(await bytes(jpegsToPdf([fakeJpeg(500), fakeJpeg(7)], 1080, 1350)));
    const xrefAt = Number(/startxref\n(\d+)\n%%EOF/.exec(pdf)?.[1]);
    expect(pdf.slice(xrefAt, xrefAt + 4)).toBe("xref");
    const entries = pdf.slice(xrefAt).split("\n").slice(3).filter((l) => / 00000 n $/.test(l));
    expect(entries).toHaveLength(9); // catalog, pages, info + 3 per card
    entries.forEach((line, i) => {
      const at = Number(line.slice(0, 10));
      expect(pdf.slice(at, at + `${i + 1} 0 obj`.length)).toBe(`${i + 1} 0 obj`);
    });
    expect(pdf).toContain("trailer\n<< /Size 10 /Root 1 0 R /Info 3 0 R >>");
  });

  it("keeps the title safe inside a PDF string", async () => {
    const pdf = latin1(await bytes(jpegsToPdf([fakeJpeg(1)], 10, 10, "A (b) \\ é")));
    expect(pdf).toContain("/Title (A \\(b\\) \\\\ )");
  });
});
