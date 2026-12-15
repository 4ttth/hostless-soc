"""Builds Hostless's UI sounds.

Each sound is an LMMS project (written to brand/sound/lmms/<name>.mmp) that plays instruments from
the GeneralUser GS soundfont through LMMS's sf2player, with LMMS's reverb. LMMS renders each project;
this script then trims, shapes and level-matches the render and encodes it to public/sounds/<name>.mp3.

Everything is tuned to D major pentatonic (D E F# A B) so sounds that overlap never clash.

Run from the repo root:  py brand/sound/build.py            (all sounds)
                         py brand/sound/build.py send pick-1 (only these)

Needs LMMS 1.2 (C:/Program Files/LMMS), ffmpeg on PATH, numpy, and the soundfont at SF2 below.
"""

from __future__ import annotations

import json
import subprocess
import sys
import wave
from dataclasses import dataclass, field
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[2]
HERE = ROOT / "brand" / "sound"
LMMS = Path("C:/Program Files/LMMS/lmms.exe")
SF2 = Path.home() / "Downloads" / "soundfonts" / "GeneralUser-GS" / "GeneralUser-GS.sf2"
OUT = ROOT / "public" / "sounds"
LOOPS_TS = ROOT / "lib" / "sound" / "loops.gen.ts"
SR = 44100
TICK = 2.0 / 192  # seconds per tick at 120 BPM (192 ticks = one 4/4 bar)

# General MIDI programs in GeneralUser GS
CELESTA, GLOCK, MUSIC_BOX, VIBES, MARIMBA = 8, 9, 10, 11, 12
WARM_PAD, HALO_PAD = 89, 94
KALIMBA = 108
NOISE = -1
DRUMS = ("drums", 128, 0)  # bank 128 = the percussion kit
CABASA = 69


@dataclass
class Track:
    patch: int
    notes: list[tuple[int, int, int, int]]  # (midi key, start tick, length in ticks, velocity 0-200)
    reverb: float = 0.25
    bank: int = 0
    pan: int = 0
    vol: int = 100
    noise_cut: int | None = None  # set: LMMS TripleOscillator white noise through its low-pass at this Hz (patch unused)


@dataclass
class Sound:
    tracks: list[Track]
    peak_db: float = -12.0  # loudness is set by peak; the app's mixer sets the rest
    max_s: float = 0.6  # hard cap on length, tail included
    fade_in_s: float = 0.0  # a swell (the send whoosh)
    vibrato: bool = False
    lowpass_hz: int | None = None
    highpass_hz: int | None = None
    sweep: tuple[int, int] | None = None  # low-pass cutoff gliding from/to (Hz) across the sound: the whoosh
    loop: tuple[float, float] | None = None  # render span (start, end) in seconds to make a seamless loop from
    bars: int = 2
    extra: dict = field(default_factory=dict)


def k(name: str) -> int:
    """'F#5' -> 78."""
    names = {"C": 0, "D": 2, "E": 4, "F": 5, "G": 7, "A": 9, "B": 11}
    n = names[name[0]] + (1 if "#" in name else 0)
    return 12 * (int(name[-1]) + 1) + n


PENTA = ["D5", "E5", "F#5", "A5", "B5"]

