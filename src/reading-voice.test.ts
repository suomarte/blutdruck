import { describe, expect, it } from "vitest";
import { parseSpokenReading } from "./reading-voice";

describe("spoken reading parser", () => {
  it.each([
    ["120 zu 80", { systolic: 120, diastolic: 80 }],
    ["120/80", { systolic: 120, diastolic: 80 }],
    ["systolisch 120, diastolisch 80", { systolic: 120, diastolic: 80 }],
    ["einhundertzwanzig zu achtzig", { systolic: 120, diastolic: 80 }],
    ["hundertzwanzig zu achtzig", { systolic: 120, diastolic: 80 }],
  ])("parses %s", (text, expected) => {
    expect(parseSpokenReading(text)).toEqual(expected);
  });

  it.each(["120", "120 zu", "301 zu 80", "120 zu 80 zu 70", "Text ohne Werte"])(
    "rejects %s",
    (text) => {
      expect(parseSpokenReading(text)).toBeNull();
    },
  );
});
