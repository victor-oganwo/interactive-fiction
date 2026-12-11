import {Router} from "express";
import prisma from "../db.js";

const router = Router();

// Validate positive integer IDs
function isValidId(id) {
    return Number.isInteger(id)
        && id > 0
        && id <= 2147483647;
}

// Shared response structure for playthrough APIs
const playInclude = {
    story: {
        select: {
            id: true,
            title: true
        }
    },
    currentScene: {
        select: {
            id: true,
            title: true,
            body: true,
            isEnding: true,
            outgoing: {
                select: {
                    id: true,
                    text: true
                },
                orderBy: {
                    id: "asc"
                }
            }
        }
    }
};

// POST /api/plays
router.post("/plays", async (req, res, next) => {
    try {
        // 1. Read and validate story ID
        const {storyId} = req.body ?? {};

        if (!isValidId(storyId)) {
            return res.status(400).json({
                error: "Story ID must be a positive integer"
            });
        }

        // 2. Find the story and its start scene
        const story = await prisma.story.findUnique({
            where: {id: storyId},
            include: {
                startScene: true
            }
        });

        if (!story) {
            return res.status(404).json({
                error: "Story not found"
            });
        }

        // 3. Check publication status
        if (!story.published) {
            return res.status(409).json({
                error: "Story is not published"
            });
        }

        // 4. Validate the start scene
        if (!story.startScene
            || story.startScene.storyId !== story.id) {
            return res.status(409).json({
                error: "Story has no valid start scene"
            });
        }

        // 5. Create the playthrough
        const play = await prisma.playthrough.create({
            data: {
                storyId: story.id,
                currentSceneId: story.startSceneId
            },
            include: playInclude
        });

        // 6. Return the initial game state
        return res.status(201).json(play);

    } catch (error) {
        next(error);
    }
});

// GET /api/plays/:id
router.get("/plays/:id", async (req, res, next) => {
    try {
        // 1. Validate playthrough ID
        const playId = Number(req.params.id);

        if (!isValidId(playId)) {
            return res.status(400).json({
                error: "Playthrough ID must be a positive integer"
            });
        }

        // 2. Find the playthrough and current scene
        const play = await prisma.playthrough.findUnique({
            where: { id: playId },
            include: playInclude
        });

        if (!play) {
            return res.status(404).json({
                error: "Playthrough not found"
            });
        }

        // 3. Return current game state
        return res.status(200).json(play);

    } catch (error) {
        next(error);
    }
});

export default router;
