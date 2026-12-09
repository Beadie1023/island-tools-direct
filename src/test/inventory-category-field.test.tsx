import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { InventoryCategoryField } from "@/components/inventory-category-field";

afterEach(cleanup);
const categories = [
  { slug: "bolts", name: "Bolts", product_count: 297 },
  { slug: "screws", name: "Screws", product_count: 40 },
];

function openCategories() {
  fireEvent.keyDown(screen.getByRole("combobox", { name: "Category" }), { key: "ArrowDown" });
}

describe("Inventory categories", () => {
  it("submits the selected existing category name", () => {
    const { container } = render(<form><InventoryCategoryField categories={categories} /></form>);
    openCategories();
    fireEvent.click(screen.getByRole("option", { name: "Bolts (297)" }));
    const form = container.querySelector("form");
    if (!form) throw new Error("Missing form");
    expect(new FormData(form).get("category")).toBe("Bolts");
  });

  it("preserves the existing category when editing inventory", () => {
    const { container } = render(<form><InventoryCategoryField categories={categories} initialCategory="Screws" /></form>);
    const form = container.querySelector("form");
    if (!form) throw new Error("Missing form");
    expect(new FormData(form).get("category")).toBe("Screws");
  });

  it("submits the entered new category instead of the dropdown sentinel", () => {
    const { container } = render(<form><InventoryCategoryField categories={categories} /></form>);
    openCategories();
    fireEvent.click(screen.getByRole("option", { name: "+ Add new category…" }));
    fireEvent.change(screen.getByLabelText("New category name"), { target: { value: "Safety equipment" } });
    const form = container.querySelector("form");
    if (!form) throw new Error("Missing form");
    expect(new FormData(form).getAll("category")).toEqual(["Safety equipment"]);
  });
});