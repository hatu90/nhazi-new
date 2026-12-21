import { api } from "@/lib/api";

const MAX_SIDE = 1600;

/** Phone photos easily pass the server's 5 MB limit, so they are scaled down and re-encoded as JPEG first. */
async function shrink(file: Blob): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const scale = Math.min(1, MAX_SIDE / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(image.naturalWidth * scale);
    canvas.height = Math.round(image.naturalHeight * scale);
    const context = canvas.getContext("2d")!;
    // JPEG has no transparency; without a fill, clear areas of a PNG would turn black.
    context.fillStyle = "#fff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return await new Promise((resolve, reject) =>
      canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("The image could not be read."))), "image/jpeg", 0.85),
    );
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Stages one photo for a property that is still being created; returns its storage path. */
export async function uploadDraftImage(file: Blob): Promise<string> {
  const form = new FormData();
  form.append("file", await shrink(file), "photo.jpg");
  const { path } = await api<{ path: string }>("/api/admin/drafts/uploads", { method: "POST", body: form });
  return path;
}

/** Uploads one photo of a property; it shows up only once its path is added to the property's `images`. */
export async function uploadPropertyImage(propertyId: string, file: Blob): Promise<string> {
  const form = new FormData();
  form.append("file", await shrink(file), "photo.jpg");
  const { path } = await api<{ path: string }>(`/api/admin/properties/${propertyId}/uploads`, { method: "POST", body: form });
  return path;
}

/** Uploads one proof-of-payment photo under the lease; returns its storage path. */
export async function uploadEvidence(leaseId: string, file: Blob): Promise<string> {
  const form = new FormData();
  form.append("file", await shrink(file), "photo.jpg");
  const { path } = await api<{ path: string }>(`/api/lease/${leaseId}/uploads`, { method: "POST", body: form });
  return path;
}
