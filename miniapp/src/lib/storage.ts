import { nativeStorage } from "zmp-sdk/apis";

/** Mini-app storage, falling back to localStorage when the page runs in a plain browser during development. */
export const storage = {
  get(key: string): string | null {
    try {
      return (nativeStorage.getItem(key) as string | null | undefined) ?? null;
    } catch {
      return localStorage.getItem(key);
    }
  },
  set(key: string, value: string) {
    try {
      nativeStorage.setItem(key, value);
    } catch {
      localStorage.setItem(key, value);
    }
  },
  remove(key: string) {
    try {
      nativeStorage.removeItem(key);
    } catch {
      localStorage.removeItem(key);
    }
  },
};
