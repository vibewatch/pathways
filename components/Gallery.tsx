"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Corridor } from "@/lib/corridor";
import { assetUrl, type Artwork } from "@/lib/types";
import Modal from "./Modal";
import Game from "./Game";

type Panel = "credits" | "game" | null;

export default function Gallery() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const corridor = useRef<Corridor | null>(null);
  const [artworks, setArtworks] = useState<Artwork[]>([]);
  const [selected, setSelected] = useState<Artwork | null>(null);
  const [panel, setPanel] = useState<Panel>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");
  const [fatalError, setFatalError] = useState("");
  const [paused, setPaused] = useState(false);
  const [poster, setPoster] = useState(false);
  const [hint, setHint] = useState(true);
  const [search, setSearch] = useState("");
  const [hover, setHover] = useState<{ artwork: Artwork; x: number; y: number } | null>(null);

  const select = useCallback((artwork: Artwork) => {
    setSelected(artwork);
    setPanel(null);
    setHint(false);
    history.replaceState(null, "", `#tile=${encodeURIComponent(artwork.id)}`);
  }, []);
  const close = useCallback(() => {
    setSelected(null);
    setPanel(null);
    history.replaceState(null, "", location.pathname + location.search);
  }, []);

  useEffect(() => {
    let active = true;
    let instance: Corridor | null = null;
    const abort = new AbortController();
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    async function initialize() {
      let entries: Artwork[];
      try {
        const response = await fetch(assetUrl("data/manifest.json"), { signal: abort.signal });
        if (!response.ok) throw new Error(`Collection request failed (${response.status}).`);
        entries = await response.json();
        if (!entries.length) throw new Error("The collection is empty.");
        if (!active) return;
        setPaused(reduced);
        setPoster(new URLSearchParams(location.search).has("poster"));
        setArtworks(entries);
        const id = new URLSearchParams(location.hash.slice(1)).get("tile");
        const item = entries.find((entry) => entry.id === id);
        if (item) select(item);
      } catch (cause) {
        if (active) { setFatalError(cause instanceof Error ? cause.message : "The collection could not load."); setReady(true); }
        return;
      }
      try {
        const { createCorridor } = await import("@/lib/corridor");
        if (!active || !canvas.current) return;
        instance = await createCorridor({
          canvas: canvas.current,
          artworks: entries,
          onSelect: select,
          onHover: (artwork, x, y) => { if (active) setHover(artwork ? { artwork, x, y } : null); },
          onReady: () => { if (active) setReady(true); },
        });
        if (!active) { instance.dispose(); return; }
        corridor.current = instance;
        instance.setObscured(Boolean(new URLSearchParams(location.hash.slice(1)).get("tile")));
      } catch {
        if (active) {
          setError("The 3D view is unavailable on this device. The complete collection is still yours to explore.");
          setReady(true);
        }
      }
    }
    void initialize();
    const timer = window.setTimeout(() => setHint(false), 12_000);
    return () => { active = false; abort.abort(); clearTimeout(timer); instance?.dispose(); corridor.current = null; };
  }, [select]);

  useEffect(() => {
    corridor.current?.setPaused(paused);
  }, [paused, ready]);
  useEffect(() => {
    corridor.current?.setObscured(Boolean(selected || panel));
  }, [selected, panel, ready]);
  useEffect(() => {
    function hashChanged() {
      const id = new URLSearchParams(location.hash.slice(1)).get("tile");
      setSelected(artworks.find((artwork) => artwork.id === id) || null);
      setPanel(null);
    }
    window.addEventListener("hashchange", hashChanged);
    return () => window.removeEventListener("hashchange", hashChanged);
  }, [artworks]);

  const filtered = artworks.filter((artwork) =>
    `${artwork.title} ${artwork.creator} ${artwork.domain}`.toLowerCase().includes(search.toLowerCase()));

  return <main className={`${poster ? "poster" : ""} ${selected || panel ? "panel-open" : ""}`}>
    <canvas ref={canvas} className="scene" aria-label="Interactive mirrored gallery. Scroll to move; drag to look. Use Credits to browse every image with a keyboard." />
    <div className="scene-vignette" aria-hidden="true" />
    {!ready && <div className="loading" role="status"><span className="loading-point" /><p>Opening the collection</p></div>}
    <div className={`gallery-chrome ${ready ? "is-ready" : ""}`}>
      <header className="gallery-header">
        <h1>Pathways<span className={`beat ${paused ? "still" : ""}`} aria-hidden="true" /></h1>
        <button className="motion-toggle text-button" onClick={() => setPaused(!paused)} aria-pressed={paused}>
          {paused ? "Resume motion" : "Pause motion"} <span aria-hidden="true">{paused ? "\u25b7" : "\u2161"}</span>
        </button>
      </header>
      {hint && !selected && !panel && !error && <p className="hint">Scroll to travel &nbsp;&middot;&nbsp; Drag to look &nbsp;&middot;&nbsp; Arrows to wander &nbsp;&middot;&nbsp; Double-click to approach</p>}
      <nav className="controls" aria-label="Gallery controls">
        <button className="button" disabled={!artworks.length} onClick={() => { setSelected(null); setPanel("game"); setHint(false); }}>Play</button>
        <button className="button" disabled={!artworks.length} onClick={() => select(artworks[Math.floor(Math.random() * artworks.length)])}>Random <span aria-hidden="true">&#8599;</span></button>
        <button className="text-button credits-button" disabled={!artworks.length} onClick={() => { setSelected(null); setPanel("credits"); setHint(false); }}>Credits</button>
      </nav>
      <p className="collection-note">An open collection<span>{artworks.length ? `${artworks.length} images. Countless connections.` : "Art, science, and everything between."}</span></p>
    </div>
    {hover && !selected && !panel && !poster && <p className="hover-caption" style={{
      left: Math.min(hover.x + 18, window.innerWidth - 285),
      top: Math.min(hover.y + 20, window.innerHeight - 80),
    }}>{hover.artwork.title}<span>{hover.artwork.domain}</span></p>}
    {fatalError && <div className="fallback-error" role="alert"><h2>The collection could not open.</h2><p>{fatalError}</p><button className="button" onClick={() => location.reload()}>Try again</button></div>}
    {error && <section className="fallback-collection" aria-label="Collection browser">
      <p className="fallback-notice">{error}</p>
      <div className="fallback-grid">{artworks.map((artwork) => <button key={artwork.id} onClick={() => select(artwork)}>
        <img src={assetUrl(artwork.tile)} alt={artwork.title} loading="lazy" />
      </button>)}</div>
    </section>}
    {selected && <Modal title={selected.title} onClose={close} className="detail-panel">
      <p className="eyebrow">{selected.domain}</p>
      <a className="artwork-link" href={assetUrl(selected.full)} target="_blank" rel="noopener noreferrer" aria-label="Open full-size image">
        <img className="detail-image" src={assetUrl(selected.full)} alt={selected.title} />
      </a>
      <h2>{selected.title}</h2>
      <p className="maker">{selected.creator}{selected.date ? ` \u00b7 ${selected.date}` : ""}</p>
      <p className="detail-description">One small window into {selected.domain}. Follow its source to discover the story, or return to the corridor and find an unexpected connection.</p>
      <dl className="artwork-facts">
        <div><dt>Collection</dt><dd>{selected.collection}</dd></div>
        <div><dt>Image</dt><dd>{selected.width.toLocaleString()} &times; {selected.height.toLocaleString()}</dd></div>
        <div><dt>Rights</dt><dd><a href={selected.licence_url} target="_blank" rel="noopener noreferrer">{selected.licence}</a></dd></div>
      </dl>
      <a className="source-link" href={selected.source_url} target="_blank" rel="noopener noreferrer">Visit collection source <span aria-hidden="true">&nearr;</span></a>
      <button className="text-button next-discovery" onClick={() => select(artworks[Math.floor(Math.random() * artworks.length)])}>Another discovery &rarr;</button>
    </Modal>}
    {panel === "credits" && <Modal title="Collection credits" onClose={close} className="credits-panel">
      <p className="eyebrow">Made to be discovered</p>
      <h2>A world of images.<br />An open invitation.</h2>
      <p className="muted">{artworks.length} images across {new Set(artworks.map((artwork) => artwork.domain)).size} subjects, gathered from open collections. Every image is stored locally with its source and rights information.</p>
      <p className="fine-print">An independent Next.js / TypeScript interpretation inspired by <a href="https://pathways.pplx.app/" target="_blank" rel="noopener noreferrer">Pathways</a>. Not affiliated with the original. Gallery text, code, and games are independently written. NASA imagery does not imply endorsement.</p>
      <label className="search-label" htmlFor="collection-search">Find a work, maker, or subject</label>
      <input id="collection-search" type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search the collection..." />
      <p className="search-count" role="status">{filtered.length} works</p>
      <ol className="credits-list">{filtered.map((artwork) => <li key={artwork.id}>
        <button onClick={() => select(artwork)}><img src={assetUrl(artwork.tile)} alt="" loading="lazy" /><span>{artwork.title}<small>{artwork.creator} &middot; {artwork.collection}</small></span></button>
        <a href={artwork.source_url} target="_blank" rel="noopener noreferrer" aria-label={`Source for ${artwork.title}`}>{artwork.licence} &nearr;</a>
      </li>)}</ol>
    </Modal>}
    {panel === "game" && <Game artworks={artworks} onClose={close} />}
    <noscript><div className="fallback-error">JavaScript is required for the interactive gallery. Enable it to explore the collection.</div></noscript>
  </main>;
}
