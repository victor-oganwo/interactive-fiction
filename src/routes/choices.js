import { Router } from "express";
import prisma from "../db.js";

const router = Router();

// Check whether an ID is a valid positive integer
function isValidId(id) {
    return Number.isInteger(id)
        && id > 0
        && id <= 2147483647;
}

// POST /api/scenes/:id/choices
router.post("/scenes/:id/choices", async (req, res, next) => {
    try {
        // 1. Read request data
        const fromSceneId = Number(req.params.id);
        const { text, toSceneId } = req.body ?? {};

        // 2. Validate input
        if (!isValidId(fromSceneId) || !isValidId(toSceneId)) {
            return res.status(400).json({
                error: "Scene IDs must be positive integers"
            });
        }

        if (typeof text !== "string" || text.trim() === "") {
            return res.status(400).json({
                error: "Choice text is required"
            });
        }

        // 3. Find the source scene
        const fromScene = await prisma.scene.findUnique({
            where: { id: fromSceneId }
        });

        if (!fromScene) {
            return res.status(404).json({
                error: "Source scene not found"
            });
        }

        // 4. Find the destination scene
        const toScene = await prisma.scene.findUnique({
            where: { id: toSceneId }
        });

        if (!toScene) {
            return res.status(404).json({
                error: "Destination scene not found"
            });
        }

        // 5. Rule 1: choices must stay inside their story
        if (fromScene.storyId !== toScene.storyId) {
            return res.status(400).json({
                error: "Choice must stay inside the same story"
            });
        }

        // 6. Create the choice
        const choice = await prisma.choice.create({
            data: {
                text: text.trim(),
                fromSceneId: fromSceneId,
                toSceneId: toSceneId
            }
        });

        // 7. Return the created choice
        return res.status(201).json(choice);

    } catch (error) {
        next(error);
    }
});

export default router;
