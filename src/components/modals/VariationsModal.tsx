"use client";

import { useState } from "react";
import type { Product } from "@/lib/types";
import { formatINR } from "@/lib/utils";
import Modal from "./Modal";

type Props = {
  title: string;
  selfCode: string;
  initial: string[]; // linked product codes
  products: Product[]; // all products, to resolve code → name/price/photo
  onSave: (codes: string[]) => void;
  onClose: () => void;
};

// Link other product codes as variations of this one. When a customer types this product's code,
// those linked products show up as selectable options (name, photo, price) in the search pop-up.
export default function VariationsModal({ title, selfCode, initial, products, onSave, onClose }: Props) {
  const [linked, setLinked] = useState<string[]>(initial);
  const [input, setInput] = useState("");
  const [error, setError] = useState<string | null>(null);

  const find = (code: string) => products.find((p) => p.code === code);

  const add = () => {
    const code = input.trim();
    if (!code) return;
    if (code === selfCode) return setError("A product can't be a variation of itself.");
    if (!find(code)) return setError(`No product with code ${code}.`);
    if (linked.includes(code)) return setError(`Code ${code} is already linked.`);
    setLinked([...linked, code]);
    setInput("");
    setError(null);
  };

  const removeCode = (code: string) => setLinked(linked.filter((c) => c !== code));

  return (
    <Modal open boxStyle={{ maxWidth: 460 }}>
      <h2>{title}</h2>
      <p style={{ fontSize: 12.5, color: "var(--muted)", marginTop: -6 }}>
        Link other product codes as variations of this one. When a customer types this code, they&apos;ll be shown these as
        selectable options — with name, photo and price — before anything is added.
      </p>

      {linked.length ? (
        <div style={{ margin: "4px 0 12px" }}>
          {linked.map((code) => {
            const p = find(code);
            return (
              <div key={code} className="var-row">
                {p?.photoUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element -- Blob/data URL thumbnail
                  <img className="var-thumb" src={p.photoUrl} alt="" />
                ) : (
                  <span className="var-thumb var-thumb-empty" />
                )}
                <span className="var-code">{code}</span>
                <span className="var-name">{p ? p.name : "(not found — removed?)"}</span>
                <span className="var-price">{p ? (p.askAtCounter ? "Counter" : formatINR(p.price)) : ""}</span>
                <button className="small-btn red" aria-label={`Remove code ${code}`} onClick={() => removeCode(code)}>✕</button>
              </div>
            );
          })}
        </div>
      ) : (
        <div style={{ fontSize: 13, color: "var(--muted)", margin: "6px 0 12px" }}>No variations linked yet.</div>
      )}

      <div className="search-box" style={{ marginBottom: 6 }}>
        <input
          placeholder="Enter a product code"
          inputMode="numeric"
          autoComplete="off"
          value={input}
          onChange={(e) => {
            setInput(e.target.value);
            setError(null);
          }}
          onKeyDown={(e) => e.key === "Enter" && add()}
        />
        <button onClick={add}>+ Add</button>
      </div>

      {error && <div className="err-text" style={{ marginTop: 0 }}>{error}</div>}

      <div className="modal-actions">
        <button className="btn-secondary" onClick={onClose}>Cancel</button>
        <button className="btn-primary" onClick={() => onSave(linked)}>Save</button>
      </div>
    </Modal>
  );
}
