"""Wild-o-depth: narration + word timings + soft sound effects.
Outputs: voice.wav, public/voice.wav, public/sfx.wav, public/words.json
"""
import json
import os
import re

import numpy as np
import soundfile as sf
from kokoro import KPipeline

SR = 24000
FPS = 24
TEXT = (
    "Listen. Max knew the golden rule of danger: stay perfectly still. Tonight, it would fail him. "
    "He was searching a steamy Asian jungle for a giant snake. Then his torch found a reticulated python, "
    "about six metres long, longer than a family car. She looked like a fallen branch. "
    "“Just a little closer,” he whispered. Suddenly the branch moved. Her head shot forward, "
    "teeth caught his leg, and Max crashed into the mud. Heavy loops swung around his hips and chest. "
    "But she wasn't trying to break his bones. She was stopping his blood. In tests, a boa halved the "
    "blood pressure in a rat's leg in about six seconds, less time than tying a shoe. His torchlight "
    "began to blur. So he froze and even held his breath. But the python did not let go. Against her "
    "coils, something was still knocking. Thump. Thump. Thump. It was his heart. Boas can feel a "
    "heartbeat. In another study, a fake one kept them squeezing for over twenty minutes, as long as a "
    "TV comedy. Max had no choice. “Help!” he shouted. Boots splashed. His guide grabbed the tail and "
    "unwound her with another helper, loop by loop. Air rushed back. The python slid silently into the "
    "river. Max never got his photo. You can hold your breath, but your heart will always tell on you."
)


def norm(w):
    return re.sub(r"[^a-z0-9]", "", w.lower())


def narrate():
    pipeline = KPipeline(lang_code="a")
    chunks, words, offset = [], [], 0.0
    for result in pipeline(TEXT, voice="am_michael", speed=1.0):
        audio = result.audio.detach().cpu().numpy().astype(np.float32)
        length = len(audio) / SR
        group = []  # [text, start, end] for this chunk
        buf, start, end = "", None, None

        def flush():
            nonlocal buf, start, end
            text = buf.strip()
            if text:
                if norm(text) or not group:
                    group.append([text, start, end])
                else:
                    group[-1][0] += text
            buf, start, end = "", None, None

        for tk in (result.tokens or []):
            buf += tk.text
            if start is None and tk.start_ts is not None:
                start = tk.start_ts
            if tk.end_ts is not None:
                end = tk.end_ts
            if tk.whitespace:
                flush()
        flush()

        if not group:  # no token data: spread the words by length
            group = [[w, None, None] for w in result.graphemes.split()]
        total = sum(len(g[0]) + 1 for g in group) or 1
        cursor = 0
        for g in group:
            guess_start = length * cursor / total
            cursor += len(g[0]) + 1
            guess_end = length * cursor / total
            s = guess_start if g[1] is None else g[1]
            e = guess_end if g[2] is None else g[2]
            words.append({"w": g[0], "s": round(offset + s, 3), "e": round(offset + max(e, s + 0.05), 3)})
        chunks.append(audio)
        offset += length
    return np.concatenate(chunks), words


def when(words, phrase, fallback):
    keys = [norm(p) for p in phrase.split()]
    seq = [norm(w["w"]) for w in words]
    for i in range(len(seq) - len(keys) + 1):
        if seq[i:i + len(keys)] == keys:
            return words[i]["s"]
    return fallback


def make_sfx(words, n):
    rng = np.random.default_rng(7)
    out = np.zeros(n, dtype=np.float32)
    dur = n / SR
    t = np.arange(n) / SR

    def add(at, sig):
        i = int(max(0.0, at) * SR)
        j = min(n, i + len(sig))
        if j > i:
            out[i:j] += sig[: j - i]

    def smooth(x, k):
        return np.convolve(x, np.ones(k) / k, mode="same")

    # jungle bed: soft air plus crickets
    out += (smooth(rng.standard_normal(n), 40) * 0.020).astype(np.float32)
    chirp = (np.sin(2 * np.pi * 4200 * t) * (np.sin(2 * np.pi * 22 * t) > 0.3)
             * (np.sin(2 * np.pi * 0.7 * t) > 0.55))
    out += (chirp * 0.006).astype(np.float32)

    def thump(level):
        x = np.arange(int(0.22 * SR)) / SR
        return (np.sin(2 * np.pi * 58 * x) * np.exp(-x * 22) * level).astype(np.float32)

    def beat(at, level):
        add(at, thump(level))
        add(at + 0.19, thump(level * 0.65))

    def noise_hit(length, k, decay, level):
        x = np.arange(int(length * SR)) / SR
        return (smooth(rng.standard_normal(len(x)), k) * np.exp(-x * decay) * level).astype(np.float32)

    add(when(words, "Suddenly", dur * 0.27), noise_hit(0.5, 6, 7, 0.45))
    add(when(words, "crashed into", dur * 0.31), noise_hit(0.6, 30, 6, 0.8))

    start = when(words, "Against her", dur * 0.56)
    stop = when(words, "Max had no", dur * 0.74)
    at = start
    while at < stop:
        beat(at, 0.28)
        at += 0.75
    for i, w in enumerate(words):
        if norm(w["w"]) == "thump":
            add(w["s"], thump(0.5))

    splash = when(words, "Boots splashed", dur * 0.77)
    for k in range(4):
        add(splash + k * 0.28, noise_hit(0.3, 4, 14, 0.22))
    add(when(words, "into the river", dur * 0.89), noise_hit(1.1, 8, 3, 0.25))
    final = when(words, "but your heart", dur - 3)
    for k in range(4):
        beat(final + k * 0.8, 0.3)

    fade = np.minimum(1.0, np.minimum(t / 0.3, (dur - t) / 0.5))
    return np.clip(out * fade, -0.9, 0.9).astype(np.float32)


def main():
    audio, words = narrate()
    audio = np.concatenate([audio, np.zeros(int(0.8 * SR), dtype=np.float32)])  # short tail
    duration = len(audio) / SR
    os.makedirs("public", exist_ok=True)
    sf.write("voice.wav", audio, SR)
    sf.write("public/voice.wav", audio, SR)
    sf.write("public/sfx.wav", make_sfx(words, len(audio)), SR)
    with open("public/words.json", "w", encoding="utf-8") as f:
        json.dump({"duration": duration, "sfx": True, "words": words}, f, ensure_ascii=False)
    print(f"DURATION_SECONDS={duration:.3f}")
    print(f"FRAMES_AT_{FPS}FPS={int(np.ceil(duration * FPS))}")


if __name__ == "__main__":
    main()
