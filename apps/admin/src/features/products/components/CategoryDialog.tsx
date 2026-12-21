'use client';

import React, { useState } from 'react';
import { toast } from 'sonner';
import type { Category } from '@agriconnect/shared';
import { Button, Dialog, Field, Input, Select } from '@/components/ui';
import { useSaveCategory } from '../hooks/useAdminProducts';

/** Add/edit category dialog with optional parent category selection. */
export function CategoryDialog({
  open,
  category,
  categories,
  onClose,
  onSaved,
}: {
  open: boolean;
  category?: Category;
  categories: Category[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const saveCategory = useSaveCategory();
  const [name, setName] = useState(category?.name ?? '');
  const [parentId, setParentId] = useState(category?.parent_id ?? '');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  /** Validates and creates/updates the category, then notifies the parent. */
  const submit = async () => {
    if (name.trim().length < 2) {
      setError('Category name must be at least 2 characters');
      return;
    }
    setError(null);
    setBusy(true);
    try {
      await saveCategory.mutateAsync({ id: category?.id, name: name.trim(), parent_id: parentId || null });
      toast.success(category ? 'Category updated' : 'Category added');
      onSaved();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save the category');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o) onClose();
      }}
      title={category ? `Edit ${category.name}` : 'Add category'}
      size="sm"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button loading={busy} onClick={() => void submit()}>
            Save category
          </Button>
        </>
      }
    >
      <Field label="Name" required error={error ?? undefined}>
        <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Bio-fertilizers" autoFocus />
      </Field>
      <Field label="Parent category (optional)">
        <Select value={parentId} onChange={(e) => setParentId(e.target.value)}>
          <option value="">Top-level category</option>
          {categories.filter((c) => c.id !== category?.id).map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </Select>
      </Field>
    </Dialog>
  );
}