SOUNDS: dict[str, Sound] = {
    # ── chat ──────────────────────────────────────────────────────────────
    # Sending: a breath of air that swells and lifts away, with a tiny kalimba glint as it leaves.
    "send": Sound(
        [Track(NOISE, [(k("D5"), 0, 24, 100)], reverb=0.2, noise_cut=9000), Track(KALIMBA, [(k("A5"), 19, 10, 22)], reverb=0.3)],
        peak_db=-14, max_s=0.42, fade_in_s=0.16, highpass_hz=300, sweep=(500, 5200),
    ),
    # Someone else's message: two soft marimba notes, stepping down.
    "receive": Sound([Track(MARIMBA, [(k("F#5"), 0, 10, 58), (k("D5"), 8, 14, 52)])], peak_db=-15, max_s=0.55),
    # Others typing: a short, light rattle.
    "typing": Sound(
        [Track(DRUMS[2], [(CABASA, 0, 4, 52), (CABASA, 4, 4, 38), (CABASA, 8, 4, 46)], reverb=0.1, bank=DRUMS[1])],
        peak_db=-20, max_s=0.3, highpass_hz=1500,
    ),
    # The AI host's plan: a bell 'ting' that blooms into a gentle vibrato.
    "plan": Sound(
        [
            Track(VIBES, [(k("B5"), 0, 70, 84), (k("D6"), 0, 70, 70)], reverb=0.35),
            Track(CELESTA, [(k("D7"), 0, 30, 30)], reverb=0.4),
        ],
        peak_db=-11, max_s=1.2, vibrato=True,
    ),
    # ── choices ───────────────────────────────────────────────────────────
    "vote": Sound([Track(MARIMBA, [(k("D5"), 0, 8, 72), (k("A5"), 5, 10, 62)], reverb=0.2)], peak_db=-13, max_s=0.45),
    "unpick": Sound([Track(KALIMBA, [(k("A4"), 0, 8, 46), (k("F#4"), 7, 12, 40)], reverb=0.2)], peak_db=-17, max_s=0.4),
    "rsvp": Sound(
        [Track(KALIMBA, [(k("D5"), 0, 10, 70), (k("F#5"), 5, 10, 70), (k("A5"), 10, 18, 82)], reverb=0.25)],
        peak_db=-12, max_s=0.75,
    ),
    "join": Sound(
        [
            Track(CELESTA, [(k("D5"), 0, 10, 60), (k("F#5"), 8, 10, 60), (k("A5"), 16, 10, 64), (k("D6"), 24, 30, 70)], reverb=0.3),
            Track(MARIMBA, [(k("D4"), 0, 20, 50), (k("A4"), 24, 30, 44)], reverb=0.3),
        ],
        peak_db=-11, max_s=1.2,
    ),
    # ── meetup notifications ──────────────────────────────────────────────
    # Confirmed: the brightest one, a rising celesta arpeggio landing on a bell.
    "notif-confirmed": Sound(
        [
            Track(CELESTA, [(k("A4"), 0, 8, 66), (k("D5"), 6, 8, 68), (k("F#5"), 12, 8, 70), (k("A5"), 18, 8, 72), (k("D6"), 24, 40, 78)], reverb=0.35),
            Track(KALIMBA, [(k("D6"), 24, 30, 56)], reverb=0.3),
            Track(GLOCK, [(k("D7"), 24, 20, 26)], reverb=0.4),
        ],
        peak_db=-10, max_s=1.2,
    ),
    # Day before: a calm music-box "heads up", down a fifth.
    "notif-day-before": Sound([Track(MUSIC_BOX, [(k("A5"), 0, 14, 72), (k("D5"), 12, 30, 68)], reverb=0.35)], peak_db=-11, max_s=1.1),
    # Two hours before: a little more present, a double kalimba call.
    "notif-2h": Sound(
        [Track(KALIMBA, [(k("D5"), 0, 6, 72), (k("A5"), 5, 10, 76), (k("D5"), 17, 6, 72), (k("A5"), 22, 20, 80)], reverb=0.25)],
        peak_db=-10, max_s=1.0,
    ),
    # Changed: up like a question, then settles.
    "notif-changed": Sound(
        [Track(MARIMBA, [(k("B4"), 0, 10, 64), (k("E5"), 8, 10, 66), (k("D5"), 18, 30, 62)], reverb=0.25)],
        peak_db=-11, max_s=1.1,
    ),
    # Cancelled: gentle and low, stepping down. Sorry, not alarming.
    "notif-cancelled": Sound(
        [Track(MARIMBA, [(k("A4"), 0, 12, 56), (k("F#4"), 10, 12, 50), (k("D4"), 20, 40, 52)], reverb=0.35)],
        peak_db=-12, max_s=1.2, lowpass_hz=3200,
    ),
    # Weekly digest: an unhurried music-box run up the scale.
    "notif-digest": Sound(
        [Track(MUSIC_BOX, [(k(n), i * 7, 10, 60 + i * 2) for i, n in enumerate(PENTA)] + [(k("D6"), 38, 40, 70)], reverb=0.35)],
        peak_db=-12, max_s=1.2,
    ),
    # ── interest globe ────────────────────────────────────────────────────
    # A soft wooden tick as a bubble passes the front; the app speeds and brightens it with the spin.
    "globe-tick": Sound([Track(MARIMBA, [(k("F#6"), 0, 3, 48)], reverb=0.08)], peak_db=-16, max_s=0.18, lowpass_hz=5000),
    # Holding: a warm pad, made into a seamless loop the app swells in and out.
    "globe-pad": Sound(
        [
            Track(WARM_PAD, [(k("D3"), 0, 1150, 70), (k("A3"), 0, 1150, 64), (k("F#4"), 0, 1150, 56)], reverb=0.4),
            Track(HALO_PAD, [(k("A4"), 0, 1150, 40), (k("E5"), 0, 1150, 30)], reverb=0.5),
        ],
        peak_db=-14, loop=(3.0, 11.0), bars=7, lowpass_hz=6000,
    ),
    # Spinning: a bed of air whose level and brightness follow the spin.
    "globe-air": Sound(
        [Track(NOISE, [(k("D4"), 0, 1150, 90)], reverb=0.35, noise_cut=2400)],
        peak_db=-16, loop=(3.0, 11.0), bars=7, highpass_hz=350,
    ),
}
for i, n in enumerate(PENTA, 1):
    # Picking an interest climbs the scale, one note per pick.
    SOUNDS[f"pick-{i}"] = Sound([Track(KALIMBA, [(k(n), 0, 14, 78)], reverb=0.25)], peak_db=-12, max_s=0.45)


