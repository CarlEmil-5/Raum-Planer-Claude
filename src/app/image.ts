/** Verkleinert ein Foto auf höchstens maxPx Kantenlänge und speichert es als JPEG (spart Speicher). */
export async function prepareImage(file: Blob, maxPx = 2400): Promise<{ blob: Blob; width: number; height: number }> {
  const bitmap = await createImageBitmap(file)
  const k = Math.min(1, maxPx / Math.max(bitmap.width, bitmap.height))
  const width = Math.round(bitmap.width * k)
  const height = Math.round(bitmap.height * k)
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Bild konnte nicht verarbeitet werden')
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, width, height)
  ctx.drawImage(bitmap, 0, 0, width, height)
  bitmap.close()
  const blob = await new Promise<Blob>((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error('Bild konnte nicht gespeichert werden'))), 'image/jpeg', 0.85))
  return { blob, width, height }
}
