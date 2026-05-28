/**
 * Client-side image downscaler. Keeps aspect ratio, never upscales.
 *
 * Org-chart images tend to be <= 2048px wide and compress fine as JPEG q=0.85.
 * Keeping the base64 payload under ~3MB leaves headroom under Vercel's ~4.5MB
 * route-handler body limit.
 */
export async function compressImageForUpload(
  file: File,
  opts?: { maxDimension?: number; quality?: number }
): Promise<{ dataUrl: string; width: number; height: number; bytes: number; type: string }> {
  const maxDimension = opts?.maxDimension ?? 2048;
  const quality = opts?.quality ?? 0.85;

  const bitmap = await loadBitmap(file);

  const scale = Math.min(1, maxDimension / Math.max(bitmap.width, bitmap.height));
  const w = Math.round(bitmap.width * scale);
  const h = Math.round(bitmap.height * scale);

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable');
  ctx.drawImage(bitmap, 0, 0, w, h);

  // Keep PNG as PNG to preserve line art; downscale to JPEG otherwise to save bytes.
  const outputType = file.type === 'image/png' || file.type === 'image/webp' ? file.type : 'image/jpeg';
  const dataUrl = canvas.toDataURL(outputType, quality);
  const base64 = dataUrl.split(',', 2)[1] ?? '';
  const bytes = Math.ceil(base64.length * 0.75);

  return { dataUrl, width: w, height: h, bytes, type: outputType };
}

async function loadBitmap(file: File): Promise<ImageBitmap | HTMLImageElement> {
  if (typeof createImageBitmap === 'function') {
    return createImageBitmap(file);
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return img;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(2)} MB`;
}
