import {
  createDemoSeed,
  getCurrentSeason,
  isCurrentSeason,
  normalizePhone,
  round2,
  seasonStart,
  toDateKey,
  type AppNotification,
  type Brand,
  type Category,
  type CropCalendar,
  type DemoDb,
  type DemoSeed,
  type Farmer,
  type FarmerCrop,
  type FarmerDetail,
  type FarmerListItem,
  type Order,
  type OrderStatus,
  type OrderWithRelations,
  type PhoneLookup,
  type Product,
  type ProductFilters,
  type ProductListItem,
  type ProductTag,
  type Profile,
  type RegisterFarmerInput,
  type Role,
  type StockStatus,
  type Village,
  type VillageRow,
} from '@agriconnect/shared';
import type { FarmerListParams, OrderListParams } from './api-contract';

export class ApiError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ApiError';
  }
}

export const SALES_STATUSES: OrderStatus[] = ['delivered', 'payment_confirmed', 'payment_pending'];
export const isSaleStatus = (status: string) => SALES_STATUSES.includes(status as OrderStatus);
export const isPurchaseStatus = (status: string) => status !== 'cancelled' && status !== 'rejected';

const lower = (value: string | null | undefined) => (value ?? '').toLowerCase();

/**
 * Core in-memory store: state, auth, catalog and farmer management.
 * The demo engine is split across a small inheritance chain so that each
 * concern (orders, field operations, admin/reporting) stays readable.
 */
export class DemoCore {
  db!: DemoDb;
  protected seq = 1000;
  protected seedCounter = 0;
  protected credentials = new Map<string, string>();
  protected sessionProfileId: string | null = null;
  protected authListeners = new Set<(profile: Profile | null) => void>();

  /* ───────────────────────── helpers ───────────────────────── */

  protected id(prefix: string): string {
    this.seq += 1;
    return `${prefix}-${Date.now().toString(36)}-${this.seq.toString(36)}`;
  }

  protected nowIso(): string {
    return new Date().toISOString();
  }

  protected today(): string {
    return toDateKey();
  }

  protected profileById(id: string | null | undefined): Profile | undefined {
    return this.db.profiles.find((p) => p.id === id);
  }

  protected requireProfile(id: string): Profile {
    const profile = this.profileById(id);
    if (!profile) throw new ApiError('User profile not found');
    return profile;
  }

  protected adminIds(): string[] {
    return this.db.profiles.filter((p) => p.role === 'admin').map((p) => p.id);
  }

  protected villageById(id: string | null | undefined): Village | undefined {
    return this.db.villages.find((v) => v.id === id);
  }

  protected farmerById(id: string): Farmer {
    const farmer = this.db.farmers.find((f) => f.id === id);
    if (!farmer) throw new ApiError('Farmer not found');
    return farmer;
  }

  protected farmerByProfile(profileId: string): Farmer | undefined {
    return this.db.farmers.find((f) => f.profile_id === profileId);
  }

  protected variantById(id: string) {
    const variant = this.db.variants.find((v) => v.id === id);
    if (!variant) throw new ApiError('Product pack not found');
    return variant;
  }

  protected productById(id: string | null | undefined): Product | undefined {
    return this.db.products.find((p) => p.id === id);
  }

  protected invByVariant(variantId: string) {
    const inv = this.db.inventory.find((i) => i.variant_id === variantId);
    if (!inv) throw new ApiError('Inventory record not found for this pack');
    return inv;
  }

  protected cpVillages(profileId: string): string[] {
    return this.db.villages.filter((v) => v.assigned_channel_partner_id === profileId).map((v) => v.id);
  }

  protected agroVillages(agronomistId: string): string[] {
    return this.db.agronomistVillages.filter((av) => av.agronomist_id === agronomistId).map((av) => av.village_id);
  }

  protected agroOfVillage(villageId: string | null | undefined): string | null {
    return this.db.agronomistVillages.find((av) => av.village_id === villageId)?.agronomist_id ?? null;
  }

  protected cpOfVillage(villageId: string | null | undefined): string | null {
    return this.villageById(villageId)?.assigned_channel_partner_id ?? null;
  }

  protected notify(profileId: string | null | undefined, title: string, body: string, type: string, at?: string): void {
    if (!profileId) return;
    this.db.notifications.unshift({
      id: this.id('nt'),
      profile_id: profileId,
      title,
      body,
      type,
      is_read: false,
      created_at: at ?? this.nowIso(),
    });
  }

