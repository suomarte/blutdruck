import "./style.css";

const appUrl = "/blutdruck/app/";
const appIconUrl = "./app-icon.png?v=2";

document.querySelector<HTMLDivElement>("#app")!.innerHTML = `
  <header class="site-header">
    <a class="brand" href="./" aria-label="Blutdruck Startseite">
      <img class="brand-logo" src="${appIconUrl}" alt="" aria-hidden="true" />
      <span>Blutdruck</span>
    </a>
    <nav aria-label="Hauptnavigation">
      <a href="#ablauf">So funktioniert es</a>
      <a href="#installieren">Als App installieren</a>
      <a href="#datenschutz">Datenschutz</a>
      <a class="button button-small button-outline" href="${appUrl}">App öffnen</a>
    </nav>
  </header>

  <main>
    <section class="hero section-shell">
      <div class="hero-copy">
        <p class="eyebrow"><span class="status-dot" aria-hidden="true"></span> Kostenlos im Browser</p>
        <h1>Blutdruck messen. <em>Ruhig und geführt.</em></h1>
        <p class="hero-lead">Die App begleitet dich durch drei Blutdruckmessungen – mit Ruhephase, Pausen und übersichtlichem Ergebnis.</p>
        <div class="hero-actions">
          <a class="button button-primary" href="${appUrl}">Messung beginnen <span aria-hidden="true">→</span></a>
          <a class="text-link" href="#ablauf">Ablauf ansehen <span aria-hidden="true">↓</span></a>
        </div>
        <p class="reassurance">Ohne Konto · Keine Übertragung · Keine Diagnose</p>
      </div>
      <div class="hero-card" aria-label="Vorschau des Messablaufs">
        <div class="card-topline"><span>Dein Messablauf</span><span class="step-badge">1 von 3</span></div>
        <div class="pulse-icon" aria-hidden="true"><span></span><span></span><span></span><span></span><span></span></div>
        <p class="card-kicker">Erst einmal ankommen</p>
        <h2>Fünf Minuten Ruhephase</h2>
        <p>Setz dich bequem hin. Wir sagen dir, wann der nächste Schritt beginnt.</p>
        <div class="progress-track"><span></span></div>
        <div class="card-footer"><span>Ruhephase</span><strong>05:00</strong></div>
      </div>
    </section>

    <section class="trust-strip" aria-label="Wichtige Eigenschaften">
      <div class="section-shell trust-grid">
        <div><strong>Einfach</strong><span>Schritt für Schritt</span></div>
        <div><strong>Lokal</strong><span>Werte bleiben im Browser</span></div>
        <div><strong>Verständlich</strong><span>Ohne Fachsprache</span></div>
      </div>
    </section>

    <section class="install-section section-shell" id="installieren">
      <div class="install-visual" aria-hidden="true">
        <div class="phone">
          <div class="phone-speaker"></div>
          <div class="phone-screen">
            <div class="phone-status"><span>9:41</span><span>● ▰</span></div>
            <div class="phone-wallpaper">
              <div class="phone-app-icon"><img src="${appIconUrl}" alt="" /></div>
              <span>Blutdruck</span>
            </div>
            <div class="phone-dock"><span></span><span></span><span></span><span></span></div>
          </div>
          <div class="phone-home-indicator"></div>
        </div>
        <div class="install-arrow">↓</div>
      </div>
      <div class="install-copy">
        <p class="eyebrow">Immer griffbereit</p>
        <h2>Als App auf den <em>Home-Bildschirm.</em></h2>
        <p>Du kannst Blutdruck direkt auf dem Smartphone ablegen und wie eine App öffnen – ohne App-Store, Konto oder zusätzliche Installation.</p>
        <div class="install-steps">
          <div><span>1</span><p><strong>iPhone</strong><br />Im Safari-Menü auf „Zum Home-Bildschirm“ tippen.</p></div>
          <div><span>2</span><p><strong>Android</strong><br />Im Browsermenü „Installieren“ oder „Zum Startbildschirm“ wählen.</p></div>
        </div>
        <p class="install-note">Danach startet die Anwendung direkt mit ihrem eigenen Blutdruck-Icon.</p>
      </div>
    </section>

    <section class="content-section section-shell" id="ablauf">
      <div class="section-heading">
        <p class="eyebrow">So funktioniert es</p>
        <h2>Alles, was du brauchst.<br /><em>In drei klaren Schritten.</em></h2>
      </div>
      <div class="steps-grid">
        <article class="step-card">
          <span class="step-number">01</span>
          <div class="step-icon" aria-hidden="true">◷</div>
          <h3>Vorbereiten</h3>
          <p>Du liest die kurzen Hinweise und nimmst dir Zeit für die Ruhephase.</p>
        </article>
        <article class="step-card">
          <span class="step-number">02</span>
          <div class="step-icon" aria-hidden="true">⌁</div>
          <h3>Dreimal messen</h3>
          <p>Die App führt dich durch die Messungen und die Pausen dazwischen.</p>
        </article>
        <article class="step-card">
          <span class="step-number">03</span>
          <div class="step-icon" aria-hidden="true">✓</div>
          <h3>Ergebnis ansehen</h3>
          <p>Alle Werte und der Durchschnitt der ausgewählten Messungen auf einen Blick.</p>
        </article>
      </div>
    </section>

    <section class="privacy-section" id="datenschutz">
      <div class="section-shell privacy-layout">
        <div>
          <p class="eyebrow">Deine Werte gehören dir</p>
          <h2>Privat by design.</h2>
          <p class="privacy-lead">Blutdruckwerte sind sensible Gesundheitsdaten. Deshalb ist die App bewusst schlank und lokal gebaut.</p>
        </div>
        <div class="privacy-list">
          <div><span class="check" aria-hidden="true">✓</span><span><strong>Kein Konto nötig</strong><br />Du startest direkt im Browser.</span></div>
          <div><span class="check" aria-hidden="true">✓</span><span><strong>Keine Übertragung</strong><br />Deine Werte werden nicht an einen Server gesendet.</span></div>
          <div><span class="check" aria-hidden="true">✓</span><span><strong>Keine Diagnose</strong><br />Die App begleitet die Messung und bewertet sie nicht medizinisch.</span></div>
        </div>
      </div>
    </section>

    <section class="cta-section section-shell">
      <div class="cta-panel">
        <p class="eyebrow">Bereit?</p>
        <h2>Nimm dir einen ruhigen Moment.</h2>
        <p>Starte die geführte Messung direkt im Browser – ohne Anmeldung.</p>
        <a class="button button-primary" href="${appUrl}">App jetzt öffnen <span aria-hidden="true">→</span></a>
      </div>
    </section>
  </main>

  <footer class="site-footer section-shell">
    <div class="brand"><img class="brand-logo" src="${appIconUrl}" alt="" aria-hidden="true" /><span>Blutdruck</span></div>
    <p>Keine medizinische Beratung. Beachte die Anleitung deines Messgeräts und individuelle ärztliche Anweisungen.</p>
    <a href="${appUrl}">Zur App</a>
  </footer>
`;
