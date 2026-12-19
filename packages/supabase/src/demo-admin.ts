import {
  COMMISSION_STATUS_LABELS,
  DEFAULT_LOW_STOCK_THRESHOLD,
  FALLBACK_PRODUCT_IMAGE,
  MAX_VILLAGES_PER_AGRONOMIST,
  ORDER_SOURCE_LABELS,
  ORDER_STATUS_LABELS,
  PAYMENT_STATUS_LABELS,
  ROLE_LABELS,
  formatDate,
  rangeStart,
  round2,
  type AdminUserInput,
  type Brand,
  type Category,
  type Crop,
  type CropProblem,
  type CropSolution,
  type CropStage,
  type Product,
  type ProductInput,
  type ProductVariant,
  type Profile,
  type ReportId,
  type ReportRange,
  type ReportResult,
  type Role,
  type UserRow,
  type VariantInput,
  type Village,
} from '@agriconnect/shared';
import type {
  AdminCropInput,
  AdminProblemInput,
  AdminSolutionInput,
  AdminStageInput,
  VillageInput,
} from './api-contract';
import { ApiError, isSaleStatus } from './demo-core';
import { DemoOps } from './demo-ops';

const lower = (v: string | null | undefined) => (v ?? '').toLowerCase();

/** Admin CRUD and report builders. */
export class DemoAdmin extends DemoOps {
  /* ─────────────────────────── users ─────────────────────────── */

  listUsers(role?: Role): UserRow[] {
    const order: Record<Role, number> = { admin: 0, channel_partner: 1, agronomist: 2, farmer: 3 };
    return this.db.profiles
      .filter((p) => (role ? p.role === role : true))
      .map((p) => {
        const villages =
          p.role === 'channel_partner'
            ? this.db.villages.filter((v) => v.assigned_channel_partner_id === p.id).map((v) => ({ id: v.id, name: v.name }))
            : p.role === 'agronomist'
              ? this.agroVillages(p.id)
                  .map((vid) => this.villageById(vid))
                  .filter((v): v is Village => !!v)
                  .map((v) => ({ id: v.id, name: v.name }))
              : [];
        const farmer = p.role === 'farmer' ? this.farmerByProfile(p.id) : undefined;
        const meta = farmer ? `Farmer · ${this.villageById(farmer.village_id)?.name ?? ''}` : undefined;
        return { ...p, villages, meta };
      })
      .sort((a, b) => order[a.role] - order[b.role] || a.full_name.localeCompare(b.full_name));
  }

  createUser(input: AdminUserInput): Profile {
    const email = input.email.trim().toLowerCase();
    const phone = input.phone.trim();
    if (this.db.profiles.some((p) => lower(p.email) === email)) throw new ApiError('A user with this email already exists');
    if (this.db.profiles.some((p) => p.phone === phone)) throw new ApiError('A user with this phone number already exists');
    if (input.village_ids && input.village_ids.length > MAX_VILLAGES_PER_AGRONOMIST && input.role === 'agronomist') {
      throw new ApiError(`An agronomist can be assigned at most ${MAX_VILLAGES_PER_AGRONOMIST} villages`);
    }
    const profile: Profile = {
      id: this.id('u'),
      role: input.role,
      full_name: input.full_name.trim(),
      phone,
      email,
      avatar_url: null,
      is_active: true,
      language: 'en',
      created_at: this.nowIso(),
    };
    this.db.profiles.push(profile);
    this.credentials.set(email, input.password || 'Demo@123');
    this.notify(profile.id, 'Welcome to AgriConnect', `Your ${ROLE_LABELS[profile.role]} account has been created. You can now log in with your email and password.`, 'registration');
    if (input.role === 'agronomist') {
      const ids = Array.from(new Set(input.village_ids ?? []));
      this.db.agronomistVillages.push(...ids.map((village_id) => ({ agronomist_id: profile.id, village_id })));
      if (ids.length) this.generateTimetable(profile.id, 14);
    }
    return profile;
  }

