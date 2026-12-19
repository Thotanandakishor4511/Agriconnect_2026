import { ADMIN_EMAIL, DEFAULT_LOW_STOCK_THRESHOLD, MOCK_OTP, DEMO_PASSWORD } from './constants';
import type {
  AgronomistVillage,
  AppNotification,
  Attendance,
  Brand,
  Category,
  CommissionLedgerEntry,
  CommissionRule,
  Consultation,
  Crop,
  CropProblem,
  CropSolution,
  CropStage,
  Farmer,
  FarmerCrop,
  FarmerQuery,
  Inventory,
  Order,
  OrderItem,
  OrderStatus,
  OrderStatusHistory,
  PaymentStatus,
  Product,
  ProductTag,
  ProductVariant,
  Profile,
  Season,
  StockLedgerEntry,
  Village,
  VisitReport,
  VisitSchedule,
} from './types';
import { addDays, getCurrentSeason, toDateKey } from './utils';

const U = (id: string, w = 1200) =>
  `https://images.unsplash.com/${id}?auto=format&fit=crop&w=${w}&q=80`;

/** Verified Unsplash agriculture imagery used across the demo dataset. */
export const IMG = {
  produce: U('photo-1610832958506-aa56368176cf'),
  spray: U('photo-1628352081506-83c43123ed6d'),
  fieldRows: U('photo-1563514227147-6d2ff665a6a0'),
  farmerField: U('photo-1589923188900-85dae523342b'),
  market: U('photo-1533900298318-6b8da08a523e'),
  sprinkler: U('photo-1515150144380-bca9f1650ed9'),
  tomato: U('photo-1607305387299-a3d9611cd469'),
  soil: U('photo-1585314062340-f1a5a7c9328d'),
  tractorWheat: U('photo-1530267981375-f0de937f5f13'),
  veggies: U('photo-1471193945509-9ad0617afabf'),
  seedlings: U('photo-1466692476868-aef1dfb1e735'),
  sprayAerial: U('photo-1615811361523-6bd03d7748e7'),
  watermelon: U('photo-1595475207225-428b62bda831'),
  wheat: U('photo-1574323347407-f5e1ad6d020b'),
  handsSeedlings: U('photo-1530836369250-ef72a3f5cda8'),
  vegBaskets: U('photo-1464226184884-fa280b87c399'),
  leaf: U('photo-1501004318641-b39e6451bec6'),
  harvest: U('photo-1605000797499-95a51c5269ae'),
  greenery: U('photo-1599940824399-b87987ceb72a'),
} as const;

export const DEMO_OTP = MOCK_OTP;
export const DEMO_USER_PASSWORD = DEMO_PASSWORD;

export interface DemoDb {
  profiles: Profile[];
  villages: Village[];
  agronomistVillages: AgronomistVillage[];
  farmers: Farmer[];
  farmerCrops: FarmerCrop[];
  categories: Category[];
  brands: Brand[];
  products: Product[];
  variants: ProductVariant[];
  productCrops: ProductTag[];
  productPests: ProductTag[];
  productDiseases: ProductTag[];
  inventory: Inventory[];
  stockLedger: StockLedgerEntry[];
  orders: Order[];
  orderItems: OrderItem[];
  orderHistory: OrderStatusHistory[];
  commissionRules: CommissionRule[];
  commissionLedger: CommissionLedgerEntry[];
  attendance: Attendance[];
  visitSchedules: VisitSchedule[];
  visitReports: VisitReport[];
  crops: Crop[];
  cropStages: CropStage[];
  cropProblems: CropProblem[];
  cropSolutions: CropSolution[];
  queries: FarmerQuery[];
  consultations: Consultation[];
  notifications: AppNotification[];
}

export interface SeedOrder {
  farmerId: string;
  source: 'farmer' | 'channel_partner' | 'agronomist';
  placedByProfileId: string;
  items: { variantId: string; qty: number }[];
  daysAgo: number;
  finalStatus: OrderStatus;
  paymentStatus?: PaymentStatus;
  note?: string;
}

export interface DemoSeed {
  db: DemoDb;
  seedOrders: SeedOrder[];
  credentials: { email: string; password: string; label: string; role: string }[];
}

const iso = (daysAgo: number, hour = 10, minute = 30): string => {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  d.setHours(hour, minute, 0, 0);
  return d.toISOString();
};

const atTime = (daysFromToday: number, hour: number, minute = 0): string => {
  const d = addDays(new Date(), daysFromToday);
  d.setHours(hour, minute, 0, 0);
  return d.toISOString();
};

const dayKey = (offset: number) => toDateKey(addDays(new Date(), offset));

