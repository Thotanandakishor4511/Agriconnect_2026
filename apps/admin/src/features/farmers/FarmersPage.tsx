'use client';

import React, { useCallback, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { UserPlus } from 'lucide-react';
import type { FarmerListItem } from '@agriconnect/shared';
import { Button, Card, PageHeader } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { FarmerDetailDialog } from './components/FarmerDetailDialog';
import { FarmerStats } from './components/FarmerStats';
import { FarmersFilters, type FarmerFilterValues } from './components/FarmersFilters';
import { FarmersTable } from './components/FarmersTable';
import { RegisterFarmerDialog } from './components/RegisterFarmerDialog';
import { useAdminFarmers, useAdminVillages, useSetFarmerActive } from './hooks/useAdminFarmers';

const INITIAL_FILTERS: FarmerFilterValues = { village: '', activity: 'all' };

/** Farmers screen: stats + filters + table + register/detail dialogs. */
export function FarmersPage() {
  const admin = useAuth((s) => s.profile);
  const [filters, setFilters] = useState<FarmerFilterValues>(INITIAL_FILTERS);
  const [registerOpen, setRegisterOpen] = useState(false);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const farmers = useAdminFarmers();
  const villages = useAdminVillages();
  const setFarmerActive = useSetFarmerActive();
  const setFarmerActiveAsync = setFarmerActive.mutateAsync;
  const all = farmers.data ?? [];

  const filtered = useMemo(
    () =>
      all.filter((f) => {
        if (filters.village && f.village_id !== filters.village) return false;
        const active = f.is_active && f.profile.is_active;
        if (filters.activity === 'active_season') return active && f.ordered_this_season;
        if (filters.activity === 'idle') return active && !f.ordered_this_season;
        if (filters.activity === 'never') return f.total_orders === 0;
        if (filters.activity === 'inactive') return !active;
        return true;
      }),
    [all, filters],
  );

  /** Activates/deactivates a farmer directly from the table row. */
  const toggleActive = useCallback(async (f: FarmerListItem) => {
    setBusyId(f.id);
    try {
      const next = !(f.is_active && f.profile.is_active);
      await setFarmerActiveAsync({ farmerId: f.id, isActive: next });
      toast.success(next ? `${f.profile.full_name} activated` : `${f.profile.full_name} deactivated`);
    } catch {
      // Error toast is shown by useSetFarmerActive.
    } finally {
      setBusyId(null);
    }
  }, [setFarmerActiveAsync]);

  return (
    <div>
      <PageHeader
        title="Farmers"
        description="Every farmer registered through the app or by field staff. Monitor activity, crops and spend; deactivate or register on their behalf."
        actions={
          <Button onClick={() => setRegisterOpen(true)} disabled={!admin}>
            <UserPlus className="size-4" /> Register farmer
          </Button>
        }
      />

      <FarmerStats farmers={all} />

      <Card>
        <FarmersFilters
          value={filters}
          villages={villages.data ?? []}
          onChange={setFilters}
          onClear={() => setFilters(INITIAL_FILTERS)}
        />
        <FarmersTable
          farmers={filtered}
          loading={farmers.isLoading}
          error={farmers.isError ? (farmers.error instanceof Error ? farmers.error.message : 'Could not load farmers') : null}
          busyId={busyId}
          onRetry={() => void farmers.refetch()}
          onView={setDetailId}
          onToggleActive={(f) => void toggleActive(f)}
        />
      </Card>

      <RegisterFarmerDialog
        open={registerOpen}
        onClose={() => setRegisterOpen(false)}
        onSaved={(id) => {
          setRegisterOpen(false);
          setDetailId(id);
        }}
      />
      <FarmerDetailDialog farmerId={detailId} onClose={() => setDetailId(null)} />
    </div>
  );
}
