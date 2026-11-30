import assert from "node:assert/strict";
import test from "node:test";
import { GoogleGenAI } from "@google/genai";
import {
  createIllustrationClientConfig,
  createIllustrationRequest,
} from "../lib/ingest/illustration-request.ts";

test("image generation sends image output through the v1beta Interactions API", async () => {
  let requestUrl;
  let requestBody;
  const ai = new GoogleGenAI({
    ...createIllustrationClientConfig("test-key"),
    httpOptions: {
      fetch: async (request) => {
        requestUrl = new URL(request.url);
        requestBody = await request.json();
        return new Response(
          JSON.stringify({
            id: "test-interaction",
            object: "interaction",
            status: "completed",
            model: "gemini-nano-banana-2.1",
            created: "2026-11-30T00:00:00Z",
            updated: "2026-11-30T00:00:00Z",
          }),
          { headers: { "content-type": "application/json" } },
        );
      },
    },
  });

  await ai.interactions.create({
    model: "gemini-nano-banana-2.1",
    ...createIllustrationRequest({
      headline: "A research system for robotics",
      summary: "Researchers describe a new AI model for robot control.",
    }),
  });

  assert.equal(requestUrl.pathname, "/v1beta/interactions");
  assert.deepEqual(requestBody.response_modalities, ["image"]);
});

test("image generation explicitly requests an image response", () => {
  const request = createIllustrationRequest({
    headline: "A research system for robotics",
    summary: "Researchers describe a new AI model for robot control.",
  });

  assert.deepEqual(request.response_modalities, ["image"]);
  assert.match(request.input, /non-photorealistic editorial illustration/);
  assert.match(request.input, /A research system for robotics/);
});
