import type {
  Brand,
  Category,
  Product,
  ProductDetail,
  ProductFilters,
  ProductInput,
  ProductListItem,
  ProductVariant,
  VariantInput,
} from '@agriconnect/shared';

/** Product-related methods inside `AgriApi['catalog']`. */
export interface ProductsCatalogContract {
  listProductCategories(): Promise<Category[]>;
  listProductBrands(): Promise<Brand[]>;
  listProductCatalog(filters?: ProductFilters): Promise<ProductListItem[]>;
  getProductById(id: string): Promise<ProductDetail | null>;
}

/** Product/category/brand/variant methods inside `AgriApi['admin']`. */
export interface ProductsAdminContract {
  saveProductCategory(input: { id?: string; name: string; parent_id: string | null }): Promise<Category>;
  saveProductBrand(input: { id?: string; name: string; logo_url?: string | null }): Promise<Brand>;
  deleteProductBrandById(brandId: string): Promise<void>;
  saveProductRecord(input: ProductInput): Promise<Product>;
  updateProductActiveStatusById(productId: string, isActive: boolean): Promise<void>;
  saveProductVariant(input: VariantInput): Promise<ProductVariant>;
  updateProductVariantActiveStatusById(variantId: string, isActive: boolean): Promise<void>;
}
