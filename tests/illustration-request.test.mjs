import assert from "node:assert/strict";
import test from "node:test";
import { GoogleGenAI } from "@google/genai";
import {
  createIllustrationClientConfig,
  createIllustrationRequest,
} from "../lib/ingest/illustration-request.ts";
import { decodeGeminiIllustration } from "../lib/ingest/illustration-image.ts";

test("image generation requests a JPEG through the v1beta Interactions API", async () => {
  let requestUrl;
  let requestBody;
  const jpegBytes = Buffer.alloc(40);
  jpegBytes.set([0xff, 0xd8, 0xff]);
  jpegBytes.set([0xff, 0xd9], 38);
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
            steps: [
              {
                type: "model_output",
                content: [
                  {
                    type: "image",
                    mime_type: "image/jpeg",
                    data: jpegBytes.toString("base64"),
                  },
                ],
              },
            ],
          }),
          { headers: { "content-type": "application/json" } },
        );
      },
    },
  });

  const interaction = await ai.interactions.create({
    model: "gemini-nano-banana-2.1",
    ...createIllustrationRequest({
      headline: "A research system for robotics",
      summary: "Researchers describe a new AI model for robot control.",
    }),
  });

  assert.equal(requestUrl.pathname, "/v1beta/interactions");
  assert.deepEqual(requestBody.response_format, {
    type: "image",
    mime_type: "image/jpeg",
  });
  assert.equal(requestBody.response_modalities, undefined);
  assert.equal(interaction.output_image?.mime_type, "image/jpeg");
  assert.deepEqual(
    decodeGeminiIllustration(interaction.output_image),
    jpegBytes,
  );
});

test("image generation rejects non-JPEG and malformed illustration data", () => {
  assert.throws(
    () =>
      decodeGeminiIllustration({ data: "aGVsbG8=", mime_type: "image/png" }),
    /did not return a JPEG illustration/,
  );
  assert.throws(
    () =>
      decodeGeminiIllustration({
        data: Buffer.alloc(40).toString("base64"),
        mime_type: "image/jpeg",
      }),
    /invalid or oversized JPEG illustration/,
  );

  const request = createIllustrationRequest({
    headline: "A research system for robotics",
    summary: "Researchers describe a new AI model for robot control.",
  });
  assert.match(request.input, /non-photorealistic editorial illustration/);
  assert.match(request.input, /A research system for robotics/);
});
