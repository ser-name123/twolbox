"use client";

import type { Product } from "@/lib/types";
import { formatINR } from "@/lib/utils";
import Modal from "./Modal";

type Props = {
  options: Product[] | null; // the product itself first, then its linked variations
  onPick: (product: Product) => void;
  onClose: () => void;
};

// Shown when a customer enters a code that has variations: the product and its linked
// products appear as cards; tapping one adds it to the quote.
export default function ChooseVariationModal({ options, onPick, onClose }: Props) {
  if (!options || !options.length) return null;
  return (
    <Modal open boxStyle={{ maxWidth: 440 }}>
      <h2>Choose an option</h2>
      <p style={{ fontSize: 13, color: "var(--muted)", marginTop: -6, marginBottom: 12 }}>
        Tap the one you want — it will be added to your quote.
      </p>
      <div>
        {options.map((p) => (
          <button key={p.code} className="choose-card" onClick={() => onPick(p)}>
            {p.photoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element -- Blob/data URL thumbnail
              <img className="choose-thumb" src={p.photoUrl} alt="" loading="lazy" />
            ) : (
              <span className="choose-thumb choose-thumb-empty" />
            )}
            <span className="choose-info">
              <span className="choose-name">{p.name}</span>
              <span className="choose-code">Code {p.code}</span>
            </span>
            <span className={"choose-price" + (p.askAtCounter ? " counter" : "")}>
              {p.askAtCounter ? "Ask at counter" : formatINR(p.price)}
            </span>
          </button>
        ))}
      </div>
      <button className="btn-secondary" style={{ width: "100%", marginTop: 12 }} onClick={onClose}>
        Close
      </button>
    </Modal>
  );
}
