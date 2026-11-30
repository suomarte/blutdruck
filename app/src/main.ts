import "./style.css";
import {
  acceptMeasurement,
  average,
  createInitialFlow,
  finishBreak as finishBreakState,
  finishRest as finishRestState,
  remainingSeconds,
  parseReadingValue,
  startBreak,
  startRest,
  DEFAULT_CONFIG,
  type FlowConfig,
  type FlowState,
} from "./measurement-flow";
import {
  preloadVoiceModel,
  startVoiceRecording,
  transcribeReading,
  type VoiceProgress,
  type VoiceRecorder,
} from "./reading-voice";

const INSTALL_HINT_STORAGE_KEY = "blutdruck.install-hinweis-ausblenden";
const CONFIG_STORAGE_KEY = "blutdruck.konfiguration";
const FLOW_STORAGE_KEY = "blutdruck.messablauf";
const app = document.querySelector<HTMLDivElement>("#app");

if (!app) throw new Error("App-Container fehlt.");
const root = app;

function copyConfig(config: FlowConfig): FlowConfig {
  return { ...config, resultReadingNumbers: [...config.resultReadingNumbers] };
}

function isValidConfig(config: FlowConfig): boolean {
  return config.restDurationSeconds >= 60
    && config.restDurationSeconds <= 600
    && config.restDurationSeconds % 60 === 0
    && config.breakDurationSeconds >= 30
    && config.breakDurationSeconds <= 600
    && config.breakDurationSeconds % 30 === 0
    && config.measurementCount >= 1
    && config.measurementCount <= 3
    && config.resultReadingNumbers.length > 0
    && config.resultReadingNumbers.every((number) => number >= 1 && number <= config.measurementCount);
}

function loadConfig(): FlowConfig {
  const stored = window.localStorage.getItem(CONFIG_STORAGE_KEY);
  if (!stored) return copyConfig(DEFAULT_CONFIG);

  try {
    const parsed = JSON.parse(stored) as Partial<FlowConfig>;
    const config: FlowConfig = {
      restDurationSeconds: Number(parsed.restDurationSeconds),
      breakDurationSeconds: Number(parsed.breakDurationSeconds),
      measurementCount: Number(parsed.measurementCount),
      resultReadingNumbers: Array.isArray(parsed.resultReadingNumbers)
        ? parsed.resultReadingNumbers.map(Number)
        : [],
    };
    return isValidConfig(config) ? config : copyConfig(DEFAULT_CONFIG);
  } catch (error: unknown) {
    console.error("Gespeicherte Einstellungen konnten nicht gelesen werden.", error);
    return copyConfig(DEFAULT_CONFIG);
  }
}

function saveConfig(config: FlowConfig): void {
  window.localStorage.setItem(CONFIG_STORAGE_KEY, JSON.stringify(config));
}

function isValidFlow(flow: FlowState): boolean {
  const validSteps = ["instructions", "rest", "measurement", "break", "result"];
  return validSteps.includes(flow.step)
    && isValidConfig(flow.config)
    && flow.readings.length === flow.config.measurementCount
    && flow.readings.every((reading) => reading === null
      || (Number.isInteger(reading.systolic) && reading.systolic >= 0 && reading.systolic <= 300
        && Number.isInteger(reading.diastolic) && reading.diastolic >= 0 && reading.diastolic <= 300))
    && Number.isInteger(flow.readingNumber)
    && flow.readingNumber >= 1
    && flow.readingNumber <= flow.config.measurementCount
    && (flow.timerEndsAt === null || Number.isFinite(flow.timerEndsAt));
}

function loadFlow(settings: FlowConfig): FlowState {
  const stored = window.localStorage.getItem(FLOW_STORAGE_KEY);
  if (!stored) return createInitialFlow(settings);

  try {
    const parsed = JSON.parse(stored) as FlowState;
    return isValidFlow(parsed) ? parsed : createInitialFlow(settings);
  } catch (error: unknown) {
    console.error("Gespeicherter Messablauf konnte nicht gelesen werden.", error);
    return createInitialFlow(settings);
  }
}