export function createDemoSeed(): DemoSeed {
  const cur = getCurrentSeason();
  const prev = getCurrentSeason(addDays(new Date(), -200));
  const curSeason: Season = cur.season;
  const prevSeason: Season = prev.season;

  /* ── Profiles ─────────────────────────────────────────────── */
  const profiles: Profile[] = [
    { id: 'u-admin', role: 'admin', full_name: 'Priya Sharma', phone: '9800000000', email: ADMIN_EMAIL, avatar_url: null, is_active: true, language: 'en', created_at: iso(210) },
    { id: 'u-cp1', role: 'channel_partner', full_name: 'Rajesh Patil', phone: '9810000001', email: 'rajesh.cp@agriconnect.demo', avatar_url: null, is_active: true, language: 'mr', created_at: iso(190) },
    { id: 'u-cp2', role: 'channel_partner', full_name: 'Sunita Deshmukh', phone: '9810000002', email: 'sunita.cp@agriconnect.demo', avatar_url: null, is_active: true, language: 'mr', created_at: iso(185) },
    { id: 'u-agro1', role: 'agronomist', full_name: 'Dr. Anil Kulkarni', phone: '9820000001', email: 'anil.agro@agriconnect.demo', avatar_url: null, is_active: true, language: 'en', created_at: iso(180) },
    { id: 'u-f1', role: 'farmer', full_name: 'Ramesh Shinde', phone: '9830000001', email: 'ramesh.farmer@agriconnect.demo', avatar_url: null, is_active: true, language: 'mr', created_at: iso(150) },
    { id: 'u-f2', role: 'farmer', full_name: 'Kavita Jadhav', phone: '9830000002', email: 'kavita.farmer@agriconnect.demo', avatar_url: null, is_active: true, language: 'mr', created_at: iso(140) },
    { id: 'u-f3', role: 'farmer', full_name: 'Balu Pawar', phone: '9830000003', email: 'balu.farmer@agriconnect.demo', avatar_url: null, is_active: true, language: 'mr', created_at: iso(20) },
    { id: 'u-f4', role: 'farmer', full_name: 'Ganesh Bhosale', phone: '9830000004', email: 'ganesh.farmer@agriconnect.demo', avatar_url: null, is_active: false, language: 'mr', created_at: iso(130) },
    { id: 'u-f5', role: 'farmer', full_name: 'Santosh More', phone: '9830000005', email: 'santosh.farmer@agriconnect.demo', avatar_url: null, is_active: true, language: 'mr', created_at: iso(120) },
    { id: 'u-f6', role: 'farmer', full_name: 'Asha Kale', phone: '9830000006', email: 'asha.farmer@agriconnect.demo', avatar_url: null, is_active: true, language: 'mr', created_at: iso(110) },
    { id: 'u-f7', role: 'farmer', full_name: 'Vikram Pawar', phone: '9830000007', email: 'vikram.farmer@agriconnect.demo', avatar_url: null, is_active: true, language: 'mr', created_at: iso(14) },
    { id: 'u-f8', role: 'farmer', full_name: 'Meera Joshi', phone: '9830000008', email: 'meera.farmer@agriconnect.demo', avatar_url: null, is_active: true, language: 'mr', created_at: iso(100) },
  ];

  /* ── Villages (1 state, 2 districts, 4 talukas, 12 villages) ── */
  const villageRows: [string, string, string, string, string][] = [
    ['v01', 'Pimpalgaon', 'Niphad', 'Nashik', '422209'],
    ['v02', 'Ugaon', 'Niphad', 'Nashik', '422306'],
    ['v03', 'Vinchur', 'Niphad', 'Nashik', '422401'],
    ['v04', 'Dindori', 'Dindori', 'Nashik', '422202'],
    ['v05', 'Vani', 'Dindori', 'Nashik', '422203'],
    ['v06', 'Janori', 'Dindori', 'Nashik', '422207'],
    ['v07', 'Shirur', 'Shirur', 'Pune', '412210'],
    ['v08', 'Ranjangaon', 'Shirur', 'Pune', '412220'],
    ['v09', 'Koregaon Bhima', 'Shirur', 'Pune', '412216'],
    ['v10', 'Junnar', 'Junnar', 'Pune', '410504'],
    ['v11', 'Narayangaon', 'Junnar', 'Pune', '410504'],
    ['v12', 'Otur', 'Junnar', 'Pune', '412409'],
  ];
  const villages: Village[] = villageRows.map(([id, name, taluka, district, pincode], i) => ({
    id,
    name,
    taluka,
    district,
    state: 'Maharashtra',
    pincode,
    assigned_channel_partner_id: i < 6 ? 'u-cp1' : 'u-cp2',
    is_active: true,
  }));

  const agronomistVillages: AgronomistVillage[] = ['v01', 'v02', 'v03', 'v07', 'v08', 'v09'].map((village_id) => ({
    agronomist_id: 'u-agro1',
    village_id,
  }));

  /* ── Farmers ──────────────────────────────────────────────── */
  const villageCp = (villageId: string) => villages.find((v) => v.id === villageId)?.assigned_channel_partner_id ?? null;
  const villageAgro = (villageId: string) =>
    agronomistVillages.find((av) => av.village_id === villageId)?.agronomist_id ?? null;

  const farmerDefs: [string, string, string, string, string, string, boolean, number][] = [
    ['fm01', 'u-f1', 'v01', 'At Post Pimpalgaon, Gat No. 124, Niphad', '422209', 'Ramesh Shinde', true, 150],
    ['fm02', 'u-f2', 'v02', 'Ugaon Road, Near ZP School, Ugaon', '422306', 'Kavita Jadhav', true, 140],
    ['fm03', 'u-f3', 'v03', 'Vinchur Wine Park Road, Vinchur', '422401', 'Balu Pawar', true, 20],
    ['fm04', 'u-f4', 'v04', 'Dindori Market Road, Dindori', '422202', 'Ganesh Bhosale', false, 130],
    ['fm05', 'u-f5', 'v07', 'Gunjalwadi Road, Shirur', '412210', 'Santosh More', true, 120],
    ['fm06', 'u-f6', 'v08', 'Ranjangaon MIDC Road, Ranjangaon', '412220', 'Asha Kale', true, 110],
    ['fm07', 'u-f7', 'v09', 'Pune-Ahmednagar Highway, Koregaon Bhima', '412216', 'Vikram Pawar', true, 14],
    ['fm08', 'u-f8', 'v10', 'Junnar Bus Stand Road, Junnar', '410504', 'Meera Joshi', true, 100],
  ];
  const farmers: Farmer[] = farmerDefs.map(([id, profile_id, village_id, address, pincode, name, is_active, daysAgo]) => ({
    id,
    profile_id,
    village_id,
    channel_partner_id: villageCp(village_id),
    address,
    pincode,
    photo_url: `https://ui-avatars.com/api/?background=DCFCE7&color=166534&size=200&name=${encodeURIComponent(name)}`,
    is_active,
    created_at: iso(daysAgo),
  }));

  const farmerCrops: FarmerCrop[] = [
    { farmer_id: 'fm01', crop_id: 'cr01', season: prevSeason, year: prev.year },
    { farmer_id: 'fm01', crop_id: 'cr02', season: curSeason, year: cur.year },
    { farmer_id: 'fm01', crop_id: 'cr03', season: curSeason, year: cur.year },
    { farmer_id: 'fm02', crop_id: 'cr02', season: curSeason, year: cur.year },
    { farmer_id: 'fm02', crop_id: 'cr03', season: curSeason, year: cur.year },
    { farmer_id: 'fm03', crop_id: 'cr01', season: prevSeason, year: prev.year },
    { farmer_id: 'fm04', crop_id: 'cr03', season: curSeason, year: cur.year },
    { farmer_id: 'fm04', crop_id: 'cr02', season: curSeason, year: cur.year },
    { farmer_id: 'fm05', crop_id: 'cr03', season: curSeason, year: cur.year },
    { farmer_id: 'fm05', crop_id: 'cr01', season: prevSeason, year: prev.year },
    { farmer_id: 'fm06', crop_id: 'cr02', season: curSeason, year: cur.year },
    { farmer_id: 'fm06', crop_id: 'cr03', season: curSeason, year: cur.year },
    { farmer_id: 'fm07', crop_id: 'cr01', season: prevSeason, year: prev.year },
    { farmer_id: 'fm08', crop_id: 'cr02', season: curSeason, year: cur.year },
    { farmer_id: 'fm08', crop_id: 'cr03', season: curSeason, year: cur.year },
  ];

  /* ── Categories & brands ──────────────────────────────────── */
  const categories: Category[] = [
    { id: 'cat01', name: 'Fertilizers', parent_id: null },
    { id: 'cat02', name: 'Organic', parent_id: null },
    { id: 'cat03', name: 'Bio-Fertilizers', parent_id: null },
    { id: 'cat04', name: 'Insecticides', parent_id: null },
    { id: 'cat05', name: 'Fungicides', parent_id: null },
    { id: 'cat06', name: 'Herbicides', parent_id: null },
    { id: 'cat07', name: 'Micronutrients', parent_id: null },
    { id: 'cat08', name: 'PGR', parent_id: null },
    { id: 'cat09', name: 'Biostimulants', parent_id: null },
    { id: 'cat10', name: 'Organic Crop Protection', parent_id: 'cat02' },
  ];

  const brandDefs = [
    'IFFCO', 'Coromandel', 'Bayer', 'Syngenta', 'UPL', 'Tata Rallis', 'Godrej Agrovet', 'Biostadt',
  ];
  const brands: Brand[] = brandDefs.map((name, i) => ({
    id: `br${String(i + 1).padStart(2, '0')}`,
    name,
    logo_url: null,
  }));

  /* ── Products, variants, tags, inventory ──────────────────── */
  interface ProductDef {
    id: string;
    name: string;
    brand: string;
    category: string;
    description: string;
    composition: string;
    specifications: string;
    usage: string;
    dosage: string;
    images: string[];
    variants: [string, string, number, number][]; // id, pack, price, opening stock
    lowStock?: number;
    crops: string[];
    pests?: string[];
    diseases?: string[];
    isActive?: boolean;
  }

  const productDefs: ProductDef[] = [
    {
      id: 'pr01', name: 'Urea 46% N', brand: 'br01', category: 'cat01',
      description: 'High-analysis nitrogenous fertilizer that supplies 46% nitrogen for vigorous vegetative growth across cereals, cotton and vegetables.',
      composition: 'Nitrogen (N) 46% minimum (amide form)',
      specifications: 'Granular, free-flowing, moisture-proof packing · FCO certified',
      usage: 'Broadcast evenly in moist soil and incorporate lightly. Apply as split dose; avoid direct contact with seed or foliage.',
      dosage: '45 kg per acre as basal or top dressing',
      images: [IMG.fieldRows, IMG.soil],
      variants: [['var01a', '45 kg', 266, 320], ['var01b', '10 kg', 62, 85]],
      lowStock: 40,
      crops: ['Wheat', 'Cotton', 'Tomato'],
    },
    {
      id: 'pr02', name: 'DAP 18:46:0', brand: 'br02', category: 'cat01',
      description: 'Di-Ammonium Phosphate providing readily available phosphorus and nitrogen for strong root establishment at sowing.',
      composition: 'Nitrogen 18%, Available P2O5 46%',
      specifications: 'Granular · 50 kg HDPE bag',
      usage: 'Apply as basal dose at the time of sowing in a band 5 cm below and away from seed.',
      dosage: '50 kg per acre (basal)',
      images: [IMG.tractorWheat, IMG.fieldRows],
      variants: [['var02a', '50 kg', 1350, 150], ['var02b', '25 kg', 690, 40]],
      lowStock: 30,
      crops: ['Wheat', 'Cotton', 'Tomato'],
    },
    {
      id: 'pr03', name: 'Muriate of Potash (MOP)', brand: 'br01', category: 'cat01',
      description: 'Potassic fertilizer that improves grain filling, boll retention and disease tolerance in crops.',
      composition: 'Water soluble K2O 60% minimum',
      specifications: 'Granular · 50 kg bag',
      usage: 'Mix with soil at sowing or apply as top dressing before irrigation.',
      dosage: '25–30 kg per acre',
      images: [IMG.farmerField, IMG.harvest],
      variants: [['var03a', '50 kg', 1700, 90]],
      crops: ['Wheat', 'Cotton', 'Tomato'],
    },
    {
      id: 'pr04', name: 'NPK 19:19:19 Water Soluble', brand: 'br02', category: 'cat01',
      description: 'Balanced 100% water-soluble NPK complex ideal for fertigation and foliar sprays at critical growth stages.',
      composition: 'N 19%, P2O5 19%, K2O 19% · fully water soluble',
      specifications: 'Crystalline powder · 1 kg / 5 kg pouch',
      usage: 'Dissolve in water and apply through drip or as foliar spray during flowering and fruit/grain filling.',
      dosage: '5 kg per acre via fertigation; 0.5% foliar spray',
      images: [IMG.sprinkler, IMG.fieldRows],
      variants: [['var04a', '1 kg', 180, 140], ['var04b', '5 kg', 850, 70]],
      lowStock: 25,
      crops: ['Cotton', 'Tomato', 'Wheat'],
    },
    {
      id: 'pr05', name: 'Vermicompost Organic Manure', brand: 'br07', category: 'cat02',
      description: 'Enriched vermicompost that improves soil organic carbon, water holding capacity and beneficial microbial activity.',
      composition: 'Organic carbon ≥ 18%, N 1.5%, P 0.8%, K 1.2%, humic substances',
      specifications: 'Fine crumbly texture, sieved · moisture 25–30%',
      usage: 'Mix thoroughly with soil before sowing or apply around the root zone with irrigation.',
      dosage: '200 kg per acre for vegetables; 4 bags per acre for field crops',
      images: [IMG.soil, IMG.handsSeedlings],
      variants: [['var05a', '5 kg', 199, 110], ['var05b', '25 kg', 699, 48]],
      lowStock: 20,
      crops: ['Tomato', 'Wheat', 'Cotton'],
    },
    {
      id: 'pr06', name: 'Neem Cake Organic', brand: 'br06', category: 'cat02',
      description: 'Cold-pressed neem cake with natural azadirachtin that enriches soil and suppresses soil-borne nematodes.',
      composition: 'Azadirachtin 300–500 ppm, N 5%, P 1%, K 1.4%',
      specifications: 'Powder / granules · 5 kg & 20 kg packs',
      usage: 'Incorporate into soil 10–15 days before sowing or mix with FYM.',
      dosage: '40 kg per acre',
      images: [IMG.seedlings, IMG.leaf],
      variants: [['var06a', '5 kg', 299, 55], ['var06b', '20 kg', 999, 26]],
      lowStock: 15,
      crops: ['Cotton', 'Tomato'],
      pests: ['Nematodes'],
    },
    {
      id: 'pr07', name: 'Azotobacter Bio-Fertilizer', brand: 'br08', category: 'cat03',
      description: 'Free-living nitrogen-fixing bio-fertilizer that reduces chemical nitrogen requirement by 15–20%.',
      composition: 'Azotobacter chroococcum 1×10⁸ CFU/ml (liquid)',
      specifications: 'Liquid formulation · 500 g / 1 L',
      usage: 'Treat seeds or apply as soil drench near root zone in the evening.',
      dosage: '500 g per acre seed treatment; 1 L per acre soil application',
      images: [IMG.handsSeedlings, IMG.seedlings],
      variants: [['var07a', '500 g', 180, 65], ['var07b', '1 L', 320, 44]],
      lowStock: 15,
      crops: ['Wheat', 'Cotton', 'Tomato'],
    },
    {
      id: 'pr08', name: 'Rhizobium Bio-Fertilizer', brand: 'br08', category: 'cat03',
      description: 'Symbiotic nitrogen-fixing culture for pulses and oilseeds; improves nodulation and root vigour.',
      composition: 'Rhizobium spp. 1×10⁸ CFU/g (carrier based)',
      specifications: 'Powder · 200 g pouch',
      usage: 'Mix with 10 kg seed using jaggery solution and shade-dry before sowing.',
      dosage: '200 g per 10 kg seed',
      images: [IMG.leaf, IMG.greenery],
      variants: [['var08a', '200 g', 120, 80]],
      crops: ['Wheat', 'Cotton'],
    },
    {
      id: 'pr09', name: 'Imidacloprid 17.8% SL', brand: 'br03', category: 'cat04',
      description: 'Systemic insecticide for effective control of sucking pests such as aphids, jassids and whitefly.',
      composition: 'Imidacloprid 17.8% w/w SL',
      specifications: 'Liquid · 100 ml & 250 ml bottle',
      usage: 'Foliar spray with 200 L water per acre. Observe 7-day pre-harvest interval. Do not spray during bee activity.',
      dosage: '100 ml per acre',
      images: [IMG.spray, IMG.sprayAerial],
      variants: [['var09a', '100 ml', 210, 75], ['var09b', '250 ml', 460, 16]],
      lowStock: 20,
      crops: ['Cotton', 'Tomato'],
      pests: ['Aphids', 'Jassids', 'Whitefly'],
    },
    {
      id: 'pr10', name: 'Chlorpyrifos 20% EC', brand: 'br06', category: 'cat04',
      description: 'Broad-spectrum contact and stomach poison insecticide for bollworms, termites and stem borers.',
      composition: 'Chlorpyrifos 20% w/w EC',
      specifications: 'Emulsifiable concentrate · 250 ml & 1 L',
      usage: 'Spray in 200 L water per acre or apply with irrigation for termite control.',
      dosage: '250 ml per acre (400 ml for termites)',
      images: [IMG.sprayAerial, IMG.spray],
      variants: [['var10a', '250 ml', 190, 95], ['var10b', '1 L', 620, 38]],
      lowStock: 20,
      crops: ['Cotton', 'Tomato', 'Wheat'],
      pests: ['Bollworms', 'Termites', 'Stem borer'],
    },
    {
      id: 'pr11', name: 'Emamectin Benzoate 5% SG', brand: 'br04', category: 'cat04',
      description: 'High-efficacy larvicide for lepidopteran pests including fruit borer, bollworm and leaf miner.',
      composition: 'Emamectin Benzoate 5% w/w SG',
      specifications: 'Water soluble granules · 100 g pouch',
      usage: 'Spray at 10–14 day intervals when pest crosses economic threshold level.',
      dosage: '100 g per acre in 200 L water',
      images: [IMG.harvest, IMG.fieldRows],
      variants: [['var11a', '100 g', 340, 0]],
      crops: ['Cotton', 'Tomato'],
      pests: ['Bollworm', 'Fruit borer', 'Leaf miner'],
    },
    {
      id: 'pr12', name: 'Mancozeb 75% WP', brand: 'br05', category: 'cat05',
      description: 'Protective contact fungicide used for early blight, late blight and downy mildew management.',
      composition: 'Mancozeb 75% w/w WP',
      specifications: 'Wettable powder · 500 g & 1 kg',
      usage: 'Foliar spray as protective cover before disease onset; repeat at 10-day intervals.',
      dosage: '500 g per acre',
      images: [IMG.spray, IMG.sprinkler],
      variants: [['var12a', '500 g', 310, 62], ['var12b', '1 kg', 560, 18]],
      lowStock: 20,
      crops: ['Tomato', 'Wheat'],
      diseases: ['Early blight', 'Late blight', 'Downy mildew'],
    },
    {
      id: 'pr13', name: 'Carbendazim 50% WP', brand: 'br03', category: 'cat05',
      description: 'Systemic fungicide for wilt, anthracnose and powdery mildew; also used as seed treatment.',
      composition: 'Carbendazim 50% w/w WP',
      specifications: 'Wettable powder · 250 g pouch',
      usage: 'Foliar spray or soil drench; seed treatment at 2 g per kg seed.',
      dosage: '250 g per acre',
      images: [IMG.sprinkler, IMG.tomato],
      variants: [['var13a', '250 g', 240, 70]],
      crops: ['Tomato', 'Wheat', 'Cotton'],
      diseases: ['Wilt', 'Anthracnose', 'Powdery mildew'],
    },
    {
      id: 'pr14', name: 'Tebuconazole 25.9% EC', brand: 'br04', category: 'cat05',
      description: 'Triazole fungicide with curative action against rust, leaf spot and sheath blight.',
      composition: 'Tebuconazole 25.9% w/w EC',
      specifications: 'Emulsifiable concentrate · 250 ml bottle',
      usage: 'Foliar spray at first appearance of disease symptoms; repeat after 15 days if needed.',
      dosage: '250 ml per acre',
      images: [IMG.sprayAerial, IMG.tractorWheat],
      variants: [['var14a', '250 ml', 520, 12]],
      lowStock: 20,
      crops: ['Cotton', 'Wheat'],
      diseases: ['Rust', 'Leaf spot', 'Sheath blight'],
    },
    {
      id: 'pr15', name: 'Glyphosate 41% SL', brand: 'br07', category: 'cat06',
      description: 'Non-selective systemic herbicide for control of annual and perennial weeds in non-crop areas and as directed spray.',
      composition: 'Glyphosate 41% w/w SL (isopropylamine salt)',
      specifications: 'Soluble liquid · 500 ml & 1 L',
      usage: 'Directed spray on weeds only; use protective nozzle hood to avoid drift onto crop foliage.',
      dosage: '1.5 L per acre in 200 L water',
      images: [IMG.tractorWheat, IMG.fieldRows],
      variants: [['var15a', '500 ml', 280, 58], ['var15b', '1 L', 480, 42]],
      crops: ['Cotton'],
    },
    {
      id: 'pr16', name: 'Pendimethalin 30% EC', brand: 'br06', category: 'cat06',
      description: 'Selective pre-emergence herbicide controlling annual grasses and broadleaf weeds in cotton, wheat and tomato.',
      composition: 'Pendimethalin 30% w/w EC',
      specifications: 'Emulsifiable concentrate · 1 L bottle',
      usage: 'Apply as pre-emergence spray within 2–3 days of sowing using 200–400 L water per acre on moist soil.',
      dosage: '1 L per acre',
      images: [IMG.fieldRows, IMG.spray],
      variants: [['var16a', '1 L', 420, 52]],
      crops: ['Cotton', 'Wheat', 'Tomato'],
    },
    {
      id: 'pr17', name: 'Zinc Sulphate 33%', brand: 'br02', category: 'cat07',
      description: 'Micronutrient fertilizer that corrects zinc deficiency — khaira in wheat, little leaf in cotton and yellowing in tomato.',
      composition: 'Zinc (Zn) 33% as ZnSO4·7H2O',
      specifications: 'Crystalline powder · 1 kg & 5 kg',
      usage: 'Apply to soil at sowing or spray 0.5% solution on deficient crops.',
      dosage: '5 kg per acre (soil) or 0.5% foliar spray',
      images: [IMG.soil, IMG.wheat],
      variants: [['var17a', '1 kg', 110, 130], ['var17b', '5 kg', 480, 34]],
      lowStock: 15,
      crops: ['Wheat', 'Cotton', 'Tomato'],
      diseases: ['Zinc deficiency'],
    },
    {
      id: 'pr18', name: 'Seaweed Extract Bio-stimulant', brand: 'br08', category: 'cat09',
      description: 'Ascophyllum nodosum extract that enhances flowering, fruit set and tolerance to abiotic stress.',
      composition: 'Seaweed extract 10% (Ascophyllum nodosum) with natural cytokinins & auxins',
      specifications: 'Liquid concentrate · 250 ml & 500 ml',
      usage: 'Foliar spray at flowering and fruit/grain filling stages, preferably early morning or evening.',
      dosage: '250 ml per acre in 200 L water',
      images: [IMG.leaf, IMG.tomato],
      variants: [['var18a', '250 ml', 390, 46], ['var18b', '500 ml', 720, 22]],
      lowStock: 12,
      crops: ['Cotton', 'Tomato', 'Wheat'],
    },
    {
      id: 'pr19', name: 'Gibberellic Acid 0.001% L', brand: 'br08', category: 'cat08',
      description: 'Plant growth regulator that promotes cell elongation, improves fruit set and reduces flower drop.',
      composition: 'Gibberellic Acid (GA3) 0.001% w/w SL',
      specifications: 'Liquid · 100 ml & 250 ml',
      usage: 'Foliar spray at flower initiation and fruit setting stages.',
      dosage: '100 ml per acre in 200 L water',
      images: [IMG.tomato, IMG.fieldRows],
      variants: [['var19a', '100 ml', 150, 50], ['var19b', '250 ml', 320, 8]],
      lowStock: 15,
      crops: ['Tomato', 'Cotton'],
    },
    {
      id: 'pr20', name: 'Neem Oil 10000 PPM', brand: 'br07', category: 'cat10',
      description: 'Botanical organic pest repellent for aphids, mites and whitefly; safe for organic cultivation.',
      composition: 'Azadirachtin 10000 ppm (1%) · emulsifiable concentrate',
      specifications: 'Liquid · 250 ml & 500 ml',
      usage: 'Spray in the evening with 5 ml per litre water; repeat every 7–10 days. Do not spray in bright sunlight.',
      dosage: '500 ml per acre in 200 L water',
      images: [IMG.vegBaskets, IMG.spray],
      variants: [['var20a', '250 ml', 299, 60], ['var20b', '500 ml', 520, 14]],
      lowStock: 18,
      crops: ['Cotton', 'Tomato', 'Wheat'],
      pests: ['Aphids', 'Mites', 'Whitefly'],
    },
  ];

  const products: Product[] = [];
  const variants: ProductVariant[] = [];
  const productCrops: ProductTag[] = [];
  const productPests: ProductTag[] = [];
  const productDiseases: ProductTag[] = [];
  const inventory: Inventory[] = [];

  for (const def of productDefs) {
    products.push({
      id: def.id,
      name: def.name,
      brand_id: def.brand,
      category_id: def.category,
      description: def.description,
      composition: def.composition,
      specifications: def.specifications,
      usage_instructions: def.usage,
      recommended_dosage: def.dosage,
      images: def.images,
      is_active: def.isActive ?? true,
      created_at: iso(170),
    });
    for (const [id, pack_size, price, stock] of def.variants) {
      variants.push({ id, product_id: def.id, pack_size, price, is_active: true });
      inventory.push({
        id: `inv-${id}`,
        variant_id: id,
        available_qty: stock,
        reserved_qty: 0,
        low_stock_threshold: def.lowStock ?? DEFAULT_LOW_STOCK_THRESHOLD,
        updated_at: iso(5),
      });
    }
    def.crops.forEach((name) => productCrops.push({ product_id: def.id, name }));
    (def.pests ?? []).forEach((name) => productPests.push({ product_id: def.id, name }));
    (def.diseases ?? []).forEach((name) => productDiseases.push({ product_id: def.id, name }));
  }

  /* ── Commission rules ─────────────────────────────────────── */
  const commissionRules: CommissionRule[] = [
    { id: 'crl01', role: 'channel_partner', product_id: null, category_id: null, rate_type: 'percentage', rate_value: 5, is_active: true },
    { id: 'crl02', role: 'channel_partner', product_id: null, category_id: 'cat02', rate_type: 'percentage', rate_value: 8, is_active: true },
    { id: 'crl03', role: 'channel_partner', product_id: 'pr05', category_id: null, rate_type: 'percentage', rate_value: 10, is_active: true },
    { id: 'crl04', role: 'agronomist', product_id: null, category_id: null, rate_type: 'percentage', rate_value: 3, is_active: true },
    { id: 'crl05', role: 'agronomist', product_id: null, category_id: 'cat01', rate_type: 'fixed', rate_value: 40, is_active: true },
    { id: 'crl06', role: 'agronomist', product_id: 'pr04', category_id: null, rate_type: 'percentage', rate_value: 4, is_active: true },
  ];

  /* ── Crop calendar ────────────────────────────────────────── */
  const crops: Crop[] = [
    { id: 'cr01', name: 'Cotton', image_url: IMG.fieldRows },
    { id: 'cr02', name: 'Tomato', image_url: IMG.tomato },
    { id: 'cr03', name: 'Wheat', image_url: IMG.tractorWheat },
  ];

  const cropStages: CropStage[] = [];
  const cropProblems: CropProblem[] = [];
  const cropSolutions: CropSolution[] = [];
  let st = 0;
  let pb = 0;
  let so = 0;

  const addCalendar = (
    cropId: string,
    stageName: string,
    problems: { name: string; description: string; solutions: [productId: string, dose: string, note: string][] }[],
  ) => {
    st += 1;
    const stageId = `cs${String(st).padStart(2, '0')}`;
    cropStages.push({ id: stageId, crop_id: cropId, name: stageName, order_index: st });
    for (const p of problems) {
      pb += 1;
      const problemId = `cp${String(pb).padStart(2, '0')}`;
      cropProblems.push({ id: problemId, stage_id: stageId, name: p.name, description: p.description });
      for (const [productId, dose, note] of p.solutions) {
        so += 1;
        cropSolutions.push({ id: `cso${String(so).padStart(2, '0')}`, problem_id: problemId, product_id: productId, per_acre_dose: dose, note });
      }
    }
  };

  addCalendar('cr01', 'Land Preparation & Sowing', [
    {
      name: 'Poor germination & seedling rot',
      description: 'Seeds fail to germinate or seedlings collapse due to soil-borne pathogens in poorly drained fields.',
      solutions: [
        ['pr08', '200 g per 10 kg seed', 'Treat seeds with Rhizobium before sowing to improve nodulation and root vigour.'],
        ['pr05', '200 kg per acre', 'Incorporate well-rotted vermicompost 15 days before sowing.'],
      ],
    },
    {
      name: 'Early weeds competing with seedlings',
      description: 'Annual grasses and broadleaf weeds emerge within the first week and compete for moisture and nutrients.',
      solutions: [['pr16', '1 L per acre', 'Spray as pre-emergence within 2–3 days of sowing on moist soil.']],
    },
  ]);
  addCalendar('cr01', 'Vegetative Growth (30–60 days)', [
    {
      name: 'Sucking pests — aphids, jassids & whitefly',
      description: 'Yellowing and curling of leaves with sticky honeydew; whitefly also spreads leaf curl virus.',
      solutions: [
        ['pr09', '100 ml per acre', 'Foliar spray in 200 L water; rotate with Neem Oil to avoid resistance.'],
        ['pr20', '500 ml per acre', 'Organic option — spray in the evening, repeat after 7–10 days.'],
      ],
    },
    {
      name: 'Nitrogen deficiency (pale leaves)',
      description: 'Older leaves turn pale yellow and growth slows during active vegetative phase.',
      solutions: [['pr01', '45 kg per acre', 'Apply as top dressing after light irrigation.']],
    },
  ]);
  addCalendar('cr01', 'Flowering & Boll Formation (60–100 days)', [
    {
      name: 'Bollworm & fruit borer',
      description: 'Larvae bore into squares and green bolls causing shedding and reduced lint yield.',
      solutions: [
        ['pr11', '100 g per acre', 'Spray at egg-hatching stage in 200 L water.'],
        ['pr10', '250 ml per acre', 'Use as rotation partner; observe pre-harvest interval.'],
      ],
    },
    {
      name: 'Leaf spot & rust',
      description: 'Brown to reddish pustules on leaves leading to premature defoliation.',
      solutions: [['pr14', '250 ml per acre', 'Foliar spray at first appearance of symptoms.']],
    },
    {
      name: 'Boll drop & poor retention',
      description: 'Excessive flower and boll shedding due to heat or nutrient stress.',
      solutions: [['pr18', '250 ml per acre', 'Foliar spray at flowering and boll development.']],
    },
  ]);
  addCalendar('cr01', 'Boll Development & Picking', [
    {
      name: 'Late-season weed pressure',
      description: 'Weeds in the alleys harbour pink bollworm and hinder picking.',
      solutions: [['pr15', '1.5 L per acre', 'Directed spray with protective hood; avoid crop contact.']],
    },
    {
      name: 'Poor boll filling',
      description: 'Light bolls with low ginning out-turn due to potassium shortage.',
      solutions: [
        ['pr04', '5 kg per acre', 'Apply through drip/fertigation at boll development.'],
        ['pr03', '25 kg per acre', 'Top dress before irrigation.'],
      ],
    },
  ]);

  addCalendar('cr02', 'Nursery & Transplanting', [
    {
      name: 'Damping off & weak seedlings',
      description: 'Seedlings collapse at the collar region; uneven nursery stand.',
      solutions: [
        ['pr05', '200 kg per acre', 'Mix vermicompost into nursery beds and main field.'],
        ['pr07', '1 L per acre', 'Soil drench near root zone in the evening.'],
      ],
    },
  ]);
  addCalendar('cr02', 'Vegetative Growth', [
    {
      name: 'Whitefly & aphids (leaf curl vectors)',
      description: 'Tiny sucking pests on leaf undersides causing curling, stunting and virus spread.',
      solutions: [
        ['pr09', '100 ml per acre', 'Spray on leaf undersides; repeat after 12–15 days if needed.'],
        ['pr20', '500 ml per acre', 'Organic rotation partner — evening spray.'],
      ],
    },
    {
      name: 'Leaf miner',
      description: 'Serpentine mines on leaves reduce photosynthetic area.',
      solutions: [['pr11', '100 g per acre', 'Spray at early mine appearance.']],
    },
  ]);
  addCalendar('cr02', 'Flowering & Fruit Setting', [
    {
      name: 'Blossom drop & poor fruit set',
      description: 'High temperature or hormone imbalance causes flowers to drop without setting fruit.',
      solutions: [
        ['pr19', '100 ml per acre', 'Foliar spray at flower initiation.'],
        ['pr18', '250 ml per acre', 'Spray at flowering for better fruit retention.'],
      ],
    },
    {
      name: 'Early blight & late blight',
      description: 'Concentric brown spots on leaves and water-soaked lesions on fruit during humid weather.',
      solutions: [
        ['pr12', '500 g per acre', 'Protective spray before disease onset; repeat at 10 days.'],
        ['pr13', '250 g per acre', 'Systemic spray at first symptoms.'],
      ],
    },
  ]);
  addCalendar('cr02', 'Fruit Development & Harvest', [
    {
      name: 'Fruit borer',
      description: 'Larvae enter fruits near the calyx creating holes and secondary rot.',
      solutions: [
        ['pr10', '250 ml per acre', 'Spray in the evening; follow 7-day pre-harvest interval.'],
        ['pr11', '100 g per acre', 'Rotate with Chlorpyrifos for resistance management.'],
      ],
    },
    {
      name: 'Micronutrient deficiency (yellowing)',
      description: 'Interveinal yellowing of younger leaves reduces fruit size and quality.',
      solutions: [
        ['pr17', '5 kg per acre', 'Soil application or 0.5% foliar spray.'],
        ['pr04', '5 kg per acre', 'Fertigate for balanced nutrition during picking.'],
      ],
    },
  ]);

  addCalendar('cr03', 'Field Preparation & Sowing', [
    {
      name: 'Weak root growth & low phosphorus',
      description: 'Poor tillering and delayed root establishment in wheat.',
      solutions: [
        ['pr02', '50 kg per acre', 'Apply as basal dose at sowing, below the seed.'],
        ['pr05', '4 bags (100 kg) per acre', 'Broadcast and incorporate before sowing.'],
      ],
    },
    {
      name: 'Weeds (Phalaris minor & broadleaf)',
      description: 'Grassy weeds appear with the first irrigation and choke the crop.',
      solutions: [['pr16', '1 L per acre', 'Pre-emergence spray 2–3 days after sowing.']],
    },
  ]);
  addCalendar('cr03', 'Crown Root Initiation (20–25 days)', [
    {
      name: 'Nitrogen deficiency',
      description: 'Pale green plants with thin shoots at first irrigation.',
      solutions: [
        ['pr01', '45 kg per acre', 'First top dressing with irrigation.'],
        ['pr17', '5 kg per acre', 'Prevents khaira (zinc deficiency) in wheat.'],
      ],
    },
  ]);
  addCalendar('cr03', 'Tillering & Stem Elongation (40–60 days)', [
    {
      name: 'Yellow rust',
      description: 'Bright yellow powdery pustules in stripes on leaves; spreads rapidly in cool humid weather.',
      solutions: [['pr14', '250 ml per acre', 'Spray immediately on first observation.']],
    },
    {
      name: 'Termite damage',
      description: 'Wilting patches and hollow stems near the soil line.',
      solutions: [['pr10', '400 ml per acre', 'Apply with irrigation water.']],
    },
  ]);
  addCalendar('cr03', 'Flowering & Grain Filling', [
    {
      name: 'Powdery mildew',
      description: 'White powdery growth on leaves and stems reducing grain weight.',
      solutions: [['pr13', '250 g per acre', 'Foliar spray at first symptoms.']],
    },
    {
      name: 'Grain shrivelling under heat stress',
      description: 'Terminal heat leads to poor grain filling and lower test weight.',
      solutions: [
        ['pr04', '5 kg per acre', 'Foliar spray at grain filling stage.'],
        ['pr18', '250 ml per acre', 'Bio-stimulant spray improves stress tolerance.'],
      ],
    },
  ]);

  /* ── Attendance (past days, no entry for today's CP1/Agro1 so check-in can be demoed) ── */
  const attendance: Attendance[] = [];
  let att = 0;
  const addAtt = (profileId: string, offset: number, checkInH: number, checkOutH: number | null, lat: number, lng: number, note: string | null = null) => {
    att += 1;
    attendance.push({
      id: `att${String(att).padStart(3, '0')}`,
      profile_id: profileId,
      date: dayKey(offset),
      check_in_at: atTime(offset, checkInH, 5 + (att % 20)),
      check_out_at: checkOutH === null ? null : atTime(offset, checkOutH, 10 + (att % 15)),
      check_in_lat: lat,
      check_in_lng: lng,
      check_in_photo_url: null,
      note,
    });
  };
  for (let d = 1; d <= 9; d += 1) {
    if (d % 4 === 0) continue; // weekly off
    addAtt('u-cp1', -d, 9, 18, 20.0842, 74.0121, d === 2 ? 'Farmer meeting at Ugaon' : null);
    addAtt('u-cp2', -d, 9, 18, 18.7351, 74.3722);
    addAtt('u-agro1', -d, 8, 17, 20.0516, 74.1103);
  }
  addAtt('u-cp2', 0, 9, null, 18.7351, 74.3722, null);
  addAtt('u-agro1', 0, 8, null, 20.0516, 74.1103, null);

  /* ── Visit schedules & reports ────────────────────────────── */
  const visitSchedules: VisitSchedule[] = [];
  const visitReports: VisitReport[] = [];
  let vs = 0;
  let vr = 0;
  const addSchedule = (profileId: string, villageId: string, offset: number, status: VisitSchedule['status']) => {
    vs += 1;
    const id = `vs${String(vs).padStart(3, '0')}`;
    visitSchedules.push({ id, profile_id: profileId, village_id: villageId, scheduled_date: dayKey(offset), status });
    return id;
  };
  const addReport = (
    profileId: string,
    role: VisitReport['role'],
    villageId: string,
    offset: number,
    data: { fc: number; nr: number; og: number; pd: string; fb: string; issues: string },
  ) => {
    vr += 1;
    visitReports.push({
      id: `vr${String(vr).padStart(3, '0')}`,
      profile_id: profileId,
      role,
      village_id: villageId,
      visit_date: dayKey(offset),
      farmers_contacted: data.fc,
      new_registrations: data.nr,
      orders_generated: data.og,
      product_discussions: data.pd,
      feedback: data.fb,
      issues: data.issues,
      photo_urls: [IMG.farmerField, IMG.fieldRows],
      created_at: atTime(offset, 17, 15),
    });
  };

  // Agronomist: one village per day, 6-village rotation across assigned villages.
  const agroRotation = ['v01', 'v02', 'v03', 'v07', 'v08', 'v09'];
  const agroVillageForOffset = (offset: number) => {
    // today (offset 0) → v01, tomorrow → v02, ...; past days cycle backwards
    const idx = ((offset % 6) + 6) % 6;
    return agroRotation[idx];
  };
  for (let offset = -8; offset <= 7; offset += 1) {
    const villageId = agroVillageForOffset(offset);
    if (offset === -5) {
      addSchedule('u-agro1', villageId, offset, 'missed');
      continue;
    }
    if (offset < 0) {
      addSchedule('u-agro1', villageId, offset, 'completed');
      addReport('u-agro1', 'agronomist', villageId, offset, {
        fc: 6 + (-offset % 4),
        nr: offset === -3 || offset === -1 ? 1 : 0,
        og: 2 + (-offset % 2),
        pd: 'Demonstrated NPK 19:19:19 fertigation and bio-fertilizer seed treatment. Discussed bollworm scouting and pheromone traps.',
        fb: 'Farmers requested a follow-up on whitefly management in cotton.',
        issues: offset === -4 ? 'Emamectin Benzoate 5% SG is out of stock in the village — raised with branch.' : 'None',
      });
    } else {
      addSchedule('u-agro1', villageId, offset, 'planned');
    }
  }
  // Channel partners: own visits in their villages
  addSchedule('u-cp1', 'v04', 0, 'planned');
  addSchedule('u-cp1', 'v05', 1, 'planned');
  addSchedule('u-cp1', 'v06', 2, 'planned');
  addSchedule('u-cp1', 'v01', -2, 'completed');
  addSchedule('u-cp1', 'v02', -6, 'completed');
  addSchedule('u-cp2', 'v10', 0, 'planned');
  addSchedule('u-cp2', 'v11', 1, 'planned');
  addSchedule('u-cp2', 'v12', 2, 'planned');
  addSchedule('u-cp2', 'v08', -2, 'completed');
  addSchedule('u-cp2', 'v07', -6, 'completed');

  addReport('u-cp1', 'channel_partner', 'v01', -2, {
    fc: 9, nr: 1, og: 3,
    pd: 'Explained DAP basal application for wheat and vermicompost benefits.',
    fb: 'Farmers want a demo of liquid bio-fertilizers.', issues: 'None',
  });
  addReport('u-cp1', 'channel_partner', 'v02', -6, {
    fc: 7, nr: 0, og: 2,
    pd: 'Discussed neem oil spray schedule for tomato whitefly.',
    fb: 'Good response to crop calendar feature.', issues: 'Two farmers reported delayed delivery last week.',
  });
  addReport('u-cp2', 'channel_partner', 'v08', -2, {
    fc: 8, nr: 1, og: 2,
    pd: 'Mancozeb protective spray for early blight in tomato; gibberellic acid usage.',
    fb: 'Requested more stock of 1 kg Mancozeb.', issues: 'None',
  });
  addReport('u-cp2', 'channel_partner', 'v07', -6, {
    fc: 6, nr: 0, og: 1,
    pd: 'Reviewed wheat sowing and pendimethalin pre-emergence application.',
    fb: 'Farmers asked about zinc sulphate for khaira.', issues: 'None',
  });

  /* ── Queries ──────────────────────────────────────────────── */
  const queries: FarmerQuery[] = [
    {
      id: 'q01', farmer_id: 'fm01', village_id: 'v01', subject: 'Whitefly attack on cotton — which medicine?',
      description: 'My cotton crop is 55 days old and leaves are covered with whiteflies and sticky substance. I sprayed neem oil last week but no improvement. Please suggest what to spray.',
      status: 'open', resolution_note: null, resolved_by: null, created_at: iso(1, 8, 40),
    },
    {
      id: 'q02', farmer_id: 'fm02', village_id: 'v02', subject: 'Tomato leaves curling and yellowing',
      description: 'Leaves of tomato plants in 1 acre are curling upwards with yellow margins. Some plants are stunted. Is it leaf curl virus or nutrient deficiency?',
      status: 'in_progress', resolution_note: null, resolved_by: null, created_at: iso(2, 17, 10),
    },
    {
      id: 'q03', farmer_id: 'fm05', village_id: 'v07', subject: 'Best time for first DAP and urea dose in wheat',
      description: 'I have sown wheat on 3 acres after cotton harvest. When should I apply DAP and the first urea top dressing? Soil is medium black.',
      status: 'open', resolution_note: null, resolved_by: null, created_at: iso(0, 9, 25),
    },
    {
      id: 'q04', farmer_id: 'fm06', village_id: 'v08', subject: 'Fruit borer in tomato — organic solution?',
      description: 'Small holes appeared on green tomatoes with black frass near the calyx. I want an organic or low-residue solution for fruit borer.',
      status: 'resolved', resolution_note: 'Confirmed fruit borer. For organic control spray Neem Oil 10000 PPM 500 ml/acre in the evening and install 10 pheromone traps per acre. Repeat neem spray after 7 days. For severe infestation use Emamectin Benzoate 100 g/acre and follow 7-day PHI.',
      resolved_by: 'u-agro1', created_at: iso(6, 11, 5),
    },
    {
      id: 'q05', farmer_id: 'fm04', village_id: 'v04', subject: 'Urea dose for wheat after first irrigation',
      description: 'Wheat is 24 days old. How much urea should I apply with the first irrigation?',
      status: 'resolved', resolution_note: 'Apply 45 kg Urea per acre at first irrigation followed by light irrigation to avoid volatilisation. Add 5 kg Zinc Sulphate per acre to prevent khaira.',
      resolved_by: 'u-admin', created_at: iso(9, 14, 20),
    },
    {
      id: 'q06', farmer_id: 'fm08', village_id: 'v10', subject: 'Tomato early blight spots spreading fast',
      description: 'Dark brown spots with concentric rings on lower leaves. Spread increased after rain. Which fungicide should I use?',
      status: 'open', resolution_note: null, resolved_by: null, created_at: iso(0, 7, 55),
    },
  ];

  /* ── Consultations ────────────────────────────────────────── */
  const consultations: Consultation[] = [
    {
      id: 'cn01', farmer_id: 'fm01', type: 'field_visit', preferred_date: dayKey(3),
      notes: 'Need field visit to check bollworm damage in 2 acres cotton and suggest spray schedule.',
      status: 'requested', assigned_agronomist_id: null, created_at: iso(1, 12, 0),
    },
    {
      id: 'cn02', farmer_id: 'fm02', type: 'call', preferred_date: dayKey(1),
      notes: 'Want to discuss leaf curl symptoms in tomato and confirm dosage of Imidacloprid.',
      status: 'scheduled', assigned_agronomist_id: 'u-agro1', created_at: iso(3, 10, 15),
    },
    {
      id: 'cn03', farmer_id: 'fm05', type: 'call', preferred_date: dayKey(-4),
      notes: 'Discuss wheat nutrient schedule and zinc sulphate requirement.',
      status: 'completed', assigned_agronomist_id: 'u-agro1', created_at: iso(8, 9, 0),
    },
    {
      id: 'cn04', farmer_id: 'fm06', type: 'field_visit', preferred_date: dayKey(4),
      notes: 'Requesting a visit to inspect tomato fruit borer and plan organic control.',
      status: 'requested', assigned_agronomist_id: null, created_at: iso(0, 15, 30),
    },
    {
      id: 'cn05', farmer_id: 'fm08', type: 'call', preferred_date: dayKey(2),
      notes: 'Early blight spreading in tomato — need urgent advice on fungicide rotation.',
      status: 'requested', assigned_agronomist_id: null, created_at: iso(0, 8, 10),
    },
  ];

  /* ── Notifications ────────────────────────────────────────── */
  let nid = 0;
  const notif = (profile_id: string, title: string, body: string, type: string, hoursAgo: number, is_read: boolean): AppNotification => {
    nid += 1;
    return { id: `nt${String(nid).padStart(3, '0')}`, profile_id, title, body, type, is_read, created_at: new Date(Date.now() - hoursAgo * 3600000).toISOString() };
  };
  const notifications: AppNotification[] = [
    notif('u-f1', 'Order placed successfully', 'Your order of Urea 46% N and Imidacloprid 17.8% SL has been received by the branch team.', 'order', 5, false),
    notif('u-f1', 'Order ready for delivery', 'Your order of Chlorpyrifos 20% EC and Pendimethalin 30% EC is packed and ready for delivery.', 'order_status', 26, true),
    notif('u-f1', 'Rabi crop calendar is live', 'Stage-wise solutions for wheat and tomato are now available in the crop calendar.', 'order', 70, true),
    notif('u-f2', 'Consultation scheduled', 'Your expert call is confirmed with Dr. Anil Kulkarni. You will receive a call on your registered number.', 'consultation', 20, false),
    notif('u-f2', 'Order delivered', 'Your order was delivered. Payment of ₹1,499 collected in cash.', 'delivery', 200, true),
    notif('u-f3', 'Welcome to AgriConnect', 'Your farmer profile is active. Browse the marketplace or talk to your assigned Channel Partner.', 'registration', 24, false),
    notif('u-f4', 'New products for Rabi season', 'Check out the crop calendar for wheat and tomato to find recommended products.', 'order', 48, true),
    notif('u-f5', 'Order delivered', 'Your order was delivered successfully. Thank you for purchasing with AgriConnect.', 'delivery', 120, false),
    notif('u-f5', 'Query received', 'Your query on DAP and urea timing has been shared with your agronomist.', 'query', 6, false),
    notif('u-f6', 'Query resolved', 'Your query on fruit borer in tomato has been resolved.', 'query', 40, false),
    notif('u-f6', 'Order out for delivery', 'Your order is out for delivery today. Please keep cash ready for COD payment.', 'delivery', 16, false),
    notif('u-f7', 'Welcome to AgriConnect', 'Your farmer profile is active. Your Channel Partner is Sunita Deshmukh.', 'registration', 30, true),
    notif('u-f8', 'Expert call requested', 'Your consultation request has been received. An agronomist will be assigned shortly.', 'consultation', 8, false),
    notif('u-cp1', 'New farmer registered in Pimpalgaon', 'Balu Pawar registered in your village Pimpalgaon. Please contact him for a first order.', 'registration', 26, false),
    notif('u-cp1', 'New order AGRI-… received', 'Ramesh Shinde placed a new order from Pimpalgaon.', 'order', 5, false),
    notif('u-cp1', 'Commission approved', '₹593.75 commission has been approved for 2 orders.', 'commission', 70, false),
    notif('u-cp1', 'Visit reminder', 'You have a village visit scheduled at Dindori today.', 'visit', 9, true),
    notif('u-cp2', 'Order out for delivery — collect COD', 'Order for Asha Kale is out for delivery. Collect ₹999 in cash on delivery.', 'delivery', 16, false),
    notif('u-cp2', 'Attendance checked in', 'Your attendance for today has been recorded.', 'attendance', 12, true),
    notif('u-cp2', 'Visit reminder', 'You have a village visit scheduled at Junnar today.', 'visit', 9, false),
    notif('u-agro1', 'New query in Pimpalgaon', 'Ramesh Shinde raised: Whitefly attack on cotton — which medicine?', 'query', 8, false),
    notif('u-agro1', 'New query in Shirur', 'Santosh More raised: Best time for first DAP and urea dose in wheat.', 'query', 6, false),
    notif('u-agro1', 'Visit reminder', 'Today is your visit day for Pimpalgaon. Complete the visit and submit your report.', 'visit', 10, false),
    notif('u-agro1', 'Commission credited', '₹184.80 has been settled for delivered orders in your villages.', 'commission', 50, true),
    notif('u-agro1', 'Attendance checked in', 'Your attendance for today has been recorded at Pimpalgaon.', 'attendance', 12, true),
    notif('u-admin', '3 consultations awaiting assignment', 'New consultation requests from Ramesh Shinde, Asha Kale and Meera Joshi.', 'consultation', 4, false),
    notif('u-admin', 'Low stock alert', '5 variants are below their low-stock threshold and 1 variant is out of stock.', 'stock', 3, false),
    notif('u-admin', 'New query raised', 'Meera Joshi raised a query on tomato early blight in Junnar.', 'query', 7, false),
    notif('u-admin', 'Order delivered — COD collected', 'Order for Asha Kale delivered and ₹1,499 collected.', 'delivery', 200, true),
  ];

  /* ── Seed orders (placed through the engine so stock & commissions stay consistent) ── */
  const seedOrders: SeedOrder[] = [
    { farmerId: 'fm01', source: 'farmer', placedByProfileId: 'u-f1', items: [{ variantId: 'var01a', qty: 2 }, { variantId: 'var09a', qty: 1 }], daysAgo: 1, finalStatus: 'new' },
    { farmerId: 'fm06', source: 'agronomist', placedByProfileId: 'u-agro1', items: [{ variantId: 'var12b', qty: 1 }, { variantId: 'var13a', qty: 1 }], daysAgo: 1, finalStatus: 'under_review', note: 'Placed during visit to Ranjangaon on farmer request.' },
    { farmerId: 'fm05', source: 'channel_partner', placedByProfileId: 'u-cp2', items: [{ variantId: 'var02a', qty: 2 }, { variantId: 'var17b', qty: 1 }], daysAgo: 3, finalStatus: 'accepted', note: 'Order placed on behalf of farmer during village visit.' },
    { farmerId: 'fm02', source: 'farmer', placedByProfileId: 'u-f2', items: [{ variantId: 'var04b', qty: 1 }, { variantId: 'var05a', qty: 2 }, { variantId: 'var18a', qty: 1 }], daysAgo: 4, finalStatus: 'processing' },
    { farmerId: 'fm01', source: 'farmer', placedByProfileId: 'u-f1', items: [{ variantId: 'var10b', qty: 1 }, { variantId: 'var16a', qty: 1 }], daysAgo: 5, finalStatus: 'ready_for_delivery' },
    { farmerId: 'fm06', source: 'channel_partner', placedByProfileId: 'u-cp2', items: [{ variantId: 'var14a', qty: 1 }, { variantId: 'var17b', qty: 1 }], daysAgo: 5, finalStatus: 'out_for_delivery' },
    { farmerId: 'fm08', source: 'farmer', placedByProfileId: 'u-f8', items: [{ variantId: 'var12a', qty: 2 }, { variantId: 'var09a', qty: 1 }], daysAgo: 3, finalStatus: 'on_hold', note: 'Address verification pending — farmer could not be reached on phone.' },
    { farmerId: 'fm04', source: 'farmer', placedByProfileId: 'u-f4', items: [{ variantId: 'var01b', qty: 1 }, { variantId: 'var08a', qty: 2 }], daysAgo: 2, finalStatus: 'rejected', note: 'Farmer requested cancellation after duplicate order.' },
    { farmerId: 'fm03', source: 'farmer', placedByProfileId: 'u-f3', items: [{ variantId: 'var07a', qty: 1 }], daysAgo: 2, finalStatus: 'cancelled', note: 'Cancelled by farmer — will order after sowing.' },
    { farmerId: 'fm07', source: 'farmer', placedByProfileId: 'u-f7', items: [{ variantId: 'var07b', qty: 1 }], daysAgo: 6, finalStatus: 'cancelled', note: 'Cancelled by farmer.' },
    { farmerId: 'fm06', source: 'channel_partner', placedByProfileId: 'u-cp2', items: [{ variantId: 'var05b', qty: 1 }, { variantId: 'var08a', qty: 1 }, { variantId: 'var07a', qty: 1 }], daysAgo: 4, finalStatus: 'payment_pending', note: 'Delivered — farmer will pay cash in 2 days.' },
    { farmerId: 'fm01', source: 'channel_partner', placedByProfileId: 'u-cp1', items: [{ variantId: 'var15a', qty: 1 }], daysAgo: 9, finalStatus: 'delivered' },
    { farmerId: 'fm05', source: 'farmer', placedByProfileId: 'u-f5', items: [{ variantId: 'var01a', qty: 3 }, { variantId: 'var02a', qty: 1 }, { variantId: 'var20b', qty: 1 }], daysAgo: 12, finalStatus: 'delivered' },
    { farmerId: 'fm02', source: 'farmer', placedByProfileId: 'u-f2', items: [{ variantId: 'var13a', qty: 1 }, { variantId: 'var12b', qty: 1 }, { variantId: 'var05b', qty: 1 }], daysAgo: 15, finalStatus: 'delivered' },
    { farmerId: 'fm06', source: 'agronomist', placedByProfileId: 'u-agro1', items: [{ variantId: 'var04b', qty: 2 }, { variantId: 'var19b', qty: 1 }], daysAgo: 22, finalStatus: 'delivered', note: 'Placed during field visit to Ranjangaon.' },
    { farmerId: 'fm01', source: 'farmer', placedByProfileId: 'u-f1', items: [{ variantId: 'var02a', qty: 4 }], daysAgo: 28, finalStatus: 'delivered' },
    { farmerId: 'fm05', source: 'farmer', placedByProfileId: 'u-f5', items: [{ variantId: 'var16a', qty: 2 }, { variantId: 'var10a', qty: 2 }], daysAgo: 35, finalStatus: 'delivered' },
    { farmerId: 'fm02', source: 'channel_partner', placedByProfileId: 'u-cp1', items: [{ variantId: 'var05b', qty: 2 }, { variantId: 'var06b', qty: 1 }], daysAgo: 45, finalStatus: 'delivered', note: 'Placed on behalf of farmer during village visit.' },
    { farmerId: 'fm06', source: 'farmer', placedByProfileId: 'u-f6', items: [{ variantId: 'var09b', qty: 1 }, { variantId: 'var20a', qty: 1 }], daysAgo: 55, finalStatus: 'delivered' },
    { farmerId: 'fm04', source: 'farmer', placedByProfileId: 'u-f4', items: [{ variantId: 'var02a', qty: 1 }, { variantId: 'var01b', qty: 1 }], daysAgo: 65, finalStatus: 'delivered' },
    { farmerId: 'fm08', source: 'farmer', placedByProfileId: 'u-f8', items: [{ variantId: 'var03a', qty: 1 }], daysAgo: 50, finalStatus: 'delivered' },
    { farmerId: 'fm05', source: 'agronomist', placedByProfileId: 'u-agro1', items: [{ variantId: 'var14a', qty: 1 }, { variantId: 'var04b', qty: 1 }, { variantId: 'var19a', qty: 1 }, { variantId: 'var18a', qty: 1 }], daysAgo: 8, finalStatus: 'delivered', note: 'Placed during visit to Shirur.' },
    { farmerId: 'fm02', source: 'farmer', placedByProfileId: 'u-f2', items: [{ variantId: 'var12a', qty: 1 }, { variantId: 'var10a', qty: 1 }, { variantId: 'var20a', qty: 1 }, { variantId: 'var05a', qty: 1 }], daysAgo: 18, finalStatus: 'delivered' },
    { farmerId: 'fm01', source: 'agronomist', placedByProfileId: 'u-agro1', items: [{ variantId: 'var02a', qty: 2 }, { variantId: 'var03a', qty: 1 }], daysAgo: 40, finalStatus: 'delivered', note: 'Placed for Ramesh Shinde on request at Pimpalgaon.' },
    { farmerId: 'fm05', source: 'farmer', placedByProfileId: 'u-f5', items: [{ variantId: 'var02a', qty: 3 }, { variantId: 'var01a', qty: 2 }], daysAgo: 78, finalStatus: 'delivered' },
    { farmerId: 'fm01', source: 'farmer', placedByProfileId: 'u-f1', items: [{ variantId: 'var04b', qty: 2 }, { variantId: 'var05b', qty: 1 }], daysAgo: 92, finalStatus: 'delivered' },
    { farmerId: 'fm06', source: 'farmer', placedByProfileId: 'u-f6', items: [{ variantId: 'var02a', qty: 1 }, { variantId: 'var01a', qty: 2 }, { variantId: 'var20a', qty: 1 }], daysAgo: 104, finalStatus: 'delivered' },
    { farmerId: 'fm02', source: 'farmer', placedByProfileId: 'u-f2', items: [{ variantId: 'var04a', qty: 3 }, { variantId: 'var18b', qty: 1 }], daysAgo: 118, finalStatus: 'delivered' },
  ];

  const db: DemoDb = {
    profiles,
    villages,
    agronomistVillages,
    farmers,
    farmerCrops,
    categories,
    brands,
    products,
    variants,
    productCrops,
    productPests,
    productDiseases,
    inventory,
    stockLedger: [],
    orders: [],
    orderItems: [],
    orderHistory: [],
    commissionRules,
    commissionLedger: [],
    attendance,
    visitSchedules,
    visitReports,
    crops,
    cropStages,
    cropProblems,
    cropSolutions,
    queries,
    consultations,
    notifications,
  };

  const credentials = [
    { email: ADMIN_EMAIL, password: 'Admin@123', label: 'Branch Admin', role: 'admin' },
    { email: 'rajesh.cp@agriconnect.demo', password: DEMO_PASSWORD, label: 'Channel Partner 1 (Nashik)', role: 'channel_partner' },
    { email: 'sunita.cp@agriconnect.demo', password: DEMO_PASSWORD, label: 'Channel Partner 2 (Pune)', role: 'channel_partner' },
    { email: 'anil.agro@agriconnect.demo', password: DEMO_PASSWORD, label: 'Agronomist', role: 'agronomist' },
    { email: 'ramesh.farmer@agriconnect.demo', password: DEMO_PASSWORD, label: 'Farmer 1 (Pimpalgaon)', role: 'farmer' },
    { email: 'kavita.farmer@agriconnect.demo', password: DEMO_PASSWORD, label: 'Farmer 2 (Ugaon)', role: 'farmer' },
    { email: 'balu.farmer@agriconnect.demo', password: DEMO_PASSWORD, label: 'Farmer 3 (Vinchur, idle)', role: 'farmer' },
    { email: 'santosh.farmer@agriconnect.demo', password: DEMO_PASSWORD, label: 'Farmer 4 (Shirur)', role: 'farmer' },
    { email: 'asha.farmer@agriconnect.demo', password: DEMO_PASSWORD, label: 'Farmer 5 (Ranjangaon)', role: 'farmer' },
    { email: 'vikram.farmer@agriconnect.demo', password: DEMO_PASSWORD, label: 'Farmer 6 (Koregaon Bhima, idle)', role: 'farmer' },
  ];

  return { db, seedOrders, credentials };
}

export const DEMO_PHONES: { phone: string; role: string; name: string }[] = [
  { phone: '9830000001', role: 'farmer', name: 'Ramesh Shinde' },
  { phone: '9830000002', role: 'farmer', name: 'Kavita Jadhav' },
  { phone: '9830000003', role: 'farmer', name: 'Balu Pawar' },
  { phone: '9830000005', role: 'farmer', name: 'Santosh More' },
  { phone: '9830000006', role: 'farmer', name: 'Asha Kale' },
  { phone: '9830000008', role: 'farmer', name: 'Meera Joshi' },
];
