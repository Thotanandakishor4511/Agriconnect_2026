import type { Consultation, ConsultationRow, Farmer } from '@agriconnect/shared';
import type { AgriSupabaseClient } from '../../SupabaseClient';
import { applyRange, fetchAllRows, fetchInChunks, fetchProfilesByIds, fetchVillages, hasValidLimit, indexById, maybe, unwrap } from '../../SupabaseHelpers';

/**
 * Data access for consultation requests: listing, farmer/agronomist lookups,
 * insert and partial updates.
 */
export function createConsultationsRepository(sb: AgriSupabaseClient) {
  return {
    /** Reads consultations newest first; applies SQL pagination when no search is present. */
    async listConsultationRows(params: { search?: string; limit?: number; offset?: number } = {}): Promise<Consultation[]> {
      const ordered = sb.from('consultations').select('*').order('created_at', { ascending: false });
      if (!params.search?.trim()) {
        if (hasValidLimit(params.limit)) return unwrap<Consultation[]>(applyRange(ordered, params));
        return fetchAllRows<Consultation>((from, to) => ordered.range(from, to));
      }
      return fetchAllRows<Consultation>((from, to) => ordered.range(from, to));
    },

    /** Loads the farmer id + profile id needed to validate a new consultation request. */
    async findConsultationFarmerById(farmerId: string): Promise<{ id: string; profile_id: string } | null> {
      return maybe<{ id: string; profile_id: string }>(
        sb.from('farmers').select('id, profile_id').eq('id', farmerId).maybeSingle(),
      );
    },

    /** Inserts a consultation request and returns the saved row. */
    async insertConsultationRow(payload: {
      farmer_id: string;
      type: Consultation['type'];
      preferred_date: string;
      notes: string | null;
      status: 'requested';
      assigned_agronomist_id: null;
    }): Promise<Consultation> {
      return unwrap<Consultation>(sb.from('consultations').insert(payload).select('*').single());
    },

    /** Loads one consultation by id; returns null when missing. */
    async findConsultationById(consultationId: string): Promise<Consultation | null> {
      return maybe<Consultation>(sb.from('consultations').select('*').eq('id', consultationId).maybeSingle());
    },

    /** Loads a profile's role (used to verify assigned users are agronomists). */
    async findProfileRoleById(profileId: string): Promise<{ role: string } | null> {
      return maybe<{ role: string }>(sb.from('profiles').select('role').eq('id', profileId).maybeSingle());
    },

    /** Applies a partial update to one consultation. */
    async updateConsultationRowById(consultationId: string, patch: Partial<Consultation>): Promise<void> {
      await unwrap(sb.from('consultations').update(patch).eq('id', consultationId));
    },

    /** Attaches farmer, village and assigned-agronomist names to raw consultation rows. */
    async enrichConsultationRows(consultations: Consultation[]): Promise<ConsultationRow[]> {
      if (!consultations.length) return [];
      const [villages, farmers] = await Promise.all([
        fetchVillages(sb),
        fetchInChunks(consultations.map((c) => c.farmer_id), (chunk) =>
          unwrap<Pick<Farmer, 'id' | 'profile_id' | 'village_id'>[]>(
            sb.from('farmers').select('id, profile_id, village_id').in('id', chunk),
          ),
        ),
      ]);
      const profiles = await fetchProfilesByIds(sb, [
        ...farmers.map((f) => f.profile_id),
        ...consultations.map((c) => c.assigned_agronomist_id),
      ]);
      const profileMap = indexById(profiles);
      const villageMap = indexById(villages);
      const farmerMap = indexById(farmers);
      return consultations.map((c) => {
        const farmer = farmerMap.get(c.farmer_id);
        const fp = farmer ? profileMap.get(farmer.profile_id) : undefined;
        return {
          ...c,
          farmer_name: fp?.full_name ?? 'Unknown farmer',
          farmer_phone: fp?.phone ?? '',
          village_name: farmer ? villageMap.get(farmer.village_id)?.name ?? null : null,
          assigned_agronomist_name: c.assigned_agronomist_id
            ? profileMap.get(c.assigned_agronomist_id)?.full_name ?? null
            : null,
        };
      });
    },
  };
}

export type ConsultationsRepository = ReturnType<typeof createConsultationsRepository>;
