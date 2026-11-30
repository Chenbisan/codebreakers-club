#!/usr/bin/env python3
"""Generate game art with Gemini image models (dev-time only; the game never calls this).

The API key is never read here: in the cloud environment a network secret adds the
x-goog-api-key header to requests for generativelanguage.googleapis.com.
Locally, set GEMINI_API_KEY instead.

Guardrails: at most 4 images per call and DAILY_CAP images per UTC day, counted
from art/generation-log.jsonl, where every image is logged with an estimated cost.

Usage:
  python3 -I tools/gen_image.py --prompt-file p.txt --out art/eve-sheet.png [--ref a.png ...]
      [--model gemini-nano-banana-2.1] [--aspect 3:2] [--count 1]
"""
import argparse, base64, datetime, json, os, pathlib, sys, urllib.request, urllib.error

ROOT = pathlib.Path(__file__).resolve().parent.parent
LOG = ROOT / "art" / "generation-log.jsonl"
API = "https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
DAILY_CAP = 30
MAX_PER_CALL = 4
# Rough USD per output image, for the log only. Check ai.google.dev/gemini-api/docs/pricing.
EST_COST = {"gemini-nano-banana-2.1": 0.04, "gemini-3.1-flash-image": 0.07, "gemini-3-pro-image": 0.14}


def images_today() -> int:
    if not LOG.exists():
        return 0
    today = datetime.datetime.now(datetime.timezone.utc).date().isoformat()
    return sum(1 for line in LOG.read_text().splitlines() if line and json.loads(line)["at"].startswith(today))


def generate(model: str, prompt: str, refs: list[pathlib.Path], aspect: str) -> bytes:
    parts = [{"inline_data": {"mime_type": "image/png" if r.suffix == ".png" else "image/jpeg", "data": base64.b64encode(r.read_bytes()).decode()}} for r in refs]
    parts.append({"text": prompt})
    body = {"contents": [{"parts": parts}], "generationConfig": {"responseModalities": ["IMAGE"], "imageConfig": {"aspectRatio": aspect}}}
    headers = {"Content-Type": "application/json"}
    if os.environ.get("GEMINI_API_KEY"):
        headers["x-goog-api-key"] = os.environ["GEMINI_API_KEY"]
    req = urllib.request.Request(API.format(model=model), data=json.dumps(body).encode(), headers=headers)
    try:
        with urllib.request.urlopen(req, timeout=300) as r:
            data = json.load(r)
    except urllib.error.HTTPError as e:
        sys.exit(f"Gemini API error {e.code}: {e.read().decode()[:600]}")
    for cand in data.get("candidates", []):
        for p in cand.get("content", {}).get("parts", []):
            blob = p.get("inline_data") or p.get("inlineData")
            if blob:
                return base64.b64decode(blob["data"])
    sys.exit(f"No image in response: {json.dumps(data)[:600]}")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--prompt-file", type=pathlib.Path, required=True)
    ap.add_argument("--out", type=pathlib.Path, required=True, help="output .png; with --count > 1, -1, -2... are appended")
    ap.add_argument("--ref", type=pathlib.Path, action="append", default=[], help="reference image(s) for style/character consistency")
    ap.add_argument("--model", default="gemini-nano-banana-2.1")
    ap.add_argument("--aspect", default="3:2")
    ap.add_argument("--count", type=int, default=1)
    a = ap.parse_args()

    if not 1 <= a.count <= MAX_PER_CALL:
        sys.exit(f"--count must be 1..{MAX_PER_CALL}")
    used = images_today()
    if used + a.count > DAILY_CAP:
        sys.exit(f"Daily cap reached: {used}/{DAILY_CAP} images today. Raise DAILY_CAP deliberately if needed.")

    prompt = a.prompt_file.read_text()
    LOG.parent.mkdir(parents=True, exist_ok=True)
    for i in range(a.count):
        out = a.out if a.count == 1 else a.out.with_name(f"{a.out.stem}-{i + 1}{a.out.suffix}")
        out.parent.mkdir(parents=True, exist_ok=True)
        out.write_bytes(generate(a.model, prompt, a.ref, a.aspect))
        cost = EST_COST.get(a.model, 0.1)
        entry = {"at": datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="seconds"), "model": a.model, "out": out.name, "prompt": a.prompt_file.name, "refs": [r.name for r in a.ref], "est_usd": cost}
        with LOG.open("a") as f:
            f.write(json.dumps(entry) + "\n")
        print(f"wrote {out}  (~${cost:.2f})")
    total = used + a.count
    print(f"images today: {total}/{DAILY_CAP}")


if __name__ == "__main__":
    main()