  setUserActive(profileId: string, isActive: boolean): void {
    const profile = this.requireProfile(profileId);
    if (profile.role === 'admin') throw new ApiError('Admin accounts cannot be deactivated');
    profile.is_active = isActive;
    if (profile.role === 'farmer') {
      const farmer = this.farmerByProfile(profileId);
      if (farmer) farmer.is_active = isActive;
    }
    this.notify(profileId, isActive ? 'Account reactivated' : 'Account deactivated',
      isActive ? 'Your account has been reactivated by the branch admin.' : 'Your account has been deactivated. Please contact the branch admin.', 'registration');
  }

  updateUser(profileId: string, patch: Partial<Pick<Profile, 'full_name' | 'phone' | 'email'>>): void {
    const profile = this.requireProfile(profileId);
    if (patch.email !== undefined) {
      const email = lower(patch.email);
      if (email && this.db.profiles.some((p) => p.id !== profileId && lower(p.email) === email)) throw new ApiError('Email is already in use');
      profile.email = email || null;
    }
    if (patch.phone !== undefined) {
      if (!/^[6-9]\d{9}$/.test(patch.phone)) throw new ApiError('Enter a valid 10-digit mobile number');
      if (this.db.profiles.some((p) => p.id !== profileId && p.phone === patch.phone)) throw new ApiError('Phone number is already in use');
      profile.phone = patch.phone;
    }
    if (patch.full_name !== undefined) profile.full_name = patch.full_name.trim();
  }

  setAgronomistVillages(agronomistId: string, villageIds: string[]): void {
    const agro = this.requireProfile(agronomistId);
    if (agro.role !== 'agronomist') throw new ApiError('Selected user is not an agronomist');
    const unique = Array.from(new Set(villageIds));
    if (unique.length > MAX_VILLAGES_PER_AGRONOMIST) {
      throw new ApiError(`An agronomist can supervise at most ${MAX_VILLAGES_PER_AGRONOMIST} villages`);
    }
    for (const vid of unique) {
      if (!this.villageById(vid)) throw new ApiError('One of the selected villages does not exist');
    }
    this.db.agronomistVillages = this.db.agronomistVillages.filter((av) => av.agronomist_id !== agronomistId);
    this.db.agronomistVillages.push(...unique.map((village_id) => ({ agronomist_id: agronomistId, village_id })));
    if (unique.length) this.generateTimetable(agronomistId, 14);
    this.notify(agronomistId, 'Villages assigned', `You are now supervising ${unique.length} village(s): ${unique.map((id) => this.villageById(id)?.name).join(', ') || 'None'}. Your visit timetable has been updated.`, 'visit');
  }

  /* ─────────────────────────── villages ─────────────────────────── */

  saveVillage(input: VillageInput): Village {
    const data = {
      name: input.name.trim(),
      taluka: input.taluka.trim(),
      district: input.district.trim(),
      state: input.state.trim(),
      pincode: input.pincode.trim(),
      assigned_channel_partner_id: input.assigned_channel_partner_id || null,
      is_active: input.is_active ?? true,
    };
    if (data.assigned_channel_partner_id) {
      const cp = this.profileById(data.assigned_channel_partner_id);
      if (!cp || cp.role !== 'channel_partner') throw new ApiError('Selected channel partner is invalid');
    }
    const duplicate = this.db.villages.find((v) => v.id !== input.id && lower(v.name) === lower(data.name) && lower(v.taluka) === lower(data.taluka));
    if (duplicate) throw new ApiError('A village with this name already exists in the taluka');
    if (input.id) {
      const existing = this.villageById(input.id);
      if (!existing) throw new ApiError('Village not found');
      Object.assign(existing, data);
      return existing;
    }
    const village: Village = { id: this.id('v'), ...data };
    this.db.villages.push(village);
    if (data.assigned_channel_partner_id) {
      this.notify(data.assigned_channel_partner_id, 'New village assigned', `${village.name} (${village.taluka}) has been assigned to you.`, 'registration');
    }
    return village;
  }