  protected seedBase(): DemoSeed {
    const seed = createDemoSeed();
    this.db = seed.db;
    this.credentials.clear();
    for (const c of seed.credentials) {
      this.credentials.set(c.email.toLowerCase(), c.password);
      const profile = this.db.profiles.find((p) => p.email === c.email);
      if (profile) this.credentials.set(profile.phone, c.password);
    }
    return seed;
  }

  emitAuth(): void {
    const profile = this.profileById(this.sessionProfileId) ?? null;
    this.authListeners.forEach((cb) => cb(profile));
  }

  /* ─────────────────────────── auth ─────────────────────────── */

  getCurrentProfile(): Profile | null {
    return this.profileById(this.sessionProfileId) ?? null;
  }

  onAuthStateChange(cb: (profile: Profile | null) => void): () => void {
    this.authListeners.add(cb);
    return () => {
      this.authListeners.delete(cb);
    };
  }

  signInWithPassword(identifier: string, password: string): Profile {
    const key = identifier.trim().toLowerCase();
    const phone = normalizePhone(identifier);
    const profile =
      this.db.profiles.find((p) => lower(p.email) === key) ??
      (phone.length === 10 ? this.db.profiles.find((p) => p.phone === phone) : undefined);
    if (!profile) throw new ApiError('No account found with these credentials');
    const expected = this.credentials.get(lower(profile.email)) ?? this.credentials.get(profile.phone);
    if (!expected || expected !== password) throw new ApiError('Incorrect password. Try the demo credentials listed on the login screen.');
    if (!profile.is_active) throw new ApiError('Your account has been deactivated. Please contact the branch admin.');
    this.sessionProfileId = profile.id;
    this.emitAuth();
    return profile;
  }

  lookupPhone(phone: string): PhoneLookup {
    const normalized = normalizePhone(phone);
    const profile = this.db.profiles.find((p) => p.phone === normalized) ?? null;
    if (!profile) return { exists: false, profile: null };
    if (!profile.is_active) throw new ApiError('Your account has been deactivated. Please contact the branch admin.');
    return { exists: true, profile };
  }

  verifyPhoneOtp(phone: string, code: string): { profile: Profile | null; needsRegistration: boolean } {
    if (code !== '123456') throw new ApiError('Invalid OTP. For this demo use 123456.');
    const normalized = normalizePhone(phone);
    const profile = this.db.profiles.find((p) => p.phone === normalized) ?? null;
    if (!profile) return { profile: null, needsRegistration: true };
    if (!profile.is_active) throw new ApiError('Your account has been deactivated. Please contact the branch admin.');
    this.sessionProfileId = profile.id;
    this.emitAuth();
    return { profile, needsRegistration: false };
  }

  protected validateNewPhone(phone: string): void {
    if (!/^[6-9]\d{9}$/.test(phone)) throw new ApiError('Enter a valid 10-digit Indian mobile number');
    if (this.db.profiles.some((p) => p.phone === phone)) {
      throw new ApiError('An account with this mobile number already exists. Please log in instead.');
    }
  }

