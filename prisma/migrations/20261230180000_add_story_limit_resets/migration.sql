-- CreateTable
CREATE TABLE "StoryLimitReset" (
    "chat_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "reset_at" DATETIME NOT NULL,
    "reset_by_user_id" TEXT NOT NULL,

    PRIMARY KEY ("chat_id", "user_id")
);
