import {
  FALLBACK_PRODUCT_IMAGE,
  stockStatusFor,
  type Brand,
  type Category,
  type Product,
  type ProductFilters,
  type ProductInput,
  type ProductListItem,
  type ProductTag,
  type ProductVariant,
  type VariantInput,
  type VariantWithStock,
} from '@agriconnect/shared';
import type { AgriSupabaseClient } from '../../supabase-client';
import { indexById, lower } from '../../supabase-helpers';
import type { ProductsAdminContract, ProductsCatalogContract } from './products.contract';
import {
  createProductsRepository,
  type ProductTagTable,
  type ProductWriteRow,
} from './products.repository';

/** Product-related methods inside the `catalog` API group. */
export type ProductsCatalogService = ProductsCatalogContract;

/** Product/category/brand/variant methods inside the `admin` API group. */
export type ProductsAdminService = ProductsAdminContract;

/** Complete products module contract returned to the composition root. */
export type ProductsService = {
  catalog: ProductsCatalogService;
  admin: ProductsAdminService;
};

/**
 * Business operations for products, pack sizes, categories and brands.
 *
 * - Reads rows through `products.repository.ts` and builds display models
 *   (`ProductListItem` with stock, prices and tags).
 * - Applies validation/trimming rules before writes.
 * - Used by the admin products screen and by every marketplace screen through
 *   `api.catalog.listProductCatalog` / `api.catalog.getProductById`.
 */