  setVillageActive(villageId: string, isActive: boolean): void {
    const village = this.villageById(villageId);
    if (!village) throw new ApiError('Village not found');
    village.is_active = isActive;
  }

  assignVillageCp(villageId: string, cpId: string | null): void {
    const village = this.villageById(villageId);
    if (!village) throw new ApiError('Village not found');
    if (cpId) {
      const cp = this.profileById(cpId);
      if (!cp || cp.role !== 'channel_partner') throw new ApiError('Selected channel partner is invalid');
    }
    village.assigned_channel_partner_id = cpId;
    // Keep existing farmers mapped to the village's channel partner.
    for (const f of this.db.farmers) {
      if (f.village_id === villageId) f.channel_partner_id = cpId;
    }
    if (cpId) {
      this.notify(cpId, 'Village assigned', `${village.name} (${village.taluka}) has been assigned to you.`, 'registration');
    }
  }

  /* ─────────────────────────── catalog ─────────────────────────── */

  saveCategory(input: { id?: string; name: string; parent_id: string | null }): Category {
    const name = input.name.trim();
    if (!name) throw new ApiError('Category name is required');
    if (input.parent_id === input.id && input.id) throw new ApiError('A category cannot be its own parent');
    if (this.db.categories.some((c) => c.id !== input.id && lower(c.name) === lower(name))) {
      throw new ApiError('A category with this name already exists');
    }
    if (input.id) {
      const existing = this.db.categories.find((c) => c.id === input.id);
      if (!existing) throw new ApiError('Category not found');
      existing.name = name;
      existing.parent_id = input.parent_id || null;
      return existing;
    }
    const category: Category = { id: this.id('cat'), name, parent_id: input.parent_id || null };
    this.db.categories.push(category);
    return category;
  }

  saveBrand(input: { id?: string; name: string; logo_url?: string | null }): Brand {
    const name = input.name.trim();
    if (!name) throw new ApiError('Brand name is required');
    if (this.db.brands.some((b) => b.id !== input.id && lower(b.name) === lower(name))) {
      throw new ApiError('A brand with this name already exists');
    }
    if (input.id) {
      const existing = this.db.brands.find((b) => b.id === input.id);
      if (!existing) throw new ApiError('Brand not found');
      existing.name = name;
      existing.logo_url = input.logo_url ?? null;
      return existing;
    }
    const brand: Brand = { id: this.id('br'), name, logo_url: input.logo_url ?? null };
    this.db.brands.push(brand);
    return brand;
  }

  deleteBrand(brandId: string): void {
    if (this.db.products.some((p) => p.brand_id === brandId)) {
      throw new ApiError('This brand is used by one or more products. Reassign those products first.');
    }
    this.db.brands = this.db.brands.filter((b) => b.id !== brandId);
  }

