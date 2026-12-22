import type { Brand, Category, Inventory, Product, ProductTag, ProductVariant } from '@agriconnect/shared';
import type { AgriSupabaseClient } from '../../supabase-client';
import { maybe, unwrap } from '../../supabase-helpers';

/** Tag tables that hang off a product. */
export type ProductTagTable = 'product_crops' | 'product_pests' | 'product_diseases';

/** Columns written when a product is created or updated. */
export type ProductWriteRow = Pick<
  Product,
  | 'name'
  | 'brand_id'
  | 'category_id'
  | 'description'
  | 'composition'
  | 'specifications'
  | 'usage_instructions'
  | 'recommended_dosage'
  | 'images'
  | 'is_active'
>;

/** Columns written when a pack size / variant is created. */
export type VariantInsertRow = Pick<ProductVariant, 'product_id' | 'pack_size' | 'price' | 'is_active'>;

/** Columns updated on an existing pack size / variant. */
export type VariantUpdateRow = Pick<ProductVariant, 'pack_size' | 'price' | 'is_active'>;

/**
 * Data access for products, pack sizes, categories and brands.
 *
 * This is the only file that reads/writes the `products`, `product_variants`,
 * `product_crops`, `product_pests`, `product_diseases`, `inventory`,
 * `stock_ledger`, `categories` and `brands` tables. Business rules and display
 * mapping stay in `products.service.ts`.
 */
export function createProductsRepository(sb: AgriSupabaseClient) {
  return {
    /** Reads every product row (catalogue view starts from here). */
    async listAllProductRows(): Promise<Product[]> {
      return unwrap<Product[]>(sb.from('products').select('*'));
    },

    /** Reads every product variant row, including inactive packs. */
    async listAllProductVariantRows(): Promise<ProductVariant[]> {
      return unwrap<ProductVariant[]>(sb.from('product_variants').select('*'));
    },

    /** Reads every inventory row (stock per variant). */
    async listAllInventoryRows(): Promise<Inventory[]> {
      return unwrap<Inventory[]>(sb.from('inventory').select('*'));
    },

    /** Reads every category row ordered by name. */
    async listAllCategoryRows(): Promise<Category[]> {
      return unwrap<Category[]>(sb.from('categories').select('*').order('name'));
    },

    /** Reads every brand row ordered by name. */
    async listAllBrandRows(): Promise<Brand[]> {
      return unwrap<Brand[]>(sb.from('brands').select('*').order('name'));
    },

    /** Reads all tag rows from `product_crops`, `product_pests` or `product_diseases`. */
    async listProductTagRows(table: ProductTagTable): Promise<ProductTag[]> {
      return unwrap<ProductTag[]>(sb.from(table).select('*'));
    },

    /** Loads one product row by id (used to verify the product exists before saving a pack). */
    async findProductRowById(productId: string): Promise<Product | null> {
      return maybe<Product>(sb.from('products').select('*').eq('id', productId).maybeSingle());
    },

    /** Inserts a new product row and returns the saved row. */
    async insertProductRow(row: ProductWriteRow): Promise<Product> {
      return unwrap<Product>(sb.from('products').insert(row).select('*').single());
    },

    /** Updates one product row and returns the saved row. */
    async updateProductRowById(productId: string, row: ProductWriteRow): Promise<Product> {
      return unwrap<Product>(sb.from('products').update(row).eq('id', productId).select('*').single());
    },

    /** Sets `products.is_active` for one product (publish / pause in the marketplace). */
    async updateProductActiveStatusById(productId: string, isActive: boolean): Promise<void> {
      await unwrap(sb.from('products').update({ is_active: isActive }).eq('id', productId));
    },

    /** Deletes every tag row for one product in a tag table. */
    async deleteProductTagRows(productId: string, table: ProductTagTable): Promise<void> {
      await unwrap(sb.from(table).delete().eq('product_id', productId));
    },

    /** Inserts the given tag names for one product. */
    async insertProductTagRows(productId: string, table: ProductTagTable, names: string[]): Promise<void> {
      await unwrap(sb.from(table).insert(names.map((name) => ({ product_id: productId, name }))));
    },

    /** Inserts a new pack size / variant row and returns it. */
    async insertProductVariantRow(row: VariantInsertRow): Promise<ProductVariant> {
      return unwrap<ProductVariant>(sb.from('product_variants').insert(row).select('*').single());
    },

    /** Updates an existing pack size / variant row and returns it. */
    async updateProductVariantRowById(variantId: string, row: VariantUpdateRow): Promise<ProductVariant> {
      return unwrap<ProductVariant>(
        sb.from('product_variants').update(row).eq('id', variantId).select('*').single(),
      );
    },

    /** Sets `product_variants.is_active` for one pack. */
    async updateProductVariantActiveStatusById(variantId: string, isActive: boolean): Promise<void> {
      await unwrap(sb.from('product_variants').update({ is_active: isActive }).eq('id', variantId));
    },

    /** Inserts the opening inventory row for a newly created variant. */
    async insertVariantInventoryRow(row: {
      variant_id: string;
      available_qty: number;
      reserved_qty: number;
      low_stock_threshold: number;
    }): Promise<void> {
      await unwrap(sb.from('inventory').insert(row));
    },

    /** Updates only the low-stock threshold for an existing variant's inventory. */
    async updateVariantLowStockThreshold(variantId: string, lowStockThreshold: number): Promise<void> {
      await unwrap(
        sb.from('inventory').update({ low_stock_threshold: lowStockThreshold }).eq('variant_id', variantId),
      );
    },

    /** Writes an opening-stock ledger entry for a newly created variant. */
    async insertOpeningStockLedgerEntry(variantId: string, qty: number): Promise<void> {
      await unwrap(
        sb.from('stock_ledger').insert({
          variant_id: variantId,
          type: 'received',
          qty,
          order_id: null,
          note: 'Opening stock',
          created_by: null,
        }),
      );
    },

    /** Inserts a new category and returns it. */
    async insertCategoryRow(row: { name: string; parent_id: string | null }): Promise<Category> {
      return unwrap<Category>(sb.from('categories').insert(row).select('*').single());
    },

    /** Updates one category and returns it. */
    async updateCategoryRowById(categoryId: string, row: { name: string; parent_id: string | null }): Promise<Category> {
      return unwrap<Category>(sb.from('categories').update(row).eq('id', categoryId).select('*').single());
    },

    /** Inserts a new brand and returns it. */
    async insertBrandRow(row: { name: string; logo_url: string | null }): Promise<Brand> {
      return unwrap<Brand>(sb.from('brands').insert(row).select('*').single());
    },

    /** Updates one brand and returns it. */
    async updateBrandRowById(brandId: string, row: { name: string; logo_url: string | null }): Promise<Brand> {
      return unwrap<Brand>(sb.from('brands').update(row).eq('id', brandId).select('*').single());
    },

    /** Returns true when at least one product still uses this brand. */
    async isBrandReferencedByProduct(brandId: string): Promise<boolean> {
      const used = await sb.from('products').select('id').eq('brand_id', brandId).limit(1);
      if (used.error) throw new Error(used.error.message);
      return Boolean(used.data && used.data.length);
    },

    /** Deletes one brand row. */
    async deleteBrandRowById(brandId: string): Promise<void> {
      await unwrap(sb.from('brands').delete().eq('id', brandId));
    },
  };
}

export type ProductsRepository = ReturnType<typeof createProductsRepository>;
