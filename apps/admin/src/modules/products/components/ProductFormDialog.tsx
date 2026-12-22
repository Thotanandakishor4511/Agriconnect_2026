'use client';

import React, { useState } from 'react';
import { toast } from 'sonner';
import {
  productSchema,
  type Brand,
  type Category,
  type ProductInput,
  type ProductListItem,
} from '@agriconnect/shared';
import { Button, Dialog, Field, Input, Select, Textarea } from '@/components/ui';
import { useSaveProduct } from '../hooks/useAdminProducts';

/** Splits a comma/newline separated tag list into unique trimmed values. */
const splitList = (value: string) =>
  Array.from(
    new Set(
      value
        .split(/[\n,]/)
        .map((s) => s.trim())
        .filter(Boolean),
    ),
  );

/** Create/edit product form: details, image URLs, tags and marketplace status. */
export function ProductFormDialog({
  open,
  product,
  categories,
  brands,
  onClose,
  onSaved,
}: {
  open: boolean;
  product?: ProductListItem;
  categories: Category[];
  brands: Brand[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const editing = !!product;
  const saveProduct = useSaveProduct();
  const [name, setName] = useState(product?.name ?? '');
  const [categoryId, setCategoryId] = useState(product?.category_id ?? '');
  const [brandId, setBrandId] = useState(product?.brand_id ?? '');
  const [description, setDescription] = useState(product?.description ?? '');
  const [composition, setComposition] = useState(product?.composition ?? '');
  const [recommendedDosage, setRecommendedDosage] = useState(product?.recommended_dosage ?? '');
  const [usageInstructions, setUsageInstructions] = useState(product?.usage_instructions ?? '');
  const [specifications, setSpecifications] = useState(product?.specifications ?? '');
  const [imagesText, setImagesText] = useState((product?.images ?? []).join('\n'));
  const [cropsText, setCropsText] = useState((product?.crops ?? []).join(', '));
  const [pestsText, setPestsText] = useState((product?.pests ?? []).join(', '));
  const [diseasesText, setDiseasesText] = useState((product?.diseases ?? []).join(', '));
  const [isActive, setIsActive] = useState(product?.is_active ?? true);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [banner, setBanner] = useState<string | null>(null);

  /** Validates the form, saves the product + tags and notifies the parent on success. */
  const submit = async () => {
    const images = splitList(imagesText).filter((u) => /^https?:\/\//.test(u));
    if (splitList(imagesText).length !== images.length) {
      setErrors({ images: 'Every image must be a valid http(s) URL' });
      return;
    }
    const parsed = productSchema.safeParse({
      name,
      category_id: categoryId,
      brand_id: brandId || null,
      description,
      composition,
      specifications,
      usage_instructions: usageInstructions,
      recommended_dosage: recommendedDosage,
      images,
      is_active: isActive,
      crops: splitList(cropsText),
      pests: splitList(pestsText),
      diseases: splitList(diseasesText),
    });
    if (!parsed.success) {
      const map: Record<string, string> = {};
      for (const issue of parsed.error.issues) map[String(issue.path[0])] = issue.message;
      setErrors(map);
      return;
    }
    setErrors({});
    setBanner(null);
    try {
      const input: ProductInput = {
        id: product?.id,
        name: parsed.data.name,
        brand_id: parsed.data.brand_id || null,
        category_id: parsed.data.category_id,
        description: parsed.data.description,
        composition: parsed.data.composition ?? '',
        specifications: parsed.data.specifications ?? '',
        usage_instructions: parsed.data.usage_instructions ?? '',
        recommended_dosage: parsed.data.recommended_dosage ?? '',
        images: parsed.data.images ?? [],
        is_active: parsed.data.is_active ?? true,
        crops: parsed.data.crops ?? [],
        pests: parsed.data.pests ?? [],
        diseases: parsed.data.diseases ?? [],
      };
      const saved = await saveProduct.mutateAsync(input);
      toast.success(editing ? `${saved.name} updated` : `${saved.name} created. Add pack sizes & opening stock next.`);
      onSaved();
    } catch (e) {
      setBanner(e instanceof Error ? e.message : 'Could not save the product');
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o) onClose();
      }}
      title={editing ? `Edit ${product?.name}` : 'Add product'}
      description="Tags power the marketplace filters and the crop calendar recommendations."
      size="xl"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button loading={saveProduct.isPending} onClick={() => void submit()}>
            {editing ? 'Save changes' : 'Create product'}
          </Button>
        </>
      }
    >
      {banner ? <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-[13px] font-medium text-red-700">{banner}</div> : null}
      <div className="grid gap-x-4 sm:grid-cols-2">
        <Field label="Product name" required error={errors.name} className="sm:col-span-2">
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Neem Oil 10,000 PPM" error={errors.name} autoFocus />
        </Field>
        <Field label="Category" required error={errors.category_id}>
          <Select value={categoryId} onChange={(e) => setCategoryId(e.target.value)} error={errors.category_id}>
            <option value="">Select category</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Brand" error={errors.brand_id}>
          <Select value={brandId} onChange={(e) => setBrandId(e.target.value)}>
            <option value="">No brand / generic</option>
            {brands.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Description" required error={errors.description} className="sm:col-span-2">
          <Textarea value={description} onChange={(e) => setDescription(e.target.value)} placeholder="What the product does, target crops and key benefits…" error={errors.description} />
        </Field>
        <Field label="Composition" error={errors.composition}>
          <Input value={composition} onChange={(e) => setComposition(e.target.value)} placeholder="e.g. Azadirachtin 0.15% W/W" />
        </Field>
        <Field label="Recommended dosage" error={errors.recommended_dosage}>
          <Input value={recommendedDosage} onChange={(e) => setRecommendedDosage(e.target.value)} placeholder="e.g. 2–3 ml per litre of water" />
        </Field>
        <Field label="Usage instructions" error={errors.usage_instructions} className="sm:col-span-2">
          <Textarea value={usageInstructions} onChange={(e) => setUsageInstructions(e.target.value)} placeholder="Spray guidance, waiting period, precautions…" />
        </Field>
        <Field label="Specifications" error={errors.specifications} className="sm:col-span-2">
          <Textarea value={specifications} onChange={(e) => setSpecifications(e.target.value)} placeholder="Packaging, shelf life, technical details…" />
        </Field>
        <Field label="Image URLs (one per line, up to 6)" error={errors.images} hint="Use Unsplash / CDN links. The first image is the cover." className="sm:col-span-2">
          <Textarea value={imagesText} onChange={(e) => setImagesText(e.target.value)} placeholder="https://images.unsplash.com/photo-…" className="font-mono text-xs" />
        </Field>
        <Field label="Crops (comma separated)" error={errors.crops} hint="e.g. Cotton, Tomato, Wheat">
          <Input value={cropsText} onChange={(e) => setCropsText(e.target.value)} placeholder="Cotton, Tomato" />
        </Field>
        <Field label="Pests (comma separated)" error={errors.pests}>
          <Input value={pestsText} onChange={(e) => setPestsText(e.target.value)} placeholder="Whitefly, Aphids" />
        </Field>
        <Field label="Diseases (comma separated)" error={errors.diseases} className="sm:col-span-2">
          <Input value={diseasesText} onChange={(e) => setDiseasesText(e.target.value)} placeholder="Early blight, Powdery mildew" />
        </Field>
      </div>
      <label className="mt-1 flex cursor-pointer items-center gap-2 text-sm font-semibold text-ink-soft">
        <input type="checkbox" className="size-4 accent-agri-600" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} />
        Product is live on the marketplace
      </label>
    </Dialog>
  );
}