function saveFlow(flow: FlowState): void {
  window.localStorage.setItem(FLOW_STORAGE_KEY, JSON.stringify(flow));
}

function durationLabel(seconds: number): string {
  if (seconds < 60) return `${seconds} Sekunden`;
  const minutes = seconds / 60;
  return `${minutes} ${minutes === 1 ? "Minute" : "Minuten"}`;
}

let settings = loadConfig();
let flow: FlowState = loadFlow(settings);
let timerId: number | undefined;
let statusMessage = "";
let errorMessage = "";
let settingsError = "";
let showSettings = false;
let settingsDraft: FlowConfig | null = null;
let showInstallHint = window.localStorage.getItem(INSTALL_HINT_STORAGE_KEY) !== "true";
let voiceRecorder: VoiceRecorder | null = null;
let voiceBusy = false;
let voiceMessage = "";
let voiceError = "";
let voiceTranscript = "";
let voiceProgressKind: VoiceProgress["kind"] | null = null;
let measurementDraft = { systolic: "", diastolic: "" };
let voiceSession = 0;

function formatTime(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  const remainder = seconds % 60;
  return `${minutes}:${String(remainder).padStart(2, "0")}`;
}

function announce(message: string): void {
  statusMessage = message;
  render(true);
}

function isStandalone(): boolean {
  return window.matchMedia("(display-mode: standalone)").matches
    || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

function isAppleMobileDevice(): boolean {
  return /iPhone|iPad|iPod/.test(navigator.userAgent)
    || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}

function hideInstallHint(): void {
  window.localStorage.setItem(INSTALL_HINT_STORAGE_KEY, "true");
  showInstallHint = false;
  render();
}

function startTimer(next: () => void): void {
  window.clearInterval(timerId);
  timerId = window.setInterval(() => {
    if (remainingSeconds(flow.timerEndsAt, Date.now()) <= 0) {
      window.clearInterval(timerId);
      timerId = undefined;
      next();
      return;
    }
    updateTimerDisplay();
  }, 250);
  render();
}

function beginRest(): void {
  flow = startRest(flow, Date.now());
  saveFlow(flow);
  errorMessage = "";
  announce(`Die Ruhephase von ${durationLabel(flow.config.restDurationSeconds)} läuft.`);
  startTimer(() => {
    finishRest();
  });
}

function finishRest(): void {
  flow = finishRestState(flow);
  saveFlow(flow);
  window.clearInterval(timerId);
  timerId = undefined;
  announce("Die Ruhephase ist beendet. Jetzt steht Messung 1 an.");
}

function beginBreak(): void {
  flow = startBreak(flow, Date.now());
  saveFlow(flow);
  errorMessage = "";
  announce(`Pause von ${durationLabel(flow.config.breakDurationSeconds)}. Danach folgt Messung ${flow.readingNumber}.`);
  startTimer(() => {
    finishBreak();
  });
}

function finishBreak(): void {
  flow = finishBreakState(flow);
  saveFlow(flow);
  window.clearInterval(timerId);
  timerId = undefined;
  announce(`Die Pause ist beendet. Jetzt steht Messung ${flow.readingNumber} an.`);
}

function updateTimerDisplay(): void {
  const timer = document.querySelector<HTMLElement>("[role='timer']");
  if (!timer) return;

  const seconds = remainingSeconds(flow.timerEndsAt, Date.now());
  const formattedTime = formatTime(seconds);
  timer.textContent = formattedTime;
  timer.setAttribute("aria-label", `Verbleibende Zeit ${formattedTime}`);
}

function skipWaiting(): void {
  if (flow.step === "rest") finishRest();
  else if (flow.step === "break") finishBreak();
}

function reset(): void {
  window.clearInterval(timerId);
  timerId = undefined;
  cancelVoiceInput();
  voiceMessage = "";
  voiceError = "";
  voiceTranscript = "";
  voiceProgressKind = null;
  measurementDraft = { systolic: "", diastolic: "" };
  flow = createInitialFlow(settings);
  saveFlow(flow);
  errorMessage = "";
  announce("Der Ablauf wurde zurückgesetzt.");
}

function openSettings(): void {
  settingsDraft = copyConfig(settings);
  settingsError = "";
  showSettings = true;
  render();
}

function closeSettings(): void {
  settingsDraft = null;
  settingsError = "";
  showSettings = false;
  render();
}

function updateSettingsMeasurementCount(): void {
  if (!settingsDraft) return;
  const restDurationSeconds = Number(document.querySelector<HTMLSelectElement>("#rest-duration")?.value);
  const breakDurationSeconds = Number(document.querySelector<HTMLSelectElement>("#break-duration")?.value);
  const count = Number(document.querySelector<HTMLSelectElement>("#measurement-count")?.value);
  const selected = Array.from(document.querySelectorAll<HTMLInputElement>("input[name='result-readings']:checked"))
    .map((input) => Number(input.value))
    .filter((number) => number <= count);
  settingsDraft = {
    ...settingsDraft,
    restDurationSeconds,
    breakDurationSeconds,
    measurementCount: count,
    resultReadingNumbers: selected,
  };
  settingsError = "";
  render();
}

function restoreDefaultSettings(): void {
  settingsDraft = copyConfig(DEFAULT_CONFIG);
  settingsError = "";
  render();
}

function submitSettings(): void {
  if (!settingsDraft) return;
  const restDurationSeconds = Number(document.querySelector<HTMLSelectElement>("#rest-duration")?.value);
  const breakDurationSeconds = Number(document.querySelector<HTMLSelectElement>("#break-duration")?.value);
  const measurementCount = Number(document.querySelector<HTMLSelectElement>("#measurement-count")?.value);
  const resultReadingNumbers = Array.from(document.querySelectorAll<HTMLInputElement>("input[name='result-readings']:checked"))
    .map((input) => Number(input.value));
  const config: FlowConfig = {
    restDurationSeconds,
    breakDurationSeconds,
    measurementCount,
    resultReadingNumbers,
  };

  if (!isValidConfig(config)) {
    settingsError = "Bitte wähle mindestens eine vorhandene Messung für das Ergebnis aus.";
    render();
    return;
  }

  settings = copyConfig(config);
  saveConfig(settings);
  flow = createInitialFlow(settings);
  saveFlow(flow);
  settingsDraft = null;
  settingsError = "";
  showSettings = false;
  announce("Die Einstellungen wurden gespeichert.");
}

function valueFrom(id: string): number | null {
  const input = document.querySelector<HTMLInputElement>(`#${id}`);
  return input ? parseReadingValue(input.value) : null;
}

function cancelVoiceInput(): void {
  voiceSession += 1;
  voiceRecorder?.cancel();
  voiceRecorder = null;
  voiceBusy = false;
  voiceProgressKind = null;
}

function submitMeasurement(): void {
  cancelVoiceInput();
  const systolic = valueFrom("systolic");
  const diastolic = valueFrom("diastolic");
  if (systolic === null || diastolic === null) {
    errorMessage = "Bitte gib für beide Werte ganze Zahlen von 0 bis 300 mmHg ein.";
    render();
    document.querySelector<HTMLInputElement>("#systolic")?.focus();
    return;
  }

  flow = acceptMeasurement(flow, { systolic, diastolic });
  saveFlow(flow);
  measurementDraft = { systolic: "", diastolic: "" };
  errorMessage = "";
  voiceMessage = "";
  voiceError = "";
  voiceTranscript = "";
  if (flow.step === "break") {
    beginBreak();
  } else {
    announce("Alle drei Messungen sind erfasst. Das Ergebnis wird angezeigt.");
  }
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function updateVoiceProgress(progress: VoiceProgress): void {
  voiceProgressKind = progress.kind;
  voiceMessage = progress.percent === undefined
    ? progress.message
    : `${progress.message} ${Math.round(progress.percent)} %`;
  render();
}

async function toggleVoiceInput(): Promise<void> {
  if (voiceRecorder) {
    voiceRecorder.stop();
    return;
  }
  if (voiceBusy) return;

  const session = ++voiceSession;
  const updateProgress = (progress: VoiceProgress): void => {
    if (session === voiceSession) updateVoiceProgress(progress);
  };
  voiceError = "";
  voiceTranscript = "";
  voiceProgressKind = "loading";
  voiceBusy = true;
  voiceMessage = "Mikrofon wird vorbereitet.";
  render();

  try {
    const recorder = await startVoiceRecording(updateProgress);
    if (session !== voiceSession) {
      recorder.cancel();
      return;
    }
    voiceRecorder = recorder;
    voiceBusy = false;
    render();
    const recording = await voiceRecorder.result;
    if (session !== voiceSession) return;
    voiceRecorder = null;
    voiceBusy = true;
    updateVoiceProgress({ kind: "loading", message: "Aufnahme wurde beendet." });

    const result = await transcribeReading(recording, updateProgress);
    if (session !== voiceSession) return;
    voiceBusy = false;
    voiceProgressKind = null;
    voiceTranscript = result.text;
    if (!result.reading) {
      voiceError = "Ich konnte daraus keine zwei Blutdruckwerte erkennen. Bitte sprich zum Beispiel „120 zu 80“.";
      voiceMessage = "Keine vollständigen Werte erkannt.";
      render();
      return;
    }

    measurementDraft = {
      systolic: String(result.reading.systolic),
      diastolic: String(result.reading.diastolic),
    };
    voiceMessage = "Die Werte wurden erkannt. Bitte prüfe sie vor dem Übernehmen.";
    errorMessage = "";
    render();
    document.querySelector<HTMLInputElement>("#systolic")?.focus();
  } catch (error: unknown) {
    if (session !== voiceSession) return;
    voiceRecorder = null;
    voiceBusy = false;
    voiceProgressKind = null;
    voiceError = error instanceof Error
      ? error.message
      : "Die lokale Spracheingabe konnte nicht verwendet werden.";
    voiceMessage = "";
    render();
  }
}

function layout(content: string): string {
  const progress = [
    ["instructions", "Vorbereitung"],
    ["rest", "Ruhe"],
    ["measurement", "Messung"],
    ["result", "Ergebnis"],
  ] as const;
  const currentProgress = flow.step === "break" ? "measurement" : flow.step;
  const currentIndex = progress.findIndex(([step]) => step === currentProgress);
  const progressMarkup = showSettings
    ? ""
    : `<nav class="progress" aria-label="Messablauf">${progress.map(([step, label], index) => `
        <span class="progress-step ${index === currentIndex ? "is-current" : ""} ${index < currentIndex ? "is-complete" : ""}">
          <span class="progress-dot" aria-hidden="true">${index < currentIndex ? "✓" : index + 1}</span>
          <span>${label}</span>
        </span>`).join("")}</nav>`;
  return `
    <header class="site-header">
      <div class="site-header-inner">
        <a class="brand" href="./" aria-label="Blutdruck – Startseite">
          <img src="icons/icon-180.png" alt="" width="48" height="48" />
          <span>Blutdruck</span>
        </a>
        ${flow.step !== "instructions" ? '<div class="header-actions"><button class="button button-quiet" data-action="reset" type="button">Neu starten</button></div>' : ""}
      </div>
    </header>
    <main id="main-content" tabindex="-1">
      <h1 class="sr-only">Blutdruckmessung</h1>
      ${progressMarkup}
      ${content}
    </main>
    <div class="sr-only" role="status" aria-live="polite" aria-atomic="true">${statusMessage}</div>
  `;
}

function renderInstructions(): string {
  return `
    <section class="intro">
      <p class="eyebrow">Ein ruhiger Ablauf</p>
      <h2>Vorbereitung für die Blutdruckmessung</h2>
      <p>Diese Anwendung begleitet dich bei drei manuellen Messungen mit deinem Oberarm-Blutdruckmessgerät. Die Anwendung stellt keine Diagnose und ersetzt keine ärztliche Beratung.</p>
      ${showInstallHint && isAppleMobileDevice() && !isStandalone() ? `
        <details class="install-card">
          <summary>App auf den Home-Bildschirm legen</summary>
          <div class="install-card-content">
            <h3 class="sr-only">App auf den Home-Bildschirm legen</h3>
            <ol>
              <li>Öffne das Safari-Menü über das Teilen-Symbol in der Browserleiste.</li>
              <li>Wähle dort „Zum Home-Bildschirm“ und bestätige mit „Hinzufügen“.</li>
            </ol>
            <button class="button button-quiet dismiss-install-hint" data-action="hide-install-hint" type="button">Nicht mehr anzeigen</button>
          </div>
        </details>
      ` : ""}
      <div class="action-bar action-bar-start">
        <button class="button button-primary" data-action="rest">Ruhephase vorbereiten</button>
        <button class="button button-quiet" data-action="settings" type="button">Einstellungen</button>
      </div>
      <div class="notice">
        <h3>Bitte vorher beachten</h3>
        <ul>
          <li>In den letzten 30 Minuten nichts essen und auf Koffein, Rauchen und Sport verzichten.</li>
          <li>Vorher die Blase entleeren.</li>
          <li>Beachte zusätzlich die Anleitung deines Messgeräts.</li>
        </ul>
      </div>
    </section>
  `;
}

function renderSettings(): string {
  const config = settingsDraft ?? settings;
  const restOptions = Array.from({ length: 10 }, (_, index) => {
    const seconds = (index + 1) * 60;
    return `<option value="${seconds}" ${config.restDurationSeconds === seconds ? "selected" : ""}>${durationLabel(seconds)}</option>`;
  }).join("");
  const breakOptions = Array.from({ length: 20 }, (_, index) => {
    const seconds = (index + 1) * 30;
    return `<option value="${seconds}" ${config.breakDurationSeconds === seconds ? "selected" : ""}>${durationLabel(seconds)}</option>`;
  }).join("");
  const countOptions = Array.from({ length: 3 }, (_, index) => {
    const count = index + 1;
    return `<option value="${count}" ${config.measurementCount === count ? "selected" : ""}>${count}</option>`;
  }).join("");
  const readingOptions = Array.from({ length: config.measurementCount }, (_, index) => {
    const readingNumber = index + 1;
    const checked = config.resultReadingNumbers.includes(readingNumber) ? "checked" : "";
    return `<label class="checkbox-label"><input type="checkbox" name="result-readings" value="${readingNumber}" ${checked} /> Messung ${readingNumber}</label>`;
  }).join("");

  return `
    <section class="panel">
      <h2>Einstellungen</h2>
      <p>Die Einstellungen werden im Browser gespeichert und gelten für den nächsten Ablauf.</p>
      <form id="settings-form" novalidate>
        <div class="settings-grid">
          <label for="rest-duration">Erste Wartezeit
            <select id="rest-duration" name="rest-duration">${restOptions}</select>
          </label>
          <label for="break-duration">Wartezeit zwischen Messungen
            <select id="break-duration" name="break-duration">${breakOptions}</select>
          </label>
          <label for="measurement-count">Anzahl der Messungen
            <select id="measurement-count" name="measurement-count">${countOptions}</select>
          </label>
        </div>
        <fieldset>
          <legend>Messungen für das Ergebnis</legend>
          <p class="muted">Wähle mindestens eine der geplanten Messungen aus.</p>
          <div class="checkbox-list">${readingOptions}</div>
        </fieldset>
        ${settingsError ? `<p class="error" role="alert">${settingsError}</p>` : ""}
        <div class="button-row">
          <button class="button button-primary" type="submit">Einstellungen speichern</button>
          <button class="button button-quiet" data-action="restore-default-settings" type="button">Standardwerte</button>
          <button class="button button-quiet" data-action="cancel-settings" type="button">Abbrechen</button>
        </div>
      </form>
    </section>
  `;
}

function renderTimer(title: string, text: string): string {
  const seconds = remainingSeconds(flow.timerEndsAt, Date.now());
  return `
    <section class="panel timer-panel screen-panel">
      <p class="eyebrow">${flow.step === "rest" ? "Schritt 2 von 4" : "Zwischen den Messungen"}</p>
      <h2>${title}</h2>
      <p>${text}</p>
      <div class="timer" role="timer" aria-live="off" aria-label="Verbleibende Zeit ${formatTime(seconds)}">${formatTime(seconds)}</div>
      <p class="timer-hint">Die Zeit läuft auch weiter, wenn dieser Tab nicht geöffnet ist.</p>
      <div class="action-bar">
        <button class="button button-primary" data-action="skip-waiting" type="button">Wartephase überspringen</button>
      </div>
    </section>
  `;
}

function renderRest(): string {
  return renderTimer(
    "Ruhephase",
    "Setz dich ruhig hin, lehn dich an und stell beide Füße auf den Boden. Kreuze deine Beine nicht. Leg die Manschette am bloßen Oberarm an und stütz den Arm auf Herzhöhe ab."
  );
}

function renderBreak(): string {
  return renderTimer(
    "Kurze Pause",
    "Bleib ruhig sitzen und sprich nicht. Nach Ablauf der Pause kannst du die nächste Messung am Gerät starten."
  );
}

function renderMeasurement(): string {
  const previous = flow.readings[flow.readingNumber - 2];
  const voiceActive = voiceRecorder !== null || voiceBusy;
  const voiceButtonLabel = voiceRecorder
    ? "Aufnahme läuft – stoppen"
    : voiceBusy
      ? voiceProgressKind === "transcribing"
        ? "Berechnung läuft …"
        : voiceProgressKind === "recording"
          ? "Sprachaufnahme läuft …"
          : "Spracherkennung läuft …"
      : voiceError
        ? "Erneut versuchen"
        : "Werte sprechen";
  const voiceButtonClass = voiceRecorder
    ? "is-recording"
    : voiceBusy
      ? "is-processing"
      : "";
  const voiceIcon = voiceRecorder
    ? `<svg class="voice-stop-icon" aria-hidden="true" viewBox="0 0 24 24" focusable="false"><rect x="6" y="6" width="12" height="12" rx="1.5" /></svg>`
    : voiceBusy
      ? `<span class="voice-spinner" aria-hidden="true"></span>`
      : `<svg class="microphone-icon" aria-hidden="true" viewBox="0 0 24 24" focusable="false">
          <path d="M12 14a3 3 0 0 0 3-3V6a3 3 0 0 0-6 0v5a3 3 0 0 0 3 3Z" />
          <path d="M5 11a7 7 0 0 0 14 0M12 18v3M8 21h8" />
        </svg>`;
  return `
    <section class="panel screen-panel measurement-panel">
      <p class="eyebrow">Schritt 3 von 4</p>
      <h2>Messen ${flow.readingNumber} von ${flow.config.measurementCount}</h2>
      <p>Starte die Messung an deinem Gerät. Gib anschließend die angezeigten Werte ein. Während der Messung bitte nicht sprechen.</p>
      ${previous ? `<p class="muted">Die vorherige Messung wurde übernommen.</p>` : ""}
      <form id="measurement-form" novalidate>
        <div class="field-grid">
          <label for="systolic">Systolisch <span>(mmHg)</span>
            <input id="systolic" name="systolic" type="number" min="0" max="300" step="1" inputmode="numeric" placeholder="z. B. 120" value="${escapeHtml(measurementDraft.systolic)}" ${voiceActive ? "disabled" : ""} required />
          </label>
          <label for="diastolic">Diastolisch <span>(mmHg)</span>
            <input id="diastolic" name="diastolic" type="number" min="0" max="300" step="1" inputmode="numeric" placeholder="z. B. 80" value="${escapeHtml(measurementDraft.diastolic)}" ${voiceActive ? "disabled" : ""} required />
          </label>
        </div>
        <div class="measurement-actions action-bar">
          <button class="button voice-button ${voiceButtonClass}" data-action="voice-input" type="button" aria-label="${voiceButtonLabel}" title="${voiceButtonLabel}" ${voiceBusy && !voiceRecorder ? "disabled" : ""}>
            ${voiceIcon}
            <span class="sr-only">${voiceButtonLabel}</span>
          </button>
          <button class="button button-primary" type="submit" ${voiceActive ? "disabled" : ""}>Messung übernehmen</button>
        </div>
        ${voiceMessage ? `<p class="muted voice-status" aria-live="polite">${escapeHtml(voiceMessage)}</p>` : ""}
        ${voiceTranscript ? `<p class="voice-transcript voice-status">Erkannt: „${escapeHtml(voiceTranscript)}“</p>` : ""}
        ${voiceError ? `<p class="error voice-status" role="alert">${escapeHtml(voiceError)}</p>` : ""}
        ${errorMessage ? `<p class="error" role="alert">${errorMessage}</p>` : ""}
      </form>
    </section>
  `;
}

function renderResult(): string {
  const rows = flow.readings.map((reading, index) => `
    <tr><th scope="row">Messung ${index + 1}</th><td>${reading?.systolic} mmHg</td><td>${reading?.diastolic} mmHg</td></tr>
  `).join("");
  const selectedReadings = flow.config.resultReadingNumbers.join(" und ");
  return `
    <section class="panel screen-panel result-panel">
      <p class="eyebrow">Schritt 4 von 4</p>
      <h2>Ergebnis</h2>
      <p>Hier siehst du die eingegebenen Werte.</p>
      <div class="result-summary" aria-label="Durchschnittswerte">
        <div><span>Systolisch</span><strong>${average(flow, "systolic")}</strong><small>mmHg</small></div>
        <div><span>Diastolisch</span><strong>${average(flow, "diastolic")}</strong><small>mmHg</small></div>
      </div>
      <div class="table-wrap">
        <table>
          <caption class="sr-only">Blutdruckwerte und Mittelwert</caption>
          <thead><tr><th scope="col">Messung</th><th scope="col">Systolisch</th><th scope="col">Diastolisch</th></tr></thead>
          <tbody>${rows}</tbody>
          <tfoot><tr><th scope="row">Ergebnis<span class="result-method">Mittelwert aus ${selectedReadings}</span></th><td>${average(flow, "systolic")} mmHg</td><td>${average(flow, "diastolic")} mmHg</td></tr></tfoot>
        </table>
      </div>
      <p class="muted">Die Werte werden nicht medizinisch bewertet. Besprich Fragen oder Auffälligkeiten mit deiner Ärztin oder deinem Arzt.</p>
    </section>
  `;
}

function render(focusMain = false): void {
  const content = flow.step === "instructions" && showSettings ? renderSettings()
    : flow.step === "instructions" ? renderInstructions()
    : flow.step === "rest" ? renderRest()
      : flow.step === "break" ? renderBreak()
        : flow.step === "measurement" ? renderMeasurement()
          : renderResult();
  root.innerHTML = layout(content);
  bindEvents();
  if (focusMain && flow.step !== "measurement") {
    document.querySelector<HTMLElement>("#main-content")?.focus();
  }
}

function bindEvents(): void {
  document.querySelector<HTMLButtonElement>("[data-action='hide-install-hint']")?.addEventListener("click", hideInstallHint);
  document.querySelector<HTMLButtonElement>("[data-action='rest']")?.addEventListener("click", beginRest);
  document.querySelector<HTMLButtonElement>("[data-action='settings']")?.addEventListener("click", openSettings);
  document.querySelector<HTMLButtonElement>("[data-action='cancel-settings']")?.addEventListener("click", closeSettings);
  document.querySelector<HTMLButtonElement>("[data-action='restore-default-settings']")?.addEventListener("click", restoreDefaultSettings);
  document.querySelector<HTMLButtonElement>("[data-action='skip-waiting']")?.addEventListener("click", skipWaiting);
  document.querySelector<HTMLButtonElement>("[data-action='reset']")?.addEventListener("click", reset);
  document.querySelector<HTMLButtonElement>("[data-action='voice-input']")?.addEventListener("click", () => {
    void toggleVoiceInput();
  });
  document.querySelector<HTMLInputElement>("#systolic")?.addEventListener("input", (event) => {
    measurementDraft.systolic = (event.target as HTMLInputElement).value;
  });
  document.querySelector<HTMLInputElement>("#diastolic")?.addEventListener("input", (event) => {
    measurementDraft.diastolic = (event.target as HTMLInputElement).value;
  });
  document.querySelector<HTMLSelectElement>("#measurement-count")?.addEventListener("change", updateSettingsMeasurementCount);
  document.querySelector<HTMLFormElement>("#settings-form")?.addEventListener("submit", (event) => {
    event.preventDefault();
    submitSettings();
  });
  document.querySelector<HTMLFormElement>("#measurement-form")?.addEventListener("submit", (event) => {
    event.preventDefault();
    submitMeasurement();
  });
  if (flow.step === "measurement") document.querySelector<HTMLInputElement>("#systolic")?.focus();
}

document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible" && flow.timerEndsAt !== null && remainingSeconds(flow.timerEndsAt, Date.now()) <= 0) {
    if (flow.step === "rest") finishRest();
    else if (flow.step === "break") finishBreak();
  }
});