  protected createFarmerAccount(input: RegisterFarmerInput, registeredBy?: Profile): FarmerDetail {
    const phone = normalizePhone(input.phone);
    this.validateNewPhone(phone);
    const village = this.villageById(input.village_id);
    if (!village || !village.is_active) throw new ApiError('Please select an active village');
    if (input.email && this.db.profiles.some((p) => lower(p.email) === lower(input.email))) {
      throw new ApiError('An account with this email already exists');
    }

    const profile: Profile = {
      id: this.id('u'),
      role: 'farmer',
      full_name: input.full_name.trim(),
      phone,
      email: input.email?.trim() || null,
      avatar_url: input.photo_url ?? null,
      is_active: true,
      language: input.language ?? 'mr',
      created_at: this.nowIso(),
    };
    const farmer: Farmer = {
      id: this.id('fm'),
      profile_id: profile.id,
      village_id: village.id,
      channel_partner_id: village.assigned_channel_partner_id, // auto-mapped from village
      address: input.address.trim(),
      pincode: input.pincode,
      photo_url: input.photo_url ?? null,
      is_active: true,
      created_at: profile.created_at,
    };
    this.db.profiles.push(profile);
    this.db.farmers.push(farmer);
    const { season, year } = getCurrentSeason();
    for (const cropId of input.crop_ids ?? []) {
      if (this.db.crops.some((c) => c.id === cropId)) {
        this.db.farmerCrops.push({ farmer_id: farmer.id, crop_id: cropId, season, year });
      }
    }

    const cp = this.profileById(farmer.channel_partner_id);
    this.notify(
      profile.id,
      'Welcome to AgriConnect',
      cp
        ? `Your farmer profile is active. Your assigned Channel Partner is ${cp.full_name} (${cp.phone}).`
        : 'Your farmer profile is active. Browse the marketplace to place your first order.',
      'registration',
      registeredBy ? undefined : profile.created_at,
    );
    if (registeredBy?.role !== 'farmer' || registeredBy) {
      this.notify(
        cp?.id,
        'New farmer registered',
        `${profile.full_name} registered in ${village.name}. Please contact them for their first order.`,
        'registration',
      );
      const agroId = this.agroOfVillage(village.id);
      if (agroId && agroId !== cp?.id) {
        this.notify(agroId, 'New farmer registered', `${profile.full_name} registered in ${village.name}.`, 'registration');
      }
      for (const adminId of this.adminIds()) {
        this.notify(adminId, 'New farmer registered', `${profile.full_name} (${village.name}) was registered on the platform.`, 'registration');
      }
    }
    return this.toFarmerDetail(farmer);
  }

  registerFarmer(input: RegisterFarmerInput): Profile {
    const detail = this.createFarmerAccount(input);
    this.sessionProfileId = detail.profile_id;
    this.emitAuth();
    return detail.profile;
  }

  signOut(): void {
    this.sessionProfileId = null;
    this.emitAuth();
  }

  /* ─────────────────────── catalog & locations ─────────────────────── */

  listCategories(): Category[] {
    return [...this.db.categories].sort((a, b) => a.name.localeCompare(b.name));
  }

  listBrands(): Brand[] {
    return [...this.db.brands].sort((a, b) => a.name.localeCompare(b.name));
  }

  listCrops() {
    return [...this.db.crops].sort((a, b) => a.name.localeCompare(b.name));
  }

  protected stockStatusOf(variantId: string): { available: number; reserved: number; threshold: number; status: StockStatus } {
    const inv = this.invByVariant(variantId);
    return {
      available: inv.available_qty,
      reserved: inv.reserved_qty,
      threshold: inv.low_stock_threshold,
      status: stockStatusOf(inv.available_qty, inv.low_stock_threshold),
    };
  }

  protected toProductListItem(product: Product): ProductListItem {
    const variants = this.db.variants
      .filter((v) => v.product_id === product.id && v.is_active)
      .map((v) => {
        const s = this.stockStatusOf(v.id);
        return {
          ...v,
          available_qty: s.available,
          reserved_qty: s.reserved,
          low_stock_threshold: s.threshold,
          stock_status: s.status,
          in_stock: s.available > 0,
        };
      })
      .sort((a, b) => a.price - b.price);
    const prices = variants.map((v) => v.price);
    const tags = (rows: ProductTag[]) => rows.filter((t) => t.product_id === product.id).map((t) => t.name);
    return {
      ...product,
      category: this.db.categories.find((c) => c.id === product.category_id) ?? null,
      brand: this.db.brands.find((b) => b.id === product.brand_id) ?? null,
      variants,
      min_price: prices.length ? Math.min(...prices) : 0,
      max_price: prices.length ? Math.max(...prices) : 0,
      in_stock: variants.some((v) => v.in_stock),
      crops: tags(this.db.productCrops),
      pests: tags(this.db.productPests),
      diseases: tags(this.db.productDiseases),
    };
  }

