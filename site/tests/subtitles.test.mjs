import test from "node:test";
import assert from "node:assert/strict";
import {
  JUNK_TEXT,
  splitText,
  splitSegment,
  buildGroups,
  splitTranslated,
  srtTime,
  vttTime,
  toSrt,
  toVtt,
  toTxt,
  cleanText,
  vttText,
} from "../public/lib/subtitles.js";

test("srtTime and vttTime format and round", () => {
  assert.equal(srtTime(0), "00:00:00,000");
  assert.equal(srtTime(1.25), "00:00:01,250");
  assert.equal(srtTime(3661.5), "01:01:01,500");
  assert.equal(vttTime(1.25), "00:00:01.250");
  assert.equal(srtTime(-2), "00:00:00,000");
});

test("toSrt, toVtt and toTxt on two segments", () => {
  const segs = [
    { start: 0.5, end: 2.25, text: "Hola" },
    { start: 2.25, end: 4, text: "Mundo" },
  ];
  assert.equal(
    toSrt(segs),
    "1\n00:00:00,500 --> 00:00:02,250\nHola\n\n2\n00:00:02,250 --> 00:00:04,000\nMundo\n"
  );
  assert.equal(
    toVtt(segs),
    "WEBVTT\n\n00:00:00.500 --> 00:00:02.250\nHola\n\n00:00:02.250 --> 00:00:04.000\nMundo\n"
  );
  assert.equal(toTxt(segs), "Hola\nMundo\n");
});

test("cleanText and vttText protect the subtitle format", () => {
  assert.equal(cleanText("Hola --> adiós\r\n\r\nsegunda línea"), "Hola → adiós\nsegunda línea");
  assert.equal(vttText("<i>literal</i> & más"), "&lt;i&gt;literal&lt;/i&gt; &amp; más");
});

test("toSrt, toVtt and toTxt clean arrows and blank lines", () => {
  const segs = [
    { start: 0, end: 1, text: "Hola --> adiós\r\n\r\nsegunda línea" },
    { start: 1, end: 2, text: "Texto <i>literal</i> & más" },
  ];
  const srt = toSrt(segs);
  assert.ok(srt.includes("Hola → adiós\nsegunda línea"));
  assert.ok(!srt.includes("--> adiós"));
  assert.ok(!srt.includes("\n\n\n"));
  assert.ok(srt.includes("<i>literal</i> & más"));
  const vtt = toVtt(segs);
  assert.ok(vtt.includes("Hola → adiós\nsegunda línea"));
  assert.ok(!vtt.includes("\n\n\n"));
  assert.ok(vtt.includes("Texto &lt;i&gt;literal&lt;/i&gt; &amp; más"));
  assert.ok(!vtt.includes("<i>"));
  assert.equal(toTxt(segs), "Hola → adiós\nsegunda línea\nTexto <i>literal</i> & más\n");
});

test("empty input", () => {
  assert.equal(toSrt([]), "");
  assert.equal(toVtt([]), "WEBVTT\n");
  assert.equal(toTxt([]), "");
});

test("splitText keeps short text and splits long text", () => {
  assert.deepEqual(splitText("Hola mundo", 64), ["Hola mundo"]);
  const text = "Una frase corta. " + "palabra ".repeat(20).trim() + ".";
  const parts = splitText(text, 64);
  assert.ok(parts.length > 1);
  for (const part of parts) assert.ok(part.length <= 64, part);
  assert.equal(parts.join(" "), text.replace(/\s+/g, " ").trim());
});

test("splitSegment keeps short segments", () => {
  const seg = { start: 0, end: 2, text: "Hola" };
  assert.deepEqual(splitSegment(seg, 64, 8), [seg]);
});

test("splitSegment shares time by text length", () => {
  const seg = {
    start: 0,
    end: 10,
    text: "Primera frase bastante larga para dividir en dos partes. Segunda frase con algo más de texto para repartir el tiempo.",
  };
  const out = splitSegment(seg, 64, 8);
  assert.ok(out.length >= 2);
  assert.equal(out[0].start, 0);
  assert.equal(out[out.length - 1].end, 10);
  for (let i = 0; i < out.length; i++) {
    assert.ok(out[i].end > out[i].start);
    if (i > 0) assert.ok(out[i].start >= out[i - 1].end - 1e-9);
  }
});

test("buildGroups drops markers and junk and keeps order", () => {
  assert.equal(JUNK_TEXT.test("Gracias por ver el video"), true);
  assert.equal(JUNK_TEXT.test("Hola a todos"), false);
  const chunks = [
    { text: " [BLANK_AUDIO] ", timestamp: [0, 1] },
    { text: "(música)", timestamp: [1, 2] },
    { text: "Gracias por ver el video", timestamp: [2, 3] },
    { text: "Primera frase.", timestamp: [3, 4.5] },
    { text: "Sin final.", timestamp: [4.5, null] },
  ];
  const groups = buildGroups(chunks, 10);
  assert.equal(groups.length, 2);
  const flat = groups.flat();
  assert.equal(flat[0].text, "Primera frase.");
  assert.equal(flat[0].start, 3);
  assert.equal(flat[0].end, 4.5);
  assert.equal(flat[1].start, 4.5);
  assert.ok(flat[1].end > flat[1].start && flat[1].end <= 10);
});

test("buildGroups clamps the ending to the duration", () => {
  const groups = buildGroups([{ text: "Hola", timestamp: [0, 20] }], 5);
  assert.equal(groups[0][0].end, 5);
});

test("splitTranslated splits and rounds", () => {
  const text = "Una frase bastante larga que ocupa espacio de sobra. Y otra frase bastante larga que también ocupa mucho espacio.";
  assert.ok(text.length > 64);
  const out = splitTranslated(0, 12, text);
  assert.ok(out.length >= 2);
  assert.equal(out[0].start, 0);
  assert.equal(out[out.length - 1].end, 12);
  for (const piece of out) assert.ok(piece.end > piece.start);
});
