-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_ChatAccessGrant" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "granted_user_name" TEXT,
    "granted_user_id" TEXT,
    "granted_chat_id" TEXT NOT NULL,
    "granted_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "action_slug" TEXT NOT NULL,
    "action_by_user_id" TEXT NOT NULL,
    "action_at" DATETIME NOT NULL,
    "deleted_at" DATETIME,
    "deleted_by_user_id" TEXT,
    "updated_at" DATETIME NOT NULL,
    "remarks" TEXT
);
INSERT INTO "new_ChatAccessGrant" ("action_at", "action_by_user_id", "action_slug", "deleted_at", "deleted_by_user_id", "granted_at", "granted_chat_id", "granted_user_id", "granted_user_name", "id", "remarks", "updated_at") SELECT "action_at", "action_by_user_id", "action_slug", "deleted_at", "deleted_by_user_id", "granted_at", "granted_chat_id", "granted_user_id", "granted_user_name", "id", "remarks", "updated_at" FROM "ChatAccessGrant";
DROP TABLE "ChatAccessGrant";
ALTER TABLE "new_ChatAccessGrant" RENAME TO "ChatAccessGrant";
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
