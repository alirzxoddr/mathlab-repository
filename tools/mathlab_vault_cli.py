#!/usr/bin/env python3
"""
MATHLAB Video Vault v5 — Automated FFmpeg AES-128 HLS Packager & Sharded Cloud Uploader
Zero external pip dependencies (uses Python 3 standard library + FFmpeg).

What it does automatically on your laptop:
  1. Compresses 300MB math whiteboard recordings by 70%-85% using H.264 (-tune stillimage, CRF 27)
     OR camera mode (CRF 24) so 100 GB/month of raw recordings fits comfortably in ~15-25 GB!
  2. Generates a cryptographic 16-byte AES-128 key + 16-byte IV.
  3. Splits & encrypts the video into 12-second AES-128-CBC HLS .ts chunks via FFmpeg.
  4. Authenticates to your MATHLAB Edge v5 site, stores the key envelope-encrypted in Edge KMS (D1),
     checks your 100 GB/month quota, uploads all encrypted chunks in parallel (6 threads with retry)
     directly to your best available S3 shard (R2 / B2 / Oracle OCI / ArvanCloud), and publishes!
  5. Securely wipes temporary local encryption key & chunk files.
"""

import argparse
import concurrent.futures
import getpass
import http.cookiejar
import json
import os
import re
import secrets
import shutil
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request
from pathlib import Path


def parse_m3u8_segments(m3u8_path: Path):
    segments = []
    current_dur = 12.0
    max_dur = 12.0
    total_dur = 0.0
    for raw_line in m3u8_path.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if line.startswith("#EXTINF:"):
            m = re.match(r"#EXTINF:([0-9.]+)", line)
            if m:
                current_dur = float(m.group(1))
                max_dur = max(max_dur, current_dur)
        elif line and not line.startswith("#"):
            segments.append({"name": line, "duration": round(current_dur, 3)})
            total_dur += current_dur
    return segments, max_dur, round(total_dur, 2)


def run_ffmpeg_encrypt(input_file: Path, out_dir: Path, mode: str, key_bytes: bytes, iv_hex: str):
    key_file = out_dir / "enc.key"
    key_file.write_bytes(key_bytes)
    key_info = out_dir / "enc.keyinfo"
    # Placeholder URI is rewritten dynamically per viewer by Edge KMS!
    key_info.write_text(
        f"https://kms.mathlab.invalid/key\n{key_file.resolve()}\n{iv_hex}\n",
        encoding="utf-8",
    )

    m3u8_out = out_dir / "playlist.m3u8"
    seg_pattern = str(out_dir / "seg_%04d.ts")

    if mode == "math":
        # Optimized for digital whiteboard / tablet math teaching (massive size reduction + crisp text!)
        video_args = [
            "-c:v", "libx264", "-tune", "stillimage", "-crf", "27", "-preset", "medium",
            "-pix_fmt", "yuv420p", "-vf", "scale='min(1280,iw)':-2,fps=20",
            "-g", "240", "-keyint_min", "240", "-sc_threshold", "0",
            "-c:a", "aac", "-b:a", "80k", "-ac", "1",
        ]
    elif mode == "camera":
        video_args = [
            "-c:v", "libx264", "-crf", "24", "-preset", "medium",
            "-pix_fmt", "yuv420p", "-vf", "scale='min(1280,iw)':-2,fps=30",
            "-g", "360", "-keyint_min", "360", "-sc_threshold", "0",
            "-c:a", "aac", "-b:a", "96k",
        ]
    else:
        # Remux copy (instant, no re-encoding)
        video_args = ["-c:v", "copy", "-c:a", "copy"]

    cmd = [
        "ffmpeg", "-y", "-hide_banner", "-loglevel", "warning", "-stats",
        "-i", str(input_file),
        *video_args,
        "-hls_time", "12",
        "-hls_playlist_type", "vod",
        "-hls_list_size", "0",
        "-hls_key_info_file", str(key_info),
        "-hls_segment_filename", seg_pattern,
        str(m3u8_out),
    ]
    print(f"[1/4] Packaging & AES-128 encrypting ({mode} profile)...")
    res = subprocess.run(cmd)
    if res.returncode != 0:
        raise RuntimeError("FFmpeg failed! Make sure FFmpeg is installed (winget install Gyan.FFmpeg).")
    return m3u8_out


class ApiClient:
    def __init__(self, base_url: str):
        self.base_url = base_url.rstrip("/")
        self.jar = http.cookiejar.CookieJar()
        self.opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(self.jar))

    def post_json(self, path: str, payload: dict):
        data = json.dumps(payload).encode("utf-8")
        req = urllib.request.Request(
            self.base_url + path,
            data=data,
            headers={"Content-Type": "application/json", "User-Agent": "MATHLAB-Vault-CLI/5.0"},
            method="POST",
        )
        try:
            with self.opener.open(req, timeout=60) as resp:
                return json.loads(resp.read().decode("utf-8"))
        except urllib.error.HTTPError as e:
            err_body = e.read().decode("utf-8", errors="replace")
            raise RuntimeError(f"API {path} failed ({e.code}): {err_body}")


def put_segment_with_retry(upload_url: str, file_path: Path, retries: int = 4):
    data = file_path.read_bytes()
    for attempt in range(1, retries + 1):
        try:
            req = urllib.request.Request(upload_url, data=data, method="PUT")
            with urllib.request.urlopen(req, timeout=120) as resp:
                if 200 <= resp.status < 300:
                    return len(data)
                raise RuntimeError(f"HTTP {resp.status}")
        except Exception as e:
            if attempt == retries:
                raise RuntimeError(f"Failed uploading {file_path.name}: {e}")
            time.sleep(1.5 * attempt)


