"use client";

import { useState } from "react";
import type { Variation } from "@/lib/types";
import Modal from "./Modal";

type Row = { name: string; price: string };

type Props = {
  title: string;
  initial: Variation[];
  onSave: (variations: Variation[]) => void;
  onRemove: () => void;
  onClose: () => void;
};

const lbl = { fontSize: 12.5, color: "var(--muted)" } as const;

// Editor for a product's variations: each is a name + its own flat price, e.g. "8mm" → ₹8.
// Customers see these as separate pickable options in the search popup.
export default function VariationsModal({ title, initial, onSave, onRemove, onClose }: Props) {
  const [rows, setRows] = useState<Row[]>(() =>
    initial.length ? initial.map((v) => ({ name: v.name, price: String(v.price) })) : [{ name: "", price: "" }]
  );
  const [error, setError] = useState<string | null>(null);

  const set = (i: number, k: keyof Row, v: string) => setRows(rows.map((r, j) => (j === i ? { ...r, [k]: v } : r)));

  const save = () => {
    const filled = rows.filter((r) => r.name.trim() || r.price.trim());
    const variations: Variation[] = [];
    for (const [i, r] of filled.entries()) {
      const name = r.name.trim().slice(0, 100);
      const price = parseFloat(r.price);
      if (!name) return setError(`Variation ${i + 1}: enter a name (e.g. 8mm, Red, Large).`);
      if (!Number.isFinite(price) || price < 0) return setError(`Variation ${i + 1}: enter a valid price.`);
      variations.push({ name, price: Math.round(price * 100) / 100 });
    }
    if (new Set(variations.map((v) => v.name.toLowerCase())).size !== variations.length)
      return setError("Two variations use the same name.");
    onSave(variations);
  };

  return (
    <Modal open boxStyle={{ maxWidth: 480 }}>
      <h2>{title}</h2>
      <p style={{ ...lbl, marginTop: -6 }}>
        Add the different versions of this product — each with its own price, e.g. <b>8mm → ₹8</b>, <b>10mm → ₹12</b>. When a
        customer searches this product&apos;s code, each variation shows as a separate option in the pop-up. Leave empty for a
        plain single-price product.
      </p>

      {rows.map((r, i) => (
        <div key={i} className="slab-row">
          <input placeholder="e.g. 8mm / Red / Large" value={r.name} onChange={(e) => set(i, "name", e.target.value)} style={{ flex: 1 }} />
          <span style={lbl}>→ ₹</span>
          <input type="number" step="0.01" min={0} placeholder="price" value={r.price} onChange={(e) => set(i, "price", e.target.value)} style={{ width: 90 }} />
          <button
            className="small-btn red slab-del"
            aria-label="Remove variation"
            onClick={() => setRows(rows.length > 1 ? rows.filter((_, j) => j !== i) : [{ name: "", price: "" }])}
          >
            ✕
          </button>
        </div>
      ))}
      <button className="small-btn grey" style={{ marginBottom: 12 }} onClick={() => setRows([...rows, { name: "", price: "" }])}>
        + Add variation
      </button>

      {error && <div className="err-text" style={{ marginTop: 0 }}>{error}</div>}
      <div className="modal-actions">
        <button className="btn-secondary" onClick={onClose}>Cancel</button>
        <button className="btn-primary" onClick={save}>Save</button>
      </div>
      <button className="small-btn red" style={{ width: "100%", marginTop: 8 }} onClick={onRemove}>
        Remove all variations
      </button>
    </Modal>
  );
}
