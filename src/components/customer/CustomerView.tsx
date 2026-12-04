"use client";

import { type KeyboardEvent as ReactKeyboardEvent, useCallback, useEffect, useRef, useState } from "react";
import { api, deviceModel, track } from "@/lib/client/api";
import { computeBreakdown } from "@/lib/pricing";
import type { CartLine, Catalog, Product, Quote, Variation } from "@/lib/types";
import { findProduct, formatINR, naturalCompare } from "@/lib/utils";
import PhotoModal, { type PhotoView } from "../modals/PhotoModal";
import QuoteResultModal from "../modals/QuoteResultModal";
import CartItem from "./CartItem";

const CATALOG_REFRESH_MS = 60000; // pick up price/stock changes while the page stays open

export default function CustomerView() {
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [customerName, setCustomerName] = useState("");
  const [code, setCode] = useState("");
  const [notFound, setNotFound] = useState(false);
  const [resultQuote, setResultQuote] = useState<Quote | null>(null);
  const [photo, setPhoto] = useState<PhotoView>(null);
  const [busy, setBusy] = useState(false);
  const [model, setModel] = useState("");
  const [suggestOpen, setSuggestOpen] = useState(false);
  const [highlight, setHighlight] = useState(-1);
  const codeInputRef = useRef<HTMLInputElement>(null);
  const searchRef = useRef<HTMLDivElement>(null);

  const loadCatalog = useCallback(async () => {
    try {
      setCatalog(await api<Catalog>("/api/catalog"));
      setLoadError(null);
    } catch (e) {
      setLoadError((e as Error).message);
    }
  }, []);

  useEffect(() => {
    loadCatalog();
    const t = setInterval(loadCatalog, CATALOG_REFRESH_MS);
    return () => clearInterval(t);
  }, [loadCatalog]);

  // One visit per browser session (footfall), not per reload.
  useEffect(() => {
    try {
      if (sessionStorage.getItem("twolbox_visit")) return;
      sessionStorage.setItem("twolbox_visit", "1");
    } catch {
      /* private mode — still count it */
    }
    track("visit");
  }, []);

  // Phone model, sent with the quote so it's recorded with the device (shown on the quote number popup).
  useEffect(() => {
    deviceModel().then(setModel);
  }, []);

  // Close the suggestion popup when tapping/clicking outside the search box.
  useEffect(() => {
    const onDown = (e: MouseEvent | TouchEvent) => {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) setSuggestOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("touchstart", onDown);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("touchstart", onDown);
    };
  }, []);

  const products: Product[] = catalog?.products ?? [];
  const groupSlabsFor = (p: Product) => (p.groupId ? catalog?.groupDiscounts?.[p.groupId] : null) ?? null;

  // Add a product — optionally a specific variation of it (used by the popup and by addByCode).
  const addEntry = (prod: Product, variation: Variation | null) => {
    setNotFound(false);
    const vname = variation?.name;
    const exists = cart.find((l) => l.code === prod.code && (l.variation ?? "") === (vname ?? ""));
    if (!exists) {
      setCart([{ code: prod.code, qty: 1, variation: vname }, ...cart]);
      track("add", prod.code);
    }
    setCode("");
    setSuggestOpen(false);
    setHighlight(-1);
    codeInputRef.current?.focus();
  };

  const addByCode = () => {
    const c = code.trim();
    if (!c || !catalog) return; // still loading — don't claim "not found" on a slow connection
    const prod = findProduct(products, c);
    if (!prod) {
      setNotFound(true);
      codeInputRef.current?.select();
      return;
    }
    // A product with variations has no single price — make the customer pick one from the popup.
    if (prod.variations?.length) {
      setSuggestOpen(true);
      setHighlight(0);
      return;
    }
    addEntry(prod, null);
  };

  // Live matches as the customer types: codes that start with the query first, then name matches.
  // A product with variations expands into one pickable row per variation.
  const query = code.trim().toLowerCase();
  const matched = query
    ? products
        .filter((p) => p.code.toLowerCase().startsWith(query) || p.name.toLowerCase().includes(query))
        .sort((a, b) => {
          const ap = a.code.toLowerCase().startsWith(query) ? 0 : 1;
          const bp = b.code.toLowerCase().startsWith(query) ? 0 : 1;
          return ap - bp || naturalCompare(a.code, b.code);
        })
        .slice(0, 6)
    : [];
  const suggestions: { product: Product; variation: Variation | null }[] = matched
    .flatMap((p): { product: Product; variation: Variation | null }[] =>
      p.variations?.length ? p.variations.map((v) => ({ product: p, variation: v })) : [{ product: p, variation: null }]
    )
    .slice(0, 12);
  const showSuggest = suggestOpen && suggestions.length > 0;

  const onSearchKey = (e: ReactKeyboardEvent<HTMLInputElement>) => {
    if (!showSuggest) {
      if (e.key === "Enter") addByCode();
      return;
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setHighlight((h) => Math.min(h + 1, suggestions.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setHighlight((h) => Math.max(h - 1, 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      const s = highlight >= 0 ? suggestions[highlight] : undefined;
      if (s) addEntry(s.product, s.variation);
      else addByCode();
    } else if (e.key === "Escape") {
      setSuggestOpen(false);
      setHighlight(-1);
    }
  };

  // Cart lines are identified by code + chosen variation, so the same product in two variations stays separate.
  const lineKey = (l: CartLine) => l.code + "|" + (l.variation ?? "");
  const setQty = (key: string, qty: number) => setCart(cart.map((l) => (lineKey(l) === key ? { ...l, qty } : l)));
  const remove = (key: string) => {
    const l = cart.find((x) => lineKey(x) === key);
    setCart(cart.filter((x) => lineKey(x) !== key));
    if (l) track("remove", l.code);
  };

  let total = 0;
  let hasCounterItems = false;
  let totalQty = 0;
  const lines = cart.flatMap((line) => {
    const prod = findProduct(products, line.code);
    if (!prod) return [];
    const variation = line.variation ? (prod.variations?.find((v) => v.name === line.variation) ?? null) : null;
    if (line.variation && !variation) return []; // variation removed since the customer added it
    return [{ line, prod, variation }];
  });
  lines.forEach(({ line, prod, variation }) => {
    totalQty += line.qty;
    if (variation) {
      total += variation.price * line.qty;
    } else {
      const bd = computeBreakdown(prod, line.qty, groupSlabsFor(prod));
      if (!prod.askAtCounter) total += bd.lineTotal;
      if (bd.hasCounterPortion && line.qty > 0) hasCounterItems = true;
    }
  });
  total = Math.round(total * 100) / 100;

  // The server recalculates every price from the latest data — the browser only sends codes + quantities.
  const finalize = async () => {
    const items = cart.filter((c) => c.qty > 0).map((c) => ({ code: c.code, qty: c.qty, variation: c.variation }));
    if (!items.length || busy) return;
    setBusy(true);
    try {
      const r = await api<{ quote: Quote }>("/api/quotes", { body: { customerName, items, deviceModel: model } });
      setResultQuote(r.quote);
      setCart([]);
      setCustomerName("");
    } catch (e) {
      alert((e as Error).message);
    } finally {
      setBusy(false);
      loadCatalog(); // stock-pricing stages may have advanced
    }
  };

  const paused = catalog !== null && !catalog.orderingEnabled;

  return (
    <>
      <main id="customerView">
        {loadError && !catalog && (
          <div className="warn" style={{ textAlign: "center" }}>
            {loadError}{" "}
            <button className="small-btn grey" style={{ marginLeft: 6 }} onClick={loadCatalog}>Retry</button>
          </div>
        )}
        {paused ? (
          <div className="warn" style={{ textAlign: "center", padding: "20px 14px", fontSize: 14 }}>
            Product search is temporarily paused. Please check with our staff.
          </div>
        ) : (
          <div>
            <div className="name-box">
              <span className="lbl">Your name (optional)</span>
              <input placeholder="e.g. Rajesh" autoComplete="off" maxLength={80} value={customerName} onChange={(e) => setCustomerName(e.target.value)} />
            </div>
            <div className="search-wrap" ref={searchRef}>
              <div className="search-box">
                <input
                  ref={codeInputRef}
                  placeholder={catalog ? "Enter product code e.g. 1001, 1002" : "Loading products…"}
                  inputMode="numeric"
                  autoComplete="off"
                  role="combobox"
                  aria-expanded={showSuggest}
                  aria-autocomplete="list"
                  value={code}
                  onChange={(e) => {
                    setCode(e.target.value);
                    setSuggestOpen(true);
                    setHighlight(-1);
                    setNotFound(false);
                  }}
                  onFocus={() => code.trim() && setSuggestOpen(true)}
                  onKeyDown={onSearchKey}
                />
                <button onClick={addByCode} disabled={!catalog}>Add</button>
              </div>
              {showSuggest && (
                <ul className="search-suggest" role="listbox">
                  {suggestions.map((s, i) => {
                    const counter = !s.variation && s.product.askAtCounter;
                    return (
                      <li
                        key={s.product.code + "|" + (s.variation?.name ?? "")}
                        role="option"
                        aria-selected={i === highlight}
                        className={"ss-item" + (i === highlight ? " active" : "")}
                        onMouseEnter={() => setHighlight(i)}
                        onClick={() => addEntry(s.product, s.variation)}
                      >
                        <span className="ss-code">{s.product.code}</span>
                        <span className="ss-name">
                          {s.product.name}
                          {s.variation ? <span className="ss-variant"> — {s.variation.name}</span> : ""}
                        </span>
                        <span className={"ss-price" + (counter ? " counter" : "")}>
                          {counter ? "Ask at counter" : formatINR(s.variation ? s.variation.price : s.product.price)}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
            {notFound && <div className="warn">Product code not found. Please check the number on the display.</div>}
            <div>
              {lines.map(({ line, prod, variation }) => (
                <CartItem
                  key={lineKey(line)}
                  product={prod}
                  variation={variation}
                  groupSlabs={groupSlabsFor(prod)}
                  qty={line.qty}
                  onQty={(q) => setQty(lineKey(line), q)}
                  onRemove={() => remove(lineKey(line))}
                  onPhoto={() => prod.photoUrl && setPhoto({ title: prod.name, src: prod.photoUrl })}
                />
              ))}
            </div>
          </div>
        )}
        <div className="notice">
          <b>Note:</b> All prices shown are inclusive of GST. Final price and product availability will be confirmed at the delivery counter.
          This quotation is valid for <b>1 hour</b> only from the time of finalization.
        </div>
      </main>

      {cart.length > 0 && !paused && (
        <div className="cart-summary">
          {hasCounterItems && (
            <div className="counter-notice">⚠ Confirm at counter — your list has product(s) that need price confirmation there.</div>
          )}
          <div className="cart-summary-row">
            <div>
              <div className="total-label">Total (incl. GST)</div>
              <div className="total-amt">{formatINR(total)}</div>
            </div>
            <button className="finalize-btn" disabled={totalQty <= 0 || busy} onClick={finalize}>
              {busy ? "Please wait…" : "Finalize Quote"}
            </button>
          </div>
        </div>
      )}

      <QuoteResultModal quote={resultQuote} onClose={() => setResultQuote(null)} />
      <PhotoModal photo={photo} onClose={() => setPhoto(null)} />
    </>
  );
}

