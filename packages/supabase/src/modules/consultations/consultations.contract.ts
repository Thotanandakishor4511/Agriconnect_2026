import type { ConsultationRow, ConsultationStatus, ConsultationType, Profile } from '@agriconnect/shared';

/** Filters accepted when listing consultations. */
export interface ConsultationListParams {
  profile: Profile;
  search?: string;
  /** Maximum rows to return. */
  limit?: number;
  /** Zero-based row offset for pagination. */
  offset?: number;
}

/** Fields that can be changed on a consultation. */
export interface ConsultationUpdatePatch {
  status?: ConsultationStatus;
  assignedAgronomistId?: string | null;
  preferredDate?: string;
}

/** Consultation methods exposed as `AgriApi['consultations']`. */
export interface ConsultationsContract {
  listConsultationRequests(profile: Profile, params?: Omit<ConsultationListParams, 'profile'>): Promise<ConsultationRow[]>;
  createConsultationRequest(input: { farmerId: string; type: ConsultationType; preferredDate: string; notes: string; profile: Profile }): Promise<ConsultationRow>;
  updateConsultationById(consultationId: string, patch: ConsultationUpdatePatch, profile: Profile): Promise<void>;
}
