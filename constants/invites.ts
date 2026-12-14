/** F1 invite links: how long a share link (and its QR code) stays valid. */
export const INVITE_DAYS = 14;
/** The cookie that remembers an invite while someone signs up and onboards. */
export const INVITE_COOKIE = "hostless_invite";
/** Invite codes are lowercase letters and digits. */
export const INVITE_CODE_PATTERN = /^[a-z0-9]{6,16}$/;
