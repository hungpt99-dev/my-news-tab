const DB_NAME = "mynews-backgrounds";
const STORE = "images";
const KEY = "uploaded";
const FALLBACK_KEY = "mynews.backgroundUpload.v1";
const MAX_FALLBACK_CHARS = 900_000;

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB unavailable"));
      return;
    }
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("IndexedDB open failed"));
  });
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(reader.error ?? new Error("read failed"));
    reader.readAsDataURL(blob);
  });
}

interface DecodedImage {
  source: CanvasImageSource;
  width: number;
  height: number;
  cleanup: () => void;
}

async function decodeImage(file: Blob): Promise<DecodedImage> {
  if (typeof createImageBitmap === "function") {
    try {
      const bitmap = await createImageBitmap(file);
      return {
        source: bitmap,
        width: bitmap.width,
        height: bitmap.height,
        cleanup: () => bitmap.close?.(),
      };
    } catch {
      /* fall through to <img> decoding */
    }
  }
  if (typeof Image === "undefined" || typeof URL.createObjectURL !== "function") {
    throw new Error("Image decoding unavailable");
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.decoding = "async";
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error("Could not decode image"));
      img.src = url;
    });
    const width = img.naturalWidth || img.width;
    const height = img.naturalHeight || img.height;
    return { source: img, width, height, cleanup: () => URL.revokeObjectURL(url) };
  } catch (err) {
    URL.revokeObjectURL(url);
    throw err;
  }
}

/** Resize an uploaded background so it stays small and never fills localStorage. */
export async function resizeImageFile(
  file: Blob,
  maxWidth = 1600,
  maxHeight = 1200,
  quality = 0.82,
): Promise<Blob> {
  if (!file.type.startsWith("image/")) throw new Error("Not an image");
  const decoded = await decodeImage(file);
  try {
    if (!decoded.width || !decoded.height) throw new Error("Empty image");
    const scale = Math.min(1, maxWidth / decoded.width, maxHeight / decoded.height);
    const width = Math.max(1, Math.round(decoded.width * scale));
    const height = Math.max(1, Math.round(decoded.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas unavailable");
    ctx.drawImage(decoded.source, 0, 0, width, height);
    const blob = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob(resolve, "image/jpeg", quality);
    });
    if (!blob) throw new Error("Could not encode image");
    return blob;
  } finally {
    decoded.cleanup();
  }
}

/**
 * Store the resized background blob in IndexedDB. Falls back to a small
 * localStorage data URL only when IndexedDB is unavailable.
 */
export async function saveUploadedBackground(blob: Blob): Promise<boolean> {
  try {
    const db = await openDb();
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE, "readwrite");
        tx.objectStore(STORE).put(blob, KEY);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error ?? new Error("IndexedDB write failed"));
        tx.onabort = () => reject(tx.error ?? new Error("IndexedDB write aborted"));
      });
      return true;
    } finally {
      db.close();
    }
  } catch {
    /* fall through to bounded fallback */
  }
  try {
    const dataUrl = await blobToDataUrl(blob);
    if (dataUrl.length > MAX_FALLBACK_CHARS) return false;
    localStorage.setItem(FALLBACK_KEY, dataUrl);
    return true;
  } catch {
    return false;
  }
}

/** Return an object URL (or data URL fallback) for the uploaded background. */
export async function loadUploadedBackground(): Promise<string | null> {
  try {
    const db = await openDb();
    try {
      const blob = await new Promise<Blob | null>((resolve, reject) => {
        const tx = db.transaction(STORE, "readonly");
        const request = tx.objectStore(STORE).get(KEY);
        request.onsuccess = () => resolve(request.result instanceof Blob ? request.result : null);
        request.onerror = () => reject(request.error ?? new Error("IndexedDB read failed"));
      });
      if (blob) {
        if (typeof URL.createObjectURL === "function") return URL.createObjectURL(blob);
        return await blobToDataUrl(blob);
      }
    } finally {
      db.close();
    }
  } catch {
    /* fall through to localStorage */
  }
  try {
    return localStorage.getItem(FALLBACK_KEY);
  } catch {
    return null;
  }
}

export async function deleteUploadedBackground(): Promise<void> {
  try {
    const db = await openDb();
    try {
      await new Promise<void>((resolve) => {
        const tx = db.transaction(STORE, "readwrite");
        tx.objectStore(STORE).delete(KEY);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
        tx.onabort = () => resolve();
      });
    } finally {
      db.close();
    }
  } catch {
    /* ignore */
  }
  try {
    localStorage.removeItem(FALLBACK_KEY);
  } catch {
    /* ignore */
  }
}
