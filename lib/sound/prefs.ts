// The device's sound on/off choice, shared by the UI sounds and the onboarding host's music and voice.
// It lives in localStorage (per device, no account needed), so it's read as an external store:
// localStorage isn't there during server render. The key predates UI sounds; keep it so earlier
// choices carry over.

const STORAGE_KEY = "hostless:onboarding-sound";
const CHANGE_EVENT = "hostless:onboarding-sound-change";

export function subscribeSoundPref(cb: () => void) {
  window.addEventListener("storage", cb);
  window.addEventListener(CHANGE_EVENT, cb);
  return () => {
    window.removeEventListener("storage", cb);
    window.removeEventListener(CHANGE_EVENT, cb);
  };
}

/** True when the person turned sound off on this device. Sound is on until they do. */
export function readSoundMuted(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) === "off";
  } catch {
    return false;
  }
}

export function setSoundMuted(muted: boolean) {
  localStorage.setItem(STORAGE_KEY, muted ? "off" : "on");
  window.dispatchEvent(new Event(CHANGE_EVENT));
}
