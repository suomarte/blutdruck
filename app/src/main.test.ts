/** @vitest-environment happy-dom */

import { beforeEach, expect, it, vi } from "vitest";

const voiceMocks = vi.hoisted(() => ({
  cancel: vi.fn(),
  preloadVoiceModel: vi.fn().mockResolvedValue(undefined),
  startVoiceRecording: vi.fn(),
  transcribeReading: vi.fn(),
}));

vi.mock("./reading-voice", () => voiceMocks);

beforeEach(() => {
  vi.resetModules();
  document.body.innerHTML = '<div id="app"></div>';
  window.localStorage.clear();
  voiceMocks.cancel.mockReset();
  voiceMocks.preloadVoiceModel.mockReset();
  voiceMocks.preloadVoiceModel.mockResolvedValue(undefined);
  voiceMocks.startVoiceRecording.mockReset();
  voiceMocks.transcribeReading.mockReset();
  voiceMocks.startVoiceRecording.mockResolvedValue({
    result: new Promise<Blob>(() => undefined),
    stop: vi.fn(),
    cancel: voiceMocks.cancel,
  });
  vi.stubGlobal("matchMedia", () => ({ matches: false, addListener: vi.fn(), removeListener: vi.fn() }));
});

it("shows the result after submitting the third measurement", async () => {
  await import("./main");

  const skipWaiting = () => document.querySelector<HTMLButtonElement>("[data-action='skip-waiting']")?.click();
  const submit = (systolic: string, diastolic: string) => {
    document.querySelector<HTMLInputElement>("#systolic")!.value = systolic;
    document.querySelector<HTMLInputElement>("#diastolic")!.value = diastolic;
    document.querySelector<HTMLFormElement>("#measurement-form")!.requestSubmit();
  };

  document.querySelector<HTMLButtonElement>("[data-action='rest']")!.click();
  skipWaiting();
  submit("120", "80");
  skipWaiting();
  submit("125", "82");
  skipWaiting();
  submit("130", "84");

  expect(document.querySelector("h2")?.textContent).toBe("Ergebnis");
  expect(document.body.textContent).toContain("Mittelwert aus 2 und 3");
  expect(document.body.textContent).toContain("Ergebnis");
});

it("keeps waiting controls stable while the timer updates", async () => {
  vi.useFakeTimers();
  try {
    await import("./main");

    document.querySelector<HTMLButtonElement>("[data-action='rest']")!.click();
    const skipWaiting = document.querySelector<HTMLButtonElement>("[data-action='skip-waiting']")!;

    vi.advanceTimersByTime(250);

    expect(document.querySelector<HTMLButtonElement>("[data-action='skip-waiting']")).toBe(skipWaiting);
    skipWaiting.click();
    expect(document.querySelector("h2")?.textContent).toBe("Messen 1 von 3");
  } finally {
    vi.useRealTimers();
  }
});

it("starts loading the voice model when the app opens", async () => {
  await import("./main");

  expect(voiceMocks.preloadVoiceModel).toHaveBeenCalledOnce();
});

it("saves settings before the next flow starts", async () => {
  await import("./main");

  document.querySelector<HTMLButtonElement>("[data-action='settings']")!.click();
  const restDuration = document.querySelector<HTMLSelectElement>("#rest-duration")!;
  const breakDuration = document.querySelector<HTMLSelectElement>("#break-duration")!;
  const measurementCount = document.querySelector<HTMLSelectElement>("#measurement-count")!;
  restDuration.value = "60";
  breakDuration.value = "30";
  measurementCount.value = "2";
  measurementCount.dispatchEvent(new Event("change"));

  const first = document.querySelector<HTMLInputElement>("input[name='result-readings'][value='1']")!;
  const second = document.querySelector<HTMLInputElement>("input[name='result-readings'][value='2']")!;
  first.checked = true;
  second.checked = false;
  document.querySelector<HTMLFormElement>("#settings-form")!.requestSubmit();

  expect(window.localStorage.getItem("blutdruck.konfiguration")).toBe(JSON.stringify({
    restDurationSeconds: 60,
    breakDurationSeconds: 30,
    measurementCount: 2,
    resultReadingNumbers: [1],
  }));
  document.querySelector<HTMLButtonElement>("[data-action='rest']")!.click();
  document.querySelector<HTMLButtonElement>("[data-action='skip-waiting']")!.click();
  expect(document.querySelector("h2")?.textContent).toBe("Messen 1 von 2");

  const submit = (systolic: string, diastolic: string) => {
    document.querySelector<HTMLInputElement>("#systolic")!.value = systolic;
    document.querySelector<HTMLInputElement>("#diastolic")!.value = diastolic;
    document.querySelector<HTMLFormElement>("#measurement-form")!.requestSubmit();
  };
  submit("120", "80");
  document.querySelector<HTMLButtonElement>("[data-action='skip-waiting']")!.click();
  submit("130", "85");

  expect(document.body.textContent).toContain("Mittelwert aus 1");
  expect(document.body.textContent).not.toContain("Mittelwert aus 2 und 3");
});

