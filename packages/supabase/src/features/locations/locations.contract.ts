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
  saveVillage(input: VillageInput): Promise<Village>;
  setVillageActive(villageId: string, isActive: boolean): Promise<void>;
  assignVillageCp(villageId: string, cpId: string | null): Promise<void>;
}
