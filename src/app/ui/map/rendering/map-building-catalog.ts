export interface MapBuilding {
  readonly regionId: string;
  readonly imagePath: string;
  readonly offsetX: number;
  readonly offsetY: number;
}

export const MAP_BUILDING_ICON_SIZE_PX = 32;

export const MAP_BUILDINGS: readonly MapBuilding[] = [
  {
    regionId: "east-canada",
    imagePath: "assets/buildings/cn-tower.png",
    offsetX: 20,
    offsetY: 100,
  },
  {
    regionId: "great-britain",
    imagePath: "assets/buildings/great-britain.png",
    offsetX: 22,
    offsetY: 58,
  },
  {
    regionId: "norway-sweden",
    imagePath: "assets/buildings/borgund.png",
    offsetX: -20,
    offsetY: 40,
  },
  {
    regionId: "great-finland",
    imagePath: "assets/buildings/helsinki.png",
    offsetX: 20,
    offsetY: 50,
  },
  {
    regionId: "c-west-europe",
    imagePath: "assets/buildings/eiffel-tower.png",
    offsetX: -5,
    offsetY: -45,
  },
  {
    regionId: "c-east-europe",
    imagePath: "assets/buildings/berlin-central.png",
    offsetX: 24,
    offsetY: -34,
  },
  {
    regionId: "south-europe",
    imagePath: "assets/buildings/colosseum.png",
    offsetX: 16,
    offsetY: 34,
  },
  {
    regionId: "turkey-europe",
    imagePath: "assets/buildings/hagia-sophia.png",
    offsetX: 15,
    offsetY: -25,
  },
  {
    regionId: "north-usa",
    imagePath: "assets/buildings/statue-of-liberty.png",
    offsetX: 75,
    offsetY: 38,
  },
  {
    regionId: "center-russia",
    imagePath: "assets/buildings/kizhi.png",
    offsetX: 0,
    offsetY: 50,
  },
  {
    regionId: "north-china",
    imagePath: "assets/buildings/great-wall.png",
    offsetX: -25,
    offsetY: 16,
  },
  {
    regionId: "north-china",
    imagePath: "assets/buildings/beijing.png",
    offsetX: -10,
    offsetY: 60,
  },
  {
    regionId: "south-china",
    imagePath: "assets/buildings/angkor-wat.png",
    offsetX: -20,
    offsetY: -15,
  },
  {
    regionId: "north-korea",
    imagePath: "assets/buildings/gyeongbokgung.png",
    offsetX: 35,
    offsetY: 30,
  },
  {
    regionId: "great-japan",
    imagePath: "assets/buildings/himeji-castle.png",
    offsetX: -10,
    offsetY: 45,
  },
  {
    regionId: "great-india",
    imagePath: "assets/buildings/taj-mahal.png",
    offsetX: 30,
    offsetY: 40,
  },
  {
    regionId: "australia",
    imagePath: "assets/buildings/sydney-opera-house.png",
    offsetX: 35,
    offsetY: 0,
  },
  {
    regionId: "australia",
    imagePath: "assets/buildings/canberra.png",
    offsetX: -10,
    offsetY: -25,
  },
  {
    regionId: "neast-africa",
    imagePath: "assets/buildings/giza-pyramid.png",
    offsetX: 50,
    offsetY: 0,
  },
  {
    regionId: "middle-america",
    imagePath: "assets/buildings/chichen-itza.png",
    offsetX: 25,
    offsetY: 30,
  },
  {
    regionId: "east-samerica",
    imagePath: "assets/buildings/christ-the-redeemer.png",
    offsetX: 20,
    offsetY: -25,
  },
  {
    regionId: "west-africa",
    imagePath: "assets/buildings/great-mosque-djenne.png",
    offsetX: 80,
    offsetY: 15,
  },
  {
    regionId: "center-africa",
    imagePath: "assets/buildings/voortrekker-monument.png",
    offsetX: -50,
    offsetY: -30,
  },
  {
    regionId: "great-iran",
    imagePath: "assets/buildings/azadi-tower.png",
    offsetX: 20,
    offsetY: -40,
  },
  {
    regionId: "indonesia",
    imagePath: "assets/buildings/petronas-towers.png",
    offsetX: -60,
    offsetY: -20,
  },
  {
    regionId: "indonesia",
    imagePath: "assets/buildings/borobudur.png",
    offsetX: -25,
    offsetY: 0,
  },
  {
    regionId: "south-samerica",
    imagePath: "assets/buildings/buenos-aires.png",
    offsetX: 30,
    offsetY: -30,
  },
  {
    regionId: "center-arabia",
    imagePath: "assets/buildings/burj-al-mamlakah.png",
    offsetX: -50,
    offsetY: -5,
  },
  {
    regionId: "south-arabia",
    imagePath: "assets/buildings/dubai.png",
    offsetX: 50,
    offsetY: -20,
  },
  {
    regionId: "cuba-jamaica",
    imagePath: "assets/buildings/el-capitolio.png",
    offsetX: -20,
    offsetY: -10,
  },
  {
    regionId: "west-usa",
    imagePath: "assets/buildings/golden-gate.png",
    offsetX: 10,
    offsetY: 80,
  },
  {
    regionId: "east-china",
    imagePath: "assets/buildings/hong-kong.png",
    offsetX: 0,
    offsetY: 45,
  },
  {
    regionId: "north-samerica",
    imagePath: "assets/buildings/humboldt.png",
    offsetX: -20,
    offsetY: 0,
  },
  {
    regionId: "russia",
    imagePath: "assets/buildings/kremlin-russia.png",
    offsetX: -25,
    offsetY: -50,
  },
  {
    regionId: "west-samerica",
    imagePath: "assets/buildings/machu-picchu.png",
    offsetX: -10,
    offsetY: -20,
  },
  {
    regionId: "south-korea",
    imagePath: "assets/buildings/n-seoul-tower.png",
    offsetX: -25,
    offsetY: -20,
  },
  {
    regionId: "c-west-europe",
    imagePath: "assets/buildings/nato-headquarters.png",
    offsetX: 0,
    offsetY: -70,
  },
  {
    regionId: "balkan-europe",
    imagePath: "assets/buildings/parthenon.png",
    offsetX: 5,
    offsetY: -18,
  },
  {
    regionId: "south-usa",
    imagePath: "assets/buildings/pentagon.png",
    offsetX: 40,
    offsetY: -10,
  },
  {
    regionId: "west-europe",
    imagePath: "assets/buildings/sagrada-familia.png",
    offsetX: -20,
    offsetY: 0,
  },
  {
    regionId: "east-russia",
    imagePath: "assets/buildings/vladivostok.png",
    offsetX: 15,
    offsetY: 145,
  },
  {
    regionId: "south-usa",
    imagePath: "assets/buildings/white-house.png",
    offsetX: 8,
    offsetY: -20,
  },
  {
    regionId: "israel",
    imagePath: "assets/buildings/israel-dome.png",
    offsetX: 35,
    offsetY: 15,
  },
  {
    regionId: "cwest-russia",
    imagePath: "assets/buildings/st-petersburg.png",
    offsetX: -20,
    offsetY: -5,
  },
  {
    regionId: "east-europe",
    imagePath: "assets/buildings/east-europe-statue.png",
    offsetX: 50,
    offsetY: -15,
  },
  {
    regionId: "east-europe",
    imagePath: "assets/buildings/warsaw.png",
    offsetX: 5,
    offsetY: -45,
  },
];
