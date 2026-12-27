import test from "node:test";
import assert from "node:assert/strict";
import { downmixChannels } from "../public/lib/audio.js";

test("downmixChannels copies a mono channel", () => {
  const mono = new Float32Array([0.25, -0.5, 1]);
  const out = downmixChannels([mono]);
  assert.deepEqual(Array.from(out), [0.25, -0.5, 1]);
  assert.notEqual(out, mono);
});

test("downmixChannels averages stereo channels", () => {
  const left = new Float32Array([1, 0, -1, 0.5]);
  const right = new Float32Array([0, 1, -1, -0.5]);
  assert.deepEqual(Array.from(downmixChannels([left, right])), [0.5, 0.5, -1, 0]);
});

test("downmixChannels handles empty input", () => {
  assert.equal(downmixChannels([]).length, 0);
  assert.equal(downmixChannels(null).length, 0);
});
