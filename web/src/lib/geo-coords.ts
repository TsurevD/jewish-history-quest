export interface GeoPoint {
  lat: number;
  lng: number;
  regionGroup: "europe" | "mediterranean" | "americas" | "asia_oceania";
}

// Accurate coordinates for all historical birthplaces in batch_01 & batch_02 without modifying Layer 1
const CITY_COORDS: Array<[string, GeoPoint]> = [
  // Mediterranean, Middle East & North Africa
  ["александрия", { lat: 31.2001, lng: 29.9187, regionGroup: "mediterranean" }],
  ["иерусалим", { lat: 31.7683, lng: 35.2137, regionGroup: "mediterranean" }],
  ["иудея", { lat: 31.77, lng: 35.21, regionGroup: "mediterranean" }],
  ["галилея", { lat: 32.8, lng: 35.5, regionGroup: "mediterranean" }],
  ["зихрон-яаков", { lat: 32.5706, lng: 34.9517, regionGroup: "mediterranean" }],
  ["тель-авив", { lat: 32.0853, lng: 34.7818, regionGroup: "mediterranean" }],
  ["рамат-ган", { lat: 32.0684, lng: 34.8248, regionGroup: "mediterranean" }],
  ["хайфа", { lat: 32.794, lng: 34.9896, regionGroup: "mediterranean" }],
  ["маоза", { lat: 31.05, lng: 35.48, regionGroup: "mediterranean" }],
  ["тайма", { lat: 27.6299, lng: 38.5439, regionGroup: "mediterranean" }],
  ["наджд аль-валид", { lat: 13.5795, lng: 44.0209, regionGroup: "mediterranean" }],
  ["йемен", { lat: 15.3694, lng: 44.191, regionGroup: "mediterranean" }],
  ["нехардея", { lat: 33.35, lng: 43.78, regionGroup: "mediterranean" }],
  ["басра", { lat: 30.5085, lng: 47.7804, regionGroup: "mediterranean" }],
  ["багдад", { lat: 33.3152, lng: 44.3661, regionGroup: "mediterranean" }],
  ["мосул", { lat: 36.3489, lng: 43.1577, regionGroup: "mediterranean" }],
  ["константинополь", { lat: 41.0082, lng: 28.9784, regionGroup: "mediterranean" }],
  ["стамбул", { lat: 41.0082, lng: 28.9784, regionGroup: "mediterranean" }],
  ["эдирне", { lat: 41.6771, lng: 26.5557, regionGroup: "mediterranean" }],
  ["смирна", { lat: 38.4237, lng: 27.1428, regionGroup: "mediterranean" }],
  ["каир", { lat: 30.0444, lng: 31.2357, regionGroup: "mediterranean" }],
  ["египет", { lat: 30.05, lng: 31.23, regionGroup: "mediterranean" }],
  ["тунис", { lat: 36.8065, lng: 10.1815, regionGroup: "mediterranean" }],
  ["батна", { lat: 35.5559, lng: 6.1741, regionGroup: "mediterranean" }],
  ["фес", { lat: 34.0181, lng: -5.0078, regionGroup: "mediterranean" }],

  // Iberia & Italy
  ["хаэн", { lat: 37.7796, lng: -3.7849, regionGroup: "mediterranean" }],
  ["кордова", { lat: 37.8882, lng: -4.7794, regionGroup: "mediterranean" }],
  ["малага", { lat: 36.7213, lng: -4.4214, regionGroup: "mediterranean" }],
  ["барселона", { lat: 41.3874, lng: 2.1686, regionGroup: "mediterranean" }],
  ["тортоса", { lat: 40.8126, lng: 0.5214, regionGroup: "mediterranean" }],
  ["тудела", { lat: 42.0653, lng: -1.6067, regionGroup: "mediterranean" }],
  ["пальма-де-майорка", { lat: 39.5696, lng: 2.6502, regionGroup: "mediterranean" }],
  ["берланга", { lat: 38.2825, lng: -5.8292, regionGroup: "mediterranean" }],
  ["саламанка", { lat: 40.9701, lng: -5.6635, regionGroup: "europe" }],
  ["лиссабон", { lat: 38.7223, lng: -9.1393, regionGroup: "europe" }],
  ["каштелу-ди-види", { lat: 39.4167, lng: -7.45, regionGroup: "europe" }],
  ["португалия", { lat: 38.72, lng: -9.14, regionGroup: "europe" }],
  ["ория", { lat: 40.4979, lng: 17.6413, regionGroup: "mediterranean" }],
  ["рим", { lat: 41.9028, lng: 12.4964, regionGroup: "mediterranean" }],
  ["венеция", { lat: 45.4408, lng: 12.3155, regionGroup: "mediterranean" }],
  ["верона", { lat: 45.4384, lng: 10.9916, regionGroup: "mediterranean" }],
  ["мантуя", { lat: 45.1564, lng: 10.7914, regionGroup: "mediterranean" }],
  ["турин", { lat: 45.0703, lng: 7.6869, regionGroup: "europe" }],

  // Western & Northern Europe
  ["париж", { lat: 48.8566, lng: 2.3522, regionGroup: "europe" }],
  ["труа", { lat: 48.2973, lng: 4.0744, regionGroup: "europe" }],
  ["эпиналь", { lat: 48.1724, lng: 6.4494, regionGroup: "europe" }],
  ["арль", { lat: 43.6766, lng: 4.6278, regionGroup: "mediterranean" }],
  ["ним", { lat: 43.8367, lng: 4.3601, regionGroup: "mediterranean" }],
  ["баньоль-сюр-сез", { lat: 44.1624, lng: 4.6194, regionGroup: "europe" }],
  ["бонневуа", { lat: 49.5997, lng: 6.1408, regionGroup: "europe" }],
  ["амстердам", { lat: 52.3676, lng: 4.9041, regionGroup: "europe" }],
  ["лондон", { lat: 51.5072, lng: -0.1276, regionGroup: "europe" }],
  ["винчестер", { lat: 51.0632, lng: -1.308, regionGroup: "europe" }],
  ["англия", { lat: 51.5072, lng: -0.1276, regionGroup: "europe" }],

  // Central Europe (Germany, Austria, Czechia, Hungary, Poland, Balkans)
  ["вормс", { lat: 49.6341, lng: 8.3507, regionGroup: "europe" }],
  ["кёльн", { lat: 50.9375, lng: 6.9603, regionGroup: "europe" }],
  ["родальбен", { lat: 49.2403, lng: 7.6431, regionGroup: "europe" }],
  ["минден", { lat: 52.2895, lng: 8.9146, regionGroup: "europe" }],
  ["гамбург", { lat: 53.5511, lng: 9.9937, regionGroup: "europe" }],
  ["ганновер", { lat: 52.3759, lng: 9.732, regionGroup: "europe" }],
  ["линден", { lat: 52.366, lng: 9.713, regionGroup: "europe" }],
  ["дессау", { lat: 51.8386, lng: 12.2455, regionGroup: "europe" }],
  ["кассель", { lat: 51.3127, lng: 9.4797, regionGroup: "europe" }],
  ["буттенхайм", { lat: 49.802, lng: 11.032, regionGroup: "europe" }],
  ["эрланген", { lat: 49.5897, lng: 11.0119, regionGroup: "europe" }],
  ["ульм", { lat: 48.4011, lng: 9.9876, regionGroup: "europe" }],
  ["потсдам", { lat: 52.3906, lng: 13.0645, regionGroup: "europe" }],
  ["клётце", { lat: 52.626, lng: 11.163, regionGroup: "europe" }],
  ["кёнигсберг", { lat: 54.7104, lng: 20.4522, regionGroup: "europe" }],
  ["калининград", { lat: 54.7104, lng: 20.4522, regionGroup: "europe" }],
  ["бреслау", { lat: 51.1079, lng: 17.0385, regionGroup: "europe" }],
  ["оппельн", { lat: 50.6751, lng: 17.9213, regionGroup: "europe" }],
  ["штрелен", { lat: 50.781, lng: 17.068, regionGroup: "europe" }],
  ["тост", { lat: 50.454, lng: 18.5236, regionGroup: "europe" }],
  ["познань", { lat: 52.4064, lng: 16.9252, regionGroup: "europe" }],
  ["стрельно", { lat: 52.6295, lng: 18.1726, regionGroup: "europe" }],
  ["лешно", { lat: 51.8419, lng: 16.5749, regionGroup: "europe" }],
  ["лодзь", { lat: 51.7592, lng: 19.456, regionGroup: "europe" }],
  ["пётркув-трыбунальский", { lat: 51.4052, lng: 19.703, regionGroup: "europe" }],
  ["радзанув", { lat: 52.93, lng: 20.09, regionGroup: "europe" }],
  ["варшава", { lat: 52.2297, lng: 21.0122, regionGroup: "europe" }],
  ["белосток", { lat: 53.1325, lng: 23.1688, regionGroup: "europe" }],
  ["прага", { lat: 50.0755, lng: 14.4378, regionGroup: "europe" }],
  ["вена", { lat: 48.2082, lng: 16.3738, regionGroup: "europe" }],
  ["баден", { lat: 48.0069, lng: 16.2308, regionGroup: "europe" }],
  ["будапешт", { lat: 47.4979, lng: 19.0402, regionGroup: "europe" }],
  ["кестхей", { lat: 46.7655, lng: 17.2479, regionGroup: "europe" }],
  ["русе", { lat: 43.8356, lng: 25.9657, regionGroup: "europe" }],
  ["дыбовик", { lat: 43.65, lng: 28.05, regionGroup: "europe" }],
  ["галац", { lat: 45.4353, lng: 28.008, regionGroup: "europe" }],
  ["мойнешти", { lat: 46.4792, lng: 26.4867, regionGroup: "europe" }],

  // Eastern Europe & Baltics
  ["гродно", { lat: 53.6694, lng: 23.8131, regionGroup: "europe" }],
  ["безводное", { lat: 53.15, lng: 24.45, regionGroup: "europe" }],
  ["жуков борок", { lat: 53.46, lng: 26.48, regionGroup: "europe" }],
  ["минск", { lat: 53.9006, lng: 27.559, regionGroup: "europe" }],
  ["раков", { lat: 53.967, lng: 27.056, regionGroup: "europe" }],
  ["кретинга", { lat: 55.8888, lng: 21.2445, regionGroup: "europe" }],
  ["ковно", { lat: 54.8985, lng: 23.9036, regionGroup: "europe" }],
  ["кибарты", { lat: 54.6386, lng: 22.7632, regionGroup: "europe" }],
  ["либава", { lat: 56.5047, lng: 21.0108, regionGroup: "europe" }],
  ["рига", { lat: 56.9496, lng: 24.1052, regionGroup: "europe" }],
  ["санкт-петербург", { lat: 59.9343, lng: 30.3351, regionGroup: "europe" }],
  ["смоленск", { lat: 54.7818, lng: 32.0401, regionGroup: "europe" }],
  ["жолква", { lat: 50.0545, lng: 23.9722, regionGroup: "europe" }],
  ["черновцы", { lat: 48.2921, lng: 25.9358, regionGroup: "europe" }],
  ["староконстантинов", { lat: 49.7562, lng: 27.2214, regionGroup: "europe" }],
  ["проскуров", { lat: 49.4229, lng: 26.9871, regionGroup: "europe" }],
  ["ромны", { lat: 50.7428, lng: 33.4879, regionGroup: "europe" }],
  ["одесса", { lat: 46.4825, lng: 30.7233, regionGroup: "europe" }],
  ["выхватинцы", { lat: 47.656, lng: 28.978, regionGroup: "europe" }],
  ["новая прилука", { lat: 49.373, lng: 28.697, regionGroup: "europe" }],
  ["чечельник", { lat: 48.216, lng: 29.354, regionGroup: "europe" }],

  // Asia, Caucasus, Africa & Oceania
  ["баку", { lat: 40.4093, lng: 49.8671, regionGroup: "asia_oceania" }],
  ["тегеран", { lat: 35.6892, lng: 51.389, regionGroup: "asia_oceania" }],
  ["бомбей", { lat: 19.076, lng: 72.8777, regionGroup: "asia_oceania" }],
  ["пуна", { lat: 18.5204, lng: 73.8567, regionGroup: "asia_oceania" }],
  ["кочин", { lat: 9.9312, lng: 76.2673, regionGroup: "asia_oceania" }],
  ["калькутта", { lat: 22.5726, lng: 88.3639, regionGroup: "asia_oceania" }],
  ["кайфэн", { lat: 34.7972, lng: 114.3076, regionGroup: "asia_oceania" }],
  ["мельбурн", { lat: -37.8136, lng: 144.9631, regionGroup: "asia_oceania" }],
  ["спрингс", { lat: -26.2547, lng: 28.4428, regionGroup: "asia_oceania" }],
  ["джермистон", { lat: -26.2259, lng: 28.1708, regionGroup: "asia_oceania" }],

  // Americas & Caribbean
  ["нью-йорк", { lat: 40.7128, lng: -74.006, regionGroup: "americas" }],
  ["филадельфия", { lat: 39.9526, lng: -75.1652, regionGroup: "americas" }],
  ["провиденс", { lat: 41.824, lng: -71.4128, regionGroup: "americas" }],
  ["монреаль", { lat: 45.5017, lng: -73.5673, regionGroup: "americas" }],
  ["лексингтон", { lat: 42.4473, lng: -71.2245, regionGroup: "americas" }],
  ["колумбия", { lat: 38.9517, lng: -92.3341, regionGroup: "americas" }],
  ["денвер", { lat: 39.7392, lng: -104.9903, regionGroup: "americas" }],
  ["мехико", { lat: 19.4326, lng: -99.1332, regionGroup: "americas" }],
  ["шарлотта-амалия", { lat: 18.3419, lng: -64.9307, regionGroup: "americas" }],
  ["сент-томас", { lat: 18.3419, lng: -64.9307, regionGroup: "americas" }],

  // Broad country-level exact fallbacks
  ["италия", { lat: 42.5, lng: 12.5, regionGroup: "mediterranean" }],
];

export function resolveGeoPoint(birthPlace: string, countryRegion: string): GeoPoint {
  const bp = birthPlace.toLowerCase();
  // Match birthPlace first so migration destinations in countryRegion never override origin city
  for (const [key, pt] of CITY_COORDS) {
    if (bp.includes(key)) {
      return pt;
    }
  }
  const cr = countryRegion.toLowerCase();
  for (const [key, pt] of CITY_COORDS) {
    if (cr.includes(key)) {
      return pt;
    }
  }
  if (cr.includes("сша") || cr.includes("америка")) {
    return { lat: 40.7, lng: -74.0, regionGroup: "americas" };
  }
  if (cr.includes("израиль") || cr.includes("палестин")) {
    return { lat: 31.77, lng: 35.21, regionGroup: "mediterranean" };
  }
  return { lat: 48.8, lng: 14.0, regionGroup: "europe" };
}
