const storyList = document.querySelector("#story-list");
const status = document.querySelector("#status");

async function loadStories() {
    status.textContent = "Loading stories...";

    try {
        const response = await fetch("/api/stories");

        if (!response.ok) {
            throw new Error(`HTTP ${response.status}`);
        }

        const stories = await response.json();

        storyList.replaceChildren();

        for (const story of stories) {
            const article = document.createElement("article");

            const title = document.createElement("h3");
            title.textContent = story.title;

            const summary = document.createElement("p");
            summary.textContent = story.summary;

            const state = document.createElement("p");
            state.textContent = story.published
                ? "Published"
                : "Draft";

            article.append(title, summary, state);
            storyList.append(article);
        }

        status.textContent = stories.length === 0
            ? "No stories found."
            : `${stories.length} stories found.`;

    } catch (error) {
        status.textContent = `Error: ${error.message}`;
    }
}

loadStories();