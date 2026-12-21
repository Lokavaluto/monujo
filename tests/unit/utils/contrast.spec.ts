import { describe, expect, it } from "vitest"
import { contrastFallback } from "@/utils/contrast"

const white = [255, 255, 255]

describe("Wallet text contrast", () => {
  it("preserves readable theme colors, including a custom foreground", () => {
    expect(contrastFallback([172, 30, 68], white)).toBeNull()
    expect(contrastFallback([26, 27, 67], [252, 247, 227])).toBeNull()
  })

  it("uses black on light accents and white on dark accents", () => {
    expect(contrastFallback([0, 150, 136], white)).toBe("#000000")
    expect(contrastFallback([241, 197, 44], white)).toBe("#000000")
    expect(contrastFallback([96, 165, 55], [252, 247, 227])).toBe("#000000")
    expect(contrastFallback([26, 27, 67], [40, 45, 70])).toBe("#ffffff")
  })

  it("compares the unrounded contrast ratio against 4.5", () => {
    expect(contrastFallback([118, 118, 118], white)).toBeNull()
    expect(contrastFallback([119, 119, 119], white)).toBe("#000000")
  })
})
