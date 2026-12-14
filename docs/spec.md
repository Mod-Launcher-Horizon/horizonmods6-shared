# HorizonMods – specyfikacja funkcji (clean-room)

Powstała z analizy 4 repozytoriów ViceMods6 (README, wymagania, ADR-y, drzewo plików, trasy UI/API).
Opisuje **CO system robi**, własnymi słowami i pod **nowymi nazwami**. Implementacja ma powstawać
z tego dokumentu, nie z kopiowania/przepisywania plików źródłowych (zasada clean-room).
Cel: GTA VI na PC. Pomysły i funkcje nie podlegają prawu autorskiemu; kod, teksty, grafiki,
nazwy, układ plików i format paczek – tak. Dlatego wszystko poniżej ma własną nazwę i własny kształt.

## 0. Zasady unikania „copy-cut"
1. Nie kopiujemy ani nie tłumaczymy linia po linii żadnego pliku. Piszemy od zera z tego opisu.
2. Nowe nazwy wszystkiego (słownik w §1): paczki, crate'y, workery, trasy, pola manifestu, ABI, schemat URL.
3. Inny kształt danych: własny format paczki i manifestu, inne nazwy pól, inny układ katalogów.
4. Zero zasobów z ViceMods: ikony, ilustracje, logo, fonty, teksty marketingowe, tłumaczenia.
5. Mody z `vm6-mod` NIE są nasze – mają własne licencje autorów. Nie przenosimy ich do HorizonMods;
   katalog zasilają ich autorzy albo publikujemy tylko to, co mamy prawo.
