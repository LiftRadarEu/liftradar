// The school winter holidays the holiday pages are about (scripts/holidays.mjs, DEVELOPMENT.md "Holiday pages"): when
// each country's schools are off in the season, by region, with where it was checked. Set by hand once a year, when
// the ministries publish them (September). Each period's regions are named in the page's language where it has them,
// else in English.

/**
 * @typedef {{ from: string, to: string, regions: Record<string, string> }} Period
 * @typedef {{ periods: Period[], source: string, checked: string, partial?: boolean }} CountryHolidays
 * @typedef {{ slug: string, home: string[], destinations: string[], indexed: boolean }} HolidayPage
 */

// The season's year, as the pages' titles say it: the holidays of the winter that ends in it.
export const SEASON = 2027;

/** @type {Record<string, CountryHolidays>} */
export const HOLIDAYS = {
  pl: {
    source:
      "https://www.portaloswiatowy.pl/komunikaty-men-i-cke/ferie-zimowe-20262027-przypominamy-terminy-dla-wszystkich-wojewodztw-26395.html",
    checked: "2026-12-21",
    periods: [
      {
        from: "2027-01-18",
        to: "2027-01-31",
        regions: {
          en: "Lower Silesia, Silesia, Opole, Łódź, Subcarpathia, Podlasie",
          pl: "dolnośląskie, łódzkie, opolskie, podkarpackie, podlaskie, śląskie",
        },
      },
      {
        from: "2027-02-01",
        to: "2027-02-14",
        regions: {
          en: "Masovia, Pomerania, Lublin, Świętokrzyskie",
          pl: "lubelskie, mazowieckie, pomorskie, świętokrzyskie",
        },
      },
      {
        from: "2027-02-15",
        to: "2027-02-28",
        regions: {
          en: "Lesser Poland, Greater Poland, Kuyavia-Pomerania, Lubusz, Warmia-Masuria, West Pomerania",
          pl: "kujawsko-pomorskie, lubuskie, małopolskie, warmińsko-mazurskie, wielkopolskie, zachodniopomorskie",
        },
      },
    ],
  },
  cz: {
    source: "https://loudavymkrokem.cz/jarni-prazdniny-2027/",
    checked: "2026-12-21",
    periods: [
      {
        from: "2027-02-01",
        to: "2027-02-07",
        regions: { en: "Liberec, Jablonec, Kladno, Jihlava…", pl: "Liberec, Jabloniec nad Nysą, Kladno, Igława…" },
      },
      {
        from: "2027-02-08",
        to: "2027-02-14",
        regions: { en: "Olomouc, Opava, Ústí nad Labem…", pl: "Ołomuniec, Opawa, Uście nad Łabą…" },
      },
      {
        from: "2027-02-15",
        to: "2027-02-21",
        regions: { en: "České Budějovice, Pardubice, Ostrava…", pl: "Czeskie Budziejowice, Pardubice, Ostrawa…" },
      },
      { from: "2027-02-22", to: "2027-02-28", regions: { en: "Prague 1–5, Brno", pl: "Praga 1–5, Brno" } },
      {
        from: "2027-03-01",
        to: "2027-03-07",
        regions: { en: "Prague 6–10, Karlovy Vary…", pl: "Praga 6–10, Karlowe Wary…" },
      },
      {
        from: "2027-03-08",
        to: "2027-03-14",
        regions: { en: "Plzeň, Hradec Králové, Zlín…", pl: "Pilzno, Hradec Králové, Zlin…" },
      },
    ],
  },
  sk: {
    source:
      "https://www.startitup.sk/skolske-prazdniny-2026-2027-ziaci-ziskaju-den-volna-navyse-aj-predlzeny-vianocny-oddych-kompletny-kalendar/",
    checked: "2026-12-21",
    periods: [
      {
        from: "2027-02-15",
        to: "2027-02-19",
        regions: {
          en: "Banská Bystrica, Žilina, Trenčín regions",
          pl: "kraje bańskobystrzycki, żyliński i trenczyński",
        },
      },
      {
        from: "2027-02-22",
        to: "2027-02-26",
        regions: { en: "Košice, Prešov regions", pl: "kraje koszycki i preszowski" },
      },
      {
        from: "2027-03-01",
        to: "2027-03-05",
        regions: { en: "Bratislava, Nitra, Trnava regions", pl: "kraje bratysławski, nitrzański i trnawski" },
      },
    ],
  },
  at: {
    source: "https://www.oesterreich.gv.at/de/themen/bildung_und_ausbildung/schulen/Seite.1100114",
    checked: "2026-12-21",
    periods: [
      { from: "2027-02-01", to: "2027-02-06", regions: { en: "Vienna, Lower Austria", pl: "Wiedeń, Dolna Austria" } },
      { from: "2027-02-08", to: "2027-02-13", regions: { en: "Burgenland, Carinthia", pl: "Burgenland, Karyntia" } },
      {
        from: "2027-02-15",
        to: "2027-02-20",
        regions: {
          en: "Upper Austria, Salzburg, Styria, Tyrol, Vorarlberg",
          pl: "Górna Austria, Salzburg, Styria, Tyrol, Vorarlberg",
        },
      },
    ],
  },
  de: {
    source: "https://www.adac.de/news/reise-winterferien-fasching-2027/",
    checked: "2026-12-21",
    partial: true,
    periods: [
      {
        from: "2027-02-01",
        to: "2027-02-06",
        regions: {
          en: "Berlin, Brandenburg, Saxony-Anhalt, Thuringia",
          pl: "Berlin, Brandenburgia, Saksonia-Anhalt, Turyngia",
        },
      },
      { from: "2027-02-08", to: "2027-02-12", regions: { en: "Bavaria", pl: "Bawaria" } },
      {
        from: "2027-02-08",
        to: "2027-02-19",
        regions: { en: "Saxony, Mecklenburg-Vorpommern", pl: "Saksonia, Meklemburgia" },
      },
    ],
  },
  ch: {
    source: "https://www.tcs.ch/mam/Corporate-Communication/PDF/Info-Sheet/schulferien-2027.pdf",
    checked: "2026-12-21",
    partial: true,
    periods: [
      { from: "2027-02-06", to: "2027-02-14", regions: { en: "Vaud, Ticino", pl: "Vaud, Ticino" } },
      { from: "2027-02-06", to: "2027-02-20", regions: { en: "Basel", pl: "Bazylea" } },
      { from: "2027-02-13", to: "2027-02-21", regions: { en: "Geneva", pl: "Genewa" } },
    ],
  },
  nl: {
    source: "https://www.rijksoverheid.nl/onderwerpen/schoolvakanties/voorjaarsvakantie/voorjaarsvakantie-2027",
    checked: "2026-12-21",
    periods: [
      { from: "2027-02-13", to: "2027-02-21", regions: { en: "south", pl: "region południowy" } },
      { from: "2027-02-20", to: "2027-02-28", regions: { en: "north, middle", pl: "regiony północny i środkowy" } },
    ],
  },
  be: {
    source: "https://schulferienplaner.de/nachbarland/belgien",
    checked: "2026-12-21",
    periods: [
      { from: "2027-02-08", to: "2027-02-14", regions: { en: "Flanders", pl: "Flandria" } },
      {
        from: "2027-02-22",
        to: "2027-03-07",
        regions: { en: "Wallonia, Brussels (French)", pl: "Walonia i Bruksela (szkoły francuskojęzyczne)" },
      },
    ],
  },
  fr: {
    source: "https://www.onisep.fr/vacances-scolaires-2026-2027",
    checked: "2026-12-21",
    periods: [
      {
        from: "2027-02-06",
        to: "2027-02-21",
        regions: { en: "zone C (Paris, Toulouse, Montpellier)", pl: "strefa C (Paryż, Tuluza, Montpellier)" },
      },
      {
        from: "2027-02-13",
        to: "2027-02-28",
        regions: { en: "zone A (Lyon, Grenoble, Bordeaux)", pl: "strefa A (Lyon, Grenoble, Bordeaux)" },
      },
      {
        from: "2027-02-20",
        to: "2027-03-07",
        regions: {
          en: "zone B (Lille, Marseille, Nice, Strasbourg)",
          pl: "strefa B (Lille, Marsylia, Nicea, Strasburg)",
        },
      },
    ],
  },
  gb: {
    source: "https://www.flight-delayed.com/en-gb/blog/2026/12/17/february-half-term-2027",
    checked: "2026-12-21",
    periods: [
      { from: "2027-02-08", to: "2027-02-12", regions: { en: "Wales", pl: "Walia" } },
      {
        from: "2027-02-15",
        to: "2027-02-19",
        regions: { en: "England (most schools)", pl: "Anglia (większość szkół)" },
      },
    ],
  },
};

// The holiday page of each language: its address in the language's folder, the countries whose holidays it's about
// (home), the countries whose resorts it shows (destinations, in the order of its sections), and whether search engines
// may index it (not before someone other than its writer has read it through: DEVELOPMENT.md "Holiday pages"). A
// language without one has no holiday page.
/** @type {Record<string, HolidayPage>} */
export const HOLIDAY_PAGES = {
  pl: { slug: "ferie-zimowe", home: ["pl"], destinations: ["pl", "sk", "cz", "at", "it"], indexed: true },
};