  saveProduct(input: ProductInput): Product {
    if (!input.name.trim()) throw new ApiError('Product name is required');
    if (input.category_id && !this.db.categories.some((c) => c.id === input.category_id)) throw new ApiError('Category not found');
    if (input.brand_id && !this.db.brands.some((b) => b.id === input.brand_id)) throw new ApiError('Brand not found');
    const images = (input.images ?? []).map((i) => i.trim()).filter(Boolean);
    const base = {
      name: input.name.trim(),
      brand_id: input.brand_id || null,
      category_id: input.category_id || null,
      description: input.description.trim(),
      composition: input.composition.trim(),
      specifications: input.specifications.trim(),
      usage_instructions: input.usage_instructions.trim(),
      recommended_dosage: input.recommended_dosage.trim(),
      images: images.length ? images : [FALLBACK_PRODUCT_IMAGE],
      is_active: input.is_active,
    };
    let product: Product;
    if (input.id) {
      const existing = this.productById(input.id);
      if (!existing) throw new ApiError('Product not found');
      Object.assign(existing, base);
      product = existing;
    } else {
      product = { id: this.id('pr'), ...base, created_at: this.nowIso() };
      this.db.products.push(product);
    }
    const clean = (list: string[] | undefined) => Array.from(new Set((list ?? []).map((t) => t.trim()).filter(Boolean)));
    this.db.productCrops = this.db.productCrops.filter((t) => t.product_id !== product.id).concat(clean(input.crops).map((name) => ({ product_id: product.id, name })));
    this.db.productPests = this.db.productPests.filter((t) => t.product_id !== product.id).concat(clean(input.pests).map((name) => ({ product_id: product.id, name })));
    this.db.productDiseases = this.db.productDiseases.filter((t) => t.product_id !== product.id).concat(clean(input.diseases).map((name) => ({ product_id: product.id, name })));
    return product;
  }

  setProductActive(productId: string, isActive: boolean): void {
    const product = this.productById(productId);
    if (!product) throw new ApiError('Product not found');
    product.is_active = isActive;
  }

  saveVariant(input: VariantInput): ProductVariant {
    const product = this.productById(input.product_id);
    if (!product) throw new ApiError('Product not found');
    const pack = input.pack_size.trim();
    if (!pack) throw new ApiError('Pack size is required');
    if (!(input.price > 0)) throw new ApiError('Price must be greater than zero');
    if (this.db.variants.some((v) => v.id !== input.id && v.product_id === input.product_id && lower(v.pack_size) === lower(pack))) {
      throw new ApiError('A pack with this size already exists for the product');
    }
    if (input.id) {
      const variant = this.db.variants.find((v) => v.id === input.id && v.product_id === input.product_id);
      if (!variant) throw new ApiError('Product pack not found');
      variant.pack_size = pack;
      variant.price = input.price;
      variant.is_active = input.is_active;
      if (input.low_stock_threshold !== undefined) this.invByVariant(variant.id).low_stock_threshold = input.low_stock_threshold;
      return variant;
    }
    const variant: ProductVariant = { id: this.id('var'), product_id: input.product_id, pack_size: pack, price: input.price, is_active: input.is_active };
    this.db.variants.push(variant);
    const opening = Math.max(0, Math.trunc(input.opening_stock ?? 0));
    this.db.inventory.push({
      id: this.id('inv'),
      variant_id: variant.id,
      available_qty: opening,
      reserved_qty: 0,
      low_stock_threshold: input.low_stock_threshold ?? DEFAULT_LOW_STOCK_THRESHOLD,
      updated_at: this.nowIso(),
    });
    if (opening > 0) {
      this.db.stockLedger.push({
        id: this.id('sl'),
        variant_id: variant.id,
        type: 'received',
        qty: opening,
        order_id: null,
        note: 'Opening stock',
        created_by: null,
        created_at: this.nowIso(),
      });
    }
    return variant;
  }

  setVariantActive(variantId: string, isActive: boolean): void {
    const variant = this.db.variants.find((v) => v.id === variantId);
    if (!variant) throw new ApiError('Product pack not found');
    variant.is_active = isActive;
  }

  /* ─────────────────────────── crop calendar ─────────────────────────── */

  saveCrop(input: AdminCropInput): Crop {
    const name = input.name.trim();
    if (!name) throw new ApiError('Crop name is required');
    if (this.db.crops.some((c) => c.id !== input.id && lower(c.name) === lower(name))) throw new ApiError('A crop with this name already exists');
    const image_url = input.image_url.trim() || FALLBACK_PRODUCT_IMAGE;
    if (input.id) {
      const crop = this.db.crops.find((c) => c.id === input.id);
      if (!crop) throw new ApiError('Crop not found');
      crop.name = name;
      crop.image_url = image_url;
      return crop;
    }
    const crop: Crop = { id: this.id('cr'), name, image_url };
    this.db.crops.push(crop);
    return crop;
  }

