-- CreateTable
CREATE TABLE "DisabledCommand" (
    "action_slug" TEXT NOT NULL PRIMARY KEY,
    "disabled_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "disabled_by_user_id" TEXT NOT NULL
);
