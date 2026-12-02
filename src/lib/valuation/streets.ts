import {
  normalizeAzText,
  toLocationSearchKey,
  type BakuDistrictSlug,
} from "@/lib/valuation/geography";

export interface StreetProfileDef {
  slug: string;
  labelAz: string;
  citySlug: "baki" | "xirdalan-abseron";
  districtSlug: BakuDistrictSlug | null;
  microDistrictSlug: string | null;
  aliases: string[];
  matchTokens: string[];
  priceMultiplier: number;
  tierNoteAz: string;
}

export interface StreetMatch extends StreetProfileDef {
  matchedAlias: string;
}

export const BAKU_STREET_PROFILES: readonly StreetProfileDef[] = [
  // --- SƏBAİL ---
  {
    slug: "neftciler-pr",
    labelAz: "Neftçilər prospekti (Bulvar)",
    citySlug: "baki",
    districtSlug: "sebail",
    microDistrictSlug: "iceriseher-bulvar",
    aliases: ["neftciler pr", "neftciler prospekti", "azneft meydani", "azneft"],
    matchTokens: ["neftciler pr", "azneft", "bulvar"],
    priceMultiplier: 1.15,
    tierNoteAz: "Bulvar birinci xətt və Azneft prestij dəhlizi",
  },
  {
    slug: "nizami-torqovi-kuc",
    labelAz: "Nizami küçəsi (Torqovı) / Xəqani",
    citySlug: "baki",
    districtSlug: "sebail",
    microDistrictSlug: "sahil-torqovi",
    aliases: ["nizami kuc", "nizami kucesi", "torqovi", "torgovaya", "xeqani", "khagani", "resul rza"],
    matchTokens: ["nizami kuc", "torqovi", "xeqani"],
    priceMultiplier: 1.12,
    tierNoteAz: "Tarixi mərkəz piyada zolağı",
  },
  {
    slug: "parlament-pr",
    labelAz: "Parlament prospekti / Şəhidlər xiyabanı",
    citySlug: "baki",
    districtSlug: "sebail",
    microDistrictSlug: "iceriseher-bulvar",
    aliases: ["parlament pr", "parlament prospekti", "sehidler xiyabani", "fexri xiyaban"],
    matchTokens: ["parlament"],
    priceMultiplier: 1.06,
    tierNoteAz: "Dağüstü park və Parlament panoramalı zolaq",
  },
  {
    slug: "mikayil-huseynov-bayil",
    labelAz: "Mikayıl Hüseynov / Bayıl bulvarı",
    citySlug: "baki",
    districtSlug: "sebail",
    microDistrictSlug: "bayil",
    aliases: ["mikayil huseynov", "bayil", "su idmani", "kristal bayil"],
    matchTokens: ["mikayil huseynov", "bayil"],
    priceMultiplier: 1.03,
    tierNoteAz: "Dənizkənarı Bayıl bulvarı xətti",
  },
  {
    slug: "badamdar-sas",
    labelAz: "Badamdar şosesi / 1-ci massiv",
    citySlug: "baki",
    districtSlug: "sebail",
    microDistrictSlug: "badamdar",
    aliases: ["badamdar sose", "badamdar sosesi", "badamdar", "qurd qapisi"],
    matchTokens: ["badamdar"],
    priceMultiplier: 0.98,
    tierNoteAz: "Badamdar mərkəzi yaşayış və villa massivi",
  },
  {
    slug: "20-ci-sahe",
    labelAz: "20-ci sahə / Bibiheybət",
    citySlug: "baki",
    districtSlug: "sebail",
    microDistrictSlug: "bayil",
    aliases: ["20 sahe", "20 ci sahe", "bibiheybet"],
    matchTokens: ["20 sahe", "bibiheybet"],
    priceMultiplier: 0.87,
    tierNoteAz: "Səbail rayonunun periferiya ərazisi",
  },

  // --- NƏSİMİ ---
  {
    slug: "port-baku-nizami",
    labelAz: "Port Baku / Üzeyir Hacıbəyli / Puşkin",
    citySlug: "baki",
    districtSlug: "nesimi",
    microDistrictSlug: "28-may",
    aliases: ["port baku", "uzeyir hacibeyli", "hacibeyov", "puskin", "dilara eliyeva", "28 may"],
    matchTokens: ["port baku", "uzeyir", "puskin", "dilara"],
    priceMultiplier: 1.15,
    tierNoteAz: "Premium işgüzar və lüks yaşayış dəhlizi",
  },
  {
    slug: "resid-behbudov",
    labelAz: "Rəşid Behbudov / Bülbül prospekti",
    citySlug: "baki",
    districtSlug: "nesimi",
    microDistrictSlug: "28-may",
    aliases: ["resid behbudov", "behbudov", "bulbul pr", "bulbul prospekti", "semed vurgun", "s vurgun"],
    matchTokens: ["behbudov", "bulbul", "vurgun"],
    priceMultiplier: 1.09,
    tierNoteAz: "Mərkəzi Nəsimi prestij küçələri",
  },
  {
    slug: "tbilisi-grand-hayat",
    labelAz: "Tbilisi prospekti / Grand Hayat",
    citySlug: "baki",
    districtSlug: "nesimi",
    microDistrictSlug: "20-yanvar",
    aliases: ["grand hayat", "tbilisi pr", "tbilisi prospekti", "chirag plaza", "cirag plaza"],
    matchTokens: ["grand hayat", "tbilisi"],
    priceMultiplier: 1.12,
    tierNoteAz: "Premium kompleks və Tbilisi pr. magistralları",
  },
  {
    slug: "azadliq-pr-nesimi",
    labelAz: "Azadlıq prospekti / Koala Park / Nəsimi bazarı",
    citySlug: "baki",
    districtSlug: "nesimi",
    microDistrictSlug: "28-may",
    aliases: ["azadliq pr", "azadliq prospekti", "koala park", "nesimi bazari", "koroglu parki", "travmatologiya"],
    matchTokens: ["azadliq", "koala", "nesimi bazari"],
    priceMultiplier: 1.06,
    tierNoteAz: "Nəsimi mərkəzi parklar və Azadlıq pr. zolağı",
  },
  {
    slug: "celil-memmedquluzade",
    labelAz: "Cəlil Məmmədquluzadə / Papanin / Olimpik Star",
    citySlug: "baki",
    districtSlug: "nesimi",
    microDistrictSlug: "memar-ecemi",
    aliases: ["celil memmedquluzade", "papanin", "olimpik star", "8 noyabr m", "nasirova"],
    matchTokens: ["memmedquluzade", "papanin", "olimpik"],
    priceMultiplier: 1.04,
    tierNoteAz: "8 Noyabr metrosu və Papanin inkişaf zonası",
  },
  {
    slug: "cavadxan-ecemi",
    labelAz: "Cavadxan küç. / 4–5-ci mikrorayon (Memar Əcəmi)",
    citySlug: "baki",
    districtSlug: "nesimi",
    microDistrictSlug: "memar-ecemi",
    aliases: ["cavadxan", "huseynbala eliyev", "asif meherremov", "memar ecemi", "3 mkr", "4 mkr", "5 mkr"],
    matchTokens: ["cavadxan", "ecemi", "meherremov"],
    priceMultiplier: 0.96,
    tierNoteAz: "Sıx mikrorayon yaşayış zonası",
  },

  // --- NƏRİMANOV ---
  {
    slug: "heydar-aliyev-merkezi",
    labelAz: "Heydər Əliyev Mərkəzi / Həsənoğlu / Təbriz küç.",
    citySlug: "baki",
    districtSlug: "nerimanov",
    microDistrictSlug: "neriman-nerimanov",
    aliases: ["heyder eliyev merkezi", "hesenoglu", "hasanoglu", "tebriz", "tabriz", "aga nemetulla", "whitestone"],
    matchTokens: ["hesenoglu", "tebriz", "nemetulla", "merkezi"],
    priceMultiplier: 1.1,
    tierNoteAz: "Heydər Əliyev Mərkəzi və elit yeni tikililər zonası",
  },
  {
    slug: "ataturk-genclik",
    labelAz: "Atatürk prospekti / Gənclik Mall / Ayna Sultanova",
    citySlug: "baki",
    districtSlug: "nerimanov",
    microDistrictSlug: "genclik",
    aliases: ["ataturk", "genclik mall", "ayna sultanova", "koroglu rehimov", "f xoyski", "xoyski"],
    matchTokens: ["ataturk", "genclik", "sultanova", "xoyski"],
    priceMultiplier: 1.07,
    tierNoteAz: "Gənclik metrosu və parkətrafı yüksək tələbatlı zolaq",
  },
  {
    slug: "hesen-eliyev-inqilab",
    labelAz: "Həsən Əliyev (İnqilab) / Kral / ASAN Xidmət",
    citySlug: "baki",
    districtSlug: "nerimanov",
    microDistrictSlug: "genclik",
    aliases: ["hesen eliyev", "hasan aliyev", "inqilab", "ingilab", "1 sayli asan"],
    matchTokens: ["hesen eliyev", "inqilab"],
    priceMultiplier: 1.05,
    tierNoteAz: "Həsən Əliyev prospekti boyunca mərkəzi dəhliz",
  },
  {
    slug: "montin-nerimanov",
    labelAz: "Montin qəsəbəsi / Nərimanov parkı",
    citySlug: "baki",
    districtSlug: "nerimanov",
    microDistrictSlug: "neriman-nerimanov",
    aliases: ["montin", "funda", "ehmed recebli", "recebli", "nerimanov parki"],
    matchTokens: ["montin", "recebli"],
    priceMultiplier: 0.96,
    tierNoteAz: "Montin və Ə. Rəcəbli sənaye/yaşayış keçid zonası",
  },
  {
    slug: "kesle-nerimanov",
    labelAz: "Keşlə / Çermet / Ziya Bünyadov kənarı",
    citySlug: "baki",
    districtSlug: "nerimanov",
    microDistrictSlug: "neriman-nerimanov",
    aliases: ["kesle", "keshle", "cermet", "ziya bunyadov", "dernegul sose"],
    matchTokens: ["kesle", "cermet", "bunyadov"],
    priceMultiplier: 0.88,
    tierNoteAz: "Nərimanovun sənaye və kənar yaşayış ərazisi",
  },

  // --- YASAMAL ---
  {
    slug: "huseyn-cavid-elmler",
    labelAz: "Hüseyn Cavid pr. / Zahid Xəlilov / Renessans Palace",
    citySlug: "baki",
    districtSlug: "yasamal",
    microDistrictSlug: "elmler-akademiyasi",
    aliases: [
      "huseyn cavid",
      "h cavid",
      "zahid xelilov",
      "bextiyar vahabzade",
      "renessans palace",
      "elmler akademiyasi",
      "landau",
    ],
    matchTokens: ["cavid", "xelilov", "renessans", "elmler"],
    priceMultiplier: 1.08,
    tierNoteAz: "Elmlər Akademiyası metrosu və H. Cavid prestij dəhlizi",
  },
  {
    slug: "statistika-nizami-yasamal",
    labelAz: "Statistika komitəsi / İnşaatçılar pr. / İzmir küç.",
    citySlug: "baki",
    districtSlug: "yasamal",
    microDistrictSlug: "nizami-m",
    aliases: ["statistika", "izmir kuc", "izmir kucesi", "insaatcilar pr", "hyatt", "naxcivani", "qis parki"],
    matchTokens: ["statistika", "izmir", "insaatcilar pr", "hyatt"],
    priceMultiplier: 1.07,
    tierNoteAz: "Statistika və Nizami m. sərhədində mərkəzi zona",
  },
  {
    slug: "melissa-park-20yanvar",
    labelAz: "Melissa Park / Həsən bəy Zərdabi / Şamaxinka",
    citySlug: "baki",
    districtSlug: "yasamal",
    microDistrictSlug: "20-yanvar",
    aliases: ["melissa park", "melisa park", "zerdabi", "hesen bey zerdabi", "samaxinka", "20 yanvar"],
    matchTokens: ["melissa", "zerdabi", "samaxinka"],
    priceMultiplier: 1.01,
    tierNoteAz: "20 Yanvar m. və Zərdabi pr. müasir komplekslər zonası",
  },
  {
    slug: "serifzade-insaatcilar",
    labelAz: "Şərifzadə küçəsi / İnşaatçılar m. / Mətbuat pr.",
    citySlug: "baki",
    districtSlug: "yasamal",
    microDistrictSlug: "insaatcilar",
    aliases: ["serifzade", "abbas mirze serifzade", "metbuat pr", "metbuat", "yasamal bazari", "tusi"],
    matchTokens: ["serifzade", "metbuat", "tusi"],
    priceMultiplier: 0.99,
    tierNoteAz: "İnşaatçılar metrosu əsas yaşayış xətti",
  },
  {
    slug: "esed-ehmedov-yeni-yasamal",
    labelAz: "Əsəd Əhmədov / Dadaş Bünyadzadə (Yeni Yasamal)",
    citySlug: "baki",
    districtSlug: "yasamal",
    microDistrictSlug: "yeni-yasamal",
    aliases: ["esed ehmedov", "asad ahmadov", "dadas bunyadzade", "bunyadzade", "mehemmed xiyabani", "xiyabani", "yeni yasamal", "bizim market"],
    matchTokens: ["esed ehmedov", "bunyadzade", "xiyabani", "yeni yasamal"],
    priceMultiplier: 0.94,
    tierNoteAz: "Yeni Yasamal kütləvi yeni tikililər massivi",
  },
  {
    slug: "mida-yasamal",
    labelAz: "MİDA Yasamal / Zefir Mall / Qanlı Göl",
    citySlug: "baki",
    districtSlug: "yasamal",
    microDistrictSlug: "yeni-yasamal",
    aliases: ["mida yasamal", "mida", "zefir mall", "qanli gol", "jasmin park"],
    matchTokens: ["mida", "zefir", "qanli gol"],
    priceMultiplier: 0.9,
    tierNoteAz: "Yasamal kənarı sosial və yeni yaşayış kompleksləri",
  },

  // --- XƏTAİ ---
  {
    slug: "merkezi-bulvar-ag-seher",
    labelAz: "Mərkəzi Bulvar küçəsi / Yaşıl Ada (Ağ Şəhər)",
    citySlug: "baki",
    districtSlug: "xetai",
    microDistrictSlug: "ag-seher",
    aliases: ["merkezi bulvar", "yasil ada", "ag seher", "white city", "fountains", "fevvareler meydani ag seher"],
    matchTokens: ["merkezi bulvar", "ag seher", "yasil ada"],
    priceMultiplier: 1.09,
    tierNoteAz: "Ağ Şəhər mərkəzi elit bulvar dəhlizi",
  },
  {
    slug: "afiyeddin-celilov-xetai",
    labelAz: "Afiyəddin Cəlilov / Yusif Səfərov / Xətai m.",
    citySlug: "baki",
    districtSlug: "xetai",
    microDistrictSlug: "xetai-m",
    aliases: ["afiyeddin celilov", "celilov", "yusif seferov", "seferov", "xetai metro", "demirci tower", "sevgililer parki", "suleyman vezirov"],
    matchTokens: ["celilov", "seferov", "vezirov", "xetai m"],
    priceMultiplier: 1.05,
    tierNoteAz: "Xətai metrosu ətrafı biznes və yaşayış zolağı",
  },
  {
    slug: "8-noyabr-xetai",
    labelAz: "8 Noyabr prospekti (keçmiş Nobel) / Nargilə",
    citySlug: "baki",
    districtSlug: "xetai",
    microDistrictSlug: "xetai-m",
    aliases: ["8 noyabr", "nobel pr", "nargile", "mavi seher", "blue city"],
    matchTokens: ["8 noyabr", "nobel", "nargile"],
    priceMultiplier: 0.96,
    tierNoteAz: "8 Noyabr prospekti boyu dəhliz",
  },
  {
    slug: "mehemmed-hadi-ehmedli",
    labelAz: "Məhəmməd Hadi / Sarayevo küç. (Əhmədli m.)",
    citySlug: "baki",
    districtSlug: "xetai",
    microDistrictSlug: "ehmedli",
    aliases: ["mehemmed hadi", "hadi kuc", "sarayevo", "ehmedli", "neapol", "telnov", "ukrayna dairesi"],
    matchTokens: ["hadi", "sarayevo", "neapol", "ukrayna"],
    priceMultiplier: 0.99,
    tierNoteAz: "Əhmədli metrosu yaxınlığı əsas yaşayış zolağı",
  },
  {
    slug: "gence-pr-xudu-memmedov",
    labelAz: "Gəncə prospekti / Xudu Məmmədov (Həzi Aslanov m.)",
    citySlug: "baki",
    districtSlug: "xetai",
    microDistrictSlug: "hezi-aslanov",
    aliases: ["gence pr", "gence prospekti", "xudu memmedov", "hezi aslanov", "sadliq", "movida"],
    matchTokens: ["gence pr", "xudu memmedov", "aslanov"],
    priceMultiplier: 0.96,
    tierNoteAz: "Həzi Aslanov və Gəncə pr. massivi",
  },
  {
    slug: "nzs-ehmedli-kenar",
    labelAz: "NZS / UPD / General Şıxlinski (kənar zolaq)",
    citySlug: "baki",
    districtSlug: "xetai",
    microDistrictSlug: "hezi-aslanov",
    aliases: ["nzs", "general sixlinski", "sixlinski", "upd", "sadiqcan"],
    matchTokens: ["nzs", "sixlinski", "upd"],
    priceMultiplier: 0.89,
    tierNoteAz: "Xətai rayonunun kənar yaşayış massivi",
  },

  // --- NİZAMİ ---
  {
    slug: "qara-qarayev-pr",
    labelAz: "Qara Qarayev prospekti / Özbəkistan küç.",
    citySlug: "baki",
    districtSlug: "nizami",
    microDistrictSlug: "qara-qarayev",
    aliases: ["qara qarayev pr", "qara qarayev", "ozbekistan kuc", "orbita", "panda", "bona dea"],
    matchTokens: ["qarayev", "ozbekistan", "bona dea"],
    priceMultiplier: 1.03,
    tierNoteAz: "Qara Qarayev m. ətrafı əsas prospekt",
  },
  {
    slug: "neftciler-rustemov",
    labelAz: "Rüstəm Rüstəmov / Naxçıvanski / Neftçilər m.",
    citySlug: "baki",
    districtSlug: "nizami",
    microDistrictSlug: "neftciler",
    aliases: ["rustem rustemov", "naxcivanski", "neftciler", "lotus", "interturan", "8 km", "8ci km"],
    matchTokens: ["rustemov", "naxcivanski", "neftciler", "8 km"],
    priceMultiplier: 0.99,
    tierNoteAz: "Neftçilər metrosu və 8-ci km ərazisi",
  },
  {
    slug: "xalqlar-babek",
    labelAz: "Babək prospekti / Bəhruz Nuriyev (Xalqlar m.)",
    citySlug: "baki",
    districtSlug: "nizami",
    microDistrictSlug: "xalqlar-dostlugu",
    aliases: ["behruz nuriyev", "babek pr", "babek prospekti", "xalqlar dostlugu", "siyaqut", "lacin ticaret"],
    matchTokens: ["nuriyev", "babek", "xalqlar"],
    priceMultiplier: 0.97,
    tierNoteAz: "Xalqlar Dostluğu və Babək pr. zonası",
  },
  {
    slug: "kesle-nizami-koroglu",
    labelAz: "Heydər Əliyev pr. / Koroğlu m. / Çobanzadə",
    citySlug: "baki",
    districtSlug: "nizami",
    microDistrictSlug: "koroglu",
    aliases: ["cobanzade", "bekir cobanzade", "koroglu", "heyder eliyev pr", "asan 3", "serhedci"],
    matchTokens: ["cobanzade", "koroglu"],
    priceMultiplier: 0.95,
    tierNoteAz: "Koroğlu və Çobanzadə prospekt ətrafı",
  },

  // --- BİNƏQƏDİ ---
  {
    slug: "azadliq-8mkr-cagi",
    labelAz: "Cəfər Xəndan / İbrahimpaşa Dadaşov (8-ci mkr, Azadlıq m.)",
    citySlug: "baki",
    districtSlug: "bineqedi",
    microDistrictSlug: "azadliq-7-8-mkr",
    aliases: ["cefer xendan", "ibrahimpasa dadasov", "8 mkr", "8ci mkr", "7 mkr", "azadliq m", "tenis akademiyasi", "oazis"],
    matchTokens: ["xendan", "dadasov", "8 mkr", "7 mkr"],
    priceMultiplier: 1.05,
    tierNoteAz: "7–8-ci mikrorayonlar və Azadlıq pr. metro zolağı",
  },
  {
    slug: "ss-axundov-dernegul",
    labelAz: "S.S. Axundov / Dərnəgül m. / Union Park",
    citySlug: "baki",
    districtSlug: "bineqedi",
    microDistrictSlug: "azadliq-7-8-mkr",
    aliases: ["s s axundov", "ss axundov", "suleyman sani axundov", "dernegul", "abideler", "kemale nermin"],
    matchTokens: ["axundov", "dernegul"],
    priceMultiplier: 1.01,
    tierNoteAz: "Dərnəgül metrosu və S.S. Axundov küçəsi",
  },
  {
    slug: "mir-celal-9mkr",
    labelAz: "Mir Cəlal küç. / 9-cu və 6-cı mikrorayonlar",
    citySlug: "baki",
    districtSlug: "bineqedi",
    microDistrictSlug: "azadliq-7-8-mkr",
    aliases: ["mir celal", "9 mkr", "9cu mkr", "6 mkr", "6ci mkr", "favourit market", "zelife eliyeva"],
    matchTokens: ["mir celal", "9 mkr", "6 mkr", "zerife"],
    priceMultiplier: 0.96,
    tierNoteAz: "6 və 9-cu mikrorayon yaşayış zonası",
  },
  {
    slug: "resulzade-vorovski",
    labelAz: "Vorovski / M.Ə. Rəsulzadə qəsəbəsi",
    citySlug: "baki",
    districtSlug: "bineqedi",
    microDistrictSlug: "azadliq-7-8-mkr",
    aliases: ["vorovski", "resulzade qes", "m e resulzade", "cefer cabbarli bineqedi"],
    matchTokens: ["vorovski", "resulzade"],
    priceMultiplier: 0.94,
    tierNoteAz: "Vorovski və Rəsulzadə massivi",
  },
  {
    slug: "bileceri-avtovagzal",
    labelAz: "Avtovağzal m. / Yehya Hüseynov (Biləcəri)",
    citySlug: "baki",
    districtSlug: "bineqedi",
    microDistrictSlug: "bileceri",
    aliases: ["yehya huseynov", "kristal bileceri", "bileceri", "avtovagzal", "ag saray"],
    matchTokens: ["bileceri", "avtovagzal", "yehya huseynov"],
    priceMultiplier: 0.97,
    tierNoteAz: "Biləcəri və Avtovağzal dəhlizi",
  },
  {
    slug: "bineqedi-sentral-sulutepe",
    labelAz: "Binəqədi qəsəbəsi / Sulutəpə / Xocasən",
    citySlug: "baki",
    districtSlug: "bineqedi",
    microDistrictSlug: "bileceri",
    aliases: ["sulutepe", "xocasen", "bineqedi qes", "gülüstan", "cicek qes"],
    matchTokens: ["sulutepe", "xocasen", "bineqedi qes"],
    priceMultiplier: 0.87,
    tierNoteAz: "Binəqədi kənar qəsəbə və həyət evi zonası",
  },

  // --- SABUNÇU ---
  {
    slug: "bakixanov-razin-aygun",
    labelAz: "Sakit Qocayev / Gənclik küç. / Aygün Mall (Bakıxanov)",
    citySlug: "baki",
    districtSlug: "sabuncu",
    microDistrictSlug: "bakixanov",
    aliases: ["sakit qocayev", "aygun mall", "aygun city", "bakixanov", "razin", "serq sarayi", "yaver eliyev"],
    matchTokens: ["bakixanov", "razin", "qocayev", "yaver eliyev"],
    priceMultiplier: 1.03,
    tierNoteAz: "Bakıxanov mərkəzi yaşayış zonası",
  },
  {
    slug: "nardaran-sea-breeze",
    labelAz: "Sea Breeze Resort / Nardaran sahili",
    citySlug: "baki",
    districtSlug: "sabuncu",
    microDistrictSlug: "nardaran",
    aliases: ["sea breeze", "seabreeze", "nardaran", "lehis baglari"],
    matchTokens: ["sea breeze", "nardaran", "lehis"],
    priceMultiplier: 1.08,
    tierNoteAz: "Kurort və sahilyanı premium kompleks zonası",
  },
  {
    slug: "zabrat-mastaga-sabuncu",
    labelAz: "Zabrat / Maştağa / Kürdəxanı / Pirşağı",
    citySlug: "baki",
    districtSlug: "sabuncu",
    microDistrictSlug: "zabrat-mastaga",
    aliases: ["zabrat", "mastaga", "kurdexani", "pirsagi", "bilgeh yolu"],
    matchTokens: ["zabrat", "mastaga", "kurdexani", "pirsagi"],
    priceMultiplier: 0.94,
    tierNoteAz: "Sabunçu şimal qəsəbələri",
  },

  // --- SURAXANI ---
  {
    slug: "yeni-gunesli-massivler",
    labelAz: "Yeni Günəşli (D, V, AB massivləri) / Ballı",
    citySlug: "baki",
    districtSlug: "suraxani",
    microDistrictSlug: "yeni-gunesli",
    aliases: ["yeni gunesli", "massiv d", "massiv v", "ab massivi", "gunesli", "samir ceferov"],
    matchTokens: ["gunesli", "massiv d", "massiv v", "samir ceferov"],
    priceMultiplier: 1.02,
    tierNoteAz: "Yeni Günəşli mərkəzi massivləri",
  },
  {
    slug: "qaraçuxur-suraxani",
    labelAz: "Qaraçuxur / Əmircan / Bülbülə",
    citySlug: "baki",
    districtSlug: "suraxani",
    microDistrictSlug: "yeni-gunesli",
    aliases: ["qaracuxur", "garachukhur", "emircan", "bulbule", "neftciler parki"],
    matchTokens: ["qaracuxur", "emircan", "bulbule"],
    priceMultiplier: 0.96,
    tierNoteAz: "Qaraçuxur və Əmircan yaşayış zolağı",
  },
  {
    slug: "hovsan-mida-suraxani",
    labelAz: "Hövsan qəsəbəsi / MİDA Hövsan / Zığ",
    citySlug: "baki",
    districtSlug: "suraxani",
    microDistrictSlug: "yeni-gunesli",
    aliases: ["hovsan", "mida hovsan", "zig", "bine qes", "dede qorqud"],
    matchTokens: ["hovsan", "zig"],
    priceMultiplier: 0.87,
    tierNoteAz: "Hövsan və Zığ cənub-şərq istiqaməti",
  },

  // --- XƏZƏR ---
  {
    slug: "merdekan-bravo-makaronnu",
    labelAz: "Mərdəkan mərkəzi / Bravo yolu / Sergey Yesenin",
    citySlug: "baki",
    districtSlug: "xezer",
    microDistrictSlug: "merdekan",
    aliases: ["merdekan", "yesenin", "makaronnu", "dalga arena", "bravo merdekan"],
    matchTokens: ["merdekan", "yesenin"],
    priceMultiplier: 1.04,
    tierNoteAz: "Mərdəkan elit villa və bağ dəhlizi",
  },
  {
    slug: "suvelan-qala-xezer",
    labelAz: "Şüvəlan / Şüvəlan Park / Qala",
    citySlug: "baki",
    districtSlug: "xezer",
    microDistrictSlug: "suvelan",
    aliases: ["suvelan", "suvelan park", "mayak suvelan", "qala qes"],
    matchTokens: ["suvelan", "mayak"],
    priceMultiplier: 1.0,
    tierNoteAz: "Şüvəlan bağ massivi",
  },
  {
    slug: "bilgeh-baglar",
    labelAz: "Bilgəh sahil yolu / Kardioloji sanatoriya",
    citySlug: "baki",
    districtSlug: "xezer",
    microDistrictSlug: "bilgeh",
    aliases: ["bilgeh", "jumeirah", "albaliliq", "visnovka"],
    matchTokens: ["bilgeh", "albaliliq", "visnovka"],
    priceMultiplier: 1.05,
    tierNoteAz: "Bilgəh kurort və sahilyanı bağ zolağı",
  },
  {
    slug: "bina-qesebesi-xezer",
    labelAz: "Binə qəsəbəsi / Atçılıq / Buzovna",
    citySlug: "baki",
    districtSlug: "xezer",
    microDistrictSlug: "suvelan",
    aliases: ["bine qes", "atciliq", "buzovna", "turkan", "zire"],
    matchTokens: ["atciliq", "buzovna", "turkan"],
    priceMultiplier: 0.9,
    tierNoteAz: "Buzovna və Binə qəsəbələri",
  },

  // --- QARADAĞ ---
  {
    slug: "lokbatan-bina-ticarət",
    labelAz: "Lökbatan mərkəzi / 28 May küç. (Qaradağ)",
    citySlug: "baki",
    districtSlug: "qaradag",
    microDistrictSlug: "lokbatan",
    aliases: ["lokbatan", "qobu park", "sederek", "bina ticaret"],
    matchTokens: ["lokbatan", "qobu"],
    priceMultiplier: 1.0,
    tierNoteAz: "Lökbatan inzibati mərkəzi",
  },
  {
    slug: "sahil-qes-alat",
    labelAz: "Sahil qəsəbəsi / Ələt / Müşfiqabad",
    citySlug: "baki",
    districtSlug: "qaradag",
    microDistrictSlug: "lokbatan",
    aliases: ["sahil qes", "sahil qesebesi", "elet", "musfiqabad", "sanqacal"],
    matchTokens: ["sahil qes", "elet", "musfiqabad"],
    priceMultiplier: 0.91,
    tierNoteAz: "Qaradağ rayonunun cənub qəsəbələri",
  },

  // --- XIRDALAN / ABŞERON & MASAZIR ---
  {
    slug: "xirdalan-heydar-aliyev-parki",
    labelAz: "Heydər Əliyev pr. / AAAF Park / Kristal Abşeron 1–2 (Xırdalan)",
    citySlug: "xirdalan-abseron",
    districtSlug: null,
    microDistrictSlug: null,
    aliases: ["aaaf park", "aaaf", "kristal abseron", "kristal 1", "kristal 2", "xirdalan heyder", "misir parki", "xirdalan merkez"],
    matchTokens: ["aaaf", "kristal", "xirdalan"],
    priceMultiplier: 1.04,
    tierNoteAz: "Xırdalan mərkəzi komplekslər zonası",
  },
  {
    slug: "masazir-qurtulus-93",
    labelAz: "Qurtuluş 93 / Yeni Bakı (Masazır)",
    citySlug: "xirdalan-abseron",
    districtSlug: null,
    microDistrictSlug: "masazir",
    aliases: ["qurtulus 93", "qurtulus", "yeni baki", "duz golu", "masazir", "eliasaga vahid"],
    matchTokens: ["qurtulus", "yeni baki", "masazir"],
    priceMultiplier: 0.99,
    tierNoteAz: "Masazırın əsas yaşayış kompleksləri",
  },
  {
    slug: "saray-ceyrabat-novxani",
    labelAz: "Saray / Mehdiabad / Novxanı / Məhəmmədli",
    citySlug: "xirdalan-abseron",
    districtSlug: null,
    microDistrictSlug: null,
    aliases: ["saray qes", "saray mtk", "mehdiabad", "novxani", "mehemmedli", "digah", "fatmayi", "goradil"],
    matchTokens: ["saray", "mehdiabad", "novxani", "mehemmedli", "goradil"],
    priceMultiplier: 0.93,
    tierNoteAz: "Abşeron şimal-qərb qəsəbələri",
  },
];

