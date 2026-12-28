import { describe, expect, it } from "vitest";
import { MOST_RECORDING_BYTES, recordingOf, sentType } from "./audio";

describe("a recording", () => {
  it("the type that is sent", () => {
    expect(sentType("audio/webm")).toBe("audio/webm");
    expect(sentType("audio/webm;codecs=opus")).toBe("audio/webm");
    expect(sentType("video/webm")).toBe("audio/webm");
    expect(sentType("audio/ogg; codecs=opus")).toBe("audio/ogg");
    expect(sentType("audio/mp4;codecs=mp4a.40.2")).toBe("audio/m4a");
    expect(sentType("Audio/MP4")).toBe("audio/m4a");
    expect(sentType("audio/x-matroska")).toBeNull();
    expect(sentType("video/mp4")).toBeNull();
    expect(sentType("")).toBeNull();
  });

  it("is sent as base64", async () => {
    const bytes = Uint8Array.from({ length: 100_000 }, (_, i) => i % 256);
    expect(await recordingOf(new Blob([bytes]), "audio/webm;codecs=opus")).toEqual({
      data: Buffer.from(bytes).toString("base64"),
      mime: "audio/webm",
    });
  });

  it("is not sent when it is empty, too large or of an unknown type", async () => {
    expect(await recordingOf(new Blob([]), "audio/webm")).toBe("empty");
    expect(await recordingOf(new Blob([new Uint8Array(MOST_RECORDING_BYTES + 1)]), "audio/webm")).toBe("large");
    expect(await recordingOf(new Blob([new Uint8Array(MOST_RECORDING_BYTES)]), "audio/webm")).toHaveProperty("data");
    expect(await recordingOf(new Blob(["x"]), "audio/flac")).toBe("type");
  });
});
