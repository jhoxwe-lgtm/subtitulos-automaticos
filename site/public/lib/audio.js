// Mix one or more audio channels into one mono Float32Array (average).
// Used after decoding at 16 kHz so stereo files keep a single channel.
export function downmixChannels(channels) {
  if (!channels || channels.length === 0) return new Float32Array(0);
  if (channels.length === 1) return channels[0].slice();
  const length = channels[0].length;
  const out = new Float32Array(length);
  for (let c = 0; c < channels.length; c++) {
    const data = channels[c];
    for (let i = 0; i < length; i++) out[i] += data[i];
  }
  const scale = 1 / channels.length;
  for (let i = 0; i < length; i++) out[i] *= scale;
  return out;
}
