# Pobrania raportu PL i EN w Google Analytics 4

Przygotowano 27 listopada 2026. Usługa strony: `G-ECRT7MG1R3`.

## Co jest gotowe w kodzie

Strona wysyła zdarzenie `report_download` po kliknięciu oznaczonego linku raportu, wyłącznie przy ważnej zgodzie na analitykę. Parametry to:

| Parametr | Znaczenie |
| --- | --- |
| `resource_id` | Stały identyfikator raportu i edycji, wspólny dla PL i EN |
| `document_language` | `pl` lub `en`: język pobieranego PDF, niezależny od języka strony |
| `download_placement` | Miejsce kliknięcia, np. `featured-button` lub `featured-cover` |
| `file_name` | Nazwa pobieranego pliku |
| `link_url` | Adres pliku bez parametrów i fragmentu |

Obecne linki mapy 2025 mają osobne zdarzenie `map_download` i identyfikator `polish-femtech-map-2025`. Nie są liczone jako pobrania przyszłego raportu. Na stronie nie opublikowano jeszcze nowego raportu ani przykładowego PDF.

Kliknięcie przycisku i kliknięcie okładki używają jednego mechanizmu; każde pojedyncze kliknięcie wywołuje jedno nasze zdarzenie. Pobieranie działa również po odmowie zgody oraz przy zablokowanym Google Analytics. Analityka nie opóźnia pobierania.

## Przy publikacji raportu

Na stagingu przygotowano sekcję **FemTech w Polsce 2026** z oryginalną okładką. Linki do PDF-ów PL i EN ustawia się w sekretach repozytorium `poppy-staging`: `STAGING_REPORT_PL_DRIVE_URL` i `STAGING_REPORT_EN_DRIVE_URL`. Build pobiera oba pliki z Drive i generuje `data/report-downloads.json`; `data/report-assets.ts` podłącza odpowiadające im lokalne adresy. Do czasu udanego importu przycisk jest nieaktywny, okładka nie ma linku pobrania i żadne pobranie raportu nie jest rejestrowane.

Gotowe oznaczenia przycisku i przyszłego linku okładki: `data-download-id="polish-femtech-report-2026"`, `data-download-kind="report"`, `data-document-language="pl"` / `"en"` oraz `featured-button` / `featured-cover`. Zdarzenie `report_download` będzie zliczało kliknięcia po podłączeniu prawdziwych plików i wyrażeniu zgody na analitykę. Staging używa wyłącznie testowej usługi `G-45Z9GGF5GD`; produkcyjna sekcja mapy i jej pomiar pozostają bez zmian.

Zatwierdzone PDF-y są kopiowane podczas budowania strony, więc kliknięcie pobiera lokalny plik bez przekierowania do Drive. Obie wersje mają osobne adresy i nazwy pobierania. Klucza konta usługi nie umieszcza się w stronie ani w linku pobrania. Na stagingu można używać plików mock do testów; przed premierą należy zastąpić je zatwierdzonymi wersjami i ponownie sprawdzić pobieranie oraz Analytics.

1. Dodać osobne PDF-y PL i EN oraz właściwą okładkę do strony. Nadać im różne, stabilne adresy plików.
2. Zastąpić treść i pliki sekcji mapy 2025. Na obu linkach do pobrania (przycisk i okładka) ustawić wspólny `data-download-id`, np. `polish-femtech-report-2027` — przykład identyfikatora, nie deklaracja roku publikacji.
3. Zmienić `data-download-kind="map"` na `data-download-kind="report"`.
4. Ustawić `data-document-language="pl"` dla polskiego PDF oraz `"en"` dla angielskiego. Jeżeli na jednej stronie są dwa przyciski, każdy musi mieć język odpowiadający plikowi; nie należy wtedy brać go automatycznie z języka interfejsu.
5. Zachować różne `data-download-placement` dla przycisku i okładki. Te same oznaczenia dodać do innych miejsc pobierania tego raportu, jeśli powstaną.
6. Wdrożyć stronę i sprawdzić oba pliki oraz pomiar z zaakceptowaną i odrzuconą analityką.

## Konfiguracja w panelu GA4

W **Administracja → Wyświetlanie danych → Definicje niestandardowe** utworzyć wymiary o zakresie **Zdarzenie**:

| Nazwa w panelu | Parametr zdarzenia |
| --- | --- |
| Język dokumentu | `document_language` |
| Raport / zasób | `resource_id` |
| Miejsce pobrania (opcjonalnie) | `download_placement` |

Wymiary warto utworzyć przed premierą. Zgodnie z dokumentacją Google mogą być dostępne w raportach po 24–48 godzinach. Nowe zdarzenia można wcześniej sprawdzać w raporcie czasu rzeczywistego; DebugView wymaga włączenia trybu debugowania dla testowej przeglądarki. Kod produkcyjny nie wysyła domyślnie `debug_mode`.

W **Eksploracje → Swobodna forma**:

- Wiersze: **Język dokumentu** (`pl`, `en`).
- Dane: **Liczba zdarzeń** i **Łączna liczba użytkowników**.
- Filtr: **Nazwa zdarzenia** dokładnie `report_download`.
- Filtr: **Raport / zasób** dokładnie identyfikator opublikowanego raportu.
- Zakres dat: od premiery albo wybrany okres kampanii.

**Liczba zdarzeń** oznacza kliknięcia pobrania, także ponowne. **Łączna liczba użytkowników** oznacza użytkowników rozpoznanych przez GA4, a nie pewną liczbę osób fizycznych. Ta sama osoba na różnych urządzeniach może wystąpić więcej niż raz; osoba pobierająca obie wersje może być w obu wierszach. Nie należy sumować użytkowników PL i EN jako liczby różnych osób.

Można oznaczyć `report_download` jako kluczowe zdarzenie. Do porównania liczby pobrań używać surowej **Liczby zdarzeń**, niezależnie od ustawienia sposobu zliczania kluczowych zdarzeń.

## Zakres i ograniczenia

To pomiar kliknięcia linku pobrania, a nie potwierdzenie zapisania całego pliku. Osoby bez zgody, z blokadą analityki oraz otwierające bezpośredni adres PDF nie są objęte tym pomiarem. Statystyki nie będą obejmować wszystkich rzeczywistych pobrań.

GA4 może dodatkowo wysyłać automatyczne `file_download`. W przygotowanym raporcie należy filtrować wyłącznie `report_download`; sumowanie obu nazw zawyżyłoby wyniki. Nie trzeba wyłączać automatycznego pomiaru innych plików.

Parametry nie zawierają imion, e-maili ani danych z formularzy. Nie dodawać takich danych do nazw plików, identyfikatorów ani adresów plików.

## Dokumentacja Google

- [Zdarzenia i parametry niestandardowe](https://developers.google.com/analytics/devguides/collection/ga4/event-parameters)
- [Wymiary i dane niestandardowe](https://support.google.com/analytics/answer/14240153?hl=en)
- [Automatyczny pomiar pobrań plików](https://support.google.com/analytics/answer/9216061?hl=en)
