import prisma from "../src/db.js";

async function main() {
    const existing = await prisma.story.findFirst({
        where: { title: "The Lost Castle" }
    });

    if (existing) {
        console.log("Seed story already exists.");
        return;
    }

    await prisma.$transaction(async (tx) => {

        // 1. Create a story
        const story = await tx.story.create({
            data: {
                title: "The Lost Castle",
                summary: "Escape from an abandoned castle."
            }
        });

        // 2. Create the start scene
        const start = await tx.scene.create({
            data: {
                title: "The Cellar",
                body: "You wake up in a dark cellar.",
                storyId: story.id
            }
        });

        // 3. Create the good ending
        const freedom = await tx.scene.create({
            data: {
                title: "Freedom",
                body: "You escape from the castle.",
                storyId: story.id,
                isEnding: true
            }
        });

        // 4. Create the bad ending
        const captured = await tx.scene.create({
            data: {
                title: "Captured",
                body: "A guard finds you.",
                storyId: story.id,
                isEnding: true
            }
        });

        // 5. Connect the scenes
        await tx.choice.createMany({
            data: [
                {
                    text: "Open the door",
                    fromSceneId: start.id,
                    toSceneId: freedom.id
                },
                {
                    text: "Wait here",
                    fromSceneId: start.id,
                    toSceneId: captured.id
                }
            ]
        });

        // 6. Set the start scene
        await tx.story.update({
            where: { id: story.id },
            data: {
                startSceneId: start.id,
                published: true
            }
        });
    });

    console.log("Seed data created successfully.");
}

main()
    .catch((error) => {
        console.error(error);
        process.exitCode = 1;
    })
    .finally(async () => {
        await prisma.$disconnect();
    });