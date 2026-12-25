import type { Village, VillageRow } from '@agriconnect/shared';

/** Input for creating/updating a village. */
export interface VillageInput {
  id?: string;
  name: string;
  taluka: string;
  district: string;
  state: string;
  pincode: string;
  assigned_channel_partner_id?: string | null;
  is_active?: boolean;
}

/** Village list methods inside `AgriApi['locations']`. */
export interface LocationsContract {
  listVillages(): Promise<VillageRow[]>;
}

/** Village administration methods inside `AgriApi['admin']`. */
export interface LocationsAdminContract {
  saveVillageRecord(input: VillageInput): Promise<Village>;
  updateVillageActiveStatusById(villageId: string, isActive: boolean): Promise<void>;
  assignChannelPartnerToVillageById(villageId: string, channelPartnerId: string | null): Promise<void>;
}
