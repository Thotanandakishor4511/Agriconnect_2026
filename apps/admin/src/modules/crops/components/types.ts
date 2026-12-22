import type { CropCalendarStage, CropProblem, CropSolution } from '@agriconnect/shared';

/** A problem together with its nested solutions (one stage problems array item). */
export type ProblemWithSolutions = CropCalendarStage['problems'][number];

/** A single solution enriched with its linked product summary. */
export type SolutionWithProduct = ProblemWithSolutions['solutions'][number];

/** Open state for the stage add/edit dialog. */
export type StageDialogState = { open: boolean; cropId: string; stage?: CropCalendarStage } | null;

/** Open state for the problem add/edit dialog. */
export type ProblemDialogState = { open: boolean; stageId: string; problem?: CropProblem } | null;

/** Open state for the solution add/edit dialog. */
export type SolutionDialogState = { open: boolean; problemId: string; solution?: CropSolution } | null;
