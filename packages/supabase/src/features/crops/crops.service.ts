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

/** Complete crops feature contract returned to the composition root. */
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
    async listCrops(): Promise<Crop[]> {
      const rows = await repo.listCropRows();
      return [...rows].sort((a, b) => a.name.localeCompare(b.name));
    },

    /**
     * Builds the full crop calendar: stages ordered by `order_index`, their
     * problems and solutions, and each linked solution's product summary with
     * the cheapest active variant and its in-stock flag.
     */
    async getCropCalendars(): Promise<CropCalendar[]> {
      const [crops, stages, problems, solutions, products, variants, inventory] = await Promise.all([
        repo.listCropRows(),
        repo.listStageRows(),
        repo.listProblemRows(),
        repo.listSolutionRows(),
        repo.listProductRows(),
        repo.listVariantRows(),
        repo.listInventoryRows(),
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
    async saveCrop(input: AdminCropInput): Promise<Crop> {
      const name = input.name.trim();
      if (!name) throw new Error('Crop name is required');
      const image_url = input.image_url.trim() || FALLBACK_PRODUCT_IMAGE;
      const row = { name, image_url };
      return input.id ? repo.updateCrop(input.id, row) : repo.insertCrop(row);
    },

    /** Validates and creates/updates a growth stage. */
    async saveCropStage(input: AdminStageInput): Promise<CropStage> {
      if (!input.name.trim()) throw new Error('Stage name is required');
      const row = { name: input.name.trim(), order_index: input.order_index };
      return input.id
        ? repo.updateStage(input.id, row)
        : repo.insertStage({ crop_id: input.crop_id, ...row });
    },

    /** Deletes one growth stage from a crop's calendar. */
    async deleteCropStage(stageId: string): Promise<void> {
      await repo.deleteStage(stageId);
    },

    /** Validates and creates/updates a crop problem. */
    async saveCropProblem(input: AdminProblemInput): Promise<CropProblem> {
      if (!input.name.trim()) throw new Error('Problem name is required');
      const row = { name: input.name.trim(), description: input.description.trim() };
      return input.id
        ? repo.updateProblem(input.id, row)
        : repo.insertProblem({ stage_id: input.stage_id, ...row });
    },

    /** Deletes one problem (together with its solutions) from a stage. */
    async deleteCropProblem(problemId: string): Promise<void> {
      await repo.deleteProblem(problemId);
    },

    /** Validates and creates/updates a recommended solution (product link is optional). */
    async saveCropSolution(input: AdminSolutionInput): Promise<CropSolution> {
      if (!input.per_acre_dose.trim()) throw new Error('Per-acre dose is required');
      const row = {
        product_id: input.product_id || null,
        per_acre_dose: input.per_acre_dose.trim(),
        note: input.note.trim(),
      };
      return input.id
        ? repo.updateSolution(input.id, row)
        : repo.insertSolution({ problem_id: input.problem_id, ...row });
    },

    /** Deletes one recommended solution from a problem. */
    async deleteCropSolution(solutionId: string): Promise<void> {
      await repo.deleteSolution(solutionId);
    },
  };

  return { catalog, admin };
}