6. Nazwa gry tylko opisowo („dla GTA VI"), z zastrzeżeniem, że projekt jest nieoficjalny.
7. Zależności zewnętrzne (Tauri, React, TanStack, Cloudflare, Drizzle) są OK – to publiczne biblioteki.

## 1. Słownik nazw (ViceMods → HorizonMods)
| Pojęcie | Było | Będzie |
|---|---|---|
| Produkt / aplikacja | Vice Mods VI | **HorizonMods**, aplikacja „Horizon" |
| Paczka moda | `.vmod` + `vicemod.json` | **`.hzpack`** + `pack.json` (inne pola, zob. §3) |
| Dane wsparcia gry (GSD) | Game Support Data | **Atlas** (podpisany plik zgodności buildów gry) |
| Instalacja → gra | staging/deploy | **Stage → Apply** (przygotuj → zastosuj) |
| Dziennik wdrożenia | deployment journal | **Ledger** |
| Graj z modami / bez | Play modded / Play clean | **Launch** / **Launch stock** |
| Przywróć oryginał | Restore vanilla | **Reset to stock** |
| Kolejność ładowania | Load Order | **Sequence** |
| Profile | Profiles | **Loadouts** |
| Kolekcje | Collections | **Bundles** |
| Przeglądanie | Browse | **Discover** |
| Biblioteka | Mods | **Garage** |
| Pobieranie | Downloads | **Transfers** |
| Creator Studio | Creator Studio | **Workshop** |
| Loadery / haki | loaders | **Hooks** |
| Natywny runtime | VM6 runtime / ABI 1 | **Pulse runtime / ABI `pulse-1`** |
| Menu modów | Mod Menu | **Overlay** |
| Deep link | `vicemods://` | `horizon://` |
| Katalog w grze | `vicemods/` | `horizon/` |
| Crate'y Rust | `vm-*` | `hz-*` (core→`hz-kernel`, archive→`hz-pack`, deploy→`hz-apply`, game→`hz-locate`, gsd→`hz-atlas`, store→`hz-vault`, net→`hz-wire`, testkit→`hz-bench`) |
| Paczki npm | `@vicemods/*` | `@horizon/*` |
| Workery | api / cdn / pipeline / scanner | **gateway / depot / intake / sentinel** |

## 2. Aplikacja desktopowa (Tauri 2 + Rust + React)
**Powłoka:** okno bez ramki z własnym paskiem, pamięta rozmiar, pojedyncza instancja (drugi start fokusuje
okno i przekazuje deep link), skróty (Ctrl+K paleta, Ctrl+, ustawienia, F5, Alt+←/→), i18n, dostępność
(WCAG 2.2 AA, reduced motion), ikona w tray (Launch / Launch stock / Open).
**Onboarding:** logowanie → wykrycie gry → wybór metody wdrożenia → konfiguracja hooków → wyjaśnienie Launch/Stock/Reset.
**Gra:** wykrywanie instalacji GTA VI w Steam/Epic/Rockstar Launcher (wtyczka na sklep), identyfikacja buildu
(wersja pliku + hash exe) względem Atlasu, wiele instalacji naraz, wykrywanie patcha gry i banner kompatybilności,
wykrywanie dryfu plików względem Ledgera, Atlas z cache działający offline (weryfikacja podpisu).
**Discover:** sekcje sterowane serwerem (wyróżnione, trendy, nowe, zaktualizowane, zgodne z Twoim buildem, per kategoria),
wyszukiwarka z tolerancją literówek (~150 ms debounce), filtry z licznikami (kategoria, tagi, rodzaj, build, aktualizacja,
zweryfikowani twórcy, zawiera kod, NSFW), lista/siatka z wirtualizacją, nakładka stanu biblioteki na kartach,
strona moda (galeria, opis sanitized, wersje + macierz zgodności, changelog, zależności), strony twórców i Bundles,
oceny/obserwowanie/komentarze/zgłoszenia, feed obserwowanych, historia nawigacji z przywracaniem scrolla, tryb offline z cache,
bezpieczeństwo treści (NSFW domyślnie ukryte, wycofane wersje nigdy nie oferowane).
**Garage (biblioteka):** lista z miniaturą/wersją/znacznikiem zgodności (Zgodny / Wymaga aktualizacji / Niezgodny / Nieznany),
przełącznik włączenia, wyszukiwanie i filtry, sortowanie, widok lista/siatka, akcje zbiorcze, panel szczegółów,
instalacja z pliku (drag&drop `.hzpack`, zwykły `.zip` przez kreatora), odinstalowanie z GC, konfiguracja per mod
(opcje z manifestu, zapisywane per loadout), przypinanie wersji, poprzednie wersje do rollbacku, status skanu i odznaka twórcy.
**Zależności i Sequence:** rozwiązywanie zależności (semver), konflikty, drag&drop kolejności, auto-sortowanie
(sort topologiczny po zależnościach + wskazówki loadAfter/loadBefore), blokowanie pozycji, podgląd konfliktów plików
(kto nadpisuje kogo), wykrywanie cykli z wyjaśnieniem.
**Stage → Apply → Launch:** wdrożenie włączonych modów ze stagingu do gry (hardlink → copy; symlink opcjonalnie),
każdy plik i każdy oryginał zapisany w Ledgerze (zapis PRZED zmianą, rollback/dokończenie po awarii), Launch (apply→weryfikacja→start
metodą odpowiednią dla sklepu), Launch stock (wycofaj wszystko → zweryfikuj → start), blokada zmian gdy gra działa,
awaryjne „Reset to stock" działające nawet przy uszkodzonej bazie (tylko Ledger), zarządzanie hookami wg Atlasu.
**Loadouts i Bundles:** tworzenie/duplikacja/usuwanie/przełączanie (redeploy), loadout = zestaw włączonych + kolejność + opcje +
przypięte wersje, eksport/import pliku, publikacja jako Bundle (kod do udostępnienia + strona), instalacja Bundle linkiem/kodem.
**Transfers i aktualizacje:** kolejka, limit równoległości, pauza/wznawianie (HTTP Range), retry z backoffem, limit pasma, ETA,
weryfikacja rozmiaru i SHA-256, deep linki (`horizon://mod|install|bundle|auth`) walidowane i nigdy nie instalujące po cichu,
sprawdzanie aktualizacji na starcie i co 6 h, polityka per mod (auto/powiadom/nigdy), nigdy auto-aktualizacja do niezgodnej wersji.
**Auto-aktualizacja aplikacji:** kanały stable/beta, podpisany updater, wymuszona aktualizacja poniżej minimalnej wersji.
**Konto:** logowanie przez zewnętrznego dostawcę (PKCE w przeglądarce), tolerancja offline (14 dni), zawsze dostępny „Reset to stock"
na ekranie logowania, menu konta.
**Diagnostyka:** logi rotujące, eksport diagnostyki (zip bez danych osobowych), raporty awarii ze scrubbingiem ścieżek (można wyłączyć),
anonimowa telemetria, centrum powiadomień.
**Workshop (twórcy):** projekty (nazwa, slug, opis Markdown z podglądem, kategorie, tagi, licencja SPDX, obrazy), kreator paczek
(folder → mapowanie na korzenie → edytor manifestu z walidacją natywną → deterministyczny build), test lokalny przed publikacją,
publikacja wersji (semver rosnący, kanał, changelog, zgodne buildy; upload w kawałkach 64 MiB), śledzenie statusu na żywo
(Uploading → Processing → In review → Published / Changes requested / Rejected), yank wersji, zespoły z rolami, analityka,
tokeny CI.

## 3. Format paczki `.hzpack` (własny, NIE kopia `.vmod`)
ZIP zawierający `pack.json` + pliki + dokumentację. Własne pola (przykład nazw): `ident` (`<autor>/<slug>`), `rev` (semver),
`blurb` (≤160 zn., kredytuje autora oryginału), `credits[]`, `licence`, `class` (`plugin|asset|hook|bundle`), `topics[]`,
`target{game:"gta6", builds[]}`, `needs[]` (zależności), `clashes[]`, `place[]` (reguły `src → dest`, dest `null` = tylko w paczce),
`entry[]` (punkty wejścia natywne), `tunables[]` (opcje konfiguracji). Paczka `hook` (loader lub launcher) może dodać `launch{exe,args[]}`: `exe` to plik paczki z reguły `place` (dest ≠ null); aplikacja uruchamia go z `args`, a ścieżką gry jako ostatnim argumentem. Inne klasy nie mogą mieć `launch`. Opcjonalne `requires{gpu[],os[]}` (gpu: `nvidia|amd`, os: `windows|linux|macos`; brak lub pusta lista = dowolny) mówi, dla czego paczka jest zrobiona (np. cache shaderów pod jednego producenta); aplikacja ostrzega, ale nie blokuje. Walidator w Rust (WASM na platformie) – nowy, własny schemat.

## 4. Platforma webowa (Cloudflare Workers)
**gateway** (API): katalog/wyszukiwanie, konta, twórcy, media, moderacja, egzekwowanie, raporty awarii, użycie, OpenAPI, RPC.
**depot**: pobieranie plików z biletami, liczenie pobrań. **intake**: pipeline uploadu (walidacja, skan, workflow, rescan, backup,
cron, mail, sitemap, SEO, dead-letter, flagi, limity). **sentinel**: skaner malware w kontenerze.
**Baza:** D1 + Drizzle (migracje), pakiety `domain`, `security`, `og`, `testing`.
**Strona:** landing, funkcje, katalog modów, twórcy, kolekcje(Bundles), changelog (+RSS), docs, support, download, buildy,
profile użytkowników, panele ustawień/moderacji/admina, sitemapy, robots, schematy, pliki wersji. Strona mod = SEO + przekierowanie do aplikacji.

## 5. Natywny runtime „Pulse" i mody
Własne ABI `pulse-1`: wtyczka eksportuje funkcję zapytania o deskryptor, potem dostaje callback ładowania z sesją i usługami
(hooki, pamięć, klatki, usługa menu). Loader (adapter) uruchamia wspólny runtime; runtime ładuje tylko jawnie zadeklarowane
punkty wejścia i nie skanuje folderów. Menu (Overlay) jest opcjonalną usługą. Aplikacja nie zna konkretnych loaderów – tylko
generyczny kontrakt launch (exe, argumenty, env, cwd) deklarowany przez paczkę loadera. Mody: cienki adapter + upstream jako
przypięty submoduł (wzorzec z ViceMods warto zachować jako PRAKTYKĘ, nie kod).

## 6. Sugestie (usprawnienia ponad oryginał)
1. **Logowanie opcjonalne** – oryginał blokuje aplikację bez konta; u nas konto tylko do społeczności/Workshopu, biblioteka i Launch offline bez logowania.
2. **Jedno kliknięcie „Safe Launch"** – automatyczny bisect: wyłącza połowę modów, gdy gra się wywala, i wskazuje winowajcę.
3. **Snapshoty save'ów GTA VI** przed każdym Launch (cofnięcie zepsutego zapisu).
4. **Skan zgodności po patchu gry** – po aktualizacji gry app sam sprawdza, które mody przeżyły (Atlas + testy sygnatur).
5. **Ledger podpisany + eksport** – łatwe zgłaszanie błędów („tak wyglądał mój stan").
6. **Bundles z kodem 6 znaków** do wklejenia w grze/Discordzie.
7. **Tryb „Streamer"** – ukrywa NSFW/nazwy plików/ścieżki w UI.
8. **Overlay in-game** (opcjonalny) pokazujący aktywny loadout i FPS-koszt modów.
9. **Dark-first UI** z jasnym trybem (oryginał miał tylko jasny).
10. **CLI `hz`** w pierwszej wersji (publish, validate, install) – ułatwia testy i CI.

## 7. Kolejność prac (proponowana)
1. Makieta i design system → 2. `@horizon/contracts` + `pack.json` + walidator → 3. rdzeń Rust (`hz-kernel/pack/apply/locate/atlas/vault`)
→ 4. aplikacja (Discover, Garage, Sequence, Launch) → 5. gateway + depot + strona → 6. intake + sentinel + Workshop → 7. runtime Pulse.
