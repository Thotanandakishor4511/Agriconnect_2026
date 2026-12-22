import type { Crop, CropCalendar, CropProblem, CropSolution, CropStage } from '@agriconnect/shared';

/** Input for creating/updating a crop. */
export interface AdminCropInput {
  id?: string;
  name: string;
  image_url: string;
}

/** Input for creating/updating a crop stage. */
export interface AdminStageInput {
  id?: string;
  crop_id: string;
  name: string;
  order_index: number;
}

/** Input for creating/updating a crop problem. */
export interface AdminProblemInput {
  id?: string;
  stage_id: string;
  name: string;
  description: string;
}

/** Input for creating/updating a crop solution. */
export interface AdminSolutionInput {
  id?: string;
  problem_id: string;
  product_id: string | null;
  per_acre_dose: string;
  note: string;
}

/** Crop catalog methods inside `AgriApi['catalog']`. */
export interface CropsCatalogContract {
  listCropCatalog(): Promise<Crop[]>;
  listCropCalendars(): Promise<CropCalendar[]>;
}

/** Crop calendar write methods inside `AgriApi['admin']`. */
export interface CropsAdminContract {
  saveCropRecord(input: AdminCropInput): Promise<Crop>;
  saveCropStageRecord(input: AdminStageInput): Promise<CropStage>;
  deleteCropStageById(stageId: string): Promise<void>;
  saveCropProblemRecord(input: AdminProblemInput): Promise<CropProblem>;
  deleteCropProblemById(problemId: string): Promise<void>;
  saveCropSolutionRecord(input: AdminSolutionInput): Promise<CropSolution>;
  deleteCropSolutionById(solutionId: string): Promise<void>;
}
