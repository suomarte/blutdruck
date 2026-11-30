import type { AutomaticSpeechRecognitionOutput } from "@huggingface/transformers";

export type Reading = {
  systolic: number;
  diastolic: number;
};

export type VoiceProgress = {
  kind: "loading" | "recording" | "transcribing";
  message: string;
  percent?: number;
};

type Transcriber = (
  audio: Float32Array,
  options: { language: string; task: string },
) => Promise<AutomaticSpeechRecognitionOutput>;

const MODEL_ID = "Xenova/whisper-base";
const TARGET_SAMPLE_RATE = 16_000;
let transcriberPromise: Promise<Transcriber> | null = null;

const numberWords: Record<string, number> = {
  null: 0,
  ein: 1,
  eins: 1,
  eine: 1,
  einen: 1,
  zwei: 2,
  drei: 3,
  vier: 4,
  fünf: 5,
  fuenf: 5,
  sechs: 6,
  sieben: 7,
  acht: 8,
  neun: 9,
  zehn: 10,
  elf: 11,
  zwölf: 12,
  zwoelf: 12,
  dreizehn: 13,
  vierzehn: 14,
  fünfzehn: 15,
  fuenfzehn: 15,
  sechzehn: 16,
  siebzehn: 17,
  achtzehn: 18,
  neunzehn: 19,
  zwanzig: 20,
  dreißig: 30,
  dreissig: 30,
  vierzig: 40,
  fünfzig: 50,
  fuenfzig: 50,
  sechzig: 60,
  siebzig: 70,
  achtzig: 80,
  neunzig: 90,
  hundert: 100,
};

