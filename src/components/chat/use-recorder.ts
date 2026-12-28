"use client";

// Records one spoken question. The recording is kept in memory alone.
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { MOST_RECORDING_SECONDS, recordedTypes, recordingOf, type Recording } from "@/lib/ai/audio";

const notSent = {
  empty: "Nothing was recorded.",
  large: "The recording is larger than 5 MB, so it was not sent.",
  type: "This browser records in a form that cannot be sent.",
};
const noStart = "The microphone could not be started.";

/** Why the microphone did not start. */
function wordsFor(error: unknown): string {
  const name = error instanceof DOMException ? error.name : "";
  if (name === "NotAllowedError" || name === "SecurityError") {
    return "The browser did not allow the microphone. Allow it for this site to ask by voice.";
  }
  return name === "NotFoundError" ? "No microphone was found." : noStart;
}

/** What this browser records, or nothing when it cannot. */
const recordedType = () =>
  typeof MediaRecorder === "undefined" ? undefined : recordedTypes.find((type) => MediaRecorder.isTypeSupported(type));

/** One recording, from the press of the button. */
interface Run {
  /** The conversation where it began, which it goes to. */
  tab: number;
  recorder?: MediaRecorder;
  /** Set when a press asked to send it. */
  send?: boolean;
  /** Set when the longest time stopped it. */
  full?: boolean;
  /** What was recorded, once the recorder has given all of it. */
  taken?: { blob: Blob; type: string };
  /** Lets the microphone go. */
  release?: () => void;
}

const stopRecorder = ({ recorder }: Run) => {
  if (recorder && recorder.state !== "inactive") recorder.stop();
};

export function useRecorder(onRecorded: (recording: Recording, tab: number) => string | undefined) {
  const [supported, setSupported] = useState(false);
  /**
   * "asking" while the browser has not yet given the microphone, "full" when the longest time stopped
   * the recording and it waits for a press, "sending" from that press until it is delivered.
   */
  const [state, setState] = useState<"idle" | "asking" | "recording" | "full" | "sending">("idle");
  const [seconds, setSeconds] = useState(0);
  const [problem, setProblem] = useState<string | null>(null);
  const current = useRef<Run | null>(null);
  // A recording is ready late, and goes with what holds then.
  const deliver = useRef(onRecorded);
  useLayoutEffect(() => {
    deliver.current = onRecorded;
  });

  useEffect(() => {
    if (!recordedType() || !navigator.mediaDevices?.getUserMedia) return;
    let gone = false;
    // Before a permission is given, a browser still says which kinds of devices there are.
    navigator.mediaDevices.enumerateDevices().then(
      (devices) => !gone && setSupported(devices.some(({ kind }) => kind === "audioinput")),
      () => {},
    );
    return () => {
      gone = true;
    };
  }, []);

  /** Drops the recording, at any point before it is delivered. Says whether there was one. */
  const cancel = useCallback(() => {
    setProblem(null);
    const run = current.current;
    if (!run) return false;
    current.current = null;
    setState("idle");
    stopRecorder(run);
    run.release?.();
    return true;
  }, []);

  /** Stops at the longest time. What was recorded is kept, and nothing is sent without a press. */
  const stopFull = useCallback(() => {
    const run = current.current;
    if (!run || run.send) return;
    run.full = true;
    stopRecorder(run);
    setState("full");
  }, []);

  /** When the panel closes. */
  useEffect(
    () => () => {
      current.current?.release?.();
      current.current = null;
    },
    [],
  );

  // The seconds, and the end after the longest time.
  useEffect(() => {
    if (state !== "recording") return;
    const from = Date.now();
    const timer = setInterval(() => {
      const passed = Math.floor((Date.now() - from) / 1000);
      setSeconds(Math.min(passed, MOST_RECORDING_SECONDS));
      if (passed >= MOST_RECORDING_SECONDS) stopFull();
    }, 250);
    return () => clearInterval(timer);
  }, [state, stopFull]);

  /** Hands on what was recorded, unless it is dropped while it is read. */
  async function deliverRun(run: Run) {
    const recording = await recordingOf(run.taken!.blob, run.taken!.type);
    if (current.current !== run) return;
    current.current = null;
    setState("idle");
    setProblem(typeof recording === "string" ? notSent[recording] : (deliver.current(recording, run.tab) ?? null));
  }

  function send() {
    const run = current.current;
    if (!run || run.send) return;
    run.send = true;
    setState("sending");
    // Where the recorder has not given all of it yet, that is when it goes on.
    if (run.taken) void deliverRun(run);
    else stopRecorder(run);
  }

  async function start(tab: number) {
    const type = recordedType();
    if (current.current || !type) return;
    const run: Run = { tab };
    current.current = run;
    setProblem(null);
    setState("asking");
    const fail = (words: string) => {
      run.release?.();
      if (current.current !== run) return;
      current.current = null;
      setState("idle");
      setProblem(words);
    };

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (error) {
      return fail(wordsFor(error));
    }
    run.release = () => stream.getTracks().forEach((track) => track.stop());
    // Given up while the browser asked the visitor.
    if (current.current !== run) return run.release();

    try {
      const recorder = new MediaRecorder(stream, { mimeType: type });
      const chunks: Blob[] = [];
      recorder.ondataavailable = ({ data }) => chunks.push(data);
      recorder.onstop = () => {
        // It was dropped, and the microphone let go then.
        if (current.current !== run) return;
        // Stopped by no press, as when the microphone is unplugged.
        if (!run.send && !run.full) return fail("The recording stopped by itself, so nothing was sent.");
        run.release!();
        const recorded = recorder.mimeType || type;
        run.taken = { blob: new Blob(chunks, { type: recorded }), type: recorded };
        if (run.send) void deliverRun(run);
      };
      recorder.start();
      run.recorder = recorder;
    } catch {
      return fail(noStart);
    }
    setSeconds(0);
    setState("recording");
  }

  return {
    supported,
    asking: state === "asking",
    /** From the start of the recording until it is delivered or dropped. */
    recording: state === "recording" || state === "full" || state === "sending",
    full: state === "full",
    sending: state === "sending",
    seconds,
    /** What went wrong, in words for the visitor. */
    problem,
    setProblem,
    start,
    send,
    cancel,
  };
}
