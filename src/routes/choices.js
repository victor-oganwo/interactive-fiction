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

// PATCH /api/choices/:id
router.patch("/choices/:id", async (req, res, next) => {
    try {
        // 1. Validate choice ID
        const choiceId = Number(req.params.id);

        if (!isValidId(choiceId)) {
            return res.status(400).json({
                error: "Choice ID must be a positive integer"
            });
        }

        // 2. Validate request body
        const body = req.body;

        if (!body || typeof body !== "object"
            || Array.isArray(body)) {
            return res.status(400).json({
                error: "Invalid request body"
            });
        }

        const allowedFields = ["text", "toSceneId"];
        const fields = Object.keys(body);

        if (fields.length === 0) {
            return res.status(400).json({
                error: "No fields to update"
            });
        }

        if (fields.some(field => !allowedFields.includes(field))) {
            return res.status(400).json({
                error: "Only text and toSceneId can be updated"
            });
        }

        // 3. Validate provided fields
        const data = {};

        if (Object.hasOwn(body, "text")) {
            if (typeof body.text !== "string"
                || body.text.trim() === "") {
                return res.status(400).json({
                    error: "Choice text is required"
                });
            }

            data.text = body.text.trim();
        }

        if (Object.hasOwn(body, "toSceneId")) {
            if (!isValidId(body.toSceneId)) {
                return res.status(400).json({
                    error: "Destination scene ID must be a positive integer"
                });
            }

            data.toSceneId = body.toSceneId;
        }

        // 4. Find the existing choice and its source scene
        const choice = await prisma.choice.findUnique({
            where: { id: choiceId },
            include: {
                fromScene: true
            }
        });

        if (!choice) {
            return res.status(404).json({
                error: "Choice not found"
            });
        }

        // 5. Determine the destination after the update
        const targetId = data.toSceneId ?? choice.toSceneId;

        const toScene = await prisma.scene.findUnique({
            where: { id: targetId }
        });

        if (!toScene) {
            return res.status(404).json({
                error: "Destination scene not found"
            });
        }

        // 6. Rule 1: choices must stay inside their story
        if (choice.fromScene.storyId !== toScene.storyId) {
            return res.status(400).json({
                error: "Choice must stay inside the same story"
            });
        }

        // 7. Update the choice
        const updatedChoice = await prisma.choice.update({
            where: { id: choiceId },
            data: data
        });

        // 8. Return the updated choice
        return res.status(200).json(updatedChoice);

    } catch (error) {
        next(error);
    }
});

// DELETE /api/choices/:id
router.delete("/choices/:id", async (req, res, next) => {
    try {
        // 1. Validate choice ID
        const choiceId = Number(req.params.id);

        if (!isValidId(choiceId)) {
            return res.status(400).json({
                error: "Choice ID must be a positive integer"
            });
        }

        // 2. Delete the choice
        await prisma.choice.delete({
            where: { id: choiceId }
        });

        // 3. Return 204 No Content
        return res.status(204).end();

    } catch (error) {
        next(error);
    }
});

export default router;