function normalizeText(text: string): string {
  return text
    .toLocaleLowerCase("de-DE")
    .replace(/[.,;:!?/]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function parseSpokenNumber(token: string): number | null {
  if (/^\d{1,3}$/.test(token)) return Number(token);
  if (numberWords[token] !== undefined) return numberWords[token];

  const hundredMatch = token.match(/^(ein|eine|einen)?hundert(.+)$/);
  if (hundredMatch) {
    const remainder = numberWords[hundredMatch[2]];
    return remainder === undefined ? null : 100 + remainder;
  }

  const compoundMatch = token.match(/^([a-zäöüß]+)und([a-zäöüß]+)$/);
  if (compoundMatch) {
    const first = numberWords[compoundMatch[1]];
    const second = numberWords[compoundMatch[2]];
    if (first !== undefined && second !== undefined && first < 10 && second >= 10) return second + first;
  }

  return null;
}

function parseNumberWords(words: string[]): number | null {
  if (words.length === 0) return null;
  if (words.length === 1) return parseSpokenNumber(words[0]);

  const compact = words.join("");
  const compactValue = parseSpokenNumber(compact);
  if (compactValue !== null) return compactValue;

  if (words.length === 2 && numberWords[words[0]] !== undefined && numberWords[words[1]] !== undefined) {
    const first = numberWords[words[0]];
    const second = numberWords[words[1]];
    if (first < 10 && second >= 10 && second < 100) return second + first;
    if (first === 100 && second < 100) return first + second;
  }

  return null;
}

function extractNumbers(text: string): number[] {
  const normalized = normalizeText(text);
  const digitMatches = normalized.match(/\d{1,3}/g) ?? [];
  const remaining = normalized.replace(/\d{1,3}/g, " ").trim();
  if (digitMatches.length >= 2) return digitMatches.map(Number);

  const separators = remaining.split(/\s+(?:zu|auf|und|\/)\s+/).filter(Boolean);
  if (separators.length === 2) {
    const values = separators.map((part) => parseNumberWords(part.split(/\s+/)));
    if (values.every((value): value is number => value !== null)) return values;
  }

  const words = remaining.split(/\s+/).filter((word) => !["blutdruck", "systolisch", "diastolisch", "ist", "bei"].includes(word));
  const values: number[] = [];
  for (const word of words) {
    const value = parseSpokenNumber(word);
    if (value !== null) values.push(value);
  }
  return values;
}

export function parseSpokenReading(text: string): Reading | null {
  const values = extractNumbers(text);
  if (values.length !== 2 || values.some((value) => !Number.isInteger(value) || value < 0 || value > 300)) {
    return null;
  }
  return { systolic: values[0], diastolic: values[1] };
}

function getRecorderMimeType(): string | undefined {
  if (typeof MediaRecorder === "undefined") return undefined;
  return [
    "audio/webm;codecs=opus",
    "audio/webm",
    "audio/mp4",
    "audio/ogg;codecs=opus",
  ].find((type) => MediaRecorder.isTypeSupported(type));
}

export type VoiceRecorder = {
  result: Promise<Blob>;
  stop: () => void;
  cancel: () => void;
};

export async function startVoiceRecording(
  onProgress: (progress: VoiceProgress) => void,
): Promise<VoiceRecorder> {
  if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
    throw new Error("Dieser Browser unterstützt keine lokale Mikrofonaufnahme.");
  }

  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  const chunks: BlobPart[] = [];
  const recorder = new MediaRecorder(stream, { mimeType: getRecorderMimeType() });
  let cancelled = false;
  let monitorFrame: number | undefined;
  let maxDurationTimer: number | undefined;
  let audioContext: AudioContext | undefined;
  const result = new Promise<Blob>((resolve, reject) => {
    recorder.addEventListener("dataavailable", (event) => {
      if (event.data.size > 0) chunks.push(event.data);
    });
    recorder.addEventListener("stop", () => {
      if (monitorFrame !== undefined) window.cancelAnimationFrame(monitorFrame);
      if (maxDurationTimer !== undefined) window.clearTimeout(maxDurationTimer);
      audioContext?.close().catch(() => undefined);
      stream.getTracks().forEach((track) => track.stop());
      if (cancelled) {
        reject(new Error("Die Aufnahme wurde abgebrochen."));
      } else {
        resolve(new Blob(chunks, { type: recorder.mimeType }));
      }
    });
    recorder.addEventListener("error", () => {
      if (monitorFrame !== undefined) window.cancelAnimationFrame(monitorFrame);
      if (maxDurationTimer !== undefined) window.clearTimeout(maxDurationTimer);
      audioContext?.close().catch(() => undefined);
      stream.getTracks().forEach((track) => track.stop());
      reject(new Error("Die lokale Aufnahme ist fehlgeschlagen."));
    });
  });

  recorder.start();
  onProgress({ kind: "recording", message: "Sprich jetzt beide Werte. Die Aufnahme endet automatisch nach einer kurzen Pause." });

  const stop = (): void => {
    if (recorder.state === "recording") recorder.stop();
  };
  maxDurationTimer = window.setTimeout(stop, 8_000);

  try {
    audioContext = new AudioContext();
    const source = audioContext.createMediaStreamSource(stream);
    const analyser = audioContext.createAnalyser();
    analyser.fftSize = 512;
    source.connect(analyser);
    const samples = new Uint8Array(analyser.fftSize);
    let heardSpeech = false;
    let silenceStartedAt: number | null = null;

    const monitorSilence = (): void => {
      if (recorder.state !== "recording") return;
      analyser.getByteTimeDomainData(samples);
      const rms = Math.sqrt(samples.reduce((sum, sample) => {
        const amplitude = (sample - 128) / 128;
        return sum + amplitude * amplitude;
      }, 0) / samples.length);
      const now = performance.now();
      if (rms > 0.035) {
        heardSpeech = true;
        silenceStartedAt = null;
      } else if (heardSpeech) {
        silenceStartedAt ??= now;
        if (now - silenceStartedAt >= 1_100) {
          onProgress({ kind: "recording", message: "Stille erkannt. Aufnahme wird beendet." });
          stop();
          return;
        }
      }
      monitorFrame = window.requestAnimationFrame(monitorSilence);
    };
    monitorFrame = window.requestAnimationFrame(monitorSilence);
  } catch {
    // The maximum recording timer remains as a fallback if audio analysis is unavailable.
  }

  return {
    result,
    stop,
    cancel: () => {
      cancelled = true;
      stop();
    },
  };
}

function resample(samples: Float32Array, sourceRate: number): Float32Array {
  if (sourceRate === TARGET_SAMPLE_RATE) return samples;
  const targetLength = Math.round(samples.length * TARGET_SAMPLE_RATE / sourceRate);
  const output = new Float32Array(targetLength);
  for (let index = 0; index < targetLength; index += 1) {
    const sourceIndex = index * (samples.length - 1) / Math.max(1, targetLength - 1);
    const lower = Math.floor(sourceIndex);
    const upper = Math.min(samples.length - 1, lower + 1);
    const fraction = sourceIndex - lower;
    output[index] = samples[lower] * (1 - fraction) + samples[upper] * fraction;
  }
  return output;
}

async function decodeAudio(blob: Blob): Promise<Float32Array> {
  const context = new AudioContext();
  try {
    const buffer = await context.decodeAudioData(await blob.arrayBuffer());
    const samples = buffer.getChannelData(0);
    return resample(samples, buffer.sampleRate);
  } finally {
    await context.close();
  }
}

async function loadTranscriber(onProgress: (progress: VoiceProgress) => void): Promise<Transcriber> {
  if (!transcriberPromise) {
    transcriberPromise = (async () => {
      const { env: transformersEnv, pipeline: createPipeline } = await import("@huggingface/transformers");
      transformersEnv.useBrowserCache = true;
      transformersEnv.allowRemoteModels = true;
      const transcriber = await createPipeline("automatic-speech-recognition", MODEL_ID, {
        dtype: "q8",
        progress_callback: (progress: { status?: string; progress?: number }) => {
          if (progress.status === "progress_total") {
            onProgress({
              kind: "loading",
              message: "Sprachmodell wird lokal geladen.",
              percent: progress.progress,
            });
          }
        },
      });
      return transcriber as Transcriber;
    })().catch((error: unknown) => {
      transcriberPromise = null;
      throw error;
    });
  }
  return transcriberPromise;
}

export async function preloadVoiceModel(): Promise<void> {
  await loadTranscriber(() => undefined);
}

export async function transcribeReading(
  recording: Blob,
  onProgress: (progress: VoiceProgress) => void,
): Promise<{ text: string; reading: Reading | null }> {
  const transcriber = await loadTranscriber(onProgress);
  onProgress({ kind: "transcribing", message: "Aufnahme wird lokal ausgewertet." });
  const output = await transcriber(await decodeAudio(recording), {
    language: "german",
    task: "transcribe",
  });
  return { text: output.text, reading: parseSpokenReading(output.text) };
}