render();

void preloadVoiceModel().catch((error: unknown) => {
  console.error("Lokales Sprachmodell konnte im Hintergrund nicht vorgeladen werden.", error);
});

if (flow.step === "rest" || flow.step === "break") {
  if (remainingSeconds(flow.timerEndsAt, Date.now()) <= 0) {
    if (flow.step === "rest") finishRest();
    else finishBreak();
  } else {
    startTimer(() => {
      if (flow.step === "rest") finishRest();
      else if (flow.step === "break") finishBreak();
    });
  }
}

if ("serviceWorker" in navigator) {
  if (import.meta.env.PROD) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("./sw.js")
        .then((registration) => registration.update())
        .catch((error: unknown) => {
          console.error("Offline-Unterstützung konnte nicht aktiviert werden.", error);
        });
    });
  } else {
    window.addEventListener("load", () => {
      const appPath = new URL("./", window.location.href).pathname;
      navigator.serviceWorker.getRegistrations()
        .then((registrations) => Promise.all(
          registrations
            .filter((registration) => new URL(registration.scope).pathname.startsWith(appPath))
            .map((registration) => registration.unregister()),
        ))
        .then(() => caches.keys())
        .then((keys) => Promise.all(
          keys
            .filter((key) => key.startsWith("blutdruck-app-"))
            .map((key) => caches.delete(key)),
        ))
        .catch((error: unknown) => {
          console.error("Alte Entwicklungs-Service-Worker konnten nicht entfernt werden.", error);
        });
    });
  }
}
