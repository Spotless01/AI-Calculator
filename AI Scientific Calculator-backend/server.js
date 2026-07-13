import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import OpenAI from "openai";

dotenv.config();

const app = express();
app.use(cors());
app.use(express.json());

const client = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY
});

app.post("/solve-word-problem", async (req, res) => {
  try {
    const { problem } = req.body;

    if (!problem) {
      return res.status(400).json({ error: "Problem is required" });
    }

    const response = await client.chat.completions.create({
      model: "gpt-4o-mini",
      temperature: 0.1,
      messages: [
        {
          role: "system",
          content: `
You are a careful mathematics tutor.
Solve the user's math problem.
Return ONLY valid JSON with this structure:
{
  "expression": "math expression if possible",
  "answer": "final answer",
  "steps": ["step 1", "step 2", "step 3"],
  "spokenAnswer": "short natural voice response"
}
Do not include markdown.
`
        },
        {
          role: "user",
          content: problem
        }
      ]
    });

    const text = response.choices[0].message.content;
    const json = JSON.parse(text);

    res.json(json);

  } catch (error) {
    console.error(error);
    res.status(500).json({
      error: "AI solving failed"
    });
  }
});

app.listen(process.env.PORT || 5000, () => {
  console.log(`AI Calculator backend running on port ${process.env.PORT || 5000}`);
});

app.get("/", (req, res) => {
  res.send("AI Calculator backend is running");
});