def main():
    parser = argparse.ArgumentParser(description="MATHLAB v5 Encrypted HLS Video Packager & Uploader")
    parser.add_argument("video", help="Path to source MP4/MKV/MOV video file")
    parser.add_argument("--site", help="Your live MATHLAB URL, e.g. https://mathlab-enterprise.xxx.workers.dev")
    parser.add_argument("--user", default="admin", help="Owner username (default: admin)")
    parser.add_argument("--password", help="Owner password (prompted securely if omitted)")
    parser.add_argument("--title", help="Video lesson title (defaults to filename)")
    parser.add_argument("--topic", default="مثلثات", help="Math topic tag")
    parser.add_argument("--desc", default="", help="Lesson description")
    parser.add_argument("--mode", choices=["math", "camera", "copy"], default="math", help="Compression profile")
    parser.add_argument("--tier", choices=["locked", "free"], default="locked", help="locked = requires Student Access Code")
    parser.add_argument("--node", default="", help="Optional preferred S3 shard name")
    parser.add_argument("--threads", type=int, default=6, help="Parallel chunk upload threads (default: 6)")
    args = parser.parse_args()

    src_path = Path(args.video).resolve()
    if not src_path.is_file():
        print(f"ERROR: File not found: {src_path}")
        sys.exit(1)

    site_url = args.site or input("Enter your MATHLAB Site URL (https://...): ").strip()
    title = args.title or input(f"Lesson Title [{src_path.stem}]: ").strip() or src_path.stem
    topic = args.topic or input("Topic [مثلثات]: ").strip() or "مثلثات"
    password = args.password or getpass.getpass(f"Owner password for '{args.user}': ")

    key_bytes = secrets.token_bytes(16)
    key_hex = key_bytes.hex()
    iv_hex = secrets.token_bytes(16).hex()

    orig_mb = src_path.stat().st_size / (1024 * 1024)
    tmp_dir = Path(tempfile.mkdtemp(prefix="mathlab_vault_"))
    try:
        m3u8_path = run_ffmpeg_encrypt(src_path, tmp_dir, args.mode, key_bytes, iv_hex)
        segments, max_dur, total_dur = parse_m3u8_segments(m3u8_path)
        if not segments:
            raise RuntimeError("No HLS segments were generated!")

        total_bytes = sum((tmp_dir / s["name"]).stat().st_size for s in segments)
        out_mb = total_bytes / (1024 * 1024)
        saving_pct = max(0.0, (1.0 - (out_mb / max(0.01, orig_mb))) * 100)
        print(
            f"[2/4] Encrypted {len(segments)} chunks | Original: {orig_mb:.1f} MB -> Encrypted HLS: {out_mb:.1f} MB ({saving_pct:.0f}% saved!)"
        )

        api = ApiClient(site_url)
        print("[3/4] Logging into MATHLAB Edge KMS & registering AES-128 key...")
        api.post_json("/api/auth/login", {"username": args.user, "password": password})

        init = api.post_json(
            "/api/vault/admin/init-hls",
            {
                "title": title,
                "topic": topic,
                "description": args.desc,
                "aes_key_hex": key_hex,
                "aes_iv_hex": iv_hex,
                "total_size_bytes": total_bytes,
                "duration_seconds": total_dur,
                "target_duration": max_dur,
                "access_tier": args.tier,
                "preferred_node": args.node,
                "segments": segments,
            },
        )

        video_id = init["video_id"]
        print(f"      Assigned Shard: {init['provider']} (bucket: {init['bucket']}) | Video ID: {video_id}")

        # Collect all presigned PUT URLs (80 per batch)
        url_map = {item["name"]: item["upload_url"] for item in init.get("signed_batch", [])}
        remaining_names = [s["name"] for s in segments if s["name"] not in url_map]
        for i in range(0, len(remaining_names), 80):
            batch = remaining_names[i : i + 80]
            more = api.post_json(
                "/api/vault/admin/sign-segments",
                {"video_id": video_id, "segment_names": batch},
            )
            for item in more.get("signed_batch", []):
                url_map[item["name"]] = item["upload_url"]

        print(f"[4/4] Uploading {len(segments)} AES-128 encrypted chunks ({args.threads} parallel threads)...")
        done_count = 0
        done_bytes = 0
        t0 = time.time()
        with concurrent.futures.ThreadPoolExecutor(max_workers=max(1, args.threads)) as pool:
            futs = {
                pool.submit(put_segment_with_retry, url_map[s["name"]], tmp_dir / s["name"]): s["name"]
                for s in segments
            }
            for fut in concurrent.futures.as_completed(futs):
                done_bytes += fut.result()
                done_count += 1
                if done_count % 5 == 0 or done_count == len(segments):
                    spd = (done_bytes / (1024 * 1024)) / max(0.2, time.time() - t0)
                    pct = int((done_count / len(segments)) * 100)
                    print(f"      Progress: {pct:3d}% ({done_count}/{len(segments)} chunks) | {spd:.2f} MB/s")

        api.post_json(
            "/api/vault/admin/finalize-hls",
            {"video_id": video_id, "actual_size_bytes": done_bytes},
        )
        print("\n✅ SUCCESS! Locked AES-128 video is now LIVE in MATHLAB Video Vault!")
        print(f"   Title: {title} | Tier: {args.tier} | Size: {out_mb:.1f} MB | ID: {video_id}")
    finally:
        # Securely remove temporary local encryption key & segments
        shutil.rmtree(tmp_dir, ignore_errors=True)


if __name__ == "__main__":
    main()
