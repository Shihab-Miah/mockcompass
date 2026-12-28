#!/usr/bin/env python3
"""
Generate 100% ORIGINAL multi-accent IELTS Listening Part 1 demo audio
using edge-tts + ffmpeg, and emit exact per-turn timestamps to JSON so
MockCompass's transcript & question click-to-seek stays frame-accurate.

No copyrighted third-party audio is used or referenced.
"""
import asyncio
import json
import os
import subprocess
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = ROOT / "public" / "audio" / "original-demo"
OUT_MP3 = OUT_DIR / "mc-demo-01-p1.mp3"
OUT_MANIFEST = ROOT / "src" / "data" / "demoListeningTimestamps.json"

# Original scripted IELTS Listening Part 1 dialogue (Harbour Marine Centre Enquiry)
TURNS = [
    ("ANNOUNCER", "en-GB-RyanNeural", "MockCompass original listening test, sample one, part one. You will hear a university student phoning a coastal marine centre about weekend volunteering. First, listen carefully and answer questions one to six.", None),
    ("RECEPTIONIST", "en-GB-SoniaNeural", "Hello, Harbour Marine Centre. Priya speaking. How can I help you today?", None),
    ("STUDENT", "en-IN-PrabhatNeural", "Hi, good morning. I saw a poster on campus about your weekend coastal clean-up and wildlife survey programme. Could I ask a few details?", None),
    ("RECEPTIONIST", "en-GB-SoniaNeural", "Of course! We run introductory volunteer sessions every Saturday morning at the West Pier education room. Are you registering just for yourself?", None),
    ("STUDENT", "en-IN-PrabhatNeural", "Yes, just me. My name is Rafiq Hasan. How long does the first session last?", None),
    ("RECEPTIONIST", "en-GB-SoniaNeural", "The orientation runs from nine fifteen until twelve thirty, so that's just over three hours. Most new volunteers arrive at nine to pick up a hi-vis vest and clipboard.", [1]),
    ("STUDENT", "en-IN-PrabhatNeural", "Great. Do I need to bring any equipment or pay a fee?", None),
    ("RECEPTIONIST", "en-GB-SoniaNeural", "There is no fee for full-time students if you bring your university card. We provide gloves and litter grabbers, though we ask everyone to wear waterproof boots because the tide pools get slippery.", [2, 3]),
    ("STUDENT", "en-IN-PrabhatNeural", "Good to know. What kind of tasks do beginners usually start with?", None),
    ("RECEPTIONIST", "en-GB-SoniaNeural", "In the first month, beginners help sort recyclable plastics by colour and record seabird counts using our tablet checklist. Once you complete thirty hours, you can join the kayak survey team.", [4, 5]),
    ("STUDENT", "en-IN-PrabhatNeural", "Thirty hours sounds very doable. And how do I get to West Pier from Central Station?", None),
    ("RECEPTIONIST", "en-GB-SoniaNeural", "Take the green line bus, number forty-two, right outside the east exit. Get off at the lighthouse stop and walk for five minutes along the boardwalk. The centre also has a bike locker next to the cafe.", [6]),
    ("STUDENT", "en-IN-PrabhatNeural", "Wonderful, thank you! I will register online this evening.", None),
    ("RECEPTIONIST", "en-GB-SoniaNeural", "Look forward to welcoming you this Saturday, Rafiq. Take care!", None),
]

PAUSE_MS = 450


def probe_duration_ms(path: Path) -> int:
    out = subprocess.check_output([
        "ffprobe", "-v", "error", "-show_entries", "format=duration",
        "-of", "default=noprint_wrappers=1:nokey=1", str(path),
    ]).decode().strip()
    return int(round(float(out) * 1000))


async def synth_turn(text: str, voice: str, out_path: Path):
    import edge_tts
    fallbacks = [voice, "en-GB-ThomasNeural", "en-AU-WilliamNeural", "en-US-AndrewNeural"]
    last_err = None
    for idx, v in enumerate(fallbacks):
        for attempt in range(2):
            try:
                comm = edge_tts.Communicate(text, voice=v, rate="+0%", pitch="+0Hz")
                await comm.save(str(out_path))
                if idx > 0:
                    print(f"    -> fallback voice used: {v}")
                return v
            except Exception as err:
                last_err = err
                await asyncio.sleep(1.2 + attempt)
    raise last_err


async def main():
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    OUT_MANIFEST.parent.mkdir(parents=True, exist_ok=True)

    with tempfile.TemporaryDirectory() as tmp:
        tmp_path = Path(tmp)
        silence_mp3 = tmp_path / "silence.mp3"
        subprocess.check_call([
            "ffmpeg", "-y", "-f", "lavfi", "-i", f"anullsrc=r=24000:cl=mono",
            "-t", f"{PAUSE_MS / 1000:.3f}", "-codec:a", "libmp3lame", "-b:a", "48k",
            str(silence_mp3),
        ], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)

        concat_lines = []
        manifest = []
        cursor_ms = 0
        for idx, (speaker, voice, text, qnums) in enumerate(TURNS):
            clip = tmp_path / f"turn_{idx:02d}.mp3"
            print(f"[{idx+1}/{len(TURNS)}] {speaker} ({voice})")
            used_voice = await synth_turn(text, voice, clip)
            dur = probe_duration_ms(clip)
            manifest.append({
                "id": f"l1-s{idx+1}",
                "speaker": speaker,
                "voice": used_voice,
                "text": text,
                "startMs": cursor_ms,
                "endMs": cursor_ms + dur,
                "evidenceFor": qnums or [],
            })
            concat_lines.append(f"file '{clip}'")
            cursor_ms += dur
            if idx < len(TURNS) - 1:
                concat_lines.append(f"file '{silence_mp3}'")
                cursor_ms += PAUSE_MS

        list_file = tmp_path / "concat.txt"
        list_file.write_text("\n".join(concat_lines) + "\n", encoding="utf-8")

        subprocess.check_call([
            "ffmpeg", "-y", "-f", "concat", "-safe", "0", "-i", str(list_file),
            "-ar", "24000", "-ac", "1", "-codec:a", "libmp3lame", "-b:a", "48k",
            str(OUT_MP3),
        ], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)

    OUT_MANIFEST.write_text(json.dumps({
        "audioKey": "original-demo/mc-demo-01-p1.mp3",
        "totalDurationMs": cursor_ms,
        "turns": manifest,
    }, indent=2), encoding="utf-8")

    size_kb = OUT_MP3.stat().st_size / 1024
    print(f"DONE -> {OUT_MP3} ({size_kb:.1f} KB, {cursor_ms/1000:.1f}s)")
    print(f"MANIFEST -> {OUT_MANIFEST}")


if __name__ == "__main__":
    asyncio.run(main())
