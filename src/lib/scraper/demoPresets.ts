export interface DemoListingPreset {
  id: string;
  labelAz: string;
  badgeAz: "Nümunə elan (demo)";
  portal: "bina.az" | "lalafo.az" | "tap.az" | "arenda.az";
  sourceUrl: string;
  descriptionAz: string;
  isFurnishedDefault: boolean;
  html: string;
}

export const DEMO_LISTING_PRESETS: readonly DemoListingPreset[] = [
  {
    id: "bina-ag-seher",
    labelAz: "Nümunə elan (demo): bina.az — Ağ Şəhər, 3 otaq (115 m²)",
    badgeAz: "Nümunə elan (demo)",
    portal: "bina.az",
    sourceUrl: "https://bina.az/items/demo-ag-seher-3otaq",
    descriptionAz:
      "Xətai r., Ağ Şəhər — Yeni tikili, 3 otaqlı, 115 m², Əla təmir, Çıxarış, 415 000 AZN",
    isFurnishedDefault: false,
    html: `<!doctype html>
<html lang="az">
<head>
  <meta charset="utf-8" />
  <title>Satılır 3 otaqlı yeni tikili, 115 m², Ağ Şəhər — bina.az</title>
  <meta property="og:title" content="Satılır 3 otaqlı yeni tikili, 115 m², Xətai, Ağ Şəhər" />
  <meta property="og:description" content="Bakı, Xətai rayonu, Ağ Şəhər. 3 otaqlı, 115 m², 7/12 mərtəbə, əla dizayner təmirli, Çıxarış (Kupça) var." />
</head>
<body>
  <main>
    <h1>Satılır 3 otaqlı yeni tikili, 115 m², Ağ Şəhər</h1>
    <div class="price">415 000 AZN</div>
    <ul class="parameters">
      <li>Kateqoriya: Yeni tikili</li>
      <li>Ünvan: Bakı, Xətai rayonu, Ağ Şəhər</li>
      <li>Sahə: 115 m²</li>
      <li>Otaq sayı: 3</li>
      <li>Mərtəbə: 7 / 12</li>
      <li>Çıxarış: var</li>
      <li>Təmir: əla təmir</li>
      <li>İpoteka: yararlı</li>
    </ul>
  </main>
</body>
</html>`,
  },
  {
    id: "lalafo-stalinka",
    labelAz: "Nümunə elan (demo): lalafo.az — Nəsimi / 28 May, Stalinka (85 m²)",
    badgeAz: "Nümunə elan (demo)",
    portal: "lalafo.az",
    sourceUrl: "https://lalafo.az/baku/ads/demo-nesimi-stalinka-85",
    descriptionAz:
      "Nəsimi r., 28 May m. — Köhnə tikili (Stalinka), 3 otaqlı, 85 m², Orta təmir, 245 000 AZN",
    isFurnishedDefault: false,
    html: `<!doctype html>
<html lang="az">
<head>
  <meta charset="utf-8" />
  <title>Satılır 3 otaqlı Stalinka, 85 m², 28 May — lalafo.az</title>
  <script type="application/ld+json">
    {
      "@context": "https://schema.org",
      "@type": "Product",
      "name": "Satılır 3 otaqlı köhnə tikili (Stalinka), 85 m², Nəsimi, 28 May m.",
      "offers": {
        "@type": "Offer",
        "price": 245000,
        "priceCurrency": "AZN"
      }
    }
  </script>
  <script id="__NEXT_DATA__" type="application/json">
    {
      "props": {
        "pageProps": {
          "ad": {
            "title": "Satılır 3 otaqlı köhnə tikili (Stalinka), 85 m², 28 May m.",
            "price": 245000,
            "currency": "AZN",
            "city": "Bakı",
            "district": "Nəsimi",
            "microDistrict": "28 May m.",
            "propertyType": "kohne_tikili",
            "rooms": 3,
            "area": 85,
            "floor": 3,
            "totalFloors": 5,
            "document": "cixaris",
            "repair": "orta"
          }
        }
      }
    }
  </script>
</head>
<body>
  <p>Bakı, Nəsimi rayonu, 28 May m., Stalinka layihəli 5 mərtəbəli binanın 3-cü mərtəbəsi, 85 m², orta təmir, Çıxarış var, 245 000 AZN.</p>
</body>
</html>`,
  },
  {
    id: "tap-masazir-esyali",
    labelAz: "Nümunə elan (demo): tap.az — Masazır, Əşyalı 2 otaq (62 m²)",
    badgeAz: "Nümunə elan (demo)",
    portal: "tap.az",
    sourceUrl: "https://tap.az/elanlar/dasinmaz-emlak/demo-masazir-62",
    descriptionAz:
      "Abşeron / Masazır — Yeni tikili, 2 otaqlı, 62 m², Əşyalı, Müqavilə, 86 000 AZN",
    isFurnishedDefault: true,
    html: `<!doctype html>
<html lang="az">
<head>
  <meta charset="utf-8" />
  <title>Satılır 2 otaqlı yeni tikili, 62 m², Masazır — tap.az</title>
  <meta property="og:title" content="Satılır 2 otaqlı əşyalı yeni tikili, 62 m², Masazır" />
</head>
<body>
  <div class="price-val">86 000 AZN</div>
  <table class="properties">
    <tr class="property"><td>Əmlak növü</td><td>Yeni tikili</td></tr>
    <tr class="property"><td>Ünvan</td><td>Abşeron, Masazır qəsəbəsi</td></tr>
    <tr class="property"><td>Otaq sayı</td><td>2</td></tr>
    <tr class="property"><td>Sahə</td><td>62 m²</td></tr>
    <tr class="property"><td>Mərtəbə</td><td>4/8</td></tr>
    <tr class="property"><td>Sənəd</td><td>Müqavilə</td></tr>
    <tr class="property"><td>Təmir</td><td>Yaxşı təmir</td></tr>
    <tr class="property"><td>Əşyalı</td><td>Bəli, tam əşyalı</td></tr>
  </table>
</body>
</html>`,
  },
  {
    id: "bina-nerimanov-overpriced",
    labelAz: "Nümunə elan (demo): bina.az — Nərimanov, Təmirsiz (Baha elan)",
    badgeAz: "Nümunə elan (demo)",
    portal: "bina.az",
    sourceUrl: "https://bina.az/items/demo-nerimanov-72-podmayak",
    descriptionAz:
      "Nərimanov r., Gənclik m. — Yeni tikili, 2 otaqlı, 72 m², Pod mayak, 245 000 AZN",
    isFurnishedDefault: false,
    html: `<!doctype html>
<html lang="az">
<head>
  <meta charset="utf-8" />
  <title>Satılır 2 otaqlı yeni tikili, 72 m², Nərimanov — bina.az</title>
  <meta property="og:title" content="Satılır 2 otaqlı yeni tikili, 72 m², Nərimanov, Gənclik m." />
  <meta property="og:description" content="Bakı, Nərimanov rayonu, Gənclik m. yaxınlığı. 2 otaqlı, 72 m², 11/16 mərtəbə, təmirsiz (pod mayak), Çıxarış var." />
</head>
<body>
  <div class="price">245 000 AZN</div>
  <ul class="parameters">
    <li>Kateqoriya: Yeni tikili</li>
    <li>Ünvan: Bakı, Nərimanov rayonu, Gənclik m.</li>
    <li>Sahə: 72 m²</li>
    <li>Otaq sayı: 2</li>
    <li>Mərtəbə: 11 / 16</li>
    <li>Çıxarış: var</li>
    <li>Təmir: təmirsiz (pod mayak)</li>
  </ul>
</body>
</html>`,
  },
  {
    id: "bina-yasamal-75kv-cixaris64",
    labelAz: "Nümunə elan (demo): Yasamal — Elanda 75 m², Çıxarışda 64 m² (Eyvan daxil)",
    badgeAz: "Nümunə elan (demo)",
    portal: "bina.az",
    sourceUrl: "https://bina.az/items/demo-yasamal-75-cixaris64",
    descriptionAz:
      "Yasamal r., İnşaatçılar m. — Yeni tikili, 2 otaqlı, Elanda 75 m² (Çıxarışda 64 m², eyvan 8 m²), 165 000 AZN",
    isFurnishedDefault: true,
    html: `<!doctype html>
<html lang="az">
<head>
  <meta charset="utf-8" />
  <title>Satılır 2 otaqlı yeni tikili, 75 m², Yasamal — bina.az</title>
  <meta property="og:title" content="Satılır 2 otaqlı yeni tikili, 75 m², Yasamal, İnşaatçılar m." />
  <meta property="og:description" content="Bakı, Yasamal rayonu, İnşaatçılar m. yaxınlığı. Elanda ümumi sahə 75 m², çıxarışda sahə 64 m², eyvan 8 m². Yaxşı təmirli, əşyalı, Çıxarış (Kupça) var." />
</head>
<body>
  <div class="price">165 000 AZN</div>
  <ul class="parameters">
    <li>Kateqoriya: Yeni tikili</li>
    <li>Ünvan: Bakı, Yasamal rayonu, İnşaatçılar m.</li>
    <li>Sahə: 75 m²</li>
    <li>Çıxarışda sahə: 64 m²</li>
    <li>Eyvan: 8 m²</li>
    <li>Otaq sayı: 2</li>
    <li>Mərtəbə: 8 / 16</li>
    <li>Çıxarış: var</li>
    <li>Təmir: yaxşı təmir</li>
    <li>Əşyalı: bəli</li>
  </ul>
</body>
</html>`,
  },
];

export function findDemoListingPreset(
  presetId: string,
): DemoListingPreset | undefined {
  return DEMO_LISTING_PRESETS.find((p) => p.id === presetId);
}
