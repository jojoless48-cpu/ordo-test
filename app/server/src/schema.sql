-- ORDO Datenmodell. Der Server speichert Inhalte NUR verschlüsselt (ct = Chiffretext, iv = Nonce).
-- Er kennt weder Passwörter noch Schlüssel: auth_hash ist ein scrypt-Hash des vom Gerät abgeleiteten authKey.
CREATE TABLE IF NOT EXISTS users (
  id            TEXT PRIMARY KEY,
  email         TEXT NOT NULL UNIQUE,
  name_ct       TEXT NOT NULL,          -- Name, mit dem Datenschlüssel verschlüsselt
  auth_hash     TEXT NOT NULL,          -- scrypt(authKey) mit eigenem Salz
  kdf           TEXT NOT NULL,          -- JSON: Argon2id-Parameter + Salz für das Gerät
  enc_data_key  TEXT NOT NULL,          -- Datenschlüssel, mit dem Master-Schlüssel des Nutzers verschlüsselt
  public_key    TEXT NOT NULL,          -- ECDH P-256, öffentlich (zum Teilen von Flächen)
  enc_priv_key  TEXT NOT NULL,          -- privater Schlüssel, mit dem Datenschlüssel verschlüsselt
  created_at    BIGINT NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
  token_hash  TEXT PRIMARY KEY,
  user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  device      TEXT NOT NULL,
  created_at  BIGINT NOT NULL,
  expires_at  BIGINT NOT NULL
);
CREATE TABLE IF NOT EXISTS spaces (
  id          TEXT PRIMARY KEY,
  kind        TEXT NOT NULL CHECK (kind IN ('personal','team')),
  owner_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  meta_ct     TEXT NOT NULL,            -- Name usw., mit dem Flächenschlüssel verschlüsselt
  version     BIGINT NOT NULL DEFAULT 0,
  created_at  BIGINT NOT NULL
);
CREATE TABLE IF NOT EXISTS members (
  space_id    TEXT NOT NULL REFERENCES spaces(id) ON DELETE CASCADE,
  user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role        TEXT NOT NULL CHECK (role IN ('owner','editor','viewer')),
  wrapped_key TEXT NOT NULL,            -- Flächenschlüssel, nur für dieses Mitglied entschlüsselbar
  added_at    BIGINT NOT NULL,
  PRIMARY KEY (space_id, user_id)
);
CREATE TABLE IF NOT EXISTS items (
  space_id    TEXT NOT NULL REFERENCES spaces(id) ON DELETE CASCADE,
  id          TEXT NOT NULL,
  version     BIGINT NOT NULL,          -- Flächen-Version beim letzten Schreiben (für Sync „seit Version x“)
  ct          TEXT NOT NULL,            -- verschlüsselter Inhalt (leer bei gelöscht)
  deleted     BOOLEAN NOT NULL DEFAULT FALSE,
  updated_by  TEXT NOT NULL,
  updated_at  BIGINT NOT NULL,
  PRIMARY KEY (space_id, id)
);
CREATE INDEX IF NOT EXISTS items_by_version ON items (space_id, version);
-- Wiederherstellung: Datenschlüssel zusätzlich mit dem Wiederherstellungsschlüssel verschlüsselt (nur das Gerät kennt ihn)
ALTER TABLE users ADD COLUMN IF NOT EXISTS rec_hash TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS enc_data_key_rec TEXT;
