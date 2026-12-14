// Generates synthetic "meetup" group photos with Muse Image for the photo-privacy demo.
// The people in them are AI-generated: no real personal data. Stored as JPEG in R2 (demo/).
// Run: npm run demo:photos            (local)
//      npm run demo:photos -- --remote (the deployed bucket)
import { metaImage, metaSam } from "../lib/models/meta";
import { normalizePhoto } from "../lib/photos/blur";
import { keys, putObject } from "../lib/storage";
import { connectScriptPlatform } from "./lib/platform.mts";

const { dispose } = await connectScriptPlatform();

const SCENES = [
  "Candid group photo of five Filipino friends in their twenties and thirties laughing around a wooden table at a cozy cafe in Angeles City, coffee cups and a board game on the table, everyone's face clearly visible and facing the camera, natural window light, realistic photo",
  "Candid group photo of four Filipino friends at a trail viewpoint at sunrise with mountains behind them, hiking clothes, smiling at the camera, faces clearly visible, realistic photo",
];

try {
  for (const [i, prompt] of SCENES.entries()) {
    const img = await metaImage.generate({ prompt, size: "1536x1024", format: "jpeg" });
    // Same normalization as a real upload, so the demo exercises the real pipeline input.
    const photo = await normalizePhoto(img.bytes);
    const faces = await metaSam.segmentByText({ bytes: photo.bytes, mimeType: "image/jpeg" }, "human face");
    const key = keys.demoPhoto(i + 1);
    await putObject(key, photo.bytes, "image/jpeg");
    console.log(`${key}: ${faces.objects.length} face(s) found by SAM 3.1`);
  }
} finally {
  await dispose();
}
