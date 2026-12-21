// WCAG relative luminance of an sRGB pixel.
function luminance(rgb: ArrayLike<number>) {
  function linear(channel: number) {
    const c = channel / 255
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  }
  return (
    0.2126 * linear(rgb[0]) + 0.7152 * linear(rgb[1]) + 0.0722 * linear(rgb[2])
  )
}

export function contrastFallback(
  background: ArrayLike<number>,
  text: ArrayLike<number>
) {
  const bg = luminance(background) + 0.05
  const fg = luminance(text) + 0.05
  if (Math.max(bg, fg) / Math.min(bg, fg) >= 4.5) return null

  return bg / 0.05 >= 1.05 / bg ? "#000000" : "#ffffff"
}

// Let the browser resolve CSS colors and transparency. The first pixel is the
// background alone and the second includes the configured text color.
export function cssContrastFallback(
  surface: string,
  background: string,
  text: string
) {
  if (!background || !text) return null
  const canvas = document.createElement("canvas")
  canvas.width = 2
  canvas.height = 1
  const ctx = canvas.getContext("2d")
  if (!ctx) return null

  ctx.fillStyle = surface
  ctx.fillRect(0, 0, 2, 1)
  ctx.fillStyle = background
  ctx.fillRect(0, 0, 2, 1)
  ctx.fillStyle = text
  ctx.fillRect(1, 0, 1, 1)
  try {
    const { data } = ctx.getImageData(0, 0, 2, 1)
    return contrastFallback(data, data.subarray(4))
  } catch {
    // Keep the theme's text color when the webview blocks canvas readback.
    return null
  }
}
