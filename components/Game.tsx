"use client";

import { useState } from "react";
import { artworkYear, connectionPuzzle, orderCorrect, orderPuzzle, readScores, saveScore, type SavedScore } from "@/lib/game";
import { assetUrl, type Artwork } from "@/lib/types";
import Modal from "./Modal";

type Screen = "intro" | "order" | "connections" | "finish" | "scores";

export default function Game({ artworks, onClose }: { artworks: Artwork[]; onClose: () => void }) {
  const [screen, setScreen] = useState<Screen>("intro");
  const [level, setLevel] = useState(1);
  const [score, setScore] = useState(0);
  const [cards, setCards] = useState<Artwork[]>([]);
  const [chosen, setChosen] = useState<string[]>([]);
  const [solved, setSolved] = useState<string[]>([]);
  const [mistakes, setMistakes] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [message, setMessage] = useState("");
  const [scores, setScores] = useState<SavedScore[]>([]);

  function startOrder(nextLevel: number) {
    setLevel(nextLevel);
    setCards(orderPuzzle(artworks, nextLevel));
    setChosen([]);
    setRevealed(false);
    setMessage("");
    setScreen("order");
  }
  function startConnections() {
    setCards(connectionPuzzle(artworks));
    setChosen([]);
    setSolved([]);
    setMistakes(0);
    setRevealed(false);
    setMessage("");
    setScreen("connections");
  }
  function move(index: number, direction: number) {
    if (revealed) return;
    const target = index + direction;
    if (target < 0 || target >= cards.length) return;
    const result = [...cards];
    [result[index], result[target]] = [result[target], result[index]];
    setCards(result);
  }
  function checkOrder() {
    const correct = orderCorrect(cards);
    const points = correct ? 1000 * level : 0;
    setScore(score + points);
    setMessage(correct ? `Beautifully placed. +${points.toLocaleString()} points.` : "A different path through time. Here is the chronological sequence.");
    setCards([...cards].sort((a, b) => artworkYear(a.date)! - artworkYear(b.date)!));
    setRevealed(true);
  }
  function choose(id: string) {
    if (revealed) return;
    setChosen((previous) => previous.includes(id) ? previous.filter((item) => item !== id) :
      previous.length < 4 ? [...previous, id] : previous);
    setMessage("");
  }
  function checkConnections() {
    const selected = cards.filter((card) => chosen.includes(card.id));
    if (selected.length !== 4) return;
    if (selected.every((card) => card.domain === selected[0].domain)) {
      const next = [...solved, selected[0].domain];
      const points = 500 * level;
      setSolved(next);
      setChosen([]);
      setScore(score + points);
      setMessage(`Connected: ${selected[0].domain}. +${points.toLocaleString()} points.`);
      if (next.length === 4) setRevealed(true);
    } else {
      const next = mistakes + 1;
      setMistakes(next);
      setChosen([]);
      setMessage(next >= 4 ? "The collection has a few surprises. All connections are revealed below." : `Not quite a group. ${4 - next} attempts remaining.`);
      if (next >= 4) { setSolved([...new Set(cards.map((card) => card.domain))]); setRevealed(true); }
    }
  }
  function finish() {
    setScores(saveScore(score));
    setScreen("finish");
  }

  return <Modal title="Collection games" onClose={onClose} className="game-modal">
    {screen === "intro" && <div className="game-intro">
      <p className="eyebrow">A game of discovery</p>
      <h2>Time &amp; connections</h2>
      <p>Every object has a place in history. Every image has something in common with another.</p>
      <p className="muted">Explore three levels. First, arrange a handful of works from earliest to latest. Then discover four families of four images.</p>
      <div className="actions">
        <button className="button" onClick={() => { setScore(0); startOrder(1); }}>Begin</button>
        <button className="text-button" onClick={() => { setScores(readScores()); setScreen("scores"); }}>Leaderboard</button>
      </div>
      <p className="fine-print">No account, no timer. Your best scores stay in this browser.</p>
    </div>}
    {(screen === "order" || screen === "connections") && <>
      <header className="game-header">
        <p className="eyebrow">Level {level} / 3 <span>{screen === "order" ? "01 - Time" : "02 - Connections"}</span></p>
        <p className="score">Score {score.toLocaleString()}</p>
      </header>
      <h2>{screen === "order" ? "A little journey through time." : "Look for what belongs together."}</h2>
      <p className="muted">{screen === "order" ?
        "Arrange from earliest to latest. Use the arrows on each card to change its place." :
        `Choose four images with a shared subject. ${4 - mistakes} attempts remain.`}</p>
      {screen === "order" ? <ol className="order-cards">
        {cards.map((card, index) => <li key={card.id} className="order-card">
          <div className="card-image"><img src={assetUrl(card.tile)} alt={card.title} /></div>
          <p>{card.title}</p>
          {revealed ? <span className="revealed-date">{card.date}</span> : <div className="reorder">
            <button disabled={index === 0} onClick={() => move(index, -1)} aria-label={`Move ${card.title} earlier`}>&larr;</button>
            <span>{index + 1}</span>
            <button disabled={index === cards.length - 1} onClick={() => move(index, 1)} aria-label={`Move ${card.title} later`}>&rarr;</button>
          </div>}
        </li>)}
      </ol> : <>
        <div className="solved-groups">{solved.map((domain) => <div key={domain}>
          <h3>{domain}</h3>
          <p>{cards.filter((card) => card.domain === domain).map((card) => card.title).join(" / ")}</p>
        </div>)}</div>
        <div className="connection-cards">{cards.filter((card) => !solved.includes(card.domain)).map((card) =>
          <button key={card.id} className={`connection-card ${chosen.includes(card.id) ? "selected" : ""}`}
            onClick={() => choose(card.id)} aria-pressed={chosen.includes(card.id)}>
            <img src={assetUrl(card.tile)} alt="" />
            <span>{level === 3 ? `Object ${cards.indexOf(card) + 1}` : card.title}</span>
          </button>)}</div>
      </>}
      <p className="game-message" role="status">{message}</p>
      <div className="actions game-actions">
        {!revealed && <button className="button" disabled={screen === "connections" && chosen.length !== 4}
          onClick={screen === "order" ? checkOrder : checkConnections}>{screen === "order" ? "Check sequence" : "Connect four"}</button>}
        {revealed && <button className="button" onClick={screen === "order" ? startConnections : level < 3 ? () => startOrder(level + 1) : finish}>
          {screen === "order" ? "Find connections" : level < 3 ? "Next level" : "See results"}
        </button>}
        {screen === "connections" && !revealed && <button className="text-button" onClick={() => {
          setMistakes(4); setSolved([...new Set(cards.map((card) => card.domain))]); setChosen([]); setRevealed(true); setMessage("All four families, revealed.");
        }}>Reveal groups</button>}
      </div>
    </>}
    {(screen === "finish" || screen === "scores") && <div className="game-intro">
      <p className="eyebrow">{screen === "finish" ? "Journey complete" : "Your collection of scores"}</p>
      <h2>{screen === "finish" ? `${score.toLocaleString()} points.` : "Personal leaderboard"}</h2>
      <p className="muted">Saved on this device only. This static site does not send scores to a server.</p>
      {scores.length ? <ol className="leaderboard">{scores.map((item, index) => <li key={`${item.date}-${index}`}>
        <span>{String(index + 1).padStart(2, "0")}</span><strong>{item.score.toLocaleString()}</strong>
        <time dateTime={item.date}>{new Date(item.date).toLocaleDateString()}</time>
      </li>)}</ol> : <p>No journeys recorded yet.</p>}
      <div className="actions">
        <button className="button" onClick={() => { setScore(0); startOrder(1); }}>Play again</button>
        <button className="text-button" onClick={onClose}>Back to the gallery</button>
      </div>
    </div>}
  </Modal>;
}