const NORMALIZED_STREET_LIST = BAKU_STREET_PROFILES.map((s) => ({
  profile: s,
  normalizedAliases: s.aliases
    .map((a) => ({
      raw: a,
      norm: normalizeAzText(a),
      searchKey: toLocationSearchKey(a),
    }))
    .sort((a, b) => b.norm.length - a.norm.length),
}));

function hasWholePhrase(haystack: string, phrase: string): boolean {
  if (!phrase) return false;
  return ` ${haystack} `.includes(` ${phrase} `);
}

export function resolveStreetProfile(
  rawText: string | null | undefined,
  districtSlug?: string | null,
): StreetMatch | null {
  if (!rawText || typeof rawText !== "string") return null;
  const trimmed = rawText.trim();
  if (trimmed.length < 3) return null;

  const norm = normalizeAzText(trimmed);
  const searchKey = toLocationSearchKey(trimmed);

  // Score matches so same-district & longest alias win deterministically
  let best: { match: StreetMatch; score: number } | null = null;

  for (const item of NORMALIZED_STREET_LIST) {
    for (const al of item.normalizedAliases) {
      const hitSearch =
        al.searchKey.length >= 3 && hasWholePhrase(searchKey, al.searchKey);
      const hitNorm =
        !hitSearch && al.norm.length >= 3 && hasWholePhrase(norm, al.norm);
      if (!hitSearch && !hitNorm) continue;

      const districtBonus =
        districtSlug && item.profile.districtSlug === districtSlug
          ? 200
          : districtSlug && item.profile.districtSlug
            ? -150
            : 20;
      const score = districtBonus + al.norm.length * 3 + (hitSearch ? 10 : 0);

      if (!best || score > best.score) {
        best = {
          match: {
            ...item.profile,
            matchedAlias: al.raw,
          },
          score,
        };
      }
    }
  }

  if (!best || best.score < 0) return null;
  return best.match;
}

const GENERIC_STREET_WORDS = new Set([
  "kuc",
  "kucesi",
  "pr",
  "prospekt",
  "prospekti",
  "metro",
  "metrosu",
  "m",
  "r",
  "rayonu",
  "qes",
  "qesebesi",
  "baki",
  "ev",
  "bina",
  "mtk",
  "yasayis",
  "kompleksi",
]);

export function extractStreetTokens(
  rawStreet: string | null | undefined,
  streetMatch?: StreetMatch | null,
): string[] {
  const tokens = new Set<string>();
  if (streetMatch) {
    for (const t of streetMatch.matchTokens) {
      const n = normalizeAzText(t);
      if (n.length >= 3) tokens.add(n);
    }
  }
  if (rawStreet) {
    const norm = normalizeAzText(rawStreet);
    for (const part of norm.split(" ")) {
      if (part.length >= 4 && !GENERIC_STREET_WORDS.has(part)) {
        tokens.add(part);
      }
    }
  }
  return Array.from(tokens);
}
