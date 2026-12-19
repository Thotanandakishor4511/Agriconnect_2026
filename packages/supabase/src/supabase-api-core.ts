import {
  FALLBACK_PRODUCT_IMAGE,
  MOCK_OTP,
  normalizePhone,
  round2,
  stockStatusFor,
  type Brand,
  type Category,
  type Crop,
  type CropCalendar,
  type FarmerDetail,
  type FarmerListItem,
  type Inventory,
  type Order,
  type OrderItem,
  type OrderSource,
  type OrderStatus,
  type OrderWithRelations,
  type PhoneLookup,
  type PlaceOrderInput,
  type Product,
  type ProductFilters,
  type ProductListItem,
  type ProductTag,
  type ProductVariant,
  type Profile,
  type RegisterFarmerInput,
  type VillageRow,
  type VariantWithStock,
} from '@agriconnect/shared';
import type { AgriApi, FarmerListParams, OrderListParams, UpdateOrderStatusInput } from './api-contract';
import type { AgriSupabaseClient } from './supabase-client';
import {
  enrichFarmers,
  enrichOrders,
  fetchInventoryRows,
  fetchProfiles,
  fetchVillages,
  indexById,
  invokeEdge,
  lower,
  maybe,
  unwrap,
} from './supabase-helpers';

type CoreApi = Pick<
  AgriApi,
  'auth' | 'catalog' | 'locations' | 'farmers' | 'orders' | 'storage'
>;