export function createProductsService(sb: AgriSupabaseClient): ProductsService {
  const repo = createProductsRepository(sb);

  /**
   * Loads every product with its active variants, stock levels, category,
   * brand and crop/pest/disease tags. Shared by listProductCatalog/getProductById.
   */
  async function buildProductItems(): Promise<ProductListItem[]> {
    const [products, variants, inventory, categories, brands, pcrops, ppests, pdiseases] = await Promise.all([
      repo.listAllProductRows(),
      repo.listAllProductVariantRows(),
      repo.listAllInventoryRows(),
      repo.listAllCategoryRows(),
      repo.listAllBrandRows(),
      repo.listProductTagRows('product_crops'),
      repo.listProductTagRows('product_pests'),
      repo.listProductTagRows('product_diseases'),
    ]);
    const invMap = new Map(inventory.map((i) => [i.variant_id, i]));
    const categoryMap = indexById(categories);
    const brandMap = indexById(brands);

    /** Converts one raw product row into its display model with active packs and stock status. */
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
  }

  /** Removes duplicates, trims and drops empty values from a tag list. */
  function cleanTagNames(list: string[] | undefined): string[] {
    return Array.from(new Set((list ?? []).map((t) => t.trim()).filter(Boolean)));
  }

  const catalog: ProductsCatalogService = {
    /** Returns every category ordered by name (marketplace filters and admin taxonomy). */
    async listProductCategories(): Promise<Category[]> {
      const rows = await repo.listAllCategoryRows();
      return [...rows].sort((a, b) => a.name.localeCompare(b.name));
    },

    /** Returns every brand ordered by name (marketplace filters and admin taxonomy). */
    async listProductBrands(): Promise<Brand[]> {
      const rows = await repo.listAllBrandRows();
      return [...rows].sort((a, b) => a.name.localeCompare(b.name));
    },

    /**
     * Lists products with optional filters (category including child categories,
     * brand, crop/pest/disease tag, stock and text search). Inactive products are
     * hidden unless `includeInactive` is true. In-stock products sort first, then by name.
     */
    async listProductCatalog(filters: ProductFilters = {}): Promise<ProductListItem[]> {
      const all = await buildProductItems();
      const includeInactive = filters.includeInactive ?? false;
      const categories = await repo.listAllCategoryRows();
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

    /** Returns one product with full relations and stock status, or null when not found. */
    async getProductById(id: string) {
      const all = await buildProductItems();
      return all.find((p) => p.id === id) ?? null;
    },
  };

  const admin: ProductsAdminService = {
    /** Validates and creates/updates a category. */
    async saveProductCategory(input) {
      const name = input.name.trim();
      if (!name) throw new Error('Category name is required');
      if (input.parent_id === input.id && input.id) throw new Error('A category cannot be its own parent');
      const row = { name, parent_id: input.parent_id || null };
      return input.id ? repo.updateCategoryRowById(input.id, row) : repo.insertCategoryRow(row);
    },

    /** Validates and creates/updates a brand. */
    async saveProductBrand(input) {
      const name = input.name.trim();
      if (!name) throw new Error('Brand name is required');
      const row = { name, logo_url: input.logo_url ?? null };
      return input.id ? repo.updateBrandRowById(input.id, row) : repo.insertBrandRow(row);
    },

    /** Deletes a brand only when no product still references it. */
    async deleteProductBrandById(brandId) {
      if (await repo.isBrandReferencedByProduct(brandId)) {
        throw new Error('This brand is used by one or more products. Reassign those products first.');
      }
      await repo.deleteBrandRowById(brandId);
    },

    /**
     * Validates and creates/updates a product, then replaces its crop/pest/disease
     * tags. Uses the fallback product image when no valid image URL is supplied.
     */
    async saveProductRecord(input: ProductInput) {
      if (!input.name.trim()) throw new Error('Product name is required');
      const images = (input.images ?? []).map((i) => i.trim()).filter(Boolean);
      const base: ProductWriteRow = {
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
      const product = input.id ? await repo.updateProductRowById(input.id, base) : await repo.insertProductRow(base);
      const tagTables: Array<[ProductTagTable, string[]]> = [
        ['product_crops', cleanTagNames(input.crops)],
        ['product_pests', cleanTagNames(input.pests)],
        ['product_diseases', cleanTagNames(input.diseases)],
      ];
      for (const [table, list] of tagTables) {
        await repo.deleteProductTagRows(product.id, table);
        if (list.length) {
          await repo.insertProductTagRows(product.id, table, list);
        }
      }
      return product;
    },

    /** Publishes or pauses a product in the marketplace. */
    async updateProductActiveStatusById(productId, isActive) {
      await repo.updateProductActiveStatusById(productId, isActive);
    },

    /**
     * Validates and creates/updates a pack size. Creating a pack also opens its
     * inventory row and (when stock > 0) writes an "Opening stock" ledger entry.
     */
    async saveProductVariant(input: VariantInput) {
      const product = await repo.findProductRowById(input.product_id);
      if (!product) throw new Error('Product not found');
      const pack = input.pack_size.trim();
      if (!pack) throw new Error('Pack size is required');
      if (!(input.price > 0)) throw new Error('Price must be greater than zero');
      if (input.id) {
        const variant = await repo.updateProductVariantRowById(input.id, {
          pack_size: pack,
          price: input.price,
          is_active: input.is_active,
        });
        if (input.low_stock_threshold !== undefined) {
          await repo.updateVariantLowStockThreshold(variant.id, input.low_stock_threshold);
        }
        return variant;
      }
      const variant = await repo.insertProductVariantRow({
        product_id: input.product_id,
        pack_size: pack,
        price: input.price,
        is_active: input.is_active,
      });
      const opening = Math.max(0, Math.trunc(input.opening_stock ?? 0));
      await repo.insertVariantInventoryRow({
        variant_id: variant.id,
        available_qty: opening,
        reserved_qty: 0,
        low_stock_threshold: input.low_stock_threshold ?? 20,
      });
      if (opening > 0) {
        await repo.insertOpeningStockLedgerEntry(variant.id, opening);
      }
      return variant;
    },

    /** Activates or pauses one pack size. */
    async updateProductVariantActiveStatusById(variantId, isActive) {
      await repo.updateProductVariantActiveStatusById(variantId, isActive);
    },
  };

  return { catalog, admin };
}
