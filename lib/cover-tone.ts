/** Color dominante (HSL legible) de los píxeles RGBA de una portada; null si no hay píxeles visibles. */
export function coverTone(pixels: Uint8ClampedArray): string | null {
  let red = 0, green = 0, blue = 0, total = 0;
  for (let index = 0; index < pixels.length; index += 4) {
    const [r, g, b, a] = [pixels[index], pixels[index + 1], pixels[index + 2], pixels[index + 3]];
    if (a < 128) continue;
    const high = Math.max(r, g, b), low = Math.min(r, g, b);
    // Los píxeles saturados y de luz media pesan más que blancos, negros y grises.
    const weight = 0.15 + (high - low) / 255 * (1 - Math.abs((high + low) / 255 - 1));
    red += r * weight; green += g * weight; blue += b * weight; total += weight;
  }
  if (!total) return null;
  const [r, g, b] = [red / total / 255, green / total / 255, blue / total / 255];
  const high = Math.max(r, g, b), low = Math.min(r, g, b), delta = high - low;
  let hue = 0;
  if (delta) hue = high === r ? ((g - b) / delta) % 6 : high === g ? (b - r) / delta + 2 : (r - g) / delta + 4;
  const light = (high + low) / 2, saturation = delta ? delta / (1 - Math.abs(2 * light - 1)) : 0;
  // Un tono legible detrás del texto en claro y oscuro: ni muy pálido ni casi negro.
  return `hsl(${Math.round(((hue * 60) + 360) % 360)} ${Math.round(Math.min(85, Math.max(saturation ? 35 : 0, saturation * 100)))}% ${Math.round(Math.min(55, Math.max(38, light * 100)))}%)`;
}