export function createCoreApi(sb: AgriSupabaseClient): CoreApi {
  /* ─────────────────────────── auth ─────────────────────────── */

  const fetchProfile = async (userId: string): Promise<Profile | null> =>
    maybe<Profile>(sb.from('profiles').select('*').eq('id', userId).maybeSingle());

  const signInViaAuth = async (email: string, password: string): Promise<void> => {
    const { error } = await sb.auth.signInWithPassword({ email, password });
    if (error) throw new Error(authErrorMessage(error.message));
  };

  const fetchOwnProfileAfterSignIn = async (): Promise<Profile> => {
    const { data } = await sb.auth.getSession();
    const userId = data.session?.user?.id;
    const fresh = userId ? await fetchProfile(userId) : null;
    if (!fresh) {
      await sb.auth.signOut();
      throw new Error('Your account profile could not be loaded. Contact the branch admin.');
    }
    if (!fresh.is_active) {
      await sb.auth.signOut();
      throw new Error('Your account has been deactivated. Please contact the branch admin.');
    }
    return fresh;
  };

  const auth: CoreApi['auth'] = {
    async getCurrentProfile() {
      const { data } = await sb.auth.getSession();
      const user = data.session?.user;
      if (!user) return null;
      const profile = await fetchProfile(user.id);
      if (!profile || !profile.is_active) return null;
      return profile;
    },

    onAuthStateChange(cb) {
      const { data } = sb.auth.onAuthStateChange((_event, session) => {
        const user = session?.user ?? null;
        // Defer Supabase reads until after the callback returns (documented auth deadlock guard).
        setTimeout(() => {
          if (!user) {
            cb(null);
            return;
          }
          fetchProfile(user.id)
            .then((profile) => cb(profile && profile.is_active ? profile : null))
            .catch(() => cb(null));
        }, 0);
      });
      return () => data.subscription.unsubscribe();
    },

    async signInWithPassword(identifier, password) {
      const key = identifier.trim();
      const emailInput = key.toLowerCase();

      if (key.includes('@')) {
        await signInViaAuth(emailInput, password);
        return fetchOwnProfileAfterSignIn();
      }

      // Mobile sign-in: resolve the account's login email through the auth
      // gateway (profiles are not readable by anonymous clients under RLS).
      const phone = normalizePhone(key);
      if (phone.length !== 10) throw new Error('Enter a valid 10-digit mobile number or email');
      const lookup = await invokeEdge<PhoneLookup>(sb, 'farmer-auth', { action: 'lookup', phone });
      if (!lookup?.exists || !lookup.profile) {
        throw new Error('No account found with this mobile number. Check the number or register first.');
      }
      if (!lookup.profile.is_active) {
        throw new Error('Your account has been deactivated. Please contact the branch admin.');
      }
      const profileEmail = lookup.profile.email?.trim().toLowerCase();
      const syntheticEmail = `${phone}@otp.agriconnect.demo`;
      const candidates = Array.from(new Set([profileEmail, syntheticEmail].filter((v): v is string => !!v)));
      let lastError: unknown = null;
      for (const email of candidates) {
        try {
          await signInViaAuth(email, password);
          return await fetchOwnProfileAfterSignIn();
        } catch (e) {
          lastError = e;
          // Only try the synthetic login email when the profile has another email
          // (e.g. a staff-registered farmer whose optional email differs from auth).
          if (candidates.length === 1) break;
        }
      }
      throw lastError instanceof Error ? lastError : new Error('Sign in failed');
    },

    async lookupPhone(phone): Promise<PhoneLookup> {
      return invokeEdge<PhoneLookup>(sb, 'farmer-auth', { action: 'lookup', phone });
    },

    async verifyPhoneOtp(phone, code) {
      if (code !== MOCK_OTP) throw new Error(`Invalid OTP. Enter ${MOCK_OTP}.`);
      const result = await invokeEdge<{
        profile: Profile | null;
        needsRegistration: boolean;
        session?: { access_token: string; refresh_token: string };
      }>(sb, 'farmer-auth', { action: 'verify', phone, code });
      if (result.needsRegistration || !result.profile) {
        return { profile: null, needsRegistration: true };
      }
      if (!result.session?.access_token || !result.session.refresh_token) {
        throw new Error('Could not start a login session. Please try password login.');
      }
      const { error } = await sb.auth.setSession(result.session);
      if (error) throw new Error(error.message);
      const fresh = await fetchProfile(result.profile.id);
      if (!fresh) {
        await sb.auth.signOut();
        throw new Error('Your account profile could not be loaded. Contact the branch admin.');
      }
      if (!fresh.is_active) {
        await sb.auth.signOut();
        throw new Error('Your account has been deactivated. Please contact the branch admin.');
      }
      return { profile: fresh, needsRegistration: false };
    },

    async registerFarmer(input) {
      // Self-registration creates a confirmed email+password Supabase Auth user
      // and the linked farmer/profile rows atomically in the Edge Function.
      const email = input.email?.trim().toLowerCase() ?? '';
      const password = input.password ?? '';
      await invokeEdge<{ ok: boolean; profile_id: string }>(sb, 'farmer-auth', {
        action: 'register',
        full_name: input.full_name.trim(),
        phone: normalizePhone(input.phone),
        email,
        password,
        village_id: input.village_id,
        address: input.address.trim(),
        pincode: input.pincode,
        photo_url: input.photo_url ?? null,
        crop_ids: input.crop_ids ?? [],
      });
      // Establish the browser/app auth session the same way as password login.
      await signInViaAuth(email, password);
      return fetchOwnProfileAfterSignIn();
    },

    async signOut() {
      await sb.auth.signOut();
    },
  };

  /* ─────────────────────────── catalog ─────────────────────────── */

  const buildProductItems = async (): Promise<ProductListItem[]> => {
    const [products, variants, inventory, categories, brands, pcrops, ppests, pdiseases] = await Promise.all([
      unwrap<Product[]>(sb.from('products').select('*')),
      unwrap<ProductVariant[]>(sb.from('product_variants').select('*')),
      unwrap<Inventory[]>(sb.from('inventory').select('*')),
      unwrap<Category[]>(sb.from('categories').select('*')),
      unwrap<Brand[]>(sb.from('brands').select('*')),
      unwrap<ProductTag[]>(sb.from('product_crops').select('*')),
      unwrap<ProductTag[]>(sb.from('product_pests').select('*')),
      unwrap<ProductTag[]>(sb.from('product_diseases').select('*')),
    ]);
    const invMap = new Map(inventory.map((i) => [i.variant_id, i]));
    const categoryMap = indexById(categories);
    const brandMap = indexById(brands);

    const toItem = (product: Product): ProductListItem => {
      const pv: VariantWithStock[] = variants
        .filter((v) => v.product_id === product.id && v.is_active)
        .map((v) => {
          const inv = invMap.get(v.id);
          const available = inv?.available_qty ?? 0;
          const threshold = inv?.low_stock_threshold ?? 20;
          return {
            ...v,
            price: Number(v.price),
            available_qty: available,
            reserved_qty: inv?.reserved_qty ?? 0,
            low_stock_threshold: threshold,
            stock_status: stockStatusFor(available, threshold),
            in_stock: available > 0,
          };
        })
        .sort((a, b) => a.price - b.price);
      const prices = pv.map((v) => v.price);
      const tags = (rows: ProductTag[]) => rows.filter((t) => t.product_id === product.id).map((t) => t.name);
      return {
        ...product,
        images: Array.isArray(product.images) ? product.images : [],
        category: product.category_id ? categoryMap.get(product.category_id) ?? null : null,
        brand: product.brand_id ? brandMap.get(product.brand_id) ?? null : null,
        variants: pv,
        min_price: prices.length ? Math.min(...prices) : 0,
        max_price: prices.length ? Math.max(...prices) : 0,
        in_stock: pv.some((v) => v.in_stock),
        crops: tags(pcrops),
        pests: tags(ppests),
        diseases: tags(pdiseases),
      };
    };
    return products.map(toItem);
  };

  const catalog: CoreApi['catalog'] = {
    async listCategories() {
      const rows = await unwrap<Category[]>(sb.from('categories').select('*').order('name'));
      return [...rows].sort((a, b) => a.name.localeCompare(b.name));
    },
    async listBrands() {
      const rows = await unwrap<Brand[]>(sb.from('brands').select('*').order('name'));
      return [...rows].sort((a, b) => a.name.localeCompare(b.name));
    },
    async listCrops() {
      const rows = await unwrap<Crop[]>(sb.from('crops').select('*').order('name'));
      return [...rows].sort((a, b) => a.name.localeCompare(b.name));
    },
    async listProducts(filters: ProductFilters = {}) {
      const all = await buildProductItems();
      const includeInactive = filters.includeInactive ?? false;
      const categories = await unwrap<Category[]>(sb.from('categories').select('*'));
      const categoryIds = filters.categoryId
        ? [filters.categoryId, ...categories.filter((c) => c.parent_id === filters.categoryId).map((c) => c.id)]
        : null;
      const search = lower(filters.search).trim();
      return all
        .filter((p) => (includeInactive ? true : p.is_active))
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
    },
    async getProduct(id) {
      const all = await buildProductItems();
      return all.find((p) => p.id === id) ?? null;
    },
    async getCropCalendars() {
      const [crops, stages, problems, solutions, products, variants, inventory] = await Promise.all([
        unwrap<Crop[]>(sb.from('crops').select('*')),
        unwrap<{ id: string; crop_id: string; name: string; order_index: number }[]>(sb.from('crop_stages').select('*')),
        unwrap<{ id: string; stage_id: string; name: string; description: string | null }[]>(sb.from('crop_problems').select('*')),
        unwrap<{ id: string; problem_id: string; product_id: string | null; per_acre_dose: string | null; note: string | null }[]>(
          sb.from('crop_solutions').select('*'),
        ),
        unwrap<Product[]>(sb.from('products').select('*')),
        unwrap<ProductVariant[]>(sb.from('product_variants').select('*')),
        unwrap<Inventory[]>(sb.from('inventory').select('*')),
      ]);
      const invMap = new Map(inventory.map((i) => [i.variant_id, i]));
      const productMap = indexById(products);
      return [...crops]
        .sort((a, b) => a.name.localeCompare(b.name))
        .map<CropCalendar>((crop) => ({
          ...crop,
          stages: stages
            .filter((s) => s.crop_id === crop.id)
            .sort((a, b) => a.order_index - b.order_index)
            .map((stage) => ({
              ...stage,
              problems: problems
                .filter((p) => p.stage_id === stage.id)
                .map((problem) => ({
                  ...problem,
                  solutions: solutions
                    .filter((s) => s.problem_id === problem.id)
                    .map((solution) => {
                      const product = solution.product_id ? productMap.get(solution.product_id) : undefined;
                      const variant = product
                        ? variants.filter((v) => v.product_id === product.id && v.is_active).sort((a, b) => Number(a.price) - Number(b.price))[0]
                        : undefined;
                      return {
                        ...solution,
                        product:
                          product && variant
                            ? {
                                id: product.id,
                                name: product.name,
                                image_url: product.images?.[0] ?? FALLBACK_PRODUCT_IMAGE,
                                price: Number(variant.price),
                                pack_size: variant.pack_size,
                                variant_id: variant.id,
                                in_stock: (invMap.get(variant.id)?.available_qty ?? 0) > 0,
                              }
                            : null,
                      };
                    }),
                })),
            })),
        }));
    },
  };

  /* ─────────────────────────── locations ─────────────────────────── */

  const locations: CoreApi['locations'] = {
    async listVillages(): Promise<VillageRow[]> {
      const [villages, profiles, links, farmers, orders] = await Promise.all([
        fetchVillages(sb),
        fetchProfiles(sb),
        unwrap<{ agronomist_id: string; village_id: string }[]>(sb.from('agronomist_villages').select('agronomist_id, village_id')),
        unwrap<{ id: string; village_id: string }[]>(sb.from('farmers').select('id, village_id')),
        unwrap<{ id: string; village_id: string | null }[]>(sb.from('orders').select('id, village_id')),
      ]);
      const profileMap = indexById(profiles);
      return villages.map((v) => ({
        ...v,
        channel_partner: v.assigned_channel_partner_id ? profileMap.get(v.assigned_channel_partner_id) ?? null : null,
        agronomists: links
          .filter((l) => l.village_id === v.id)
          .map((l) => profileMap.get(l.agronomist_id))
          .filter((p): p is Profile => !!p),
        farmers_count: farmers.filter((f) => f.village_id === v.id).length,
        orders_count: orders.filter((o) => o.village_id === v.id).length,
      }));
    },
  };

  /* ─────────────────────────── farmers ─────────────────────────── */

  const queryFarmers = async (params: FarmerListParams): Promise<FarmerListItem[]> => {
    const search = lower(params.search).trim();
    const [rawFarmers, agroLinks] = await Promise.all([
      unwrap<{ id: string; profile_id: string; village_id: string; channel_partner_id: string | null; address: string | null; pincode: string | null; photo_url: string | null; is_active: boolean; created_at: string }[]>(
        sb.from('farmers').select('*'),
      ),
      unwrap<{ agronomist_id: string; village_id: string }[]>(sb.from('agronomist_villages').select('agronomist_id, village_id')),
    ]);
    const agroVillages = params.agronomistId ? new Set(agroLinks.filter((l) => l.agronomist_id === params.agronomistId).map((l) => l.village_id)) : null;
    const filtered = rawFarmers
      .filter((f) => (params.cpId ? f.channel_partner_id === params.cpId : true))
      .filter((f) => (agroVillages ? agroVillages.has(f.village_id) : true))
      .filter((f) => (params.villageIds ? params.villageIds.includes(f.village_id) : true));
    const items = await enrichFarmers(sb, filtered as Parameters<typeof enrichFarmers>[1]);
    return items
      .filter((f) => (params.includeInactive ? true : f.is_active && f.profile.is_active))
      .filter((f) => {
        if (!search) return true;
        return [f.profile.full_name, f.profile.phone, f.village?.name, f.village?.district].map(lower).join(' ').includes(search);
      })
      .sort((a, b) => a.profile.full_name.localeCompare(b.profile.full_name));
  };

  const getFarmerDetail = async (farmerId: string): Promise<FarmerDetail | null> => {
    const row = await maybe<Parameters<typeof enrichFarmers>[1][number]>(
      sb.from('farmers').select('*').eq('id', farmerId).maybeSingle(),
    );
    if (!row) return null;
    const [base] = await enrichFarmers(sb, [row]);
    if (!base) return null;
    const [cropRows, crops, orders] = await Promise.all([
      unwrap<{ crop_id: string; season: FarmerDetail['crops_detail'][number]['season']; year: number }[]>(
        sb.from('farmer_crops').select('crop_id, season, year').eq('farmer_id', farmerId),
      ),
      unwrap<{ id: string; name: string }[]>(sb.from('crops').select('id, name')),
      listOrders({ farmerId }),
    ]);
    const cropNames = new Map(crops.map((c) => [c.id, c.name]));
    return {
      ...base,
      crops_detail: cropRows.map((c) => ({ crop_id: c.crop_id, name: cropNames.get(c.crop_id) ?? 'Unknown', season: c.season, year: c.year })),
      recent_orders: orders.slice(0, 10),
    };
  };

  /* ─────────────────────────── orders ─────────────────────────── */

  async function listOrders(params: OrderListParams = {}): Promise<OrderWithRelations[]> {
    let q = sb.from('orders').select('*');
    if (params.farmerId) q = q.eq('farmer_id', params.farmerId);
    if (params.cpId) q = q.eq('channel_partner_id', params.cpId);
    if (params.agronomistId) q = q.eq('agronomist_id', params.agronomistId);
    if (params.placedByProfileId) q = q.eq('placed_by_profile_id', params.placedByProfileId);
    if (params.villageIds) q = q.in('village_id', params.villageIds);
    if (params.statuses?.length) q = q.in('status', params.statuses);
    if (params.source) q = q.eq('source', params.source);
    if (params.paymentStatus) q = q.eq('payment_status', params.paymentStatus);
    if (params.from) q = q.gte('created_at', new Date(params.from).toISOString());
    if (params.to) q = q.lte('created_at', new Date(new Date(params.to).getTime() + 86399999).toISOString());
    const rows = await unwrap<Order[]>(q.order('created_at', { ascending: false }));
    const search = lower(params.search).trim();
    let enriched = await enrichOrders(sb, rows);
    if (search) {
      enriched = enriched.filter((o) =>
        [o.order_no, o.farmer_name, o.village_name, o.farmer_phone].map(lower).join(' ').includes(search),
      );
    }
    return params.limit ? enriched.slice(0, params.limit) : enriched;
  }

  const getOrder = async (orderId: string): Promise<OrderWithRelations | null> => {
    const row = await maybe<Order>(sb.from('orders').select('*').eq('id', orderId).maybeSingle());
    if (!row) return null;
    const [enriched] = await enrichOrders(sb, [row]);
    return enriched ?? null;
  };

  const orders: CoreApi['orders'] = {
    list: listOrders,
    get: getOrder,

    async place(input: PlaceOrderInput) {
      const orderId = await unwrap<string>(
        sb.rpc('place_order', {
          p_farmer_id: input.farmerId,
          p_source: input.source,
          p_items: input.items.map((i) => ({ variantId: i.variantId, qty: i.qty })),
          p_delivery_address: input.deliveryAddress ?? null,
          p_note: input.note ?? null,
          p_placed_by: input.placedByProfileId,
        }),
        'Order could not be placed',
      );
      const order = await getOrder(orderId);
      if (!order) throw new Error('Order was placed but could not be loaded');
      return order;
    },

    async updateStatus(input: UpdateOrderStatusInput) {
      await unwrap(
        sb.rpc('update_order_status', {
          p_order_id: input.orderId,
          p_status: input.status,
          p_note: input.note ?? null,
          p_changed_by: input.actor.id,
          p_payment_collected: input.paymentCollected ?? null,
        }),
        'Status could not be updated',
      );
      const order = await getOrder(input.orderId);
      if (!order) throw new Error('Order could not be loaded');
      return order;
    },

    async cancel(orderId, reason, actor) {
      const order = await getOrder(orderId);
      if (!order) throw new Error('Order not found');
      if (actor.role === 'farmer') {
        const farmer = await maybe<{ id: string }>(sb.from('farmers').select('id').eq('profile_id', actor.id).maybeSingle());
        if (!farmer || farmer.id !== order.farmer_id) throw new Error('You can only cancel your own orders');
        if (!reason.trim()) throw new Error('Please provide a reason for cancellation');
      } else if (actor.role === 'channel_partner' && order.channel_partner_id !== actor.id) {
        throw new Error('This order is not assigned to you');
      } else if (actor.role === 'agronomist' && order.agronomist_id !== actor.id) {
        const links = await unwrap<{ village_id: string }[]>(sb.from('agronomist_villages').select('village_id').eq('agronomist_id', actor.id));
        if (!order.village_id || !links.some((l) => l.village_id === order.village_id)) {
          throw new Error('This order is not in your villages');
        }
      }
      const note =
        actor.role === 'farmer'
          ? `Cancellation requested by farmer: ${reason.trim()}`
          : `Cancelled by ${actor.full_name}: ${reason.trim()}`;
      return orders.updateStatus({ orderId, status: 'cancelled', note, actor });
    },
  };

  /* ─────────────────────────── storage ─────────────────────────── */

  const storage: CoreApi['storage'] = {
    async upload(bucket, uri, userId) {
      const res = await fetch(uri);
      const blob = await res.blob();
      const ext = (blob.type.split('/')[1] || 'jpg').replace('jpeg', 'jpg');
      const path = `${userId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
      const { error } = await sb.storage.from(bucket).upload(path, blob, { contentType: blob.type || 'image/jpeg', upsert: false });
      if (error) throw new Error(error.message);
      const { data } = sb.storage.from(bucket).getPublicUrl(path);
      return data.publicUrl;
    },
  };

  const farmers: CoreApi['farmers'] = {
    async getByProfile(profileId) {
      const row = await maybe<Parameters<typeof enrichFarmers>[1][number]>(
        sb.from('farmers').select('*').eq('profile_id', profileId).maybeSingle(),
      );
      if (!row) return null;
      const [item] = await enrichFarmers(sb, [row]);
      return item ?? null;
    },
    getById: getFarmerDetail,
    list: queryFarmers,

    async register(input: RegisterFarmerInput, _registeredBy?: Profile) {
      // Real-mode staff registration provisions a Supabase Auth account for the
      // farmer (via the JWT-verified Edge Function) so they can log in with OTP.
      const raw = await invokeEdge<{ profile_id: string; farmer_id: string }>(sb, 'farmer-auth', {
        action: 'staff_register',
        full_name: input.full_name.trim(),
        phone: normalizePhone(input.phone),
        email: input.email?.trim() || null,
        village_id: input.village_id,
        address: input.address.trim(),
        pincode: input.pincode,
        photo_url: input.photo_url ?? null,
        crop_ids: input.crop_ids ?? [],
      });
      const detail = await getFarmerDetail(raw.farmer_id);
      if (!detail) throw new Error('Farmer was registered but could not be loaded');
      return detail;
    },

    async setActive(farmerId, isActive) {
      const farmer = await maybe<{ profile_id: string }>(sb.from('farmers').select('profile_id').eq('id', farmerId).maybeSingle());
      if (!farmer) throw new Error('Farmer not found');
      await unwrap(sb.from('farmers').update({ is_active: isActive }).eq('id', farmerId));
      await unwrap(sb.from('profiles').update({ is_active: isActive }).eq('id', farmer.profile_id));
      await unwrap(
        sb.from('notifications').insert({
          profile_id: farmer.profile_id,
          title: isActive ? 'Account reactivated' : 'Account deactivated',
          body: isActive
            ? 'Your farmer account has been reactivated by the branch.'
            : 'Your farmer account has been deactivated. Contact the branch for help.',
          type: 'registration',
        }),
      );
    },

    async update(farmerId, patch) {
      const farmer = await maybe<{ village_id: string }>(sb.from('farmers').select('village_id').eq('id', farmerId).maybeSingle());
      if (!farmer) throw new Error('Farmer not found');
      const update: { address?: string; pincode?: string; village_id?: string; channel_partner_id?: string | null } = {};
      if (patch.address !== undefined) update.address = patch.address;
      if (patch.pincode !== undefined) update.pincode = patch.pincode;
      if (patch.village_id && patch.village_id !== farmer.village_id) {
        const village = await maybe<{ id: string; assigned_channel_partner_id: string | null }>(
          sb.from('villages').select('id, assigned_channel_partner_id').eq('id', patch.village_id).maybeSingle(),
        );
        if (!village) throw new Error('Village not found');
        update.village_id = village.id;
        update.channel_partner_id = village.assigned_channel_partner_id;
      }
      if (Object.keys(update).length) {
        await unwrap(sb.from('farmers').update(update).eq('id', farmerId));
      }
    },
  };

  void fetchInventoryRows;
  void round2;
  void stockStatusOfNoop;
  return { auth, catalog, locations, farmers, orders, storage };
}

const stockStatusOfNoop = () => null;

function authErrorMessage(message: string): string {
  if (/invalid login credentials/i.test(message)) return 'Incorrect email/mobile number or password.';
  if (/email not confirmed/i.test(message)) return 'Your email address is not confirmed yet. Contact the branch admin.';
  if (/rate limit|too many requests/i.test(message)) return 'Too many attempts. Please wait a moment and try again.';
  return message || 'Sign in failed';
}

export type { OrderItem, OrderSource, OrderStatus };
