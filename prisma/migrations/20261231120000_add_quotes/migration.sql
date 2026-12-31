-- CreateTable
CREATE TABLE "Quote" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "chat_id" TEXT NOT NULL,
    "message_id" INTEGER NOT NULL,
    "author_name" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "said_at" DATETIME NOT NULL,
    "saved_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "saved_by_user_id" TEXT NOT NULL
);

-- CreateIndex
CREATE UNIQUE INDEX "Quote_chat_id_message_id_key" ON "Quote"("chat_id", "message_id");
