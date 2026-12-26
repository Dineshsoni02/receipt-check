import sharp from "sharp";

/** Small print stays readable, and a photo of a modern phone shrinks to about a tenth. */
const LONGEST_SIDE = 2000;

export interface Photo {
  jpeg: Buffer;
  width: number;
  height: number;
}

/**
 * Turns the photo upright, makes large ones smaller, and leaves out everything else in the file,
 * such as the place where it was taken. Throws if the bytes aren't an image.
 */
export async function preparePhoto(bytes: Uint8Array): Promise<Photo> {
  const { data, info } = await sharp(bytes)
    .autoOrient()
    .resize({
      width: LONGEST_SIDE,
      height: LONGEST_SIDE,
      fit: "inside",
      withoutEnlargement: true,
    })
    .flatten({ background: "white" })
    .jpeg({ quality: 85 })
    .toBuffer({ resolveWithObject: true });
  return { jpeg: data, width: info.width, height: info.height };
}

export function photoUrl({ jpeg }: Pick<Photo, "jpeg">): string {
  return `data:image/jpeg;base64,${jpeg.toString("base64")}`;
}
