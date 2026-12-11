/*
  Warnings:

  - A unique constraint covering the columns `[fromSceneId,toSceneId,text]` on the table `Choice` will be added. If there are existing duplicate values, this will fail.

*/
-- CreateIndex
CREATE UNIQUE INDEX "Choice_fromSceneId_toSceneId_text_key" ON "Choice"("fromSceneId", "toSceneId", "text");