  listProducts(filters: ProductFilters = {}): ProductListItem[] {
    const includeInactive = filters.includeInactive ?? false;
    const categoryIds = filters.categoryId
      ? [filters.categoryId, ...this.db.categories.filter((c) => c.parent_id === filters.categoryId).map((c) => c.id)]
      : null;
    const search = lower(filters.search).trim();

    return this.db.products
      .filter((p) => (includeInactive ? true : p.is_active))
      .map((p) => this.toProductListItem(p))
      .filter((p) => {
        if (categoryIds && !categoryIds.includes(p.category_id ?? '')) return false;
        if (filters.brandId && p.brand_id !== filters.brandId) return false;
        if (filters.crop && !p.crops.some((c) => lower(c) === lower(filters.crop))) return false;
        if (filters.pest && !p.pests.some((c) => lower(c) === lower(filters.pest))) return false;
        if (filters.disease && !p.diseases.some((c) => lower(c) === lower(filters.disease))) return false;
        if (filters.inStockOnly && !p.in_stock) return false;
        if (search) {
          const haystack = [p.name, p.description, p.composition, p.brand?.name, p.category?.name, ...p.crops, ...p.pests, ...p.diseases]
            .map(lower)
            .join(' ');
          if (!haystack.includes(search)) return false;
        }
        return true;
      })
      .sort((a, b) => Number(b.in_stock) - Number(a.in_stock) || a.name.localeCompare(b.name));
  }

  getProduct(id: string): ProductListItem | null {
    const product = this.productById(id);
    return product ? this.toProductListItem(product) : null;
  }

  getCropCalendars(): CropCalendar[] {
    return [...this.db.crops]
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((crop) => ({
        ...crop,
        stages: this.db.cropStages
          .filter((s) => s.crop_id === crop.id)
          .sort((a, b) => a.order_index - b.order_index)
          .map((stage) => ({
            ...stage,
            problems: this.db.cropProblems
              .filter((p) => p.stage_id === stage.id)
              .map((problem) => ({
                ...problem,
                solutions: this.db.cropSolutions
                  .filter((s) => s.problem_id === problem.id)
                  .map((solution) => {
                    const product = this.productById(solution.product_id);
                    const variant = product
                      ? this.db.variants
                          .filter((v) => v.product_id === product.id && v.is_active)
                          .sort((a, b) => a.price - b.price)[0]
                      : undefined;
                    return {
                      ...solution,
                      product:
                        product && variant
                          ? {
                              id: product.id,
                              name: product.name,
                              image_url: product.images[0] ?? null,
                              price: variant.price,
                              pack_size: variant.pack_size,
                              variant_id: variant.id,
                              in_stock: this.invByVariant(variant.id).available_qty > 0,
                            }
                          : null,
                    };
                  }),
              })),
          })),
      }));
  }

  listVillages(): VillageRow[] {
    return this.db.villages.map((v) => ({
      ...v,
      channel_partner: this.profileById(v.assigned_channel_partner_id) ?? null,
      agronomists: this.db.agronomistVillages
        .filter((av) => av.village_id === v.id)
        .map((av) => this.profileById(av.agronomist_id))
        .filter((p): p is Profile => !!p),
      farmers_count: this.db.farmers.filter((f) => f.village_id === v.id).length,
      orders_count: this.db.orders.filter((o) => o.village_id === v.id).length,
    }));
  }

  /* ─────────────────────────── farmers ─────────────────────────── */

  protected toFarmerListItem(farmer: Farmer): FarmerListItem {
    const profile = this.requireProfile(farmer.profile_id);
    const village = this.villageById(farmer.village_id) ?? null;
    const cpId = village?.assigned_channel_partner_id ?? farmer.channel_partner_id;
    const agroId = this.agroOfVillage(farmer.village_id);
    const purchases = this.db.orders.filter((o) => o.farmer_id === farmer.id && isPurchaseStatus(o.status));
    const start = seasonStart();
    const cropRows = this.db.farmerCrops
      .filter((fc) => fc.farmer_id === farmer.id && isCurrentSeason(fc.season, fc.year))
      .map((fc) => this.db.crops.find((c) => c.id === fc.crop_id)?.name)
      .filter((n): n is string => !!n);
    const sorted = [...purchases].sort((a, b) => b.created_at.localeCompare(a.created_at));
    return {
      ...farmer,
      profile,
      village,
      channel_partner: this.profileById(cpId) ?? null,
      agronomist: this.profileById(agroId) ?? null,
      total_orders: purchases.length,
      total_spent: round2(purchases.filter((o) => isSaleStatus(o.status)).reduce((sum, o) => sum + o.total, 0)),
      last_order_at: sorted[0]?.created_at ?? null,
      ordered_this_season: purchases.some((o) => new Date(o.created_at) >= start),
      crops: Array.from(new Set(cropRows)),
    };
  }