  saveCropStage(input: AdminStageInput): CropStage {
    if (!this.db.crops.some((c) => c.id === input.crop_id)) throw new ApiError('Crop not found');
    if (!input.name.trim()) throw new ApiError('Stage name is required');
    if (input.id) {
      const stage = this.db.cropStages.find((s) => s.id === input.id);
      if (!stage) throw new ApiError('Stage not found');
      stage.name = input.name.trim();
      stage.order_index = input.order_index;
      return stage;
    }
    const stage: CropStage = { id: this.id('cs'), crop_id: input.crop_id, name: input.name.trim(), order_index: input.order_index };
    this.db.cropStages.push(stage);
    return stage;
  }

  deleteCropStage(stageId: string): void {
    const problemIds = this.db.cropProblems.filter((p) => p.stage_id === stageId).map((p) => p.id);
    this.db.cropSolutions = this.db.cropSolutions.filter((s) => !problemIds.includes(s.problem_id));
    this.db.cropProblems = this.db.cropProblems.filter((p) => p.stage_id !== stageId);
    this.db.cropStages = this.db.cropStages.filter((s) => s.id !== stageId);
  }

  saveCropProblem(input: AdminProblemInput): CropProblem {
    if (!this.db.cropStages.some((s) => s.id === input.stage_id)) throw new ApiError('Stage not found');
    if (!input.name.trim()) throw new ApiError('Problem name is required');
    if (input.id) {
      const problem = this.db.cropProblems.find((p) => p.id === input.id);
      if (!problem) throw new ApiError('Problem not found');
      problem.name = input.name.trim();
      problem.description = input.description.trim();
      return problem;
    }
    const problem: CropProblem = { id: this.id('cp'), stage_id: input.stage_id, name: input.name.trim(), description: input.description.trim() };
    this.db.cropProblems.push(problem);
    return problem;
  }

  deleteCropProblem(problemId: string): void {
    this.db.cropSolutions = this.db.cropSolutions.filter((s) => s.problem_id !== problemId);
    this.db.cropProblems = this.db.cropProblems.filter((p) => p.id !== problemId);
  }

  saveCropSolution(input: AdminSolutionInput): CropSolution {
    if (!this.db.cropProblems.some((p) => p.id === input.problem_id)) throw new ApiError('Problem not found');
    if (!input.per_acre_dose.trim()) throw new ApiError('Per-acre dose is required');
    if (input.product_id && !this.productById(input.product_id)) throw new ApiError('Recommended product not found');
    if (input.id) {
      const solution = this.db.cropSolutions.find((s) => s.id === input.id);
      if (!solution) throw new ApiError('Solution not found');
      solution.product_id = input.product_id || null;
      solution.per_acre_dose = input.per_acre_dose.trim();
      solution.note = input.note.trim();
      return solution;
    }
    const solution: CropSolution = {
      id: this.id('cso'),
      problem_id: input.problem_id,
      product_id: input.product_id || null,
      per_acre_dose: input.per_acre_dose.trim(),
      note: input.note.trim(),
    };
    this.db.cropSolutions.push(solution);
    return solution;
  }

  deleteCropSolution(solutionId: string): void {
    this.db.cropSolutions = this.db.cropSolutions.filter((s) => s.id !== solutionId);
  }

  /* ─────────────────────────── reports ─────────────────────────── */

