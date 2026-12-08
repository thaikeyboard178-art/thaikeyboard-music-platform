// D1 batch is transactional. The persisted marker also guards concurrent
// requests in different Worker isolates from swapping the same levels twice.
export async function migrateRhythmLevelOrder(db) {
  const key = "rhythm-level-order-5-6";
  const marker = db.prepare("SELECT 1 FROM data_updates WHERE id=?").bind(key);
  if (await marker.first()) return;

  const pending = "NOT EXISTS (SELECT 1 FROM data_updates WHERE id=?)";
  await db.batch([
    db.prepare(`UPDATE scored_sessions
SET level = 11 - level,
    configuration = CASE
      WHEN exam = 'rhythm-quiz' AND json_extract(configuration, '$.track') = level
        THEN json_set(configuration, '$.track', 11 - level)
      ELSE configuration
    END,
    deck = CASE
      WHEN exam = 'tap-rhythm' THEN json_set(
        deck, '$.configuration.track', 11 - level, '$.exercise.track', 11 - level
      )
      ELSE deck
    END
WHERE exam IN ('tap-rhythm', 'rhythm-quiz') AND level IN (5, 6)
  AND ${pending}`).bind(key),
    db.prepare(`UPDATE practice_sessions
SET level = CAST(11 - CAST(level AS INTEGER) AS TEXT),
    configuration = CASE
      WHEN json_extract(configuration, '$.track') = CAST(level AS INTEGER)
        THEN json_set(configuration, '$.track', 11 - CAST(level AS INTEGER))
      WHEN json_extract(configuration, '$.settings.track') = CAST(level AS INTEGER)
        THEN json_set(configuration, '$.settings.track', 11 - CAST(level AS INTEGER))
      ELSE configuration
    END
WHERE module = 'rhythm-training' AND level IN ('5', '6')
  AND ${pending}`).bind(key),
    db.prepare(`DELETE FROM leaderboard_cache WHERE ${pending}`).bind(key),
    db.prepare("INSERT INTO data_updates(id) VALUES(?) ON CONFLICT(id) DO NOTHING").bind(key),
  ]);
}
