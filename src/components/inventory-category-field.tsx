import { useId, useState } from "react";
import { Select, SelectContent, SelectItem, SelectSeparator, SelectTrigger, SelectValue } from "@/components/ui/select";

type CategoryOption = { slug: string; name: string; product_count: number };
const NEW_CATEGORY = "__new_category__";

export function InventoryCategoryField({ categories, initialCategory = "", loading = false }: {
  categories: CategoryOption[];
  initialCategory?: string;
  loading?: boolean;
}) {
  const id = useId();
  const [category, setCategory] = useState(initialCategory);
  const isNew = category === NEW_CATEGORY;
  const options = [...categories].sort((a, b) => a.name.localeCompare(b.name));
  if (initialCategory && !options.some((option) => option.name === initialCategory)) {
    options.push({ slug: initialCategory, name: initialCategory, product_count: 0 });
    options.sort((a, b) => a.name.localeCompare(b.name));
  }

  return (
    <div className="min-w-0 space-y-2">
      <label htmlFor={id}>Category</label>
      <Select name={isNew ? "category-choice" : "category"} required value={category} onValueChange={setCategory}>
        <SelectTrigger id={id} className="min-h-12 w-full border-2 bg-card text-lg" disabled={loading}>
          <SelectValue placeholder={loading ? "Loading categories…" : "Choose a category"} />
        </SelectTrigger>
        <SelectContent className="max-h-80">
          {options.map((option) => (
            <SelectItem key={option.slug} value={option.name} textValue={option.name} className="min-h-12 text-base">
              {option.name} ({option.product_count})
            </SelectItem>
          ))}
          <SelectSeparator />
          <SelectItem value={NEW_CATEGORY} className="min-h-12 text-base">+ Add new category…</SelectItem>
        </SelectContent>
      </Select>
      {isNew && (
        <label className="block space-y-1">
          <span>New category name</span>
          <input name="category" required autoFocus className="min-h-12 w-full rounded-lg border-2 border-input bg-card px-3 text-lg outline-none focus:border-primary" />
        </label>
      )}
    </div>
  );
}