/* =========================================================
   Dźwięk eseju: tła rozdziałów i whoosh slajdów wstępu (etap 2, 2026-11-16)
   Wczytuje go script.js dopiero, gdy czytelnik włączy dźwięk (albo przy ?mikser=1).
   Do tej chwili strona nie pobiera ani bajta audio.

   Tła: bezszwowe pętle z assets/audio/tlo/ (wycięte z nagrań autora). Każda gra
   z AudioBuffer, więc pętla zamyka się co do próbki; dekodujemy w 22 050 Hz — szum
   wiatru tego nie słyszy, a pamięć spada o połowę. W pamięci są najwyżej dwie pętle:
   bieżąca i następna (dociągana zawczasu). Zmiana rozdziału: 4 s przenikania.
   Rozdziały bez własnego nagrania na razie milczą (tło gaśnie).

   Mikser: ?mikser=1 w adresie pokazuje prowizoryczny panel głośności każdego dźwięku.
   Ustawienia leżą w localStorage („alpinista:mikser”) jako mnożniki na wierzch POZIOMÓW;
   „kopiuj ustawienia” daje JSON, który wpisujemy na stałe do POZIOMÓW niżej.
   ========================================================= */
(() => {
  const BAZA = document.currentScript && document.currentScript.src ? new URL('.', document.currentScript.src).href : '';

  // rozdział → plik tła (Dolina Pięciu Stawów, Kozi Wierch i Mnich mają jedno wspólne — autor)
  const TLA = {
    wstep: 'wstep', pilsko: 'pilsko',
    'dolina-pieciu-stawow': 'tatry-zamiec', 'kozi-wierch': 'tatry-zamiec', mnich: 'tatry-zamiec',   // 2026-12-08: nowy wiatr (autor; stary „tatry” za mocny)
    marmolada: 'marmolada', everest: 'everest', 'babia-gora': 'babia-gora', rysy: 'rysy', 'gran-paradiso': 'gran-paradiso', grossglockner: 'everest',   // ten sam wiatr co Everest (autor)
    skalka: 'skalka', 'mont-blanc': 'mont-blanc',
  };
  const NAZWY = {
    wstep: 'Strona główna i wstęp — wiatr', pilsko: 'Pilsko — las, ptaki', tatry: 'Tatry — dawny wiatr (nieużywany)', 'tatry-zamiec': 'Dolina, Kozi Wierch, Mnich — wiatr w zamieci',
    marmolada: 'Marmolada — łagodny wiatr', everest: 'Everest i Grossglockner — wiatr', 'babia-gora': 'Babia Góra — wichura', rysy: 'Rysy — łagodny deszcz', 'gran-paradiso': 'Gran Paradiso — śnieżyca', skalka: 'Skalka — las, wiatr, ptaki', 'mont-blanc': 'Mont Blanc — wiatr',
  };
  // Poziomy domyślne (mnożniki). Tu wpisujemy wynik z miksera autora.
  // 2026-12-07: wpisane pierwsze ustawienia autora z miksera (wstęp–Mnich): tła ×1,3, whoosh ×1,1, muzyka ×0,5,
  // kroki-snieg ×1,05 (z .8), serce ×1,2, karabinek ×1,1, sprzęt ×1,15, Sommerso ×0,9. Efekty: dzwieki-efektow.js.
  const POZIOMY = { grupy: { tla: 1.3, wstep: 1.1, muzyka: .5 },
    tla: { pilsko: .81, 'tatry-zamiec': .9, marmolada: .9, rysy: .85, 'gran-paradiso': 1.1, 'kroki-snieg': .84, 'epizody/serce': 1.4, 'epizody/karabinek': 1.1, 'epizody/sprzet': 1.15, 'epizody/maska': 1.2, 'epizody/oddech-wstep': .3 },
    wstep: { whoosh: 1 }, muzyka: { wybor: .9,   // utwory rozdziałów po ×0,75 (autor, 2026-12-08; Pilsko było .95)
      pilsko: .75, dolina: .75, kozi: .75, mnich: .75, marmolada: .75, everest: .75, 'babia-gora': .85, rysy: .75,
      'gran-paradiso': .75, grossglockner: .75, skalka: .75, 'mont-blanc': .75 } };
  const GLOS_TLA = .8, GLOS_WHOOSH = .45, GLOS_MUZYKI = .3;    // muzyka to delikatne tło pod resztą dźwięków (autor, 2026-11-16)
  // Muzyka rozdziału (autor, 2026-11-16): cały utwór w pętli, dopóki czytelnik jest w swoim
  // rozdziale; po wyjściu gaśnie, po powrocie gra dalej od miejsca, w którym skończył. Utwory
  // z Pixabay. Wstęp ma muzykę dopiero od decyzji „Idę dalej” / „Zawracam”.
  const MUZYKA = { wybor: 'Wstęp po wyborze — Sommerso', pilsko: 'Pilsko — fortepian', dolina: 'Dolina Pięciu Stawów — From the Mountain',
    kozi: 'Kozi Wierch — Mountain', mnich: 'Mnich — Mountain Silence', marmolada: 'Marmolada — Cinematic Documentary', everest: 'Everest — Dark Documentary',
    'babia-gora': 'Babia Góra — Stillness', rysy: 'Rysy — History Documentary',
    'gran-paradiso': 'Gran Paradiso — Dark Academia', grossglockner: 'Grossglockner — Investigation (fortepian)',
    skalka: 'Skalka — Narrative Piano', 'mont-blanc': 'Mont Blanc — Times' };
  // Epizody: krótkie fragmenty nagrania w losowych odstępach, pod tłem rozdziału (autor, 2026-11-16 —
  // kroki na śniegu w Gran Paradiso „budują obraz”). Każdy z innego miejsca nagrania, z innej strony
  // i z innej odległości, więc się nie powtarzają. dl i przerwa w sekundach: [od, do].
  //
  // 2026-12-06: autor dorzucił nagrania do każdego rozdziału (assets/audio/epizody/, przycięte
  // i wyrównane przez tools/epizody.py). Rozdział może mieć ich kilka, każde ma własny rytm:
  //   dl       — fragment o losowej długości z losowego miejsca nagrania; bez dl gra całe (caly)
  //   przerwa  — odstęp między kolejnymi zagraniami; pierwszy — opóźnienie pierwszego po wejściu
  //   max      — najwyżej tyle razy na jedną wizytę w rozdziale (śmiech dzieci nie może męczyć)
  //   glos     — mnożnik głośności; dal — [min, max] odległości (0 = tuż obok, 1 = daleko, głucho)
  //   przy     — gra raz, gdy akapit z tym wzorcem dojdzie do środka ekranu (zamiast w losowych odstępach)
  //   tlumi    — na czas zagrania tło rozdziału schodzi do tej części głośności (winda: wiatr cichnie)
  // Dwa epizody naraz nie grają (poza tymi z „obok: true”) — następny czeka, aż poprzedni skończy.
  const E = n => `epizody/${n}`;
  const EPIZODY = {
    pilsko: [
      { n: E('smiech-dzieci'), pierwszy: [25, 45], przerwa: [80, 150], max: 3, glos: .55, dal: [.55, 1] } ],
    'dolina-pieciu-stawow': [
      { n: E('kroki-skaly'), pierwszy: [6, 12], przerwa: [22, 45], glos: .8, dal: [.2, .7] },
      // 2026-12-08: przeniesione na „W okolicy Granatów” (noga szuka oparcia) — autor.
      // serce przy WTF na Orlej Perci (autor, 2026-12-07): rusza, gdy czytelnik dojdzie do „przede mną stanęła
      // pionowa ściana”, i bije dalej przez „Ściana. Koniec ścieżki. WTF…”. Raz, nie losowo.
      { n: E('serce'), przy: /W\sokolicy Granatów/, dl: [8, 10], glos: 1, dal: [.2, .4] } ],   // bliżej i głośniej — z .6 / [.6, .8] ginęło (autor, 2026-12-08)
    'kozi-wierch': [
      { n: E('kroki-szlak'), dl: [10, 18], pierwszy: [5, 10], przerwa: [20, 40], glos: 1.4, dal: [.1, .6] } ],
    mnich: [
      { n: E('wspinaczka'), dl: [6, 12], pierwszy: [5, 9], przerwa: [18, 32], glos: 1.2, dal: [0, .4] },
      // karabinek i sprzęt są ciche i subtelne — mogą grać razem ze wspinaczką albo oddechem (autor, 2026-12-07)
      { n: E('karabinek'), pierwszy: [20, 35], przerwa: [45, 80], glos: .7, dal: [0, .3], obok: true },
      { n: E('sprzet'), dl: [3, 6], pierwszy: [35, 55], przerwa: [40, 70], glos: .7, dal: [0, .4], obok: true },
      { n: E('oddech-ciezki'), dl: [5, 8], pierwszy: [60, 90], przerwa: [60, 100], glos: .6, dal: [0, .2] } ],
    marmolada: [
      { n: E('winda'), przy: /Winda działa/, tlumi: .35, glos: .7, dal: [0, 0] },
      // i drugi raz pod koniec (autor, 2026-12-07): ostatni wagonik w dół odjeżdża, potem „Wszystko staje”
      { n: E('winda'), przy: /ostatni wagonik/, dl: [9, 12], tlumi: .35, glos: .6, dal: [0, 0] },
      { n: E('kroki-lekkie'), dl: [6, 11], pierwszy: [40, 60], przerwa: [25, 45], glos: .8, dal: [.2, .7] } ],
    everest: [
      // maska tlenowa to motyw rozdziału (autor, 2026-12-06): Twój własny oddech — przy uchu, ze środka,
      // często i wyraźnie; gra razem z krokami (obok), a wiatr na ten czas lekko ustępuje
      { n: E('maska'), dl: [10, 16], pierwszy: [3, 6], przerwa: [18, 32], glos: 1.25, dal: [0, 0], obok: true, tlumi: .75 },
      { n: E('kroki-snieg-2'), dl: [6, 12], pierwszy: [10, 16], przerwa: [30, 50], glos: .8, dal: [.2, .7] },
      { n: E('snieg-gleboki'), dl: [6, 10], pierwszy: [35, 50], przerwa: [45, 70], glos: .8, dal: [.3, .8] } ],
    'babia-gora': [
      { n: E('podmuch'), dl: [8, 14], pierwszy: [12, 20], przerwa: [30, 55], glos: .6, dal: [0, .5], obok: true },
      { n: E('piarg'), dl: [6, 11], pierwszy: [5, 9], przerwa: [22, 40], glos: .8, dal: [.2, .7] } ],
    rysy: [
      { n: E('piarg'), dl: [6, 11], pierwszy: [5, 9], przerwa: [22, 40], glos: .8, dal: [.2, .7] } ],
    'gran-paradiso': [
      { n: 'kroki-snieg', dl: [5, 9], pierwszy: [3, 7], przerwa: [10, 26] } ],
    grossglockner: [
      { n: E('potok-kamienie'), pierwszy: [6, 12], przerwa: [35, 60], glos: .8, dal: [.2, .7] },
      { n: E('wichura'), dl: [8, 15], pierwszy: [20, 30], przerwa: [35, 60], glos: .55, dal: [0, .4], obok: true } ],
    skalka: [
      { n: E('kroki-lod'), dl: [5, 9], pierwszy: [5, 9], przerwa: [20, 40], glos: .8, dal: [.1, .6] } ],
    'mont-blanc': [
      { n: E('kroki-buty'), dl: [5, 9], pierwszy: [5, 9], przerwa: [20, 38], glos: .9, dal: [.1, .6] } ],
  };
  // Wstęp: zmęczony oddech, kiedy czytelnik dojdzie do tekstu zaraz po slajdach („Idziesz od ośmiu
  // godzin.”). Przy „Zegarek pokazuje tętno 174.” już go słychać (autor, 2026-12-07; wcześniej grał
  // przy przyciskach wyboru). Raz na wczytanie strony.
  const ODDECH_WSTEPU = { n: E('oddech-wstep'), glos: .55, dal: [0, 0], tlumi: .6 };   // .9 było za głośno (autor, 2026-12-07); ok. −4 dB
  // Partytura (2026-12-07): zamiast losowych reguł rozdział może mieć zapisany układ — każde
  // zagranie z momentem od wejścia w rozdział (t), długością (d), odległością (dal) i głośnością.
  // Układa ją autor w mikserze („scena”: losowanie, przeciąganie kafelków, przenoszenie dźwięków
  // między rozdziałami). Robocze ustawienia leżą w localStorage i działają tylko lokalnie;
  // zaakceptowane przepisujemy tu na stałe. Układ powtarza się co „okres” sekund.
  //   PARTYTURY[id] = { okres: 360, lista: [...reguły jak w EPIZODY], partytura: [{n, t, d, dal, glos}] }
  const PARTYTURY = {};
  const KLUCZ_SCENY = 'alpinista:scena';
  let SCENA = {};
  try { if (/^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname)) SCENA = JSON.parse(localStorage.getItem(KLUCZ_SCENY) || '{}'); } catch {}
  const ustawienia = id => SCENA[id] || PARTYTURY[id] || null;
  const epLista = id => ustawienia(id)?.lista || EPIZODY[id] || [];
  const partytura = id => ustawienia(id)?.partytura || null;
  const MUZYKA_ROZDZIALU = { pilsko: 'pilsko', 'dolina-pieciu-stawow': 'dolina', 'kozi-wierch': 'kozi', mnich: 'mnich', marmolada: 'marmolada', everest: 'everest', 'babia-gora': 'babia-gora', rysy: 'rysy', 'gran-paradiso': 'gran-paradiso', grossglockner: 'grossglockner', skalka: 'skalka', 'mont-blanc': 'mont-blanc' };     // rozdział → utwór; wstęp dochodzi po wyborze
  const PRZENIK = 4, WEJSCIE = 2, WYJSCIE = 1.2;

  // ---------- korekta miksu (2026-11-17) ----------
  // Hierarchia, o którą prosił autor: efekty na pierwszym planie, tło w środku, muzyka najdalej.
  // Głośność plików zmierzona tak, jak słyszy ucho (LUFS, ITU-R BS.1770; pomiar w przeglądarce,
  // robocze/petle.html) — w obrębie grupy wszystko stoi na jednym poziomie, a korekty autora
  // (POZIOMY) i suwaki miksera działają dalej na wierzch. Wyrównanie najwyżej ±6 dB: śnieżyca
  // Gran Paradiso jest o 11 dB cichsza od reszty (prawie sam niski szum), pełne podbicie dudniłoby.
  // Przełącznik „korekta” w mikserze wyłącza całość — do porównania ze słuchu.
  const LUFS = {
    tlo: { wstep: -21.6, pilsko: -26.4, tatry: -24.8, 'tatry-zamiec': -35.8, marmolada: -27.7, everest: -24.8, 'babia-gora': -24.6, rysy: -27.9,
      'gran-paradiso': -37.5, skalka: -28.7, 'mont-blanc': -25.9, 'kroki-snieg': -30.9 },
    muzyka: { wybor: -13.6, pilsko: -14.2, dolina: -14.9, kozi: -14.8, mnich: -14.4, marmolada: -14.9, everest: -15.1,
      'babia-gora': -14.3, rysy: -15.3, 'gran-paradiso': -15.2, grossglockner: -15.4, skalka: -15.2, 'mont-blanc': -14.6 },
  };
  const CEL = { tlo: -26, muzyka: -14.8, 'kroki-snieg': -29 };
  const KLUCZ_KOREKTY = 'alpinista:korekta';
  let KOREKTA = true;
  try { KOREKTA = localStorage.getItem(KLUCZ_KOREKTY) !== '0'; } catch {}
  const kal = (grupa, n) => { if (!KOREKTA || LUFS[grupa]?.[n] == null) return 1;
    const db = Math.max(-6, Math.min(6, (CEL[n] ?? CEL[grupa]) - LUFS[grupa][n])); return Math.pow(10, db/20); };

  // -2 (2026-12-07): ustawienia autora są już w POZIOMY i w dzwieki-efektow.js, więc mikser zaczyna od 1,00
  // na nowym kluczu — stary zapis zostałby przemnożony drugi raz
  // Suwaki miksera trzymają WARTOŚCI (nie mnożniki na wierzchu kodu): suwak pokazuje to, co gra,
  // a po wpisaniu wartości do kodu nic się nie liczy podwójnie — klucza nie trzeba już podbijać
  // (autor, 2026-12-07: reset do 1,00 był mylący). Brak wpisu = wartość domyślna z kodu.
  // Domyślne efektów też tutaj (jedno źródło); dzwieki-efektow.js czyta je z window.Dzwiek.
  const DOMYSLNE_EFEKTOW = { grupa: .4, efekty: { drzenie: 1.5, odpadasz: 1.55, ruch: 1.2, tlen: 1.2, test: 2.5 } };
  const domyslna = (grupa, k) => grupa === 'efekty' ? DOMYSLNE_EFEKTOW.efekty[k] ?? 1
    : grupa === 'grupy' && k === 'efekty' ? DOMYSLNE_EFEKTOW.grupa : POZIOMY[grupa]?.[k] ?? 1;
  const KLUCZ = 'alpinista:mikser-4';
  let MIX = {};
  // Jednorazowo: stare zapisy były mnożnikami. mikser-2 liczył się od kodu sprzed wpisania maski
  // i tlenu (wtedy obie miały 1), mikser-3 — od obecnego. Zamiana na wartości, mikser-3 wygrywa.
  function przeniesStare() {
    const czytaj = k => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch { return null; } };
    const m2 = czytaj('alpinista:mikser-2'), m3 = czytaj('alpinista:mikser-3'); if (!m2 && !m3) return null;
    const wynik = {}, przed = { tla: { 'epizody/maska': 1 }, efekty: { tlen: 1 } };
    const dodaj = (m, stare) => { for (const [g, w] of Object.entries(m || {})) for (const [k, v] of Object.entries(w || {})) {
      if (typeof v !== 'number') continue;
      const d = stare && przed[g]?.[k] !== undefined ? przed[g][k] : domyslna(g, k);
      (wynik[g] = wynik[g] || {})[k] = +(d*v).toFixed(3); } };
    dodaj(m2, true); dodaj(m3, false);
    for (const [g, w] of Object.entries(wynik)) for (const k of Object.keys(w)) if (Math.abs(w[k] - domyslna(g, k)) < 1e-6) delete w[k];
    try { localStorage.setItem(KLUCZ, JSON.stringify(wynik)); } catch {}
    return wynik;
  }
  const wczytajMix = () => { try { const z = localStorage.getItem(KLUCZ); MIX = z ? JSON.parse(z) : przeniesStare() || {}; } catch { MIX = {}; }
    for (const k of ['grupy', 'tla', 'wstep', 'efekty', 'muzyka']) MIX[k] = MIX[k] || {}; };
  wczytajMix();
  const mn = (grupa, k) => MIX[grupa]?.[k] ?? POZIOMY[grupa]?.[k] ?? 1;
  const poziomTla = n => GLOS_TLA*mn('tla', n)*mn('grupy', 'tla')*kal('tlo', n);
  const poziomWhoosh = () => GLOS_WHOOSH*mn('wstep', 'whoosh')*mn('grupy', 'wstep');

  // ---------- kontekst: tworzy go script.js w kliknięciu (iOS wymaga gestu) ----------
  const CALOSC = .9;   // głośność całego dźwięku (tła, epizody, muzyka); efekty: dzwieki-efektow.js
  let A = null, wyjscie = null, grupaTla = null, grupaMuzyki = null, tor = null;
  // Tor (stały; korekta tylko przestawia parametry, więc przełączanie nie przerywa dźwięku):
  //   tło:    grupaTla → górnoprzepustowy 80 Hz → półka −2 dB poniżej 200 Hz → wyjście
  //   muzyka: grupaMuzyki → górnoprzepustowy 120 Hz → −3 dB przy 2,5 kHz → półka −4 dB od 7 kHz
  //           → łagodny kompresor (crescenda nie wyskakują) → wyjście, + pogłos (odległość)
  //   tło i muzyka → „uszy” (dolnoprzepustowy, zwykle otwarty; zamyka się, gdy świat ma przygasnąć,
  //   np. przy tlenie) → wyjście → cisza (miejsca bez dźwięku) → ogranicznik → głośniki
  function kontekst() {
    if (A) return A;
    A = window.alpinistaCtx || new (window.AudioContext || window.webkitAudioContext)(matchMedia('(pointer: coarse)').matches ? {latencyHint: 'playback'} : undefined);
    window.alpinistaCtx = A;
    const f = (typ, hz, q = .7, g = 0) => { const n = A.createBiquadFilter(); n.type = typ; n.frequency.value = hz; n.Q.value = q; n.gain.value = g; return n; };
    tor = {
      tloHp: f('highpass', 80), tloDol: f('lowshelf', 200),
      muzHp: f('highpass', 120), muzSrodek: f('peaking', 2500, 1), muzGora: f('highshelf', 7000),
      komp: A.createDynamicsCompressor(), pogSend: A.createGain(), pog: A.createConvolver(),
      cisza: A.createGain(), limit: A.createDynamicsCompressor(), uszy: f('lowpass', 20000, .5),
    };
    tor.pog.buffer = impuls(2.6);
    wyjscie = A.createGain();
    // Całość ciszej o 0,1 (autor, 2026-12-08): stały mnożnik przed limiterem, ten sam co w dzwieki-efektow.js.
    tor.calosc = A.createGain(); tor.calosc.gain.value = CALOSC;
    wyjscie.connect(tor.cisza).connect(tor.calosc).connect(tor.limit).connect(A.destination);
    tor.uszy.connect(wyjscie);
    grupaTla = A.createGain(); grupaTla.connect(tor.tloHp).connect(tor.tloDol).connect(tor.uszy);
    // tło i epizody wchodzą do grupy osobnymi szynami — wskaźniki miksera mierzą je oddzielnie
    tor.busTlo = A.createGain(); tor.busEp = A.createGain(); tor.busTlo.connect(grupaTla); tor.busEp.connect(grupaTla);
    grupaMuzyki = A.createGain();
    grupaMuzyki.connect(tor.muzHp).connect(tor.muzSrodek).connect(tor.muzGora).connect(tor.komp).connect(tor.uszy);
    tor.komp.connect(tor.pogSend).connect(tor.pog).connect(tor.uszy);
    ustawKorekte();
    return A;
  }
  function impuls(sek) {
    const len = Math.floor(A.sampleRate*sek), b = A.createBuffer(2, len, A.sampleRate);
    for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); let lp = 0;
      for (let i = 0; i < len; i++) { const u = i/len; lp += ((Math.random()*2 - 1) - lp)*(.45 - .38*u); d[i] = lp*Math.pow(1 - u, 2.6); } }
    return b;
  }
  function ustawKorekte() {
    if (!tor) return;
    const k = KOREKTA, t = A.currentTime, set = (par, v) => par.setTargetAtTime(v, t, .05);
    set(tor.tloHp.frequency, k ? 80 : 10); set(tor.tloDol.gain, k ? -2 : 0);
    set(tor.muzHp.frequency, k ? 120 : 10); set(tor.muzSrodek.gain, k ? -3 : 0); set(tor.muzGora.gain, k ? -4 : 0);
    const c = tor.komp; set(c.threshold, k ? -26 : 0); set(c.ratio, k ? 2.5 : 1); c.knee.value = 10; c.attack.value = .05; c.release.value = .4;
    set(tor.pogSend.gain, k ? .16 : 0);
    const l = tor.limit; set(l.threshold, k ? -3 : 0); set(l.ratio, k ? 20 : 1); l.knee.value = 0; l.attack.value = .003; l.release.value = .25;
    odswiezPoziomy();
  }

  // ---------- pętle ----------
  // Szew po zdekodowaniu: MP3 ma na początku kilkaset próbek rozbiegu, a dekoder ucina koniec
  // o kilka. Ostatnie 80 ms przechodzi więc płynnie we fragment tuż za rozbiegiem, a pętla
  // skacze dokładnie tam — bez stuknięcia.
  function zszyj(b) {
    const sr = b.sampleRate, N = Math.round(sr*.08), d0 = b.getChannelData(0);
    let s = 0; while (s < 6000 && Math.abs(d0[s]) < 1e-4) s++;
    let e = d0.length; while (e > d0.length - 6000 && Math.abs(d0[e - 1]) < 1e-4) e--;
    for (let c = 0; c < b.numberOfChannels; c++) { const d = b.getChannelData(c);
      for (let k = 0; k < N; k++) { const w = k/N*Math.PI/2; d[e - N + k] = d[e - N + k]*Math.cos(w) + d[s + k]*Math.sin(w); } }
    return [(s + N)/sr, e/sr];
  }
  const bufory = new Map();                    // nazwa → Promise<AudioBuffer>
  function bufor(n) {
    if (!bufory.has(n)) bufory.set(n, fetch(`${BAZA}assets/audio/${n.includes('/') ? n : 'tlo/' + n}.mp3`)
      .then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
      .then(dane => new Promise((ok, blad) => {
        // 22 050 Hz: połowa pamięci; starsze Safari znają tylko wersję z callbackiem
        const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
        let dek; try { dek = new OAC(2, 1, 22050); } catch { dek = kontekst(); }
        const p = dek.decodeAudioData(dane, ok, blad); if (p && p.then) p.then(ok, blad);
      }))
      // epizody grają raz od początku do końca — szew pętli zjadłby im ostatnie 80 ms
      .then(b => { if (n.includes('/')) { b.od = 0; b.do = b.duration; } else [b.od, b.do] = zszyj(b); return b; })
      .catch(e => { bufory.delete(n); throw e; }));
    return bufory.get(n);
  }
  // w pamięci zostaje tylko to, co gra albo zaraz zagra
  function sprzataj(zostaw) { for (const n of [...bufory.keys()]) if (!zostaw.includes(n) && !sciezki[n]?.zrodlo) bufory.delete(n); }

  const sciezki = {};                          // nazwa → {g, zrodlo, poz, start}
  function sciezka(n) {
    if (sciezki[n]) return sciezki[n];
    const g = A.createGain(); g.gain.value = 0; g.connect(tor.busTlo);
    return sciezki[n] = {n, g, zrodlo: null, poz: 0, start: 0, gra: false};
  }
  async function graj(n, czas) {
    const t = sciezka(n); t.gra = true;
    let b; try { b = await bufor(n); } catch { return; }      // brak pliku albo sieci: cisza, nie błąd
    if (!t.gra || t.zrodlo) { if (t.gra) glos(t, poziomTla(n), czas); return; }
    const s = A.createBufferSource(); s.buffer = b; s.loop = true; s.loopStart = b.od; s.loopEnd = b.do;
    s.connect(t.g);
    const dl = b.do - b.od, od = b.od + ((t.poz % dl) + dl) % dl;   // wraca tam, gdzie skończyła
    s.start(0, od); t.zrodlo = s; t.start = A.currentTime - (od - b.od);
    glos(t, poziomTla(n), czas);
  }
  function cisza(n, czas) {
    const t = sciezki[n]; if (!t) return;
    t.gra = false; glos(t, 0, czas);
    const s = t.zrodlo; if (!s) return;
    setTimeout(() => { if (t.gra || t.zrodlo !== s) return;
      t.poz = A.currentTime - t.start; try { s.stop(); } catch {} s.disconnect(); t.zrodlo = null; }, czas*1000 + 100);
  }
  function glos(t, v, czas) { const g = t.g.gain, now = A.currentTime;
    g.cancelScheduledValues(now); g.setValueAtTime(g.value, now); g.linearRampToValueAtTime(v, now + Math.max(.02, czas)); }

  // ---------- który rozdział jest na ekranie ----------
  const sekcje = [document.getElementById('wstep'), ...document.querySelectorAll('.chapter')].filter(Boolean);
  function rozdzial() { let id = 'wstep'; for (const s of sekcje) if (s.getBoundingClientRect().top < innerHeight*.5) id = s.id; return id; }
  const nastepny = id => { const i = sekcje.findIndex(s => s.id === id); for (let j = i + 1; j < sekcje.length; j++) if (TLA[sekcje[j].id] && TLA[sekcje[j].id] !== TLA[id]) return TLA[sekcje[j].id]; return null; };

  let stan = {muzyka: false, dzwieki: false}, teraz = null, solo = null, dociag = 0;
  const wlaczone = () => stan.dzwieki && !document.hidden;
  const muzykaWlaczona = () => stan.muzyka && !document.hidden;
  let szybkoMuzyka = false;

  function wybierz(czas = PRZENIK) {
    const id = rozdzial(), n = solo || (wlaczone() ? TLA[id] || null : null);
    const m = solo ? null : (muzykaWlaczona() ? MUZYKA_ROZDZIALU[id] || null : null);
    if (!muzSolo && m !== muzTeraz) { if (muzTeraz) muzCisza(muzTeraz, 3); muzTeraz = m; if (m) muzGraj(m, szybkoMuzyka ? .8 : 2.5); }
    epizodyDla(wlaczone() && !solo ? id : null);
    sprawdzAkapity();
    sprawdzCisze();
    if (n === teraz) return;
    if (teraz) cisza(teraz, czas);
    teraz = n;
    if (n) graj(n, czas);
    // następne tło dociąga się po chwili w tym samym rozdziale — przejście nie czeka na sieć
    clearTimeout(dociag);
    const dalej = nastepny(id);
    sprzataj([n, dalej, ...epLista(id).map(e => e.n), ...(partytura(id) || []).map(z => z.n), ...(oddechGra ? [ODDECH_WSTEPU.n] : [])].filter(Boolean));
    // muzyka następnego rozdziału też dociąga się zawczasu (sam plik, bez dekodowania)
    const i = sekcje.findIndex(x => x.id === id), mDalej = muzykaWlaczona() ? MUZYKA_ROZDZIALU[sekcje[i + 1]?.id] : null;
    if ((dalej || mDalej) && !solo) dociag = setTimeout(() => { if (dalej) bufor(dalej).catch(() => {}); if (mDalej) muzPlik(mDalej).catch(() => {}); }, 6000);
  }
  // Tło zmienia się dopiero, gdy czytelnik zatrzyma się w rozdziale: skok z menu albo szybkie
  // przewijanie przez kilka rozdziałów nie zapala po drodze tła każdego z nich.
  let zwloka = 0;
  addEventListener('scroll', () => { if (!teraz && !wlaczone() && !muzykaWlaczona() && !solo) return;
    clearTimeout(zwloka); zwloka = setTimeout(() => wybierz(), 700); }, {passive: true});

  // schowana karta milczy; powrót wznawia
  document.addEventListener('visibilitychange', () => { if (!A) return;
    if (document.hidden) { if (teraz) { cisza(teraz, .4); teraz = null; } if (muzTeraz) { muzCisza(muzTeraz, .4); muzTeraz = null; } epStop(); epRozdzial = null; }
    else wybierz(WEJSCIE); });

  // ---------- zaprojektowana cisza (2026-11-17) ----------
  // Miejsca, które autor zostawił bez efektów, milkną całe: tło i muzyka gasną, gdy fragment
  // jest na środku ekranu, i wracają, gdy czytelnik pójdzie dalej. Nagła cisza działa tu mocniej
  // niż jakikolwiek dźwięk. Obecnie żadnej strefy: cisza przy statystykach TOPR na Rysach usunięta
  // 2026-11-17 (autor: „źle to działa”), cisza w finale Mont Blanc też (autor: „nie chcę, żeby
  // ucinało muzykę”). Mechanizm zostaje — wystarczy dopisać strefę do listy.
  // wzorzec, nie dosłowny tekst: build.py wstawia twarde spacje po liczbach i krótkich słowach
  const akapit = (sekcja, wzor) => [...(document.getElementById(sekcja)?.querySelectorAll('p') || [])].find(p => wzor.test(p.textContent));
  const STREFY_CISZY = [
    // np. [akapit('rysy', /wzorzec/), akapit('rysy', /wzorzec końca/)]
  ].filter(([od]) => od);
  let wCiszy = false;
  function sprawdzCisze() {
    if (!A || !tor) return;
    // strefa zaczyna się, gdy jej pierwszy wiersz wejdzie w dolne 40% ekranu, a kończy, gdy ostatni zniknie w górnych 20%
    const teraz = STREFY_CISZY.some(([od, doo]) => od.getBoundingClientRect().top < innerHeight*.6 && (!doo || doo.getBoundingClientRect().bottom > innerHeight*.2));
    if (teraz === wCiszy) return;
    wCiszy = teraz;
    const g = tor.cisza.gain, t = A.currentTime; g.cancelScheduledValues(t); g.setValueAtTime(g.value, t);
    g.linearRampToValueAtTime(teraz ? 0 : 1, t + (teraz ? 2.5 : 4));
  }

  // ---------- epizody ----------
  const los = ([a, b]) => a + Math.random()*(b - a);
  const CHODZENIE = /kroki|snieg-gleboki/, STRONY = [.6, -.6, 0];   // prawa, lewa, środek
  let krokStrona = Math.floor(Math.random()*3);
  let epTimery = [], epRozdzial = null, epKoniec = 0, oddechGra = false, oddechByl = false;
  const epGrane = new Map();                   // epizod → ile razy w tej wizycie
  const epAkapity = new Map();                 // epizod z „przy” → akapit (szukany raz)
  const poczatekWstepu = document.querySelector('#wstep > p');
  function epStop() { epTimery.forEach(clearTimeout); epTimery = []; }
  function epizodyDla(id) {
    if (id === epRozdzial) return;
    epStop(); epRozdzial = id; epGrane.clear();
    const p = partytura(id);
    if (p) {                                   // zapisany układ: każde zagranie o swojej porze, w kółko co „okres”
      const okres = ustawienia(id).okres || 360;
      new Set(p.map(z => z.n)).forEach(n => bufor(n).catch(() => {}));
      const cykl = () => { for (const z of p) epTimery.push(setTimeout(() => {
          if (epRozdzial === id && wlaczone()) epizod(epLista(id).find(x => x.n === z.n) || {n: z.n}, z); }, 1000*z.t));
        epTimery.push(setTimeout(cykl, 1000*okres)); };
      cykl();
    }
    for (const e of epLista(id)) {
      if (p && !e.przy) continue;              // przy partyturze zegar nie losuje; akapity działają dalej
      bufor(e.n).catch(() => {});
      if (e.przy) continue;                    // te gra akapit, nie zegar
      const kolejny = pierwszy => epTimery.push(setTimeout(() => {
        if (epRozdzial !== id || !wlaczone()) return;
        if ((epGrane.get(e) || 0) >= (e.max ?? Infinity)) return;
        // dwa naraz nie grają: ten czeka, aż poprzedni skończy, i jeszcze 2–5 s
        const czeka = e.obok ? 0 : epKoniec - A.currentTime;
        if (czeka > 0) { epTimery.push(setTimeout(() => kolejny(null), 1000*(czeka + 2 + Math.random()*3))); return; }
        epGrane.set(e, (epGrane.get(e) || 0) + 1);
        epizod(e).then(() => kolejny(false)); }, pierwszy === null ? 0 : 1000*los(pierwszy ? e.pierwszy || [3, 7] : e.przerwa)));
      kolejny(true);
    }
  }
  // akapity-zapalniki: sprawdzane razem z przewijaniem (wybierz) — raz na wczytanie strony
  function sprawdzAkapity() {
    if (!A || !wlaczone() || solo) return;
    // oddech wstępu: pierwszy akapit pod slajdami wszedł na ekran (dolne 15% się nie liczy)
    if (!oddechByl && epRozdzial === 'wstep' && poczatekWstepu) {
      const r = poczatekWstepu.getBoundingClientRect();
      if (r.top < innerHeight*.85 && r.bottom > 0) { oddechByl = oddechGra = true;
        // opóźnienie i głośność może ustawić autor w scenie miksera (partytura wstępu: „oddech”)
        const o = {...ODDECH_WSTEPU, ...(ustawienia('wstep')?.oddech || {})};
        setTimeout(() => { if (epRozdzial === 'wstep' && wlaczone()) epizod(o).finally(() => { oddechGra = false; }); else oddechGra = false; },
          1000*(o.opoznienie || 0)); }
    }
    for (const e of epLista(epRozdzial)) {
      if (!e.przy || e.bylo) continue;
      if (!epAkapity.has(e)) epAkapity.set(e, akapit(epRozdzial, e.przy instanceof RegExp ? e.przy : new RegExp(e.przy)))   // z partytury przychodzi tekst;
      const p = epAkapity.get(e); if (!p) continue;
      const r = p.getBoundingClientRect();
      if (r.top < innerHeight*.6 && r.bottom > innerHeight*.15) { e.bylo = true; const id = epRozdzial;
        setTimeout(() => { if (epRozdzial === id && wlaczone()) epizod(e); }, 1000*(e.opoznienie || 0)); }   // opóźnienie po dojściu do akapitu
    }
  }
  // z — jedno zagranie z partytury: {d, dal, glos}; bez z wszystko losowane z reguł
  async function epizod(e, z = null) {
    let b; try { b = await bufor(e.n); } catch { return; }
    const caly = !e.dl && !z?.d, d = caly ? b.do - b.od : Math.min(z?.d ?? los(e.dl), b.do - b.od);
    const od = caly ? b.od : b.od + Math.random()*Math.max(0, b.do - b.od - d), t = A.currentTime + .05;
    const [d0, d1] = e.dal || [0, 1], dal = z?.dal ?? d0 + Math.random()*(d1 - d0);
    const v = poziomTla(e.n)*(z?.glos ?? e.glos ?? 1)*(1 - .55*dal);
    const s = A.createBufferSource(), lp = A.createBiquadFilter(), g = A.createGain();
    s.buffer = b; lp.type = 'lowpass'; lp.frequency.value = 12000 - 9500*dal;    // dalej = głuszej
    s.connect(lp).connect(g);
    // chodzenie (kroki, śnieg) idzie na zmianę: z prawej, z lewej, ze środka (autor, 2026-12-07);
    // licznik wspólny dla wszystkich kroków, więc dwa kolejne nigdy nie stoją po tej samej stronie
    const chod = CHODZENIE.test(e.n) && e.dal?.[1] !== 0;
    if (A.createStereoPanner) { const p = A.createStereoPanner(),
        x = chod ? STRONY[krokStrona++ % STRONY.length] : (Math.random()*2 - 1)*.7*(e.dal?.[1] === 0 ? 0 : 1);   // „tuż przy uchu” (winda, oddech) gra ze środka
      p.pan.setValueAtTime(x, t); p.pan.linearRampToValueAtTime(Math.max(-1, Math.min(1, x + (Math.random() - .5)*.4)), t + d);
      g.connect(p).connect(tor.busEp); } else g.connect(tor.busEp);
    // całe nagranie ma własne wejście i wyjście; fragment wchodzi i schodzi łagodnie
    const we = caly ? .05 : Math.min(1.2, d/4), wy = caly ? .2 : Math.min(1.5, d/3);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + we); g.gain.setValueAtTime(v, t + d - wy); g.gain.linearRampToValueAtTime(0, t + d);
    s.start(t, od); s.stop(t + d + .1);
    if (!e.obok) epKoniec = Math.max(epKoniec, t + d);
    // tło ustępuje miejsca (winda: wiatr cichnie) i wraca po zagraniu
    const tlo = teraz && sciezki[teraz];
    if (e.tlumi && tlo) { glos(tlo, poziomTla(teraz)*e.tlumi, 2);
      setTimeout(() => { if (teraz && sciezki[teraz] === tlo && tlo.gra) glos(tlo, poziomTla(teraz), 3); }, 1000*Math.max(0, d - 2.5)); }
    return new Promise(ok => setTimeout(ok, 1000*d));
  }

  // ---------- whoosh slajdów wstępu: wariant B wybrany przez autora (przechodzący wiatr) ----------
  let szum = null;
  function rozowy() { if (szum) return szum; const n = A.sampleRate*2, b = A.createBuffer(1, n, A.sampleRate), d = b.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < n; i++) { const x = Math.random()*2 - 1; b0 = .99886*b0 + x*.0555179; b1 = .99332*b1 + x*.0750759; b2 = .969*b2 + x*.153852;
      b3 = .8665*b3 + x*.3104856; b4 = .55*b4 + x*.5329522; b5 = -.7616*b5 - x*.016898; d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + x*.5362)*.11; b6 = x*.115926; }
    return szum = b; }
  // d — długość, szczyt — kiedy podmuch jest najgłośniejszy (ułamek d), glos — mnożnik głośności
  function whoosh(nizej = 1, t = A.currentTime + .02, {d = 1.3, szczyt = .5, glos = 1} = {}) {
    const f0 = 240*nizej, f1 = 720*nizej, s = A.createBufferSource(), f = A.createBiquadFilter(), g = A.createGain();
    const p = A.createStereoPanner ? A.createStereoPanner() : null;
    s.buffer = rozowy(); f.type = 'bandpass'; f.Q.value = .7;
    s.connect(f).connect(g); if (p) { g.connect(p).connect(wyjscie); p.pan.setValueAtTime(-.3, t); p.pan.linearRampToValueAtTime(.3, t + d); } else g.connect(wyjscie);
    f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + d*szczyt); f.frequency.exponentialRampToValueAtTime(f0*1.2, t + d);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(poziomWhoosh()*glos, t + d*szczyt); g.gain.linearRampToValueAtTime(0, t + d);
    s.start(t, Math.random()*.7); s.stop(t + d + .1);
  }
  addEventListener('intro:slajd', e => { if (A && wlaczone()) whoosh([1, .92, .84][e.detail?.nr] ?? 1); });
  // „Idę dalej” / „Zawracam” we wstępie: ten sam podmuch co przy slajdach (autor, 2026-11-16 —
  // zamiast grzmotu). Głośność idzie za suwakiem whoosha w mikserze.
  // Przycisk musi odpowiedzieć od razu: ten sam podmuch, ale krótszy, z szybkim wejściem
  // i wyraźniejszy (autor: po kliknięciu „nie ma dźwięku” — wolny, cichy podmuch ginął).
  // Muzyka wstępu wchodzi po decyzji szybciej niż przy zwykłej zmianie rozdziału.
  addEventListener('dzwiek:wybor', () => {
    if (A && wlaczone()) whoosh(.95, A.currentTime + .01, {d: .9, szczyt: .22, glos: 1.8});
    if (A) { MUZYKA_ROZDZIALU.wstep = 'wybor'; szybkoMuzyka = true; wybierz(); szybkoMuzyka = false; } });

  // ---------- muzyka rozdziału: cały utwór w pętli ----------
  const poziomMuzyki = n => GLOS_MUZYKI*mn('muzyka', n)*mn('grupy', 'muzyka')*kal('muzyka', n);
  const muzPliki = new Map(), muzBufory = new Map(), utwory = {};
  let muzTeraz = null, muzSolo = null;
  // pliki (2,5–3 MB) dociągają się po włączeniu muzyki; dekodujemy w 32 kHz — pełne pasmo
  // fortepianu i smyczków zostaje, a pamięć spada o jedną trzecią. W pamięci tylko to, co gra.
  const muzPlik = n => { if (!muzPliki.has(n)) muzPliki.set(n, fetch(`${BAZA}assets/audio/muzyka/${n}.mp3`)
    .then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }).catch(e => { muzPliki.delete(n); throw e; })); return muzPliki.get(n); };
  function muzBufor(n) {
    if (!muzBufory.has(n)) muzBufory.set(n, muzPlik(n).then(dane => new Promise((ok, blad) => {
      const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
      let dek; try { dek = new OAC(2, 1, 32000); } catch { dek = kontekst(); }
      const p = dek.decodeAudioData(dane.slice(0), ok, blad); if (p && p.then) p.then(ok, blad);
    })).then(b => { const d = b.getChannelData(0); let s = 0; while (s < 8000 && Math.abs(d[s]) < 1e-4) s++;
      let e = d.length; while (e > d.length - 8000 && Math.abs(d[e - 1]) < 1e-4) e--; b.od = s/b.sampleRate; b.do = e/b.sampleRate; return b; })
      .catch(e => { muzBufory.delete(n); throw e; }));
    return muzBufory.get(n);
  }
  // Utwór kończy się naturalnie i zaczyna cicho — pętla wraca od początku jak ponowne zagranie.
  async function muzGraj(n, czas) {
    const u = utwory[n] || (utwory[n] = {n, g: null, zrodlo: null, poz: 0, start: 0, gra: false});
    u.gra = true;
    if (!u.g) { u.g = A.createGain(); u.g.gain.value = 0; u.g.connect(grupaMuzyki); }
    let b; try { b = await muzBufor(n); } catch { return; }
    if (!u.gra) return;
    if (!u.zrodlo) {
      const s = A.createBufferSource(); s.buffer = b; s.loop = true; s.loopStart = b.od; s.loopEnd = b.do; s.connect(u.g);
      const dl = b.do - b.od, od = b.od + ((u.poz % dl) + dl) % dl;
      s.start(0, od); u.zrodlo = s; u.start = A.currentTime - (od - b.od);
    }
    glos(u, poziomMuzyki(n), czas);
    przyciszTlo();
    if (!muzSolo) oddech(n, b);
  }
  // Muzyka z oddechem (2026-11-17): esej czyta się ok. 74 minut, muzyka grająca bez przerwy po
  // kwadransie męczy albo znika z uwagi. Utwór gra ok. półtora przejścia (najwyżej 3,5 min),
  // gaśnie do samego tła, a po 2,5 min ciszy wraca, jeśli czytelnik dalej jest w rozdziale.
  const ODDECH = { razy: 1.5, max: 210, wyjscie: 10, przerwa: 150, wejscie: 8 };
  function oddech(n, b) {
    const u = utwory[n]; clearTimeout(u.oddech);
    const gra = Math.min(ODDECH.max, (b.do - b.od)*ODDECH.razy);
    u.oddech = setTimeout(() => {
      if (muzTeraz !== n || muzSolo) return;
      muzCisza(n, ODDECH.wyjscie, true);                       // odpoczynek: rozdział zostaje „swój”
      u.oddech = setTimeout(() => { if (muzTeraz === n && muzykaWlaczona() && !muzSolo) muzGraj(n, ODDECH.wejscie); },
        (ODDECH.wyjscie + ODDECH.przerwa)*1000);
    }, gra*1000);
  }
  function muzCisza(n, czas, odpoczynek = false) {
    const u = utwory[n]; if (!u) return;
    if (!odpoczynek) clearTimeout(u.oddech);
    u.gra = false; glos(u, 0, czas);
    const s = u.zrodlo;
    setTimeout(() => { if (u.gra || u.zrodlo !== s || !s) return;
      u.poz = A.currentTime - u.start; try { s.stop(); } catch {} s.disconnect(); u.zrodlo = null;
      for (const k of muzBufory.keys()) if (!utwory[k]?.gra) muzBufory.delete(k); }, czas*1000 + 100);
    przyciszTlo();
  }
  // tło przycicha, dopóki gra muzyka rozdziału
  const tloPodMuzyka = () => Object.values(utwory).some(u => u.gra) ? .6 : 1;
  function przyciszTlo() { if (!A) return;
    const g = grupaTla.gain, now = A.currentTime; g.cancelScheduledValues(now); g.setValueAtTime(g.value, now); g.linearRampToValueAtTime(tloPodMuzyka(), now + 2); }

  // ---------- dźwięki efektów: osobny moduł, wczytywany przy pierwszym włączeniu „Dźwięków” ----------
  let modulEfektow = null;
  function efekty() {
    if (!modulEfektow) modulEfektow = new Promise((ok, blad) => {
      const s = document.createElement('script');
      s.src = document.body.dataset.dzwiekiEfektowJs || `${BAZA}dzwieki-efektow.js`;
      s.onload = ok; s.onerror = blad; document.head.append(s);
    });
    return modulEfektow;
  }
  // Tło rozdziału na chwilę cichnie pod dźwiękiem efektu — efekt ma być wyraźny, a tło nie ma
  // się z nim kłócić. Wraca łagodnie po sekundzie.
  // Pod efektem przycicha tło, a przy korekcie także muzyka — efekt ma stać na pierwszym planie.
  // Niektóre efekty zabierają świat dłużej i głębiej — tło i muzyka gasną razem z obrazem i się
  // przytłumiają (filtr „uszy”), a zostaje sam efekt. Czasy w sekundach od startu efektu.
  //   tlen (Everest): tunel w efekty.js zamyka się przez 2 s (38% z 5,2 s), otwiera od 3,64 s do 5,2 s;
  //   słuch wraca trochę wolniej niż obraz, jak oddech, który się uspokaja (autor, 2026-12-07).
  //   most (Skalka, mara nocna — autor, 2026-12-07): świat się tłumi i zwalnia jak we śnie (tempo ×0,8,
  //   niżej o ok. 4 półtony), noc zapada przez 1,4 s; przy nagłym przebudzeniu (5,65 s, wdech) wraca
  //   od razu, w 0,35 s — jak obraz, który też schodzi szybko.
  const ZABIERA_SWIAT = { tlen: { atak: 2, dol: .12, hz: 550, trzymaj: 3.64, powrot: 2.2 },
    most: { atak: 1.4, dol: .45, hz: 700, trzymaj: 5.65, powrot: .35, tempo: .8 } };
  function zabierzSwiat(p) {
    const now = A.currentTime, wroc = now + p.trzymaj, koniec = wroc + p.powrot;
    const linia = (g, dol, gora) => { g.cancelScheduledValues(now); g.setValueAtTime(g.value, now);
      g.linearRampToValueAtTime(dol, now + p.atak); g.setValueAtTime(dol, wroc); g.linearRampToValueAtTime(gora, koniec); };
    linia(grupaTla.gain, p.dol*tloPodMuzyka(), tloPodMuzyka());
    linia(grupaMuzyki.gain, p.dol, 1);
    const hz = tor.uszy.frequency; hz.cancelScheduledValues(now); hz.setValueAtTime(hz.value, now);
    hz.exponentialRampToValueAtTime(p.hz, now + p.atak); hz.setValueAtTime(p.hz, wroc); hz.exponentialRampToValueAtTime(20000, koniec);
    if (p.tempo) {
      // zwolnienie tła i muzyki (playbackRate); o tyle, ile odtworzyły mniej, przesuwa się ich „start”,
      // żeby muzyka po powrocie do rozdziału ruszała z właściwego miejsca
      const strata = (1 - p.tempo)*(p.atak/2 + (p.trzymaj - p.atak) + p.powrot/2);
      for (const z of [...Object.values(sciezki), ...Object.values(utwory)]) { const src = z.zrodlo; if (!src) continue;
        const r = src.playbackRate; r.cancelScheduledValues(now); r.setValueAtTime(r.value, now);
        r.linearRampToValueAtTime(p.tempo, now + p.atak); r.setValueAtTime(p.tempo, wroc); r.linearRampToValueAtTime(1, koniec);
        z.start += strata; }
    }
  }
  addEventListener('dzwiek:efekt', e => { if (!A || !grupaTla) return;
    const p = ZABIERA_SWIAT[e.detail?.nazwa]; if (p) return zabierzSwiat(p);
    const now = A.currentTime, czas = e.detail?.czas ?? 3;
    const zjazd = (g, dol, wroc) => { g.cancelScheduledValues(now); g.setValueAtTime(g.value, now);
      g.linearRampToValueAtTime(dol, now + .25); g.setValueAtTime(dol, now + czas); g.linearRampToValueAtTime(wroc, now + czas + 1.2); };
    zjazd(grupaTla.gain, .45*tloPodMuzyka(), tloPodMuzyka());
    if (KOREKTA) zjazd(grupaMuzyki.gain, .5, 1); });

  // ---------- API dla script.js ----------
  window.Dzwiek = {
    DOMYSLNE_EFEKTOW,
    // podgląd stanu do sprawdzania w konsoli: co gra i co jest w pamięci
    stan: () => ({teraz, solo, muzyka: muzTeraz, muzSolo, cisza: wCiszy, korekta: KOREKTA, strefyCiszy: STREFY_CISZY.length, kontekst: A?.state, wPamieci: [...bufory.keys()],
      graja: Object.values(sciezki).filter(t => t.zrodlo).map(t => `${t.n} ${t.g.gain.value.toFixed(2)}`)}),
    ustaw(nowy) {
      stan = {...nowy};
      if (stan.dzwieki) efekty().then(() => window.Dzwieki?.wlacz(true)).catch(() => {});
      else window.Dzwieki?.wlacz(false);
      // Sommerso czeka na decyzję we wstępie — plik dociąga się, gdy czytelnik jest jeszcze we wstępie
      if (stan.muzyka && rozdzial() === 'wstep') muzPlik('wybor').catch(() => {});
      // muzykę gasimy tylko, gdy czytelnik ją wyłączył — wcześniej każde przełączenie „Dźwięków”
      // przy grającej muzyce ściszało ją na 1,5 s i zapalało od nowa (audyt 2026-11-20)
      if (!stan.muzyka && muzTeraz) { muzCisza(muzTeraz, 1.5); muzTeraz = null; }
      if (!stan.dzwieki && !stan.muzyka && !solo && !A) return;   // nic nie gra i nic nie zagra
      kontekst(); if (A.state === 'suspended') A.resume();
      wybierz(stan.dzwieki ? WEJSCIE : WYJSCIE);
    },
  };

  // ---------- mikser (?mikser=1) ----------
  addEventListener('storage', e => { if (e.key === KLUCZ) { wczytajMix(); odswiezPoziomy(); } });
  function odswiezPoziomy() { if (A && teraz && sciezki[teraz]?.gra) glos(sciezki[teraz], poziomTla(teraz), .1);
    for (const u of Object.values(utwory)) if (A && u.gra) glos(u, poziomMuzyki(u.n), .1); }

  // Mikser jest narzędziem autora i działa tylko lokalnie (podgląd na localhost) — na opublikowanej
  // stronie ?mikser=1 niczego nie pokazuje (autor, 2026-11-17).
  const LOKALNIE = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
  if (LOKALNIE && new URLSearchParams(location.search).has('mikser')) {
    const panel = document.createElement('aside');
    panel.className = 'mikser';
    panel.setAttribute('aria-label', 'Mikser dźwięków (roboczy)');
    let POGLOS_PROP = false; try { POGLOS_PROP = localStorage.getItem('alpinista:poglos') === 'propozycja'; } catch {}
    panel.innerHTML = `<style>
      .mikser { position: fixed; right: 12px; bottom: 12px; z-index: 200; width: min(380px, calc(100vw - 24px)); max-height: 70vh; overflow: auto;
        padding: 12px 14px; border: 1px solid var(--rule); border-radius: 10px; background: var(--bg); color: var(--text);
        font: 12px/1.4 var(--mono, monospace); box-shadow: 0 8px 30px rgba(0,0,0,.35); }
      .mikser h3 { margin: 10px 0 4px; font: inherit; letter-spacing: .1em; text-transform: uppercase; color: var(--text-quiet); }
      .mikser .mk-w { display: grid; grid-template-columns: 1fr auto; gap: 2px 8px; align-items: center; padding: 5px 0; border-top: 1px solid color-mix(in srgb, var(--rule) 50%, transparent); }
      .mikser .mk-w input { grid-column: 1 / -1; width: 100%; accent-color: var(--accent); }
      .mikser output { color: var(--text-quiet); } .mikser output.mk-z { color: var(--accent); }
      .mikser button { font: inherit; color: var(--text); background: none; border: 1px solid var(--rule); border-radius: 999px; padding: 3px 10px; cursor: pointer; }
      .mikser button[aria-pressed="true"] { border-color: var(--accent); color: var(--accent); }
      .mikser .mk-gora { display: flex; gap: 6px; flex-wrap: wrap; align-items: center; }
      .mikser .mk-gora b { margin-right: auto; } .mikser.mk-zwiniety .mk-tresc { display: none; }
      .mikser details.mk-r { border-top: 1px solid var(--rule); }
      .mikser details.mk-r > summary { cursor: pointer; padding: 7px 0; font-weight: 600; letter-spacing: .02em; }
      .mikser details.mk-r[open] > summary { color: var(--accent); }
      .mikser .mk-g { padding-left: 10px; border-left: 1px solid color-mix(in srgb, var(--rule) 60%, transparent); margin-bottom: 6px; }
      .mikser .mk-g h3 { margin-top: 6px; }
      .mikser textarea { width: 100%; height: 90px; margin-top: 6px; font: inherit; background: none; color: var(--text); border: 1px solid var(--rule); }
    </style>
    <div class="mk-gora"><b>Mikser</b><button data-a="korekta" aria-pressed="${KOREKTA}">korekta: ${KOREKTA ? 'wł.' : 'wył.'}</button><button data-a="poglos" aria-pressed="${POGLOS_PROP}">pogłos: ${POGLOS_PROP ? 'propozycja' : 'obecny'}</button><button data-a="kopiuj">kopiuj</button><button data-a="zeruj">domyślne</button><button data-a="zwin">zwiń</button></div>
    <div class="mk-tresc"><p style="margin:6px 0 0;color:var(--text-quiet)">Suwak pokazuje obecny poziom (1,00 = kalibracja). Podświetlone = zmienione względem kodu. „Słuchaj” gra tło bez względu na rozdział, „graj” — dźwięk efektu bez obrazu.</p>
    <div class="mk-lista"></div><textarea hidden readonly></textarea></div>`;
    document.body.append(panel);
    const lista = panel.querySelector('.mk-lista');
    const zapisz = () => { try { localStorage.setItem(KLUCZ, JSON.stringify(MIX)); } catch {} odswiezPoziomy(); window.Dzwieki?.ustaw(MIX); };
    const wiersze = [];
    function wiersz(grupa, k, nazwa, akcja, cel) {
      const w = document.createElement('div'); w.className = 'mk-w';
      w.innerHTML = '<span></span><span class="mk-p"></span><input type="range" min="0" max="3" step="0.05"><output></output>';
      w.firstChild.textContent = nazwa;
      const suw = w.querySelector('input'), out = w.querySelector('output');
      suw.setAttribute('aria-label', 'Głośność: ' + nazwa);
      const pokaz = () => { const d = domyslna(grupa, k), v = MIX[grupa][k] ?? d; suw.value = v; out.textContent = '×' + v.toFixed(2);
        out.classList.toggle('mk-z', Math.abs(v - d) > 1e-6); out.title = 'w kodzie: ×' + d.toFixed(2); };
      // ten sam klucz bywa w kilku rozdziałach (wspólne tło, epizod) — po ruchu odświeżają się wszystkie kopie
      suw.addEventListener('input', () => { const v = +suw.value;
        if (Math.abs(v - domyslna(grupa, k)) < 1e-6) delete MIX[grupa][k]; else MIX[grupa][k] = v;
        wiersze.forEach(f => f()); zapisz(); });
      let b = null;
      if (akcja) { b = document.createElement('button'); b.type = 'button'; b.textContent = akcja[0]; b.addEventListener('click', () => akcja[1](b)); w.querySelector('.mk-p').append(b); }
      pokaz(); wiersze.push(pokaz); (cel || lista).append(w); return b;
    }
    const naglowek = (t, cel) => { const h = document.createElement('h3'); h.textContent = t; (cel || lista).append(h); return h; };
    // Scena rozdziału (autor, 2026-12-07): oś czasu tła, muzyki i epizodów z głośnością z miksera.
    // Narzędzie leży w robocze/ (zostaje lokalnie, jak cały mikser) — tu tylko dostęp do danych.
    window.__dzwiekScena = { EPIZODY, ODDECH_WSTEPU, TLA, NAZWY, MUZYKA, MUZYKA_ROZDZIALU, LUFS, ODDECH, poziomTla, poziomMuzyki,
      bufor, muzBufor, sekcje, rozdzial, epizod, panel, kontekst: () => { kontekst(); A.resume(); },
      // partytury: odczyt i zapis roboczych ustawień sceny (localStorage), restart epizodów rozdziału
      scena: () => SCENA, PARTYTURY, epLista, partytura, ustawienia,
      ustawScene: nowa => { SCENA = nowa; try { localStorage.setItem(KLUCZ_SCENY, JSON.stringify(SCENA)); } catch {}
        epStop(); epRozdzial = null; if (A) epizodyDla(wlaczone() && !solo ? rozdzial() : null); },
      // punkty podsłuchu dla wskaźników (robocze/mikser-wskazniki.js)
      podsluch: () => { kontekst(); return { A, tlo: tor.busTlo, ep: tor.busEp, grupaTla, grupaMuzyki, uszy: tor.uszy, muz: [tor.komp, tor.pog], wyjscie: tor.limit,
        efekty: window.Dzwieki?.wyjscie?.() || null }; } };
    // narzędzia miksera (robocze/, tylko lokalnie); async = false: okna wczytują się przed resztą
    for (const n of ['mikser-okna', 'mikser-wskazniki', 'mikser-scena']) { const s = document.createElement('script');
      s.src = `${BAZA}robocze/${n}.js?${Date.now()}`; s.async = false; document.head.append(s); }
    naglowek('Grupy');
    wiersz('grupy', 'tla', 'Tła rozdziałów');
    wiersz('grupy', 'wstep', 'Whoosh wstępu');
    wiersz('grupy', 'efekty', 'Dźwięki efektów');
    wiersz('grupy', 'muzyka', 'Muzyka');
    // Rozdziały (autor, 2026-12-07): każdy rozdział to akordeon, w środku osobno muzyka, tło,
    // dodatkowe dźwięki (epizody) i efekty. Wspólne tła i epizody mają jeden suwak w kilku miejscach.
    const KLUCZ_OTWARTYCH = 'alpinista:mikser-otwarte';
    let otwarte = null; try { otwarte = JSON.parse(localStorage.getItem(KLUCZ_OTWARTYCH) || 'null'); } catch {}
    if (!Array.isArray(otwarte)) otwarte = [rozdzial()];
    const nazwaR = id => id === 'wstep' ? 'Wstęp' : sekcje.find(x => x.id === id)?.dataset.nazwa || id;
    const akordeony = {};
    const akordeon = (id, tytul) => {
      const d = document.createElement('details'); d.className = 'mk-r'; d.dataset.r = id; d.open = otwarte.includes(id);
      const s = document.createElement('summary'); s.textContent = tytul; d.append(s);
      const grupy = {};
      for (const [k, t] of [['muzyka', 'Muzyka'], ['tlo', 'Tło'], ['epizody', 'Dodatkowe dźwięki'], ['efekty', 'Efekty']]) {
        const g = document.createElement('div'); g.className = 'mk-g'; g.hidden = true; naglowek(t, g); d.append(g); grupy[k] = g; }
      d.addEventListener('toggle', () => { otwarte = [...panel.querySelectorAll('details.mk-r[open]')].map(x => x.dataset.r);
        try { localStorage.setItem(KLUCZ_OTWARTYCH, JSON.stringify(otwarte)); } catch {} });
      lista.append(d); return akordeony[id] = grupy;
    };
    const do_ = (id, gr) => { const g = akordeony[id][gr]; g.hidden = false; return g; };
    const wspolne = (id, inne) => { const r = inne.filter(x => x !== id).map(nazwaR); return r.length ? ` · wspólne z: ${r.join(', ')}` : ''; };
    const sluchajTla = n => ['słuchaj', b => {
      kontekst(); A.resume();
      solo = solo === n ? null : n;
      panel.querySelectorAll('[data-solo]').forEach(x => x.setAttribute('aria-pressed', String(solo === x.dataset.solo)));
      wybierz(1.5);
    }];
    const sluchajMuzyki = n => ['słuchaj', () => {
      kontekst(); A.resume();
      const stop = muzSolo === n;
      if (muzSolo) muzCisza(muzSolo, .8);
      panel.querySelectorAll('[data-msolo]').forEach(x => x.setAttribute('aria-pressed', String(!stop && x.dataset.msolo === n)));
      if (stop) { muzSolo = null; muzTeraz = null; wybierz(1); return; }
      if (muzTeraz) { muzCisza(muzTeraz, .8); muzTeraz = null; }
      muzSolo = n; muzGraj(n, 1); }];
    const testEp = e => ['test', () => { kontekst(); A.resume(); epizod(e); }];
    for (const sek of sekcje) {
      const id = sek.id, nr = parseInt(sek.dataset.numer);
      akordeon(id, nr > 0 ? `${nr}. ${nazwaR(id)}` : nazwaR(id));
      const muz = id === 'wstep' ? 'wybor' : MUZYKA_ROZDZIALU[id];
      if (muz && MUZYKA[muz]) { const b = wiersz('muzyka', muz, MUZYKA[muz].replace(/^.*? — /, ''), sluchajMuzyki(muz), do_(id, 'muzyka'));
        b.dataset.msolo = muz; b.setAttribute('aria-pressed', String(muzSolo === muz)); }
      const tlo = TLA[id];
      if (tlo) { const b = wiersz('tla', tlo, (NAZWY[tlo] || tlo).replace(/^.*? — /, '') + wspolne(id, Object.keys(TLA).filter(x => TLA[x] === tlo)),
        sluchajTla(tlo), do_(id, 'tlo')); b.dataset.solo = tlo; b.setAttribute('aria-pressed', String(solo === tlo)); }
      for (const e of (id === 'wstep' ? [ODDECH_WSTEPU] : EPIZODY[id] || []).filter((e, i, l) => l.findIndex(x => x.n === e.n) === i))
        wiersz('tla', e.n, e.n.replace('epizody/', '') + wspolne(id, Object.keys(EPIZODY).filter(x => EPIZODY[x].some(y => y.n === e.n))),
          testEp(e), do_(id, 'epizody'));
      if (id === 'wstep') wiersz('wstep', 'whoosh', 'whoosh slajdów (3 podmuchy)', ['test', () => { kontekst(); A.resume();
        const t = A.currentTime + .05; [1, .92, .84].forEach((n, i) => whoosh(n, t + i*2.5)); }], do_(id, 'efekty'));
    }
    // refreny wracają w całym eseju — osobny akordeon na końcu
    akordeon('refreny', 'Refreny (cały esej)');
    // dźwięki efektów: lista z modułu (wczytuje się od razu w trybie miksera)
    const OPIS = {
      blysk: 'Wstęp — błysk i grzmot', dlugo: 'Pilsko — czy długo jeszcze', drzenie: 'Dolina — moje dłonie', odpadasz: 'Mnich — odpadasz',
      ruch: 'Mnich — zrób ruch', puf: 'Marmolada — puf', tlen: 'Everest — tlen', kadr: 'Everest — poza kadrem', oszus: 'Everest — oszus',
      zamiec: 'Babia Góra — zamieć', szron: 'Babia Góra — szron', czolowka: 'Babia Góra — czołówka', test: 'Rysy — test', shipit: 'Rysy — ship it',
      swietliki: 'Gran Paradiso — świetliki', szczelina: 'Gran Paradiso — szczelina', burza: 'Gran Paradiso — burza', enter: 'Gran Paradiso — enter',
      most: 'Skalka — most', wiatr: 'Grossglockner — wiatr', lawinki: 'Grossglockner — lawinki', brocken: 'Grossglockner — widmo Brockenu',
      dwa: 'Mont Blanc — dwa świetliki', choinka: 'Mont Blanc — choinka', oczami: 'Mont Blanc — jego oczami', kamienie: 'Mont Blanc — kamienie',
      bidon: 'Mont Blanc — bidon', sernik: 'Marmolada — WTF (sernik)', cyk: 'refren — cyk', klik: 'refren — klik', wtf: 'refren — WTF', 'wtf-stary': 'refren — WTF (Orla Perć)',
    };
    window.__dzwiekScena.OPIS = OPIS;
    const ROZDZ_EFEKTU = { 'Wstęp': 'wstep', Pilsko: 'pilsko', Dolina: 'dolina-pieciu-stawow', Mnich: 'mnich', Marmolada: 'marmolada', Everest: 'everest',
      'Babia Góra': 'babia-gora', Rysy: 'rysy', 'Gran Paradiso': 'gran-paradiso', Skalka: 'skalka', Grossglockner: 'grossglockner', 'Mont Blanc': 'mont-blanc' };
    efekty().then(() => {
      window.Dzwieki?.ustaw(MIX);
      for (const n of (window.Dzwieki?.lista() || []).filter(n => OPIS[n])) {
        const [pref, opis] = OPIS[n].split(' — ');
        const id = akordeony[ROZDZ_EFEKTU[pref]] ? ROZDZ_EFEKTU[pref] : 'refreny';
        wiersz('efekty', n, opis, ['graj', () => { kontekst(); A.resume(); window.Dzwieki.graj(n); }], do_(id, 'efekty'));
        // tykanie odliczania ma własny suwak (mnożnik na wierzchu „błysku”), test gra cały błysk
        if (n === 'blysk') wiersz('efekty', 'blysk-tyk', 'tykanie zegara (odliczanie)', ['graj', () => { kontekst(); A.resume(); window.Dzwieki.graj('blysk'); }], do_(id, 'efekty'));
      }
    }).catch(() => {});
    panel.addEventListener('click', async e => {
      const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return;
      if (a === 'poglos') { const on = e.target.getAttribute('aria-pressed') !== 'true';
        try { localStorage.setItem('alpinista:poglos', on ? 'propozycja' : 'obecny'); } catch {}
        e.target.textContent = `pogłos: ${on ? 'propozycja' : 'obecny'}`; e.target.setAttribute('aria-pressed', String(on));
        dispatchEvent(new CustomEvent('dzwiek:poglos', {detail: {propozycja: on}})); }
      if (a === 'korekta') { KOREKTA = !KOREKTA; try { localStorage.setItem(KLUCZ_KOREKTY, KOREKTA ? '1' : '0'); } catch {}
        e.target.textContent = `korekta: ${KOREKTA ? 'wł.' : 'wył.'}`; e.target.setAttribute('aria-pressed', String(KOREKTA));
        ustawKorekte(); dispatchEvent(new CustomEvent('dzwiek:korekta', {detail: {on: KOREKTA}})); }
      if (a === 'zwin') { panel.classList.toggle('mk-zwiniety'); e.target.textContent = panel.classList.contains('mk-zwiniety') ? 'rozwiń' : 'zwiń'; }
      if (a === 'zeruj') { MIX = {grupy: {}, tla: {}, wstep: {}, efekty: {}, muzyka: {}}; zapisz(); wiersze.forEach(f => f()); }
      if (a === 'kopiuj') { const tx = panel.querySelector('textarea'), json = JSON.stringify(MIX);
        tx.hidden = false; tx.value = json; tx.select();
        try { await navigator.clipboard.writeText(json); e.target.textContent = 'skopiowane'; } catch { e.target.textContent = 'Ctrl+C'; } }
    });
  }
})();
