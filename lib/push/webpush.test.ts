import { describe, expect, it } from "vitest";
import { b64urlDecode, b64urlEncode, encryptPayload, isPushEndpoint, vapidAuthorization } from "./webpush";

// RFC 8291, Appendix A: the worked example with fixed keys and salt.
const RFC = {
  plaintext: "When I grow up, I want to be a watermelon",
  uaPublic: "BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4",
  authSecret: "BTBZMqHH6r4Tts7J_aSIgg",
  asPublic: "BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8",
  asPrivate: "yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw",
  salt: "DGv6ra1nlYgDCS1FRnbzlw",
  body:
    "DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN",
};

describe("encryptPayload", () => {
  it("matches the RFC 8291 worked example", async () => {
    const out = await encryptPayload(new TextEncoder().encode(RFC.plaintext), RFC.uaPublic, RFC.authSecret, {
      salt: b64urlDecode(RFC.salt),
      sender: { publicRaw: b64urlDecode(RFC.asPublic), privateD: b64urlDecode(RFC.asPrivate) },
    });
    expect(b64urlEncode(out)).toBe(RFC.body);
  });

  it("uses a fresh salt and key each time", async () => {
    const a = await encryptPayload(new TextEncoder().encode("hi"), RFC.uaPublic, RFC.authSecret);
    const b = await encryptPayload(new TextEncoder().encode("hi"), RFC.uaPublic, RFC.authSecret);
    expect(b64urlEncode(a)).not.toBe(b64urlEncode(b));
  });
});

describe("vapidAuthorization", () => {
  it("signs an ES256 JWT for the push service origin that verifies with the public key", async () => {
    const pair = (await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"])) as CryptoKeyPair;
    const publicRaw = new Uint8Array((await crypto.subtle.exportKey("raw", pair.publicKey)) as ArrayBuffer);
    const jwk = await crypto.subtle.exportKey("jwk", pair.privateKey);
    const keys = { publicKey: b64urlEncode(publicRaw), privateKey: jwk.d!, subject: "https://hostless.example" };
    const header = await vapidAuthorization("https://fcm.googleapis.com/fcm/send/abc", keys, Date.parse("2026-12-14T00:00:00Z"));
    const [, token, k] = /^vapid t=([^,]+), k=(.+)$/.exec(header)!;
    expect(k).toBe(keys.publicKey);
    const [h, c, s] = token.split(".");
    const claims = JSON.parse(new TextDecoder().decode(b64urlDecode(c)));
    expect(claims.aud).toBe("https://fcm.googleapis.com");
    expect(claims.sub).toBe("https://hostless.example");
    const ok = await crypto.subtle.verify(
      { name: "ECDSA", hash: "SHA-256" },
      pair.publicKey,
      b64urlDecode(s) as unknown as ArrayBuffer,
      new TextEncoder().encode(`${h}.${c}`),
    );
    expect(ok).toBe(true);
  });
});

describe("isPushEndpoint", () => {
  it("accepts the browsers' push services only", () => {
    expect(isPushEndpoint("https://fcm.googleapis.com/fcm/send/x")).toBe(true);
    expect(isPushEndpoint("https://updates.push.services.mozilla.com/wpush/v2/x")).toBe(true);
    expect(isPushEndpoint("https://wns2-par02p.notify.windows.com/w/?token=x")).toBe(true);
    expect(isPushEndpoint("https://web.push.apple.com/abc")).toBe(true);
    expect(isPushEndpoint("http://fcm.googleapis.com/x")).toBe(false);
    expect(isPushEndpoint("https://evil.example/fcm.googleapis.com")).toBe(false);
    expect(isPushEndpoint("https://fcm.googleapis.com.evil.example/x")).toBe(false);
    expect(isPushEndpoint("https://fcm.googleapis.com:8443/x")).toBe(false);
    expect(isPushEndpoint("not a url")).toBe(false);
  });
});
