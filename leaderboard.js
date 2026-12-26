// Browser helper shared by the game and the leaderboard page.
const Leaderboard = (() => {
  async function getTop() {
    const r = await fetch("/api/scores", { cache: "no-store" });
    if (!r.ok) throw new Error("unavailable");
    return (await r.json()).scores;
  }
  async function submit(name, streak) {
    const r = await fetch("/api/scores", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name, streak }) });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(data.error || "Could not save your score.");
    return data;
  }
  // A streak earns a place if the board has room or it beats the 10th-place score.
  function qualifies(scores, streak) {
    return streak >= 1 && (scores.length < 10 || streak > scores[scores.length - 1].streak);
  }
  return { getTop, submit, qualifies };
})();