# ── LMMS project ──────────────────────────────────────────────────────────

def instrument_xml(t: Track) -> str:
    if t.noise_cut:
        osc = " ".join(
            f'vol{i}="{100 if i == 0 else 0}" pan{i}="0" coarse{i}="0" finel{i}="0" finer{i}="0" phoffset{i}="0" '
            f'stphdetun{i}="0" wavetype{i}="6" modalgo{i + 1}="2" userwavefile{i}=""'
            for i in range(3)
        )
        return f'<instrument name="tripleoscillator"><tripleoscillator {osc} /></instrument>'
    return (
        f'<instrument name="sf2player"><sf2player src="{SF2.as_posix()}" bank="{t.bank}" patch="{t.patch}" '
        'gain="1" reverbOn="0" chorusOn="0" /></instrument>'
    )


def track_xml(i: int, t: Track, bars: int) -> str:
    notes = "\n".join(f'          <note len="{n[2]}" key="{n[0]}" vol="{n[3]}" pos="{n[1]}" pan="0" />' for n in t.notes)
    return f"""      <track muted="0" type="0" name="t{i}" solo="0">
        <instrumenttrack pan="{t.pan}" mixch="0" usemasterpitch="1" pitchrange="1" pitch="0" basenote="57" vol="{t.vol}">
          {instrument_xml(t)}
          <eldata fres="0.5" ftype="0" fcut="{t.noise_cut or 14000}" fwet="{1 if t.noise_cut else 0}">
            <elvol pdel="0" att="0" hold="0" dec="0.5" sustain="0.5" rel="0.1" amt="0" />
            <elcut pdel="0" att="0" hold="0" dec="0.5" sustain="0.5" rel="0.1" amt="0" />
            <elres pdel="0" att="0" hold="0" dec="0.5" sustain="0.5" rel="0.1" amt="0" />
          </eldata>
          <chordcreator chord="0" chordrange="1" chord-enabled="0" />
          <arpeggiator arp="0" arp-enabled="0" arpcenter="0" arpdir="0" arprange="1" arpspeed="4" arpType="0" />
          <fxchain numofeffects="1" enabled="1">
            <effect on="1" wet="{t.reverb}" autoquit="1" autoquit_denominator="4" autoquit_numerator="4" syncmode="0" name="reverbsc">
              <ReverbSCControls />
            </effect>
          </fxchain>
        </instrumenttrack>
        <pattern len="{192 * bars}" muted="0" name="t{i}" steps="16" pos="0" type="1">
{notes}
        </pattern>
      </track>"""


