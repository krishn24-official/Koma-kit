import { create } from 'zustand';

/**
 * "Center new pictures on faces": when on, pictures added to boxes are moved so the
 * face is in view, right after they're added. Off until the user turns it on (the face
 * finder is a download). Kept in this browser.
 */
const STORAGE_KEY = 'koma-auto-face';

function read(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

interface FaceAutoStore {
  auto: boolean;
  setAuto: (auto: boolean) => void;
}

export const useFaceAutoStore = create<FaceAutoStore>()((set) => ({
  auto: read(),
  setAuto: (auto) => set({ auto }),
}));

useFaceAutoStore.subscribe((s) => {
  try {
    localStorage.setItem(STORAGE_KEY, s.auto ? '1' : '0');
  } catch {
    // Storage blocked: the choice lasts for this visit only.
  }
});
