/** Sample a light accent from a media URL for MyStack mark tinting. */

export async function sampleAccentFromUrl(
  url: string | null | undefined
): Promise<string | null> {
  if (!url) return null;
  // Skip video sampling — too heavy; caller keeps previous accent.
  if (/\.(mp4|webm|mov|m4v)(?:$|[?#&])/i.test(url)) return null;
  return new Promise((resolve) => {
    const img = new Image();
    img.decoding = "async";
    img.crossOrigin = "anonymous";
    const done = (value: string | null) => resolve(value);
    img.onload = () => {
      try {
        const canvas = document.createElement("canvas");
        const size = 24;
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        if (!ctx) {
          done(null);
          return;
        }
        ctx.drawImage(img, 0, 0, size, size);
        const data = ctx.getImageData(0, 0, size, size).data;
        let r = 0;
        let g = 0;
        let b = 0;
        let n = 0;
        for (let i = 0; i < data.length; i += 4) {
          const a = data[i + 3]!;
          if (a < 32) continue;
          const rr = data[i]!;
          const gg = data[i + 1]!;
          const bb = data[i + 2]!;
          // Prefer saturated mid tones over near-black/white.
          const max = Math.max(rr, gg, bb);
          const min = Math.min(rr, gg, bb);
          if (max < 28 || min > 230) continue;
          r += rr;
          g += gg;
          b += bb;
          n += 1;
        }
        if (!n) {
          done(null);
          return;
        }
        r = Math.round(r / n);
        g = Math.round(g / n);
        b = Math.round(b / n);
        done(`rgb(${r}, ${g}, ${b})`);
      } catch {
        done(null);
      }
    };
    img.onerror = () => done(null);
    img.src = url;
  });
}
