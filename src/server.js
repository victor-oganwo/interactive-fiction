import express from "express";
import path from "node:path";
import { fileURLToPath } from "node:url";
import prisma from "./db.js";
import choiceRouter from "./routes/choices.js";
import playRouter from "./routes/plays.js";

const app = express();
const PORT = 3000;

const publicDir = fileURLToPath(
    new URL("../public/", import.meta.url)
);

// Parse JSON request bodies
app.use(express.json());

// Serve frontend files
app.use(express.static(publicDir));

// Get all stories
app.get("/api/stories", async (req, res, next) => {
  try {
    const stories = await prisma.story.findMany({
      orderBy: { id: "asc" }
    });

    res.status(200).json(stories);

  } catch (error) {
    next(error);
  }
});

// Choice API
app.use("/api", choiceRouter);

// Play through API
app.use("/api", playRouter);

// Handle unknown routes
app.use((req, res) => {
  res.status(404).json({
    error: "Not found"
  });
});

// Error-handling middleware
app.use((err, req, res, next) => {
  console.error(err);

  if (err.code === "P2002") {
    return res.status(409).json({
      error: "A record with the same unique fields already exists"
    });
  }

  if (err.code === "P2025") {
    return res.status(404).json({
      error: "Record not found"
    });
  }

  res.status(err.status || 500).json({
    error: err.status === 400
        ? "Invalid request"
        : "Internal server error"
  });
});

app.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
});