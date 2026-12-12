# HorizonMods – raport projektu (stan na 2026-12-12)

Ten plik jest streszczeniem całej pierwszej sesji pracy, napisanym tak, żeby nowa rozmowa wiedziała, co zrobiono,
dlaczego i jak to uruchomić. Kopia leży też w `C:\ProjectGTA\HorizonMods\RAPORT-PROJEKTU.md`.

## 1. Cel i decyzje użytkownika
- HorizonMods = launcher modów do **GTA VI na PC** (aplikacja desktopowa + platforma webowa), będący **clean-room przepisaniem**
  wcześniejszego projektu użytkownika **ViceMods6**: te same funkcje, ale inny kod, nazwy, format paczek i wygląd (brak „copy-cut").
- Organizacja GitHub: `Mod-Launcher-Horizon` (prywatne repo). Konto robocze `gh`: BarMan-Crew (token bez `delete_repo`); commity idą
  jako `ThunRamiel` (globalna tożsamość git).
- Odpowiedzi użytkownika na pytania: zakres = **app + backend + shared** (bez natywnego runtime'u w grze i bez cudzych modów);
  nazwy repo = `horizonmods6-*`; platforma = **Cloudflare Workers** (nowy kod); clean-room = **wolno zaglądać do starego kodu po zachowanie**, kod pisany po swojemu.
- Stare repozytoria `vicemods6-*` użytkownik usunął sam (12.12.2026). Kod źródłowy starego projektu zostaje lokalnie w `C:\ProjectGTA\vicemods-src\` (referencja tylko do odczytu).

## 2. Oś czasu
1. Sklonowano 4 stare repozytoria, opisano schemat (`C:\ProjectGTA\vicemods-src\VICEMODS6-SCHEMA.md`). Strona www była w `vicemods6-backend/web/site`.
2. Uruchomiono starą stronę ViceMods lokalnie (zwolniono port 3000 za zgodą). Przy okazji pomyłkowe `npm i` w katalogu domowym skasowało lokalny `npm` – przywrócono (npm 12.2.3); w `C:\Users\jedrzej` zostały `package.json` i `node_modules\pnpm` (12.25.1).
3. Utworzono 4 puste repozytoria w organizacji (nazwy: horizonmods6-app/-backend/-shared, hm6-mod). `hm6-mod` ma zostać pusty.
4. Powstała specyfikacja funkcji i słownik nazw: `docs/spec.md` (kopia `C:\ProjectGTA\vicemods-src\HORIZON-FEATURE-SPEC.md`).
5. Makiety w Claude Design (4 iteracje: dashboard → retro → wizjer → „Tidewater"). Uwagi użytkownika: ma nie wyglądać na „vibecoded", kolory mają grać
   jak w ViceMods (jedna tonacja), styl ma pasować do futurystycznego, współczesnego GTA VI. Wynik: **Tidewater** (zob. `design.md`).
   Makieta: https://claude.ai/artifact/2GrJpSSYhCvRuXUGLJ1G7Z (źródła: `C:\ProjectGTA\vicemods-src\_tools\mock\project`).
6. Przepisywanie: ja (shared, integracja, audyt) + subagenci (gateway, strona, Rust A, Rust B, UI, powłoka Tauri, API twórców/bundli) na osobnych gałęziach/worktree.

## 3. Repozytoria i układ
Lokalnie: `C:\ProjectGTA\HorizonMods\<repo>` (+ `wt\*` – worktree agentów, można usunąć: `git worktree prune`).

| Repo | Zawartość | Testy (ostatni przebieg) |
| --- | --- | --- |
| `horizonmods6-shared` | `contracts` (zod: manifest `.hzpack`, `checkPack`, typy API, Atlas), `ui` (tokeny), `fixtures/packs`, `docs` | 10 |
| `horizonmods6-backend` | `web/gateway` (Hono Worker: katalog, depot, upload, social, staff, twórcy, bundle), `web/packages/{db,domain,wire-types}`, `web/site` (Vite+React) | 118 |
| `horizonmods6-app` | `app/crates/hz-*` (Rust), `app/src-tauri` (Tauri 2, 48 komend), `app/ui` (React) | Rust 147, JS 32 |
| `hm6-mod` | puste (celowo) | – |

Rust: `hz-kernel` (błędy, graf zależności, sekwencja), `hz-pack` (walidator = bliźniak `pack.ts`, bezpieczne rozpakowanie, deterministyczny builder),
`hz-atlas` (podpis ed25519 po kanonicznym JSON), `hz-locate` (Steam/Epic/Rockstar przez `Probe`), `hz-vault` (SQLite), `hz-wire` (pobieranie z Range/retry),
`hz-apply` (Stage→Apply z Ledgerem, recover, reset_to_stock, verify), `hz-bench` (helpery testowe).

## 4. Jak uruchomić
- pnpm 12.25.1 jest wymagany. Globalny pnpm to 12.26.0, więc użyj skryptu: `export PATH="/c/ProjectGTA/vicemods-src/_tools/bin:$PATH"` (Git Bash).
- Repo wymagają `git clone --recurse-submodules` (podmoduł `shared/`, URL względny `../horizonmods6-shared.git`).
- Shared: `pnpm install && pnpm test && pnpm typecheck`.
- Backend: `pnpm install && pnpm test`; gateway lokalnie `pnpm dev` (zob. `web/gateway/docs.md`: `.dev.vars.example`, seed, `wrangler dev`); strona `pnpm --filter @horizon/site dev`.
- App: `pnpm install`, `cargo test --workspace`, UI `pnpm --filter @horizon/app-ui dev` (działa na MockBackend bez Tauri), powłoka `cargo build -p hz-app` / zob. `app/src-tauri/README.md`.
- Smoke test aplikacji: `target/debug/hz-app.exe` startuje (okno „HorizonMods"). Pełny `tauri dev` i bundle nie były uruchamiane.

## 5. Audyt: stan i luki
Wykonano: testy, typecheck, clippy `-D warnings`, build UI i strony, skan śladów starego projektu (nazwy, identyfikatory, sekrety), smoke start aplikacji.
Wynik skanu: brak nazw/identyfikatorów ViceMods w kodzie (tylko opisowe wzmianki w `docs/spec.md`); brak sekretów (klucze DEV są jawne i opisane w `.dev.vars.example` / `hz-atlas`).

Znane luki (uczciwie):
- **Niezweryfikowane wizualnie:** strona (360 px, kontrast) i UI aplikacji nie były oglądane w prawdziwej przeglądarce (rozszerzenie Chrome było niepodłączone); makieta też nie miała zrzutu.
- **UI:** brak przeciągania plików `.hzpack` (tylko picker), brak filtra „Verified creators", brak ekranu Bundles, auto-sort ignoruje zależności zablokowanych modów, store nie odsubskrybowuje zdarzeń.
- **Powłoka:** natywne dekoracje okna (brak własnego paska tytułu), logowanie tylko przez dev-session (brak PKCE/IdP), brak aktualizatora aplikacji, start gry bezpośrednio z exe,
  `GameSpec` z placeholderami (prawdziwe ID Steam/Epic nieznane), ustawienia deploy method i tunables zapisywane, ale niestosowane.
- **Rdzeń:** resolver zachłanny (bez backtrackingu), `parse_range` bez `||`, `recover` zawsze cofa do stocku (nie dokańcza), oryginały rejestrowane po rozmiarze (nie po hashu),
  brak symlinków, brak czyszczenia starych ledgerów, brak watchdoga zawieszonych pobrań, `hz-apply` nie używa `hz-pack` do walidacji.
- **Gateway:** wyszukiwanie ładuje cały katalog do pamięci, limity zapytań per izolat, upload rozpakowuje tylko `pack.json`, loginy z `_` nie mogą publikować, brak prawdziwego IdP;
  dane seed nie pokrywają się z fixture'ami strony (strona ma własny fallback).
- **Strona:** strony modów nie są prerenderowane (SEO opiera się na head po stronie klienta + sitemap z fixture'ów).
- **Poza zakresem (nie zrobione):** natywny runtime „Pulse" i adaptery, wszystkie mody, CI (GitHub Actions), podpisywanie kodu, makiety strony i Workshop, dokumentacja dla użytkownika końcowego, plik LICENSE.

## 6. Koszty (gdy ruszy produkcja)
Lokalnie wszystko za darmo. Przy publicznym starcie: Cloudflare Workers Paid (ok. 5 USD/mies. + zużycie), domena, certyfikat podpisu kodu (największy koszt) –
ceny orientacyjne, do sprawdzenia u dostawców.

## 7. Następne kroki (propozycja)
1. Obejrzeć stronę i UI w przeglądarce, poprawić błędy wizualne; dodać własny pasek tytułu.
2. Podłączyć prawdziwe ID gry (po premierze PC) i start przez launcher sklepu.
3. CI (build + testy) w każdym repo, LICENSE, polityka bezpieczeństwa.
4. Real IdP + PKCE, aktualizator aplikacji, prerender stron modów.
5. Natywny runtime Pulse (osobna decyzja zakresu) i pierwsze mody własne w `hm6-mod`.

## 8. Uwagi środowiskowe
- Pamięć projektu Claude: `C:\Users\jedrzej\.claude\projects\C--ProjectGTA\memory\`.
- `C:\ProjectGTA\ViceMods` to stary lokalny checkout (gałąź `import`), nie ruszany.
- Stare repozytoria usunięte; jeśli potrzebny dostęp do `gh repo delete` w przyszłości: `gh auth refresh -h github.com -s delete_repo`.

## 9. Aktualizacja: odświeżenie UI (po pierwszej sesji)
Wszystko poniżej jest na lokalnej gałęzi `feat/ui-refresh` w trzech repozytoriach (nie wypchnięte). Kopie zapasowe: tagi `backup-2026-12-12-steam-style` i `backup-2026-12-12-polish-2` (powrót: `git checkout <tag>`).
- Paleta fioletowa pod logo (`brand/logo-master.png`), motywy Violet/Midnight/Dusk, poświata tylko na Launch i aktywnej zakładce.
- Rama w stylu Steam: górne zakładki, lista po lewej, pasek statusu; okno bez ramki, własny pasek tytułu z przyciskami (też w onboardingu).
- Gra: wybór dowolnego pliku `.exe` (komenda `hz_game_add_folder`, kategoria sklepu `manual`), ikona gry czytana z exe i pokazana od razu; nazwa pliku jest zapamiętywana per folder.
- Okładki modów generowane (`coverArt` w `@horizon/ui`), pierścień orbity jako postęp Launch, karta gry w prawym panelu, Settings jako karty, Sign-in jako karta.
- Strona www: ta sama paleta i generator okładek, poświata w tle, logo w podglądzie.
- Poprawione błędy: pasek górny nie mieścił się na stronach z przyciskiem Launch (przyciski okna wypadały), przewijanie dokumentu, zakleszczenie mutexa w `running_probe`, `statusColor` wskazywał usunięty token.
- Testy po zmianach: Rust 152, UI aplikacji 25, strona 23, shared 10.
- **Visual checks:** zrzuty robi headless Edge przez DevTools (skrypt tymczasowy, nie w repo). Uwaga: bez GPU (`--disable-gpu`) strona ze `backdrop-filter` renderuje się pusta. To artefakt zrzutów, nie błąd strony.
- Nie zrobione: przeciąganie plików `.hzpack` na okno, test klikania przycisków okna, ekran Bundles.

### Aktualizacja (runda 2)
- Wybór folderu gry (exe i baner znajdowane po bajtach, także po zmianie nazwy), baner gry w Home, przykładowe mody (Settings → Demo i Discover offline).
- Panel szczegółów moda jako kolumna na całą wysokość po prawej, okna modalne renderowane na body, własne scrollbary, animacje fade-in, gwiazda orbity jedzie od początku linii, pierścień planety za księżycem.
- Ukryty tekst o buildzie/Atlasie, logo usunięte z paska tytułu.
- Testy: Rust 158, UI 26, strona 23. Tagi kopii: backup-2026-12-12-polish-2..5 (lokalnie).
- Strona www: landing page z prawdziwymi zrzutami aplikacji (galeria z zakładkami), sekcje "How it works", FAQ i końcowe wezwanie do pobrania; sprawdzona na 1280 px i 390 px (bez poziomego przewijania). Zrzuty w `web/site/public/shots`.
- Discover: wyróżniony mod (spotlight), poziome rzędy kart, bogatsze karty (rodzaj, ocena, opis, liczba instalacji). Home: nagłówek "Your mods". Strona: nowy wygląd "orbit", przeprojektowane Download i Creators, zrzuty w galerii odświeżone.
