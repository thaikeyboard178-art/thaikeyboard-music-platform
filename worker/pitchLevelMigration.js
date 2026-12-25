// Pitch Visual used to skip "higher, lower, same" and count from intervals of a
// second. It now shares the six Levels of Pitch Ear, so every saved Level moves
// up by one. As in the Rhythm migration, the batch is transactional and the
// persisted marker keeps it from running twice.
export async function migratePitchVisualLevels(db) {
  const key = "pitch-visual-six-levels";
  const marker = db.prepare("SELECT 1 FROM data_updates WHERE id=?").bind(key);
  if (await marker.first()) return;

  const pending = "NOT EXISTS (SELECT 1 FROM data_updates WHERE id=?)";
  await db.batch([
    db.prepare(`UPDATE scored_sessions SET level = level + 1
WHERE exam = 'pitch-visual' AND level BETWEEN 1 AND 5 AND ${pending}`).bind(key),
    db.prepare(`UPDATE practice_sessions SET level = CAST(CAST(level AS INTEGER) + 1 AS TEXT)
WHERE module = 'pitch-interval' AND mode = 'visual' AND level IN ('1','2','3','4','5')
  AND ${pending}`).bind(key),
    db.prepare(`DELETE FROM leaderboard_cache WHERE ${pending}`).bind(key),
    db.prepare("INSERT INTO data_updates(id) VALUES(?) ON CONFLICT(id) DO NOTHING").bind(key),
  ]);
}
