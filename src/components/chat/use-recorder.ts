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
  recorder?: MediaRecorder;
  /** Set when it was stopped to be sent. */
  send?: boolean;
  /** Lets the microphone go. */
  release?: () => void;
}

export function useRecorder(onRecorded: (recording: Recording) => string | undefined) {
  const [supported, setSupported] = useState(false);
  /** "asking" while the browser has not yet given the microphone. */
  const [state, setState] = useState<"idle" | "asking" | "recording">("idle");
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

  /** Ends the recording, if there is one, and sends it or drops it. */
  const end = useCallback((send: boolean) => {
    const run = current.current;
    if (!run) return;
    current.current = null;
    setState("idle");
    run.send = send;
    if (run.recorder && run.recorder.state !== "inactive") run.recorder.stop();
    // What is to be sent is let go when the recorder has given all of it.
    if (!send) run.release?.();
  }, []);

  const cancel = useCallback(() => {
    end(false);
    setProblem(null);
  }, [end]);

  // When the panel closes.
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
      if (passed >= MOST_RECORDING_SECONDS) end(true);
    }, 250);
    return () => clearInterval(timer);
  }, [state, end]);

  async function start() {
    const type = recordedType();
    if (current.current || !type) return;
    const run: Run = {};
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
      recorder.onstop = async () => {
        // Stopped by no press, as when the microphone is unplugged.
        if (current.current === run) return fail("The recording stopped by itself, so nothing was sent.");
        run.release!();
        if (!run.send) return;
        const recorded = recorder.mimeType || type;
        const recording = await recordingOf(new Blob(chunks, { type: recorded }), recorded);
        setProblem(typeof recording === "string" ? notSent[recording] : (deliver.current(recording) ?? null));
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
    recording: state === "recording",
    seconds,
    /** What went wrong, in words for the visitor. */
    problem,
    setProblem,
    start,
    send: () => end(true),
    cancel,
  };
}
