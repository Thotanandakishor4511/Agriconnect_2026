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
  listCrops(): Promise<Crop[]>;
  getCropCalendars(): Promise<CropCalendar[]>;
}

/** Crop calendar write methods inside `AgriApi['admin']`. */
export interface CropsAdminContract {
  saveCrop(input: AdminCropInput): Promise<Crop>;
  saveCropStage(input: AdminStageInput): Promise<CropStage>;
  deleteCropStage(stageId: string): Promise<void>;
  saveCropProblem(input: AdminProblemInput): Promise<CropProblem>;
  deleteCropProblem(problemId: string): Promise<void>;
  saveCropSolution(input: AdminSolutionInput): Promise<CropSolution>;
  deleteCropSolution(solutionId: string): Promise<void>;
}
