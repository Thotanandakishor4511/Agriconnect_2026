import {
  FALLBACK_PRODUCT_IMAGE,
  type Crop,
  type CropCalendar,
  type CropProblem,
  type CropSolution,
  type CropStage,
} from '@agriconnect/shared';
import type { AgriSupabaseClient } from '../../supabase-client';
import { indexById } from '../../supabase-helpers';
import type {
  AdminCropInput,
  AdminProblemInput,
  AdminSolutionInput,
  AdminStageInput,
  CropsAdminContract,
  CropsCatalogContract,
} from './crops.contract';
import { createCropsRepository } from './crops.repository';

/** Crop catalog methods inside the `catalog` API group. */
export type CropsCatalogService = CropsCatalogContract;

/** Crop calendar write methods inside the `admin` API group. */
export type CropsAdminService = CropsAdminContract;

/** Complete crops module contract returned to the composition root. */
export type CropsService = {
  catalog: CropsCatalogService;
  admin: CropsAdminService;
};

/**
 * Business operations for the crop calendar: crop → stage → problem →
 * recommended solution → linked product.
 *
 * - Reads rows through `crops.repository.ts` and assembles the nested
 *   `CropCalendar` tree with each solution's cheapest active pack and stock.
 * - Applies trimming/validation and default image rules before writes.
 */
export function createCropsService(sb: AgriSupabaseClient): CropsService {
  const repo = createCropsRepository(sb);

  const catalog: CropsCatalogService = {
    /** Returns every crop ordered by name (marketplace and farm screens). */
    async listCropCatalog(): Promise<Crop[]> {
      const rows = await repo.listCropRows();
      return [...rows].sort((a, b) => a.name.localeCompare(b.name));
    },

    /**
     * Builds the full crop calendar: stages ordered by `order_index`, their
     * problems and solutions, and each linked solution's product summary with
     * the cheapest active variant and its in-stock flag.
     */
    async listCropCalendars(): Promise<CropCalendar[]> {
      const [crops, stages, problems, solutions, products, variants, inventory] = await Promise.all([
        repo.listCropRows(),
        repo.listCropStageRows(),
        repo.listCropProblemRows(),
        repo.listCropSolutionRows(),
        repo.listCalendarProductRows(),
        repo.listCalendarProductVariantRows(),
        repo.listCalendarInventoryRows(),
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
                        ? variants
                            .filter((v) => v.product_id === product.id && v.is_active)
                            .sort((a, b) => Number(a.price) - Number(b.price))[0]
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

  const admin: CropsAdminService = {
    /** Validates and creates/updates a crop, defaulting blank image URLs to the fallback image. */
    async saveCropRecord(input: AdminCropInput): Promise<Crop> {
      const name = input.name.trim();
      if (!name) throw new Error('Crop name is required');
      const image_url = input.image_url.trim() || FALLBACK_PRODUCT_IMAGE;
      const row = { name, image_url };
      return input.id ? repo.updateCropRowById(input.id, row) : repo.insertCropRow(row);
    },

    /** Validates and creates/updates a growth stage. */
    async saveCropStageRecord(input: AdminStageInput): Promise<CropStage> {
      if (!input.name.trim()) throw new Error('Stage name is required');
      const row = { name: input.name.trim(), order_index: input.order_index };
      return input.id
        ? repo.updateCropStageRowById(input.id, row)
        : repo.insertCropStageRow({ crop_id: input.crop_id, ...row });
    },

    /** Deletes one growth stage from a crop's calendar. */
    async deleteCropStageById(stageId: string): Promise<void> {
      await repo.deleteCropStageRowById(stageId);
    },

    /** Validates and creates/updates a crop problem. */
    async saveCropProblemRecord(input: AdminProblemInput): Promise<CropProblem> {
      if (!input.name.trim()) throw new Error('Problem name is required');
      const row = { name: input.name.trim(), description: input.description.trim() };
      return input.id
        ? repo.updateCropProblemRowById(input.id, row)
        : repo.insertCropProblemRow({ stage_id: input.stage_id, ...row });
    },

    /** Deletes one problem (together with its solutions) from a stage. */
    async deleteCropProblemById(problemId: string): Promise<void> {
      await repo.deleteCropProblemRowById(problemId);
    },

    /** Validates and creates/updates a recommended solution (product link is optional). */
    async saveCropSolutionRecord(input: AdminSolutionInput): Promise<CropSolution> {
      if (!input.per_acre_dose.trim()) throw new Error('Per-acre dose is required');
      const row = {
        product_id: input.product_id || null,
        per_acre_dose: input.per_acre_dose.trim(),
        note: input.note.trim(),
      };
      return input.id
        ? repo.updateCropSolutionRowById(input.id, row)
        : repo.insertCropSolutionRow({ problem_id: input.problem_id, ...row });
    },

    /** Deletes one recommended solution from a problem. */
    async deleteCropSolutionById(solutionId: string): Promise<void> {
      await repo.deleteCropSolutionRowById(solutionId);
    },
  };

  return { catalog, admin };
}
