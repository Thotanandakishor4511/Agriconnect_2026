import type { Crop, CropProblem, CropSolution, CropStage, Inventory, Product, ProductVariant } from '@agriconnect/shared';
import type { AgriSupabaseClient } from '../../supabase-client';
import { unwrap } from '../../supabase-helpers';

/** Columns written when a crop is created or updated. */
export type CropWriteRow = Pick<Crop, 'name' | 'image_url'>;

/** Columns updated on an existing growth stage. */
export type StageUpdateRow = Pick<CropStage, 'name' | 'order_index'>;

/** Columns updated on an existing crop problem. */
export type ProblemUpdateRow = Pick<CropProblem, 'name' | 'description'>;

/** Columns updated on an existing recommended solution. */
export type SolutionUpdateRow = Pick<CropSolution, 'product_id' | 'per_acre_dose' | 'note'>;

/**
 * Data access for the crop calendar: crops, growth stages, problems,
 * recommended solutions, plus the product/variant/inventory reads needed to
 * enrich each solution with its linked product.
 *
 * Business rules and calendar assembly stay in `crops.service.ts`.
 */
export function createCropsRepository(sb: AgriSupabaseClient) {
  return {
    /** Reads every crop row ordered by name. */
    async listCropRows(): Promise<Crop[]> {
      return unwrap<Crop[]>(sb.from('crops').select('*').order('name'));
    },

    /** Reads every growth stage row. */
    async listCropStageRows(): Promise<CropStage[]> {
      return unwrap<CropStage[]>(sb.from('crop_stages').select('*'));
    },

    /** Reads every crop problem row. */
    async listCropProblemRows(): Promise<CropProblem[]> {
      return unwrap<CropProblem[]>(sb.from('crop_problems').select('*'));
    },

    /** Reads every recommended solution row. */
    async listCropSolutionRows(): Promise<CropSolution[]> {
      return unwrap<CropSolution[]>(sb.from('crop_solutions').select('*'));
    },

    /** Reads every product row (used to enrich calendar solutions). */
    async listCalendarProductRows(): Promise<Product[]> {
      return unwrap<Product[]>(sb.from('products').select('*'));
    },

    /** Reads every product variant row (used to find each product's cheapest active pack). */
    async listCalendarProductVariantRows(): Promise<ProductVariant[]> {
      return unwrap<ProductVariant[]>(sb.from('product_variants').select('*'));
    },

    /** Reads every inventory row (used to decide whether a linked pack is in stock). */
    async listCalendarInventoryRows(): Promise<Inventory[]> {
      return unwrap<Inventory[]>(sb.from('inventory').select('*'));
    },

    /** Inserts a new crop and returns the saved row. */
    async insertCropRow(row: CropWriteRow): Promise<Crop> {
      return unwrap<Crop>(sb.from('crops').insert(row).select('*').single());
    },

    /** Updates one crop and returns the saved row. */
    async updateCropRowById(cropId: string, row: CropWriteRow): Promise<Crop> {
      return unwrap<Crop>(sb.from('crops').update(row).eq('id', cropId).select('*').single());
    },

    /** Inserts a new growth stage for a crop and returns the saved row. */
    async insertCropStageRow(row: { crop_id: string; name: string; order_index: number }): Promise<CropStage> {
      return unwrap<CropStage>(sb.from('crop_stages').insert(row).select('*').single());
    },

    /** Updates one growth stage and returns the saved row. */
    async updateCropStageRowById(stageId: string, row: StageUpdateRow): Promise<CropStage> {
      return unwrap<CropStage>(sb.from('crop_stages').update(row).eq('id', stageId).select('*').single());
    },

    /** Deletes one growth stage (problems/solutions are removed by DB cascade). */
    async deleteCropStageRowById(stageId: string): Promise<void> {
      await unwrap(sb.from('crop_stages').delete().eq('id', stageId));
    },

    /** Inserts a new problem under a stage and returns the saved row. */
    async insertCropProblemRow(row: { stage_id: string; name: string; description: string }): Promise<CropProblem> {
      return unwrap<CropProblem>(sb.from('crop_problems').insert(row).select('*').single());
    },

    /** Updates one problem and returns the saved row. */
    async updateCropProblemRowById(problemId: string, row: ProblemUpdateRow): Promise<CropProblem> {
      return unwrap<CropProblem>(sb.from('crop_problems').update(row).eq('id', problemId).select('*').single());
    },

    /** Deletes one problem (its solutions are removed by DB cascade). */
    async deleteCropProblemRowById(problemId: string): Promise<void> {
      await unwrap(sb.from('crop_problems').delete().eq('id', problemId));
    },

    /** Inserts a new recommended solution under a problem and returns the saved row. */
    async insertCropSolutionRow(row: {
      problem_id: string;
      product_id: string | null;
      per_acre_dose: string;
      note: string;
    }): Promise<CropSolution> {
      return unwrap<CropSolution>(sb.from('crop_solutions').insert(row).select('*').single());
    },

    /** Updates one recommended solution and returns the saved row. */
    async updateCropSolutionRowById(solutionId: string, row: SolutionUpdateRow): Promise<CropSolution> {
      return unwrap<CropSolution>(sb.from('crop_solutions').update(row).eq('id', solutionId).select('*').single());
    },

    /** Deletes one recommended solution. */
    async deleteCropSolutionRowById(solutionId: string): Promise<void> {
      await unwrap(sb.from('crop_solutions').delete().eq('id', solutionId));
    },
  };
}

export type CropsRepository = ReturnType<typeof createCropsRepository>;
