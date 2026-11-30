import assert from "node:assert/strict";
import test from "node:test";
import {
  createIllustrationClientConfig,
  createIllustrationRequest,
} from "../lib/ingest/illustration-request.ts";

test("image generation uses the API version that supports image responses", () => {
  assert.deepEqual(createIllustrationClientConfig("test-key"), {
    apiKey: "test-key",
    apiVersion: "v1beta",
  });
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