  getReport(reportId: ReportId, range: ReportRange = 'yearly'): ReportResult {
    const start = rangeStart(range).getTime();
    const inRange = (iso: string) => new Date(iso).getTime() >= start;
    const inRangeKey = (key: string) => new Date(`${key}T23:59:59`).getTime() >= start;
    const saleOrders = this.db.orders.filter((o) => isSaleStatus(o.status) && inRange(o.created_at));

    switch (reportId) {
      case 'farmers': {
        const rows = this.listFarmers({ includeInactive: true }).map((f) => ({
          farmer: f.profile.full_name,
          phone: f.profile.phone,
          village: f.village?.name ?? '—',
          channel_partner: f.channel_partner?.full_name ?? 'Unassigned',
          agronomist: f.agronomist?.full_name ?? '—',
          crops: f.crops.join(', ') || '—',
          total_orders: f.total_orders,
          total_spent: f.total_spent,
          last_order: f.last_order_at ? formatDate(f.last_order_at) : 'Never',
          status: f.is_active ? 'Active' : 'Inactive',
        }));
        return {
          id: reportId,
          title: 'Farmer Report',
          description: 'All registered farmers with their mapping, crop focus and lifetime purchase summary.',
          columns: [
            { key: 'farmer', label: 'Farmer' },
            { key: 'phone', label: 'Phone' },
            { key: 'village', label: 'Village' },
            { key: 'channel_partner', label: 'Channel Partner' },
            { key: 'agronomist', label: 'Agronomist' },
            { key: 'crops', label: 'Crops (season)' },
            { key: 'total_orders', label: 'Orders', align: 'right' },
            { key: 'total_spent', label: 'Total Spent (₹)', align: 'right' },
            { key: 'last_order', label: 'Last Order' },
            { key: 'status', label: 'Status' },
          ],
          rows,
        };
      }
      case 'orders': {
        const rows = this.listOrders({ from: new Date(start).toISOString() }).map((o) => ({
          order_no: o.order_no,
          date: formatDate(o.created_at),
          farmer: o.farmer_name,
          village: o.village_name ?? '—',
          source: ORDER_SOURCE_LABELS[o.source],
          status: ORDER_STATUS_LABELS[o.status],
          payment: PAYMENT_STATUS_LABELS[o.payment_status],
          items: o.items.reduce((s, i) => s + i.qty, 0),
          total: o.total,
        }));
        return {
          id: reportId,
          title: 'Order Report',
          description: 'Every order with source, fulfilment status and COD collection state.',
          columns: [
            { key: 'order_no', label: 'Order No' },
            { key: 'date', label: 'Date' },
            { key: 'farmer', label: 'Farmer' },
            { key: 'village', label: 'Village' },
            { key: 'source', label: 'Source' },
            { key: 'status', label: 'Status' },
            { key: 'payment', label: 'Payment' },
            { key: 'items', label: 'Qty', align: 'right' },
            { key: 'total', label: 'Total (₹)', align: 'right' },
          ],
          rows,
        };
      }
      case 'sales_by_product': {
        const map = new Map<string, { product: string; pack: string; qty: number; orders: Set<string>; sales: number }>();
        for (const o of saleOrders) {
          for (const item of this.db.orderItems.filter((i) => i.order_id === o.id)) {
            const variant = this.db.variants.find((v) => v.id === item.variant_id);
            const product = this.productById(variant?.product_id);
            const key = `${product?.name ?? item.product_name}|${item.pack_size}`;
            const entry = map.get(key) ?? { product: product?.name ?? item.product_name, pack: item.pack_size, qty: 0, orders: new Set<string>(), sales: 0 };
            entry.qty += item.qty;
            entry.orders.add(o.id);
            entry.sales += item.line_total;
            map.set(key, entry);
          }
        }
        const rows = Array.from(map.values())
          .sort((a, b) => b.sales - a.sales)
          .map((e) => ({ product: e.product, pack: e.pack, qty: e.qty, orders: e.orders.size, sales: round2(e.sales) }));
        return {
          id: reportId,
          title: 'Sales by Product',
          description: 'Delivered sales grouped by product and pack size for the selected period.',
          columns: [
            { key: 'product', label: 'Product' },
            { key: 'pack', label: 'Pack Size' },
            { key: 'qty', label: 'Qty Sold', align: 'right' },
            { key: 'orders', label: 'Orders', align: 'right' },
            { key: 'sales', label: 'Gross Sales (₹)', align: 'right' },
          ],
          rows,
        };
      }
      case 'cp_performance': {
        const rows = this.db.profiles
          .filter((p) => p.role === 'channel_partner')
          .map((cp) => {
            const villages = this.cpVillages(cp.id);
            const farmers = this.db.farmers.filter((f) => f.channel_partner_id === cp.id);
            const orders = this.db.orders.filter((o) => o.channel_partner_id === cp.id && inRange(o.created_at));
            const ledger = this.db.commissionLedger.filter((e) => e.profile_id === cp.id && inRange(e.created_at));
            return {
              cp: cp.full_name,
              villages: villages.length,
              farmers: farmers.length,
              orders: orders.length,
              delivered: orders.filter((o) => o.status === 'delivered' || o.status === 'payment_confirmed').length,
              sales: round2(orders.filter((o) => isSaleStatus(o.status)).reduce((s, o) => s + o.total, 0)),
              commission_earned: round2(ledger.reduce((s, e) => s + e.amount, 0)),
              commission_received: round2(ledger.filter((e) => e.status === 'received').reduce((s, e) => s + e.amount, 0)),
            };
          });
        return {
          id: reportId,
          title: 'Channel Partner Performance',
          description: 'Village coverage, orders influenced, sales and commission settlement for each channel partner.',
          columns: [
            { key: 'cp', label: 'Channel Partner' },
            { key: 'villages', label: 'Villages', align: 'right' },
            { key: 'farmers', label: 'Farmers', align: 'right' },
            { key: 'orders', label: 'Orders', align: 'right' },
            { key: 'delivered', label: 'Delivered', align: 'right' },
            { key: 'sales', label: 'Sales Value (₹)', align: 'right' },
            { key: 'commission_earned', label: 'Commission Earned (₹)', align: 'right' },
            { key: 'commission_received', label: 'Commission Received (₹)', align: 'right' },
          ],
          rows,
        };
      }
      case 'agronomist_performance': {
        const rows = this.db.profiles
          .filter((p) => p.role === 'agronomist')
          .map((agro) => {
            const villages = this.agroVillages(agro.id);
            const farmers = this.db.farmers.filter((f) => villages.includes(f.village_id));
            const orders = this.db.orders.filter((o) => (o.village_id ? villages.includes(o.village_id) : false) && inRange(o.created_at));
            const reports = this.db.visitReports.filter((r) => r.profile_id === agro.id && inRangeKey(r.visit_date));
            const ledger = this.db.commissionLedger.filter((e) => e.profile_id === agro.id && inRange(e.created_at));
            return {
              agronomist: agro.full_name,
              villages: villages.length,
              farmers: farmers.length,
              orders: orders.length,
              delivered: orders.filter((o) => o.status === 'delivered' || o.status === 'payment_confirmed').length,
              sales: round2(orders.filter((o) => isSaleStatus(o.status)).reduce((s, o) => s + o.total, 0)),
              visits: reports.length,
              farmers_contacted: reports.reduce((s, r) => s + r.farmers_contacted, 0),
              queries_resolved: this.db.queries.filter((q) => q.resolved_by === agro.id && inRange(q.created_at)).length,
              commission: round2(ledger.reduce((s, e) => s + e.amount, 0)),
            };
          });
        return {
          id: reportId,
          title: 'Agronomist Performance',
          description: 'Supervision coverage, field visits, queries resolved and commission for each agronomist.',
          columns: [
            { key: 'agronomist', label: 'Agronomist' },
            { key: 'villages', label: 'Villages', align: 'right' },
            { key: 'farmers', label: 'Farmers', align: 'right' },
            { key: 'orders', label: 'Orders in Villages', align: 'right' },
            { key: 'delivered', label: 'Delivered', align: 'right' },
            { key: 'sales', label: 'Sales Value (₹)', align: 'right' },
            { key: 'visits', label: 'Visit Reports', align: 'right' },
            { key: 'farmers_contacted', label: 'Farmers Contacted', align: 'right' },
            { key: 'queries_resolved', label: 'Queries Resolved', align: 'right' },
            { key: 'commission', label: 'Commission (₹)', align: 'right' },
          ],
          rows,
        };
      }
      case 'field_activity': {
        const rows = this.listVisitReports({ range }).map((r) => ({
          date: formatDate(r.visit_date),
          staff: r.profile_name,
          role: ROLE_LABELS[r.profile_role],
          village: r.village_name,
          farmers_contacted: r.farmers_contacted,
          new_registrations: r.new_registrations,
          orders_generated: r.orders_generated,
          issues: r.issues || 'None',
        }));
        return {
          id: reportId,
          title: 'Field Activity Report',
          description: 'Visit reports submitted by channel partners and agronomists in the selected period.',
          columns: [
            { key: 'date', label: 'Visit Date' },
            { key: 'staff', label: 'Staff' },
            { key: 'role', label: 'Role' },
            { key: 'village', label: 'Village' },
            { key: 'farmers_contacted', label: 'Farmers Contacted', align: 'right' },
            { key: 'new_registrations', label: 'New Registrations', align: 'right' },
            { key: 'orders_generated', label: 'Orders Generated', align: 'right' },
            { key: 'issues', label: 'Issues Reported' },
          ],
          rows,
        };
      }
      case 'inventory': {
        const rows = this.listInventory().map((i) => ({
          product: i.product_name,
          pack: i.pack_size,
          category: i.category_name ?? '—',
          available: i.available_qty,
          reserved: i.reserved_qty,
          threshold: i.low_stock_threshold,
          status: i.stock_status === 'in_stock' ? 'In Stock' : i.stock_status === 'low_stock' ? 'Low Stock' : 'Out of Stock',
          price: i.price,
          stock_value: round2(i.available_qty * i.price),
        }));
        return {
          id: reportId,
          title: 'Inventory Report',
          description: 'Current stock position for every product pack, including reserved quantity and stock value.',
          columns: [
            { key: 'product', label: 'Product' },
            { key: 'pack', label: 'Pack Size' },
            { key: 'category', label: 'Category' },
            { key: 'available', label: 'Available', align: 'right' },
            { key: 'reserved', label: 'Reserved', align: 'right' },
            { key: 'threshold', label: 'Low Stock Threshold', align: 'right' },
            { key: 'status', label: 'Status' },
            { key: 'price', label: 'Price (₹)', align: 'right' },
            { key: 'stock_value', label: 'Stock Value (₹)', align: 'right' },
          ],
          rows,
        };
      }
      case 'commissions': {
        const rows = this.listCommissionEntries({ range }).map((e) => ({
          date: formatDate(e.created_at),
          order_no: e.order_no,
          role: ROLE_LABELS[e.role],
          partner: e.profile_name,
          farmer: e.farmer_name,
          product: `${e.product_name} (${e.pack_size})`,
          amount: e.amount,
          status: COMMISSION_STATUS_LABELS[e.status],
          settled_on: e.settled_at ? formatDate(e.settled_at) : '—',
        }));
        return {
          id: reportId,
          title: 'Commission Report',
          description: 'Commission ledger entries generated on delivered orders with their settlement status.',
          columns: [
            { key: 'date', label: 'Date' },
            { key: 'order_no', label: 'Order No' },
            { key: 'role', label: 'Role' },
            { key: 'partner', label: 'Partner' },
            { key: 'farmer', label: 'Farmer' },
            { key: 'product', label: 'Product' },
            { key: 'amount', label: 'Amount (₹)', align: 'right' },
            { key: 'status', label: 'Status' },
            { key: 'settled_on', label: 'Settled On' },
          ],
          rows,
        };
      }
      default:
        throw new ApiError('Unknown report');
    }
  }
}
