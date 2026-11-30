import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { downloadApprovedIllustrations } from "../scripts/download-illustrations.mjs";

const projectUrl = "https://project.supabase.co";
const firstStoryId = "11111111-1111-4111-8111-111111111111";
const secondStoryId = "22222222-2222-4222-8222-222222222222";
const jpegBytes = Buffer.from(
  "/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDACgcHiMeGSgjISMtKygwPGRBPDc3PHtYXUlkkYCZlo+AjIqgtObDoKrarYqMyP/L2u71////m8H////6/+b9//j/2wBDASstLTw1PHZBQXb4pYyl+Pj4+Pj4+Pj4+Pj4+Pj4+Pj4+Pj4+Pj4+Pj4+Pj4+Pj4+Pj4+Pj4+Pj4+Pj4+Pj4+Pj4+Pj/wAARCAABAAEDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAT/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFAEBAAAAAAAAAAAAAAAAAAAAA//EABQRAQAAAAAAAAAAAAAAAAAAAAD/2gAMAwEAAhEDEQA/AJgDAf/Z",
  "base64",
);
const pngBytes = Buffer.concat([
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
  Buffer.alloc(32),
]);

async function withOutputDirectory(callback) {
  const outputDirectory = await mkdtemp(
    path.join(os.tmpdir(), "machine-intelligence-illustrations-"),
  );
  try {
    await callback(outputDirectory);
  } finally {
    await rm(outputDirectory, { recursive: true, force: true });
  }
}

test("downloads private JPEG and PNG illustrations under safe story filenames", async () => {
  await withOutputDirectory(async (outputDirectory) => {
    const imageUrls = new Map([
      [
        `${projectUrl}/storage/v1/object/sign/drafts/${firstStoryId}/image.jpg`,
        { bytes: jpegBytes, mimeType: "image/jpeg" },
      ],
      [
        `${projectUrl}/storage/v1/object/sign/drafts/${secondStoryId}/image.png`,
        { bytes: pngBytes, mimeType: "image/png" },
      ],
    ]);
    const fetchedUrls = [];
    const count = await downloadApprovedIllustrations({
      images: [
        {
          storyId: firstStoryId,
          fileName: `${firstStoryId}.jpg`,
          url: [...imageUrls.keys()][0],
        },
        {
          storyId: firstStoryId,
          fileName: `${firstStoryId}.jpg`,
          url: [...imageUrls.keys()][0],
        },
        {
          storyId: secondStoryId,
          fileName: `${secondStoryId}.png`,
          url: [...imageUrls.keys()][1],
        },
      ],
      supabaseUrl: projectUrl,
      outputDirectory,
      fetchImpl: async (url) => {
        fetchedUrls.push(String(url));
        const fixture = imageUrls.get(String(url));
        return new Response(fixture.bytes, {
          headers: { "content-type": fixture.mimeType },
        });
      },
    });

    assert.equal(count, 2);
    assert.equal(fetchedUrls.length, 2);
    assert.deepEqual(
      await readFile(path.join(outputDirectory, `${firstStoryId}.jpg`)),
      jpegBytes,
    );
    assert.deepEqual(
      await readFile(path.join(outputDirectory, `${secondStoryId}.png`)),
      pngBytes,
    );
  });
});

test("rejects untrusted storage links, file names, MIME types, and signatures", async () => {
  await withOutputDirectory(async (outputDirectory) => {
    const baseImage = {
      storyId: firstStoryId,
      fileName: `${firstStoryId}.jpg`,
      url: `${projectUrl}/storage/v1/object/sign/drafts/${firstStoryId}/image.jpg`,
    };
    const inputs = [
      {
        image: { ...baseImage, url: "https://attacker.example/image.jpg" },
        response: new Response(jpegBytes, {
          headers: { "content-type": "image/jpeg" },
        }),
        error: /outside private Supabase draft storage/,
      },
      {
        image: { ...baseImage, fileName: "../image.jpg" },
        response: new Response(jpegBytes, {
          headers: { "content-type": "image/jpeg" },
        }),
        error: /invalid image file name/,
      },
      {
        image: baseImage,
        response: new Response(jpegBytes, {
          headers: { "content-type": "image/png" },
        }),
        error: /unexpected response/,
      },
      {
        image: baseImage,
        response: new Response(Buffer.alloc(40), {
          headers: { "content-type": "image/jpeg" },
        }),
        error: /invalid or exceeded the size limit/,
      },
    ];

    for (const { image, response, error } of inputs) {
      await assert.rejects(
        downloadApprovedIllustrations({
          images: [image],
          supabaseUrl: projectUrl,
          outputDirectory,
          fetchImpl: async () => response,
        }),
        error,
      );
    }
  });
});
