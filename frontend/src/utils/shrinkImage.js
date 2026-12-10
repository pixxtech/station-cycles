/**
 * Makes a heavy photo web-sized before it is uploaded (phone photos are often 3-5 MB, some banners are
 * 300-400 KB PNGs). Pictures that are already small are returned unchanged; transparent PNGs stay PNG.
 * @param {File} file
 * @param {{ maxSide?: number, maxBytes?: number, quality?: number }} options
 * @returns {Promise<File>}
 */
export async function shrinkImage(file, { maxSide = 1600, maxBytes = 350 * 1024, quality = 0.85 } = {}) {
  if (!/^image\/(jpeg|png|webp)$/.test(file?.type || '') || typeof createImageBitmap !== 'function') return file;
  let bitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    return file;
  }
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  if (scale === 1 && file.size <= maxBytes) {
    bitmap.close?.();
    return file;
  }
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext('2d');
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close?.();

  let transparent = false;
  if (file.type !== 'image/jpeg') {
    const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
    for (let i = 3; i < data.length; i += 4 * 7) {
      if (data[i] < 250) { transparent = true; break; }
    }
  }
  const type = transparent ? 'image/png' : 'image/jpeg';
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, type, quality));
  if (!blob || blob.size >= file.size) return file;
  const base = file.name.replace(/\.[^.]+$/, '') || 'photo';
  return new File([blob], `${base}.${transparent ? 'png' : 'jpg'}`, { type, lastModified: Date.now() });
}
