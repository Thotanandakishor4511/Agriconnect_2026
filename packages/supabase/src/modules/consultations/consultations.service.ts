import type { Consultation } from '@agriconnect/shared';
import type { AgriSupabaseClient } from '../../supabase-client';
import { hasValidLimit, lower, paginateRows } from '../../supabase-helpers';
import type { ConsultationUpdatePatch, ConsultationsContract } from './consultations.contract';
import { createConsultationsRepository } from './consultations.repository';

/** Public consultations contract (`AgriApi['consultations']`). */
export type ConsultationsService = ConsultationsContract;

/**
 * Business operations for consultation requests: listing, creation with date
 * validation and staff-only status/assignment updates.
 */
export function createConsultationsService(sb: AgriSupabaseClient): ConsultationsService {
  const repo = createConsultationsRepository(sb);

  return {
    /** Lists enriched consultations visible to the profile, with optional search and pagination. */
    async listConsultationRequests(_profile, params = {}) {
      // RLS limits rows to the farmer's own, assigned agronomist, or staff of the farmer's village.
      const search = lower(params.search).trim();
      const rows = await repo.listConsultationRows(params);
      const enriched = await repo.enrichConsultationRows(rows);
      if (!search) return hasValidLimit(params.limit) ? enriched : paginateRows(enriched, params);
      const filtered = enriched.filter((c) =>
        [c.farmer_name, c.farmer_phone, c.village_name, c.assigned_agronomist_name, c.notes]
          .map(lower)
          .join(' ')
          .includes(search),
      );
      return paginateRows(filtered, params);
    },

    /** Validates and creates a consultation request (farmers may only request their own). */
    async createConsultationRequest(input) {
      const farmer = await repo.findConsultationFarmerById(input.farmerId);
      if (!farmer) throw new Error('Farmer not found');
      if (input.profile.role === 'farmer' && farmer.profile_id !== input.profile.id) {
        throw new Error('You can only request consultations for your own account');
      }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(input.preferredDate)) throw new Error('Please pick a preferred date');
      const row = await repo.insertConsultationRow({
        farmer_id: farmer.id,
        type: input.type,
        preferred_date: input.preferredDate,
        notes: input.notes.trim() || null,
        status: 'requested',
        assigned_agronomist_id: null,
      });
      const [enriched] = await repo.enrichConsultationRows([row]);
      if (!enriched) throw new Error('Consultation could not be loaded');
      return enriched;
    },

    /** Updates status, assigned agronomist or preferred date (admin/agronomist only). */
    async updateConsultationById(consultationId: string, patch: ConsultationUpdatePatch, profile) {
      if (profile.role !== 'admin' && profile.role !== 'agronomist') {
        throw new Error('Only the branch admin or an agronomist can update consultations');
      }
      const current = await repo.findConsultationById(consultationId);
      if (!current) throw new Error('Consultation not found');
      if (current.status === 'completed' || current.status === 'cancelled') throw new Error('This consultation is already closed');
      const update: Partial<Consultation> = {};
      if (patch.status) update.status = patch.status;
      if (patch.assignedAgronomistId !== undefined) {
        if (patch.assignedAgronomistId) {
          const agro = await repo.findProfileRoleById(patch.assignedAgronomistId);
          if (!agro || agro.role !== 'agronomist') throw new Error('Selected user is not an agronomist');
        }
        update.assigned_agronomist_id = patch.assignedAgronomistId;
      }
      if (profile.role === 'agronomist' && update.assigned_agronomist_id === undefined && !current.assigned_agronomist_id && patch.status !== 'cancelled') {
        update.assigned_agronomist_id = profile.id;
      }
      if (patch.preferredDate) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(patch.preferredDate)) throw new Error('Invalid preferred date');
        update.preferred_date = patch.preferredDate;
      }
      if (Object.keys(update).length) {
        await repo.updateConsultationRowById(consultationId, update);
      }
    },
  };
}
