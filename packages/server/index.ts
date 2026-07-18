import express from 'express';
import type { Request, Response } from 'express';
import dotenv from 'dotenv';
import ollama from 'ollama';
import z from 'zod';

// Load environment variables from your .env file
dotenv.config();

const app = express();

// Request body parsers to handle incoming data correctly from any API tester client
app.use(express.json());
app.use(express.urlencoded({ extended: true })); 

const port = process.env.PORT || 3000;

// Simple health check endpoint
app.get('/api/hello', (req: Request, res: Response) => {
   res.json({ message: 'Hello, World!' });
});

// A localized memory store tracking conversationId -> array of messages

const chatRequestSchema = z.object({
  prompt: z.string().min(1, "Prompt cannot be empty")
  .max(1000, "Prompt is too long"),
conversationId: z.string().optional(),

});
// Main chatbot endpoint
app.post('/api/chat', async (req: Request, res: Response) => {
  const parseResult = chatRequestSchema.safeParse(req.body); 

  if (!parseResult.success) {
    res.status(400).json({ 
      error: parseResult.error.format() 
    });
    return;
  }

  // Validate incoming request body
  // Destructure incoming prompt and conversationId from the request body
  const { prompt, conversationId } = req.body || {};

  if (!prompt) {
    res.status(400).json({ error: "No prompt provided in request body." });
    return;
  }

  // Fallback to a default string identifier if the client didn't supply a conversationId
  const activeChatId = conversationId || "default-session";

  // If this unique conversationId hasn't been initialized yet, set up its history array
  if (!chats[activeChatId]) {
    chats[activeChatId] = [
      { 
        role: 'system', 
        content: 'You are a helpful, direct, and concise assistant. Answer questions accurately and immediately.' 
      }
    ];
  }

  try {
    // 1. Append the new user prompt into this specific session's history stack
    chats[activeChatId].push({ role: 'user', content: prompt });

    // 2. Generate text content using Ollama with the isolated history thread
    const response = await ollama.chat({
      model: 'qwen2.5:0.5b', 
      messages: chats[activeChatId],
      options: {
        temperature: 0.3,
        num_predict: 250 // Gives the model enough headroom to fulfill responses completely
      }
    });

    // 3. Store the local AI response back into this specific history array context
    if (response.message) {
      chats[activeChatId].push({ 
        role: response.message.role, 
        content: response.message.content 
      });
    }

    // Return the response, a fresh generated tracking ID, and the active session ID back to your client
    res.json({ 
      id: crypto.randomUUID(), 
      conversationId: activeChatId,
      message: response.message.content 
    });  
  } 
  catch (error: any) {
    console.error("Ollama Error:", error);
    res.status(500).json({ 
      error: "Ollama API Call Failed", 
      details: error.message || String(error) 
    });
  }
});

// Start listening for network traffic
app.listen(port, () => {
   console.log(`Server is running on http://localhost:${port}`);
});