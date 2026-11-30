import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const PNG_SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

function expectedMimeType(fileName) {
  return /\.png$/i.test(fileName) ? "image/png" : "image/jpeg";
}

function hasExpectedSignature(fileName, bytes) {
  if (/\.png$/i.test(fileName)) {
    return bytes.subarray(0, PNG_SIGNATURE.length).equals(PNG_SIGNATURE);
  }
  return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
}

export async function downloadApprovedIllustrations({
  images,
  supabaseUrl,
  outputDirectory,
  fetchImpl = fetch,
}) {
  if (!Array.isArray(images)) throw new Error("Illustration list is invalid.");
  const projectUrl = new URL(supabaseUrl);
  if (projectUrl.protocol !== "https:") {
    throw new Error("Supabase image downloads must use HTTPS.");
  }
  const expectedOrigin = projectUrl.origin;
  await mkdir(outputDirectory, { recursive: true });
  const seenStoryIds = new Set();

  for (const image of images) {
    if (!image || !UUID_PATTERN.test(image.storyId ?? "")) {
      throw new Error("An illustration has an invalid story ID.");
    }
    if (
      typeof image.fileName !== "string" ||
      !new RegExp(`^${image.storyId}\\.(?:png|jpe?g)$`, "i").test(
        image.fileName,
      )
    ) {
      throw new Error("An illustration has an invalid image file name.");
    }
    const url = new URL(image.url);
    if (
      url.protocol !== "https:" ||
      url.origin !== expectedOrigin ||
      !url.pathname.startsWith("/storage/v1/object/sign/drafts/")
    ) {
      throw new Error(
        "An illustration link is outside private Supabase draft storage.",
      );
    }
    if (seenStoryIds.has(image.storyId)) continue;

    const response = await fetchImpl(url);
    const contentType = response.headers
      .get("content-type")
      ?.split(";", 1)[0]
      .trim()
      .toLowerCase();
    if (!response.ok || contentType !== expectedMimeType(image.fileName)) {
      throw new Error("Illustration download returned an unexpected response.");
    }

    const bytes = Buffer.from(await response.arrayBuffer());
    if (
      bytes.length < 32 ||
      bytes.length > 8_000_000 ||
      !hasExpectedSignature(image.fileName, bytes)
    ) {
      throw new Error(
        "An illustration was invalid or exceeded the size limit.",
      );
    }

    await writeFile(path.join(outputDirectory, image.fileName), bytes, {
      flag: "wx",
    });
    seenStoryIds.add(image.storyId);
  }

  return seenStoryIds.size;
}

async function main() {
  const images = JSON.parse(process.env.IMAGES_JSON || "[]");
  const downloaded = await downloadApprovedIllustrations({
    images,
    supabaseUrl: process.env.SUPABASE_URL,
    outputDirectory: process.argv[2] ?? "magazine/build/images",
  });
  console.log(`Downloaded ${downloaded} approved illustration(s).`);
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href
) {
  main().catch((error) => {
    console.error(
      error instanceof Error ? error.message : "Illustration download failed.",
    );
    process.exitCode = 1;
  });
}