def project_xml(s: Sound) -> str:
    tracks = "\n".join(track_xml(i, t, s.bars) for i, t in enumerate(s.tracks))
    return f"""<?xml version="1.0"?>
<!DOCTYPE lmms-project>
<lmms-project version="1.0" creator="LMMS" creatorversion="1.2.2" type="song">
  <head timesig_numerator="4" timesig_denominator="4" bpm="120" mastervol="100" masterpitch="0" />
  <song>
    <trackcontainer type="song" visible="1" width="600" height="300" x="5" y="5" maximized="0" minimized="0">
{tracks}
    </trackcontainer>
    <mixer visible="1" width="561" height="332" x="5" y="310" maximized="0" minimized="0">
      <mixerchannel num="0" muted="0" volume="1" name="Master" soloed="0">
        <fxchain numofeffects="0" enabled="0" />
      </mixerchannel>
    </mixer>
    <timeline lp0pos="0" lp1pos="{192 * s.bars}" lpstate="0" />
    <controllers />
  </song>
</lmms-project>
"""


def render(name: str, s: Sound) -> np.ndarray:
    mmp = HERE / "lmms" / f"{name}.mmp"
    wav = HERE / "render" / f"{name}.wav"
    mmp.parent.mkdir(parents=True, exist_ok=True)
    wav.parent.mkdir(parents=True, exist_ok=True)
    mmp.write_text(project_xml(s), encoding="utf-8")
    subprocess.run([str(LMMS), "-r", str(mmp), "-o", str(wav), "-f", "wav", "-s", str(SR)], check=True, capture_output=True)
    with wave.open(str(wav)) as w:
        raw = np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).astype(np.float64) / 32768
        return raw.reshape(-1, w.getnchannels()).mean(axis=1)


# ── shaping ───────────────────────────────────────────────────────────────

def biquad(x: np.ndarray, hz: int, kind: str) -> np.ndarray:
    """RBJ 2nd-order low/high-pass, Q = 0.707."""
    w0 = 2 * np.pi * hz / SR
    a = np.sin(w0) / (2 * 0.7071)
    c = np.cos(w0)
    if kind == "low":
        b = [(1 - c) / 2, 1 - c, (1 - c) / 2]
    else:
        b = [(1 + c) / 2, -(1 + c), (1 + c) / 2]
    a0, a1, a2 = 1 + a, -2 * c, 1 - a
    b0, b1, b2 = (v / a0 for v in b)
    a1, a2 = a1 / a0, a2 / a0
    y = np.zeros_like(x)
    x1 = x2 = y1 = y2 = 0.0
    for n, xn in enumerate(x):
        yn = b0 * xn + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2
        x2, x1, y2, y1 = x1, xn, y1, yn
        y[n] = yn
    return y


def swept_lowpass(x: np.ndarray, f0: float, f1: float) -> np.ndarray:
    """A one-pole pair low-pass whose cutoff glides exponentially from f0 to f1: air opening up as it moves."""
    hz = f0 * (f1 / f0) ** np.linspace(0, 1, len(x))
    g = 1 - np.exp(-2 * np.pi * hz / SR)
    y = np.zeros_like(x)
    a = b = 0.0
    for n, xn in enumerate(x):
        a += g[n] * (xn - a)
        b += g[n] * (a - b)
        y[n] = b
    return y


def vibrato(x: np.ndarray, rate=5.2, cents=22.0, onset=0.12, ramp=0.25) -> np.ndarray:
    """Pitch vibrato via a modulated delay line, eased in after the strike so the 'ting' lands clean."""
    t = np.arange(len(x)) / SR
    depth_s = (2 ** (cents / 1200) - 1) / (2 * np.pi * rate)
    env = np.clip((t - onset) / ramp, 0, 1)
    env = env * env * (3 - 2 * env)
    delay = (depth_s * (1 + np.sin(2 * np.pi * rate * t - np.pi / 2)) * env) * SR
    pos = np.arange(len(x)) - delay
    i = np.floor(pos).astype(int)
    f = pos - i
    i = np.clip(i, 0, len(x) - 2)
    return x[i] * (1 - f) + x[i + 1] * f


def at_peak(x: np.ndarray, db: float) -> np.ndarray:
    return x * (10 ** (db / 20) / max(1e-9, np.max(np.abs(x))))


