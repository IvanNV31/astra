import { test } from "node:test";
import assert from "node:assert/strict";
import { coverTone } from "./cover-tone.ts";

const pixels = (...colors: [number, number, number, number][]) => new Uint8ClampedArray(colors.flat());
const parts = (tone: string | null) => tone!.match(/^hsl\((\d+) (\d+)% (\d+)%\)$/)!.slice(1).map(Number);

test("a saturated color outweighs white and black borders", () => {
  const [hue, saturation] = parts(coverTone(pixels([255, 255, 255, 255], [0, 0, 0, 255], [30, 90, 220, 255], [30, 90, 220, 255])));
  assert.ok(hue > 200 && hue < 235, `hue ${hue} should stay blue`);
  assert.ok(saturation >= 35);
});

test("the tone keeps a readable lightness", () => {
  assert.equal(parts(coverTone(pixels([250, 240, 235, 255])))[2], 55);
  assert.equal(parts(coverTone(pixels([20, 10, 10, 255])))[2], 38);
});

test("transparent images have no tone", () => {
  assert.equal(coverTone(pixels([200, 0, 0, 0])), null);
});
