/** Roads with small towns along them, in map units, kept away from borders, coasts and flags; checked against the region shapes. */
export const TOWN_ROADS: readonly (readonly (readonly [number, number])[])[] = [
  [[189, 74], [183, 50], [181, 25], [156, 0]],
  [[0, 105], [6, 126], [27, 147], [48, 168], [69, 178]],
  [[1132, 34], [1145, 53], [1150, 72], [1169, 92], [1189, 111], [1200, 130], [1200, 150], [1200, 170]],
  [[288, 121], [302, 139], [317, 158], [336, 167]],
  [[450, 52], [433, 69], [414, 81], [395, 81], [376, 98]],
  [[514, 39], [493, 36], [471, 45], [462, 67], [447, 89]],
  [[237, 263], [255, 276], [273, 294], [291, 312], [309, 326]],
  [[344, 166], [339, 184], [332, 203], [318, 222], [314, 240], [301, 259]],
  [[375, 116], [379, 138], [385, 159], [396, 181], [406, 203], [410, 225], [432, 241]],
  [[475, 103], [462, 122], [452, 141], [446, 160], [446, 179], [460, 198], [479, 212], [496, 231]],
  [[441, 298], [462, 277], [473, 256], [491, 236]],
  [[472, 298], [492, 288], [513, 287], [534, 292], [556, 292], [577, 302]],
  [[0, 220], [20, 224], [41, 225], [63, 234], [84, 222], [104, 201]],
  [[63, 321], [58, 303], [47, 285], [37, 267], [18, 255], [0, 239]],
  [[1079, 127], [1085, 108], [1090, 89], [1109, 70], [1116, 51], [1124, 32]],
  [[1200, 300], [1200, 279], [1200, 258], [1189, 237], [1168, 216], [1167, 196], [1177, 177]],
  [[1072, 522], [1058, 546], [1050, 571], [1048, 595], [1044, 620]],
  [[479, 58], [501, 64], [523, 64], [545, 60], [567, 37], [589, 31], [611, 34], [633, 38]],
  [[651, 0], [668, 7], [685, 24], [702, 41], [719, 58], [736, 75], [753, 92], [770, 109], [787, 126], [804, 142], [820, 159], [837, 171], [854, 179]],
  [[513, 87], [496, 106], [491, 126], [490, 145], [482, 165], [465, 185]],
  [[640, 51], [640, 70], [633, 90], [618, 110], [599, 131], [599, 151], [599, 171], [592, 191], [586, 211]],
  [[527, 178], [544, 193], [555, 213], [559, 233], [565, 253], [579, 273], [597, 290]],
  [[680, 152], [681, 176], [680, 201], [673, 225], [671, 249], [666, 273]],
  [[885, 208], [885, 188], [885, 167], [885, 146], [885, 126], [885, 104], [900, 84], [914, 63], [919, 42], [926, 21], [947, 0]],
  [[46, 407], [63, 394], [81, 380]],
  [[807, 262], [826, 249], [846, 249], [865, 233], [885, 227], [905, 218]],
  [[839, 222], [814, 220], [788, 215], [764, 212], [738, 204]],
  [[713, 212], [726, 233], [735, 254], [755, 276], [756, 297]],
  [[799, 262], [791, 284], [795, 307], [796, 330], [796, 353]],
  [[839, 314], [833, 337], [823, 360], [810, 383]],
  [[774, 406], [779, 379], [782, 352]],
  [[433, 592], [454, 590], [475, 575], [496, 572], [518, 560]],
  [[1178, 500], [1159, 506], [1148, 524], [1144, 543], [1133, 563]],
  [[710, 424], [709, 403], [709, 380], [699, 358], [688, 335]],
  [[943, 241], [941, 259], [946, 278], [940, 297], [921, 311], [903, 330]],
  [[956, 556], [932, 548], [908, 549], [883, 549], [859, 549]],
  [[1183, 559], [1165, 577], [1147, 588], [1128, 605]],
  [[528, 335], [549, 332], [571, 330], [594, 330]],
  [[531, 351], [547, 372], [568, 392], [588, 410]],
  [[606, 430], [618, 412], [628, 395]],
  [[406, 373], [384, 374], [363, 364], [341, 364], [320, 364], [298, 355]],
  [[518, 398], [499, 390], [479, 386], [459, 378], [439, 370]],
  [[39, 407], [51, 429], [73, 443], [95, 448]],
  [[72, 406], [95, 416], [118, 421], [140, 437], [163, 441], [186, 444]],
  [[62, 534], [85, 511], [101, 488], [103, 465]],
  [[236, 419], [256, 426], [274, 429], [293, 448], [313, 463], [332, 464], [352, 466], [371, 482], [391, 502]],
  [[584, 295], [603, 309], [623, 321], [642, 321], [661, 324], [681, 335]],
  [[580, 491], [572, 473], [554, 471], [535, 458], [517, 439], [498, 421], [479, 409]],
  [[538, 556], [519, 553], [500, 549], [481, 530], [462, 511], [442, 491], [423, 472], [407, 453]],
  [[894, 468], [920, 471], [946, 483]],
  [[843, 460], [828, 473], [813, 480]],
];