def shape_one_shot(x: np.ndarray, s: Sound) -> np.ndarray:
    peak = np.max(np.abs(x))
    loud = np.nonzero(np.abs(x) > peak * 10 ** (-50 / 20))[0]
    start = max(0, loud[0] - int(0.002 * SR))
    end = min(loud[-1] + int(0.05 * SR), start + int(s.max_s * SR))
    x = x[start:end].copy()
    if s.highpass_hz:
        x = biquad(x, s.highpass_hz, "high")
    if s.lowpass_hz:
        x = biquad(x, s.lowpass_hz, "low")
    if s.sweep:
        x = swept_lowpass(x, *s.sweep)
    if s.vibrato:
        x = vibrato(x)
    if s.fade_in_s:
        n = int(s.fade_in_s * SR)
        x[:n] *= (np.arange(n) / n) ** 2
    else:
        n = int(0.002 * SR)  # no click on the first sample
        x[:n] *= np.arange(n) / n
    n = min(int(0.15 * SR), len(x) // 3)
    x[-n:] *= 0.5 * (1 + np.cos(np.linspace(0, np.pi, n)))
    return at_peak(x, s.peak_db)


LOOP_PAD = 0.1  # seconds of wrapped audio before and after the loop, so codec padding can't reach it
XFADE = 1.5


def shape_loop(x: np.ndarray, s: Sound) -> tuple[np.ndarray, float, float]:
    """Cuts a span and folds its end into its start (equal-power), so it repeats with no seam."""
    a, b = s.loop
    x = x[int(a * SR) : int(b * SR)].copy()
    if s.highpass_hz:
        x = biquad(x, s.highpass_hz, "high")
    if s.lowpass_hz:
        x = biquad(x, s.lowpass_hz, "low")
    n = int(XFADE * SR)
    body = x[: len(x) - n].copy()
    t = np.linspace(0, np.pi / 2, n)
    body[:n] = x[:n] * np.sin(t) + x[len(x) - n :] * np.cos(t)
    body = at_peak(body, s.peak_db)
    p = int(LOOP_PAD * SR)
    padded = np.concatenate([body[-p:], body, body[:p]])
    return padded, LOOP_PAD, LOOP_PAD + len(body) / SR


def encode(name: str, x: np.ndarray) -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    tmp = HERE / "render" / f"{name}.final.wav"
    with wave.open(str(tmp), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes((np.clip(x, -1, 1) * 32767).astype(np.int16).tobytes())
    subprocess.run(
        ["ffmpeg", "-y", "-loglevel", "error", "-i", str(tmp), "-ac", "1", "-c:a", "libmp3lame", "-b:a", "96k", str(OUT / f"{name}.mp3")],
        check=True,
    )


def main(only: list[str]) -> None:
    # Loop points are kept beside the script, so building one sound doesn't forget the others'.
    loops_json = HERE / "loops.json"
    loops: dict[str, tuple[float, float]] = {n: tuple(v) for n, v in json.loads(loops_json.read_text()).items()} if loops_json.exists() else {}
    for name, s in SOUNDS.items():
        if only and name not in only:
            continue
        x = render(name, s)
        if s.loop:
            x, start, end = shape_loop(x, s)
            loops[name] = (round(start, 5), round(end, 5))
        else:
            x = shape_one_shot(x, s)
        encode(name, x)
        print(f"{name:18s} {len(x) / SR:5.2f}s  {(OUT / f'{name}.mp3').stat().st_size / 1024:5.1f} KB")
    loops_json.write_text(json.dumps(dict(sorted(loops.items())), indent=2) + "\n")
    LOOPS_TS.parent.mkdir(parents=True, exist_ok=True)
    body = "\n".join(f'  "{n}": {{ start: {a}, end: {b} }},' for n, (a, b) in sorted(loops.items()))
    LOOPS_TS.write_text(
        "// Generated by brand/sound/build.py: where each looping sound's seamless loop starts and ends (seconds).\n"
        f"export const LOOPS: Record<string, {{ start: number; end: number }}> = {{\n{body}\n}};\n"
    )


if __name__ == "__main__":
    main(sys.argv[1:])
