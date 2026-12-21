// The school winter holidays the holiday pages are about (scripts/holidays.mjs, DEVELOPMENT.md "Holiday pages"): when
// each country's schools are off in the season, by region, with where it was checked. Set by hand once a year, when
// the ministries publish them (September). Each period's regions are named in the page's language where it has them,
// else in English.

/**
 * @typedef {{ from: string, to: string, regions: Record<string, string> }} Period
 * @typedef {{ periods: Period[], source: string | string[], checked: string, partial?: boolean }} CountryHolidays
 * @typedef {{ slug: string, home: string[], destinations: string[], indexed: boolean, title?: string, heading?: string }} HolidayPage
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
          nl: "Neder-Silezië, Silezië, Opole, Łódź, Subkarpaten, Podlachië",
          fr: "Basse-Silésie, Silésie, Opole, Łódź, Basses-Carpates, Podlachie",
          pl: "dolnośląskie, łódzkie, opolskie, podkarpackie, podlaskie, śląskie",
          de: "Niederschlesien, Schlesien, Oppeln, Łódź, Karpatenvorland, Podlachien",
          cs: "Dolnoslezské, Slezské, Opolské, Lodžské, Podkarpatské a Podleské vojvodství",
        },
      },
      {
        from: "2027-02-01",
        to: "2027-02-14",
        regions: {
          en: "Masovia, Pomerania, Lublin, Świętokrzyskie",
          nl: "Mazovië, Pommeren, Lublin, Świętokrzyskie",
          fr: "Mazovie, Poméranie, Lublin, Sainte-Croix",
          pl: "lubelskie, mazowieckie, pomorskie, świętokrzyskie",
          de: "Masowien, Pommern, Lublin, Heiligkreuz",
          cs: "Mazovské, Pomořské, Lublinské a Svatokřížské vojvodství",
        },
      },
      {
        from: "2027-02-15",
        to: "2027-02-28",
        regions: {
          en: "Lesser Poland, Greater Poland, Kuyavia-Pomerania, Lubusz, Warmia-Masuria, West Pomerania",
          nl: "Klein-Polen, Groot-Polen, Koejavië-Pommeren, Lubusz, Ermland-Mazurië, West-Pommeren",
          fr: "Petite-Pologne, Grande-Pologne, Couïavie-Poméranie, Lubusz, Varmie-Mazurie, Poméranie-Occidentale",
          pl: "kujawsko-pomorskie, lubuskie, małopolskie, warmińsko-mazurskie, wielkopolskie, zachodniopomorskie",
          de: "Kleinpolen, Großpolen, Kujawien-Pommern, Lebus, Ermland-Masuren, Westpommern",
          cs: "Malopolské, Velkopolské, Kujavsko-pomořské, Lubušské, Varmijsko-mazurské a Západopomořské vojvodství",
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
        regions: {
          en: "Liberec, Jablonec, Kladno, Jihlava…",
          nl: "Liberec, Jablonec nad Nisou, Kladno, Jihlava…",
          fr: "Liberec, Jablonec nad Nisou, Kladno, Jihlava…",
          de: "Liberec, Jablonec nad Nisou, Kladno, Jihlava…",
          cs: "Bruntál, Česká Lípa, Havlíčkův Brod, Jablonec nad Nisou, Jihlava, Kladno, Kolín, Kutná Hora, Liberec, Náchod, Pelhřimov, Písek, Semily, Třebíč, Žďár nad Sázavou",
          pl: "Liberec, Jabloniec nad Nysą, Kladno, Igława…",
        },
      },
      {
        from: "2027-02-08",
        to: "2027-02-14",
        regions: {
          en: "Olomouc, Opava, Ústí nad Labem…",
          nl: "Olomouc, Opava, Ústí nad Labem…",
          fr: "Olomouc, Opava, Ústí nad Labem…",
          de: "Olomouc, Opava, Ústí nad Labem…",
          cs: "Chomutov, Jeseník, Jičín, Mladá Boleslav, Most, Olomouc, Opava, Prachatice, Příbram, Rychnov nad Kněžnou, Strakonice, Šumperk, Tábor, Ústí nad Labem",
          pl: "Ołomuniec, Opawa, Uście nad Łabą…",
        },
      },
      {
        from: "2027-02-15",
        to: "2027-02-21",
        regions: {
          en: "České Budějovice, Pardubice, Ostrava…",
          nl: "České Budějovice, Pardubice, Ostrava…",
          fr: "České Budějovice, Pardubice, Ostrava…",
          de: "České Budějovice, Pardubice, Ostrava…",
          cs: "Benešov, Beroun, České Budějovice, Český Krumlov, Chrudim, Klatovy, Ostrava-město, Pardubice, Prostějov, Rokycany, Svitavy, Trutnov, Ústí nad Orlicí",
          pl: "Czeskie Budziejowice, Pardubice, Ostrawa…",
        },
      },
      {
        from: "2027-02-22",
        to: "2027-02-28",
        regions: {
          en: "Prague 1–5, Brno",
          nl: "Praag 1–5, Brno",
          fr: "Prague 1–5, Brno",
          de: "Prag 1–5, Brno",
          cs: "Praha 1–5, Blansko, Brno-město, Brno-venkov, Břeclav, Domažlice, Hodonín, Karviná, Louny, Tachov, Vyškov, Znojmo",
          pl: "Praga 1–5, Brno",
        },
      },
      {
        from: "2027-03-01",
        to: "2027-03-07",
        regions: {
          en: "Prague 6–10, Karlovy Vary…",
          nl: "Praag 6–10, Karlovy Vary…",
          fr: "Prague 6–10, Karlovy Vary…",
          de: "Prag 6–10, Karlsbad…",
          cs: "Praha 6–10, Cheb, Děčín, Frýdek-Místek, Jindřichův Hradec, Karlovy Vary, Litoměřice, Nymburk, Přerov, Sokolov",
          pl: "Praga 6–10, Karlowe Wary…",
        },
      },
      {
        from: "2027-03-08",
        to: "2027-03-14",
        regions: {
          en: "Plzeň, Hradec Králové, Zlín…",
          nl: "Plzeň, Hradec Králové, Zlín…",
          fr: "Plzeň, Hradec Králové, Zlín…",
          de: "Pilsen, Hradec Králové, Zlín…",
          cs: "Hradec Králové, Kroměříž, Mělník, Nový Jičín, Plzeň-jih, Plzeň-město, Plzeň-sever, Praha-východ, Praha-západ, Rakovník, Teplice, Uherské Hradiště, Vsetín, Zlín",
          pl: "Pilzno, Hradec Králové, Zlin…",
        },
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
          nl: "regio's Banská Bystrica, Žilina, Trenčín",
          fr: "régions de Banská Bystrica, Žilina et Trenčín",
          pl: "kraje bańskobystrzycki, żyliński i trenczyński",
          de: "Regionen Banská Bystrica, Žilina, Trenčín",
          cs: "Banskobystrický, Žilinský a Trenčínský kraj",
        },
      },
      {
        from: "2027-02-22",
        to: "2027-02-26",
        regions: {
          en: "Košice, Prešov regions",
          nl: "regio's Košice, Prešov",
          fr: "régions de Košice et Prešov",
          pl: "kraje koszycki i preszowski",
          de: "Regionen Košice, Prešov",
          cs: "Košický a Prešovský kraj",
        },
      },
      {
        from: "2027-03-01",
        to: "2027-03-05",
        regions: {
          en: "Bratislava, Nitra, Trnava regions",
          nl: "regio's Bratislava, Nitra, Trnava",
          fr: "régions de Bratislava, Nitra et Trnava",
          pl: "kraje bratysławski, nitrzański i trnawski",
          de: "Regionen Bratislava, Nitra, Trnava",
          cs: "Bratislavský, Nitranský a Trnavský kraj",
        },
      },
    ],
  },
  at: {
    source: "https://www.oesterreich.gv.at/de/themen/bildung_und_ausbildung/schulen/Seite.1100114",
    checked: "2026-12-21",
    periods: [
      {
        from: "2027-02-01",
        to: "2027-02-06",
        regions: {
          en: "Vienna, Lower Austria",
          nl: "Wenen, Neder-Oostenrijk",
          fr: "Vienne, Basse-Autriche",
          pl: "Wiedeń, Dolna Austria",
          de: "Wien, Niederösterreich",
          cs: "Vídeň, Dolní Rakousy",
        },
      },
      {
        from: "2027-02-08",
        to: "2027-02-13",
        regions: {
          en: "Burgenland, Carinthia",
          nl: "Burgenland, Karinthië",
          fr: "Burgenland, Carinthie",
          pl: "Burgenland, Karyntia",
          de: "Burgenland, Kärnten",
          cs: "Burgenland, Korutany",
        },
      },
      {
        from: "2027-02-15",
        to: "2027-02-20",
        regions: {
          en: "Upper Austria, Salzburg, Styria, Tyrol, Vorarlberg",
          nl: "Opper-Oostenrijk, Salzburg, Stiermarken, Tirol, Vorarlberg",
          fr: "Haute-Autriche, Salzbourg, Styrie, Tyrol, Vorarlberg",
          pl: "Górna Austria, Salzburg, Styria, Tyrol, Vorarlberg",
          de: "Oberösterreich, Salzburg, Steiermark, Tirol, Vorarlberg",
          cs: "Horní Rakousy, Salcbursko, Štýrsko, Tyrolsko, Vorarlbersko",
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
          nl: "Berlijn, Brandenburg, Saksen-Anhalt, Thüringen",
          fr: "Berlin, Brandebourg, Saxe-Anhalt, Thuringe",
          pl: "Berlin, Brandenburgia, Saksonia-Anhalt, Turyngia",
          de: "Berlin, Brandenburg, Sachsen-Anhalt, Thüringen",
          cs: "Berlín, Braniborsko, Sasko-Anhaltsko, Durynsko",
        },
      },
      {
        from: "2027-02-08",
        to: "2027-02-12",
        regions: {
          en: "Bavaria, Saarland",
          nl: "Beieren, Saarland",
          fr: "Bavière, Sarre",
          pl: "Bawaria, Saara",
          de: "Bayern, Saarland",
          cs: "Bavorsko, Sársko",
        },
      },
      {
        from: "2027-02-08",
        to: "2027-02-19",
        regions: {
          en: "Saxony, Mecklenburg-Vorpommern",
          nl: "Saksen, Mecklenburg-Voor-Pommeren",
          fr: "Saxe, Mecklembourg-Poméranie-Occidentale",
          pl: "Saksonia, Meklemburgia",
          de: "Sachsen, Mecklenburg-Vorpommern",
          cs: "Sasko, Meklenbursko-Přední Pomořansko",
        },
      },
    ],
  },
  ch: {
    // The cantons' dates from schulferien.org, Vaud's and Geneva's from the TCS (they're not there). Zurich, Bern,
    // Aargau, St. Gallen, Graubünden and some others leave them to each municipality or school.
    source: [
      "https://www.schulferien.org/schweiz/ferien/2027/",
      "https://www.tcs.ch/mam/Corporate-Communication/PDF/Info-Sheet/schulferien-2027.pdf",
    ],
    checked: "2026-12-21",
    partial: true,
    periods: [
      {
        from: "2027-01-30",
        to: "2027-02-14",
        regions: {
          en: "Lucerne, Nidwalden, Obwalden, Schaffhausen",
          nl: "Luzern, Nidwalden, Obwalden, Schaffhausen",
          fr: "Lucerne, Nidwald, Obwald, Schaffhouse",
          pl: "Lucerna, Nidwalden, Obwalden, Szafuza",
          de: "Luzern, Nidwalden, Obwalden, Schaffhausen",
          cs: "Lucern, Nidwalden, Obwalden, Schaffhausen",
        },
      },
      {
        from: "2027-02-01",
        to: "2027-02-07",
        regions: { en: "Thurgau", nl: "Thurgau", fr: "Thurgovie", pl: "Turgowia", de: "Thurgau", cs: "Thurgau" },
      },
      {
        from: "2027-02-06",
        to: "2027-02-14",
        regions: {
          en: "Vaud, Ticino",
          nl: "Vaud, Ticino",
          fr: "Vaud, Tessin",
          pl: "Vaud, Ticino",
          de: "Waadt, Tessin",
          cs: "Vaud, Ticino",
        },
      },
      {
        from: "2027-02-06",
        to: "2027-02-20",
        regions: {
          en: "Basel-Stadt",
          nl: "Basel-Stad",
          fr: "Bâle-Ville",
          pl: "Bazylea-Miasto",
          de: "Basel-Stadt",
          cs: "Basilej-město",
        },
      },
      {
        from: "2027-02-06",
        to: "2027-02-22",
        regions: {
          en: "Basel-Landschaft",
          nl: "Basel-Land",
          fr: "Bâle-Campagne",
          pl: "Bazylea-Okręg",
          de: "Basel-Landschaft",
          cs: "Basilej-venkov",
        },
      },
      {
        from: "2027-02-08",
        to: "2027-02-19",
        regions: { en: "Solothurn", nl: "Solothurn", fr: "Soleure", pl: "Solura", de: "Solothurn", cs: "Solothurn" },
      },
      {
        from: "2027-02-13",
        to: "2027-02-21",
        regions: { en: "Geneva", nl: "Genève", fr: "Genève", pl: "Genewa", de: "Genf", cs: "Ženeva" },
      },
      {
        from: "2027-02-15",
        to: "2027-02-19",
        regions: { en: "Jura", nl: "Jura", fr: "Jura", pl: "Jura", de: "Jura", cs: "Jura" },
      },
      {
        from: "2027-03-01",
        to: "2027-03-05",
        regions: {
          en: "Neuchâtel, Schwyz",
          nl: "Neuchâtel, Schwyz",
          fr: "Neuchâtel, Schwyz",
          pl: "Neuchâtel, Schwyz",
          de: "Neuenburg, Schwyz",
          cs: "Neuchâtel, Schwyz",
        },
      },
    ],
  },
  nl: {
    source: "https://www.rijksoverheid.nl/onderwerpen/schoolvakanties/voorjaarsvakantie/voorjaarsvakantie-2027",
    checked: "2026-12-21",
    periods: [
      {
        from: "2027-02-13",
        to: "2027-02-21",
        regions: {
          en: "south",
          nl: "regio zuid",
          fr: "région sud",
          pl: "region południowy",
          de: "Region Süd",
          cs: "region jih",
        },
      },
      {
        from: "2027-02-20",
        to: "2027-02-28",
        regions: {
          en: "north, central",
          nl: "regio's noord en midden",
          fr: "régions nord et centre",
          pl: "regiony północny i środkowy",
          de: "Regionen Nord und Mitte",
          cs: "regiony sever a střed",
        },
      },
    ],
  },
  be: {
    source: "https://schulferienplaner.de/nachbarland/belgien",
    checked: "2026-12-21",
    periods: [
      {
        from: "2027-02-08",
        to: "2027-02-14",
        regions: { en: "Flanders", nl: "Vlaanderen", fr: "Flandre", pl: "Flandria", de: "Flandern", cs: "Flandry" },
      },
      {
        from: "2027-02-22",
        to: "2027-03-07",
        regions: {
          en: "Wallonia, Brussels (French-speaking schools)",
          nl: "Wallonië, Brussel (Franstalige scholen)",
          fr: "Fédération Wallonie-Bruxelles (congé de détente)",
          pl: "Walonia i Bruksela (szkoły francuskojęzyczne)",
          de: "Wallonien, Brüssel (französischsprachige Schulen)",
          cs: "Valonsko a Brusel (frankofonní školy)",
        },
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
        regions: {
          en: "zone C (Paris, Toulouse, Montpellier)",
          nl: "zone C (Parijs, Toulouse, Montpellier)",
          fr: "zone C (Paris, Toulouse, Montpellier)",
          pl: "strefa C (Paryż, Tuluza, Montpellier)",
          de: "Zone C (Paris, Toulouse, Montpellier)",
          cs: "zóna C (Paříž, Toulouse, Montpellier)",
        },
      },
      {
        from: "2027-02-13",
        to: "2027-02-28",
        regions: {
          en: "zone A (Lyon, Grenoble, Bordeaux)",
          nl: "zone A (Lyon, Grenoble, Bordeaux)",
          fr: "zone A (Lyon, Grenoble, Bordeaux)",
          pl: "strefa A (Lyon, Grenoble, Bordeaux)",
          de: "Zone A (Lyon, Grenoble, Bordeaux)",
          cs: "zóna A (Lyon, Grenoble, Bordeaux)",
        },
      },
      {
        from: "2027-02-20",
        to: "2027-03-07",
        regions: {
          en: "zone B (Lille, Marseille, Nice, Strasbourg)",
          nl: "zone B (Rijsel, Marseille, Nice, Straatsburg)",
          fr: "zone B (Lille, Marseille, Nice, Strasbourg)",
          pl: "strefa B (Lille, Marsylia, Nicea, Strasburg)",
          de: "Zone B (Lille, Marseille, Nizza, Straßburg)",
          cs: "zóna B (Lille, Marseille, Nice, Štrasburk)",
        },
      },
    ],
  },
  gb: {
    source: "https://www.flight-delayed.com/en-gb/blog/2026/12/17/february-half-term-2027",
    checked: "2026-12-21",
    partial: true,
    periods: [
      {
        from: "2027-02-08",
        to: "2027-02-12",
        regions: { en: "Wales", nl: "Wales", fr: "pays de Galles", pl: "Walia", de: "Wales", cs: "Wales" },
      },
      {
        from: "2027-02-15",
        to: "2027-02-19",
        regions: {
          en: "England (most schools)",
          nl: "Engeland (de meeste scholen)",
          fr: "Angleterre (la plupart des écoles)",
          pl: "Anglia (większość szkół)",
          de: "England (die meisten Schulen)",
          cs: "Anglie (většina škol)",
        },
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
  de: { slug: "winterferien", home: ["de", "at", "ch"], destinations: ["at", "it", "ch", "fr", "de"], indexed: false },
  // The Czech dates are from a guide, not yet checked against the ministry's (MŠMT): check them before indexing.
  cs: { slug: "jarni-prazdniny", home: ["cz"], destinations: ["cz", "at", "it", "sk", "pl"], indexed: false },
  nl: { slug: "voorjaarsvakantie", home: ["nl", "be"], destinations: ["at", "fr", "it", "ch", "de"], indexed: false },
  fr: {
    slug: "vacances-d-hiver",
    home: ["fr", "be", "ch"],
    destinations: ["fr", "ch", "it", "ad", "at", "es"],
    indexed: false,
  },
  // English has no translation to name its holidays in: its page names the UK's own, half term.
  en: {
    slug: "half-term-skiing",
    home: ["gb"],
    destinations: ["fr", "at", "it", "ch", "ad"],
    indexed: false,
    title: "February half term {year} snow report: where is the snow?",
    heading: "February half term {year} in England and Wales",
  },
};