  protected toFarmerDetail(farmer: Farmer): FarmerDetail {
    const base = this.toFarmerListItem(farmer);
    return {
      ...base,
      crops_detail: this.db.farmerCrops
        .filter((fc) => fc.farmer_id === farmer.id)
        .map((fc) => ({
          crop_id: fc.crop_id,
          name: this.db.crops.find((c) => c.id === fc.crop_id)?.name ?? 'Unknown',
          season: fc.season,
          year: fc.year,
        })),
      recent_orders: this.listOrders({ farmerId: farmer.id }).slice(0, 10),
    };
  }

  getFarmerByProfile(profileId: string): FarmerListItem | null {
    const farmer = this.farmerByProfile(profileId);
    return farmer ? this.toFarmerListItem(farmer) : null;
  }

  getFarmerById(farmerId: string): FarmerDetail | null {
    const farmer = this.db.farmers.find((f) => f.id === farmerId);
    return farmer ? this.toFarmerDetail(farmer) : null;
  }

  listFarmers(params: FarmerListParams = {}): FarmerListItem[] {
    const search = lower(params.search).trim();
    const agroVillages = params.agronomistId ? this.agroVillages(params.agronomistId) : null;
    return this.db.farmers
      .filter((f) => (params.includeInactive ? true : f.is_active))
      .filter((f) => (params.cpId ? f.channel_partner_id === params.cpId : true))
      .filter((f) => (agroVillages ? agroVillages.includes(f.village_id) : true))
      .filter((f) => (params.villageIds ? params.villageIds.includes(f.village_id) : true))
      .map((f) => this.toFarmerListItem(f))
      .filter((f) => {
        if (!search) return true;
        return [f.profile.full_name, f.profile.phone, f.village?.name, f.village?.district].map(lower).join(' ').includes(search);
      })
      .sort((a, b) => a.profile.full_name.localeCompare(b.profile.full_name));
  }

  registerFarmerByStaff(input: RegisterFarmerInput, registeredBy?: Profile): FarmerDetail {
    return this.createFarmerAccount(input, registeredBy);
  }

  setFarmerActive(farmerId: string, isActive: boolean): void {
    const farmer = this.farmerById(farmerId);
    farmer.is_active = isActive;
    const profile = this.requireProfile(farmer.profile_id);
    profile.is_active = isActive;
    this.notify(farmer.profile_id, isActive ? 'Account reactivated' : 'Account deactivated',
      isActive ? 'Your farmer account has been reactivated by the branch.' : 'Your farmer account has been deactivated. Contact the branch for help.', 'registration');
  }

  updateFarmer(farmerId: string, patch: { address?: string; pincode?: string; village_id?: string }): void {
    const farmer = this.farmerById(farmerId);
    if (patch.village_id && patch.village_id !== farmer.village_id) {
      const village = this.villageById(patch.village_id);
      if (!village) throw new ApiError('Village not found');
      farmer.village_id = village.id;
      farmer.channel_partner_id = village.assigned_channel_partner_id;
    }
    if (patch.address !== undefined) farmer.address = patch.address;
    if (patch.pincode !== undefined) farmer.pincode = patch.pincode;
  }

  addFarmerCrop(farmerId: string, cropId: string, season: FarmerCrop['season'], year: number): void {
    this.farmerById(farmerId);
    if (!this.db.crops.some((c) => c.id === cropId)) throw new ApiError('Crop not found');
    const exists = this.db.farmerCrops.some(
      (fc) => fc.farmer_id === farmerId && fc.crop_id === cropId && fc.season === season && fc.year === year,
    );
    if (exists) throw new ApiError('This crop is already added for the selected season');
    this.db.farmerCrops.push({ farmer_id: farmerId, crop_id: cropId, season, year });
  }

  removeFarmerCrop(farmerId: string, cropId: string): void {
    this.db.farmerCrops = this.db.farmerCrops.filter((fc) => !(fc.farmer_id === farmerId && fc.crop_id === cropId));
  }

  /** Order listing is implemented in DemoOrders; declared here so core helpers can call it. */
  listOrders(_params: OrderListParams = {}): OrderWithRelations[] {
    throw new ApiError('Demo store is not initialised');
  }
}

function stockStatusOf(available: number, threshold: number): StockStatus {
  if (available <= 0) return 'out_of_stock';
  if (available <= threshold) return 'low_stock';
  return 'in_stock';
}

export type { AppNotification, Order, Role, StockStatus };