it("restores the current flow after reloading the tab", async () => {
  await import("./main");

  document.querySelector<HTMLButtonElement>("[data-action='rest']")!.click();
  expect(document.querySelector("h2")?.textContent).toBe("Ruhephase");

  vi.resetModules();
  document.body.innerHTML = '<div id="app"></div>';
  await import("./main");

  expect(document.querySelector("h2")?.textContent).toBe("Ruhephase");
});

it("clears unfinished measurement values after restarting", async () => {
  await import("./main");

  document.querySelector<HTMLButtonElement>("[data-action='rest']")!.click();
  document.querySelector<HTMLButtonElement>("[data-action='skip-waiting']")!.click();
  const systolic = document.querySelector<HTMLInputElement>("#systolic")!;
  const diastolic = document.querySelector<HTMLInputElement>("#diastolic")!;
  systolic.value = "120";
  diastolic.value = "80";
  systolic.dispatchEvent(new Event("input"));
  diastolic.dispatchEvent(new Event("input"));

  document.querySelector<HTMLButtonElement>("[data-action='reset']")!.click();
  document.querySelector<HTMLButtonElement>("[data-action='rest']")!.click();
  document.querySelector<HTMLButtonElement>("[data-action='skip-waiting']")!.click();

  expect(document.querySelector<HTMLInputElement>("#systolic")?.value).toBe("");
  expect(document.querySelector<HTMLInputElement>("#diastolic")?.value).toBe("");
});

it("cancels voice input when a measurement is submitted manually", async () => {
  await import("./main");

  document.querySelector<HTMLButtonElement>("[data-action='rest']")!.click();
  document.querySelector<HTMLButtonElement>("[data-action='skip-waiting']")!.click();
  document.querySelector<HTMLButtonElement>("[data-action='voice-input']")!.click();
  await Promise.resolve();

  expect(document.querySelector<HTMLInputElement>("#systolic")?.disabled).toBe(true);
  expect(document.querySelector<HTMLInputElement>("#diastolic")?.disabled).toBe(true);
  expect(document.querySelector<HTMLButtonElement>("#measurement-form button[type='submit']")?.disabled).toBe(true);

  document.querySelector<HTMLInputElement>("#systolic")!.value = "120";
  document.querySelector<HTMLInputElement>("#diastolic")!.value = "80";
  document.querySelector<HTMLFormElement>("#measurement-form")!.requestSubmit();

  expect(voiceMocks.cancel).toHaveBeenCalledOnce();
  expect(document.querySelector("h2")?.textContent).toBe("Kurze Pause");
});

it("shows the current voice input status in the button", async () => {
  let updateProgress: ((progress: { kind: "loading" | "recording" | "transcribing"; message: string }) => void) | undefined;
  let resolveRecording: ((recording: Blob) => void) | undefined;
  voiceMocks.startVoiceRecording.mockImplementation(async (onProgress) => {
    updateProgress = onProgress;
    return {
      result: new Promise<Blob>((resolve) => {
        resolveRecording = resolve;
      }),
      stop: vi.fn(),
      cancel: voiceMocks.cancel,
    };
  });
  voiceMocks.transcribeReading.mockImplementation(() => new Promise(() => undefined));

  await import("./main");
  document.querySelector<HTMLButtonElement>("[data-action='rest']")!.click();
  document.querySelector<HTMLButtonElement>("[data-action='skip-waiting']")!.click();
  document.querySelector<HTMLButtonElement>("[data-action='voice-input']")!.click();
  await Promise.resolve();

  expect(document.querySelector("[data-action='voice-input']")?.classList.contains("is-recording")).toBe(true);
  expect(document.querySelector("[data-action='voice-input'] svg")?.classList.contains("voice-stop-icon")).toBe(true);
  expect(document.querySelector<HTMLInputElement>("#systolic")?.disabled).toBe(true);

  resolveRecording?.(new Blob());
  await Promise.resolve();
  updateProgress?.({ kind: "transcribing", message: "Aufnahme wird lokal ausgewertet." });

  expect(document.querySelector("[data-action='voice-input'] .voice-spinner")).not.toBeNull();
});