/** Flickering lights on top of the painted ones. */
export const CITY_LIGHTS_PER_LANDMARK = 14;
/** Painted windows of one city. */
export const CITY_WINDOWS = 230;
/** How finely a street is cut where it meets the water or the city's edge. */
export const STREET_STEPS = 60;
/** How far around a landmark its city reaches, in map units. */
export const CITY_RADIUS = { x: 17, y: 10 } as const;
/** The landmark's feet, below its center. */
export const CITY_OFFSET_Y = 11;
export const CITY_GLOW_ALPHA = 0.42;
/** How much of a city's light can be seen in full daylight. */
export const CITY_DAY_LEVEL = 0.1;
/** The painted streets of one city: its size in map units, with room for the glow around the outline. */
export const CITY_SPRITE = { width: 40, height: 25, pixelsPerUnit: 10 } as const;
/** How many of the roads' waypoints have a small town. */
export const TOWN_SHARE = 0.6;
export const CITY_COLORS = { glow: '#ffb35c', street: '#ffdf9e', lights: ['#ffd58a', '#fff0c8', '#ffbe66'] } as const;

/** Landmarks at night; sizes in map units. */
export const BUILDING_NIGHT = {
  haloReach: 5,
  haloColor: '#ffc873',
  haloAlpha: 0.85,
  shadeColor: '#040716',
  shadeAlpha: 0.6,
  floodlightColor: '#ffce85',
  floodlightAlpha: 0.6,
  pixelsPerUnit: 6,
} as const;

export type WeatherKind = 'sand' | 'snow' | 'mist';

export interface WeatherZone {
  readonly kind: WeatherKind;
  /** The middle of the zone and how far it reaches, in map units. */
  readonly x: number;
  readonly y: number;
  readonly radiusX: number;
  readonly radiusY: number;
  readonly particles: number;
}

export const WEATHER_ZONES: readonly WeatherZone[] = [
  { kind: 'sand', x: 362, y: 414, radiusX: 118, radiusY: 30, particles: 90 },
  { kind: 'snow', x: 765, y: 62, radiusX: 105, radiusY: 62, particles: 110 },
  { kind: 'snow', x: 590, y: 55, radiusX: 75, radiusY: 34, particles: 55 },
  { kind: 'snow', x: 905, y: 70, radiusX: 70, radiusY: 45, particles: 60 },
  { kind: 'snow', x: 178, y: 28, radiusX: 34, radiusY: 32, particles: 34 },
  { kind: 'snow', x: 100, y: 125, radiusX: 46, radiusY: 50, particles: 45 },
  { kind: 'snow', x: 1165, y: 75, radiusX: 36, radiusY: 42, particles: 34 },
  { kind: 'mist', x: 122, y: 432, radiusX: 52, radiusY: 20, particles: 9 },
  { kind: 'mist', x: 455, y: 505, radiusX: 58, radiusY: 32, particles: 10 },
  { kind: 'mist', x: 793, y: 395, radiusX: 22, radiusY: 28, particles: 5 },
];

export const WEATHER_COLORS = { sand: '#fffaf0', dust: '#80521c', snow: '#ffffff', mist: '#dfe9e4' } as const;
