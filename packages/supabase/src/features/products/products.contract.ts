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
  listCategories(): Promise<Category[]>;
  listBrands(): Promise<Brand[]>;
  listProducts(filters?: ProductFilters): Promise<ProductListItem[]>;
  getProduct(id: string): Promise<ProductDetail | null>;
}

/** Product/category/brand/variant methods inside `AgriApi['admin']`. */
export interface ProductsAdminContract {
  saveCategory(input: { id?: string; name: string; parent_id: string | null }): Promise<Category>;
  saveBrand(input: { id?: string; name: string; logo_url?: string | null }): Promise<Brand>;
  deleteBrand(brandId: string): Promise<void>;
  saveProduct(input: ProductInput): Promise<Product>;
  setProductActive(productId: string, isActive: boolean): Promise<void>;
  saveVariant(input: VariantInput): Promise<ProductVariant>;
  setVariantActive(variantId: string, isActive: boolean): Promise<void>;
}
