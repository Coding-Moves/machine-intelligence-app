const MAX_IMAGE_BYTES = 8_000_000;
const JPEG_SIGNATURE = Buffer.from([0xff, 0xd8, 0xff]);

export function decodeGeminiIllustration(
  image:
    | {
        data?: string;
        mime_type?: string;
      }
    | undefined,
) {
  if (!image?.data || image.mime_type !== "image/jpeg") {
    throw new Error("Gemini did not return a JPEG illustration.");
  }

  const bytes = Buffer.from(image.data, "base64");
  if (
    bytes.length < 32 ||
    bytes.length > MAX_IMAGE_BYTES ||
    !bytes.subarray(0, JPEG_SIGNATURE.length).equals(JPEG_SIGNATURE)
  ) {
    throw new Error(
      "Gemini returned an invalid or oversized JPEG illustration.",
    );
  }

  return bytes;
}
