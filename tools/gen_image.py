#!/usr/bin/env python3
"""Generate game art with Gemini image models (dev-time only; the game never calls this).

The API key is never read here: in the cloud environment a network secret adds the
x-goog-api-key header to requests for generativelanguage.googleapis.com.
Locally, set GEMINI_API_KEY instead.

Spending is capped by the monthly limit on the Google Cloud billing account. Every image
is logged with an estimated cost in art/generation-log.jsonl. Prefer one information-dense
image per call (e.g. a full character sheet) over several small ones.

Usage:
  python3 -I tools/gen_image.py --prompt-file p.txt --out art/eve-sheet.png [--ref a.png ...]
      [--model gemini-nano-banana-2.1] [--aspect 3:2] [--count 1]
  python3 -I tools/gen_image.py --spent   # estimated total so far
"""
import argparse, base64, datetime, json, os, pathlib, sys, urllib.request, urllib.error

ROOT = pathlib.Path(__file__).resolve().parent.parent
LOG = ROOT / "art" / "generation-log.jsonl"
API = "https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
# Rough USD per output image, for the log only. Check ai.google.dev/gemini-api/docs/pricing.
EST_COST = {"gemini-nano-banana-2.1": 0.04, "gemini-3.1-flash-image": 0.07, "gemini-3-pro-image": 0.14}


def spent() -> tuple[int, float]:
    if not LOG.exists():
        return 0, 0.0
    rows = [json.loads(line) for line in LOG.read_text().splitlines() if line]
    return len(rows), sum(r["est_usd"] for r in rows)


def generate(model: str, prompt: str, refs: list[pathlib.Path], aspect: str, size: str | None) -> bytes:
    parts = [{"inline_data": {"mime_type": "image/png" if r.suffix == ".png" else "image/jpeg", "data": base64.b64encode(r.read_bytes()).decode()}} for r in refs]
    parts.append({"text": prompt})
    image_config = {"aspectRatio": aspect}
    if size:
        image_config["imageSize"] = size
    body = {"contents": [{"parts": parts}], "generationConfig": {"responseModalities": ["IMAGE"], "imageConfig": image_config}}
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
    ap.add_argument("--spent", action="store_true", help="print the estimated total spend and exit")
    ap.add_argument("--prompt-file", type=pathlib.Path)
    ap.add_argument("--out", type=pathlib.Path, help="output .png; with --count > 1, -1, -2... are appended")
    ap.add_argument("--ref", type=pathlib.Path, action="append", default=[], help="reference image(s) for style/character consistency")
    ap.add_argument("--model", default="gemini-nano-banana-2.1")
    ap.add_argument("--aspect", default="3:2")
    ap.add_argument("--count", type=int, default=1)
    ap.add_argument("--size", help='output resolution, e.g. "2K" (model support varies)')
    a = ap.parse_args()

    if a.spent:
        n, usd = spent()
        return print(f"{n} images, ~${usd:.2f} estimated")
    if not (a.prompt_file and a.out) or a.count < 1:
        ap.error("--prompt-file and --out are required, and --count must be at least 1")

    prompt = a.prompt_file.read_text()
    LOG.parent.mkdir(parents=True, exist_ok=True)
    for i in range(a.count):
        out = a.out if a.count == 1 else a.out.with_name(f"{a.out.stem}-{i + 1}{a.out.suffix}")
        out.parent.mkdir(parents=True, exist_ok=True)
        out.write_bytes(generate(a.model, prompt, a.ref, a.aspect, a.size))
        cost = EST_COST.get(a.model, 0.1)
        entry = {"at": datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="seconds"), "model": a.model, "out": out.name, "prompt": a.prompt_file.name, "refs": [r.name for r in a.ref], "est_usd": cost}
        with LOG.open("a") as f:
            f.write(json.dumps(entry) + "\n")
        print(f"wrote {out}  (~${cost:.2f})")
    n, usd = spent()
    print(f"total so far: {n} images, ~${usd:.2f} estimated")


if __name__ == "__main__":
    main()
