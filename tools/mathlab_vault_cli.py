#!/usr/bin/env python3
"""
MATHLAB Video Vault v7 — Zero-Signup Telegram & Floating S3 Encrypted HLS Uploader
Zero external pip dependencies (Python 3 standard library + FFmpeg).

Supports TWO modes automatically (`--backend auto`):
  1. Telegram Encrypted Vault (DEFAULT — Zero external signups, works without VPN via your Cloudflare Worker!)
  2. Multi-Cloud Floating S3 Mesh (Backblaze B2 / Tigris / Filebase / ArvanCloud / R2)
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
    key_info.write_text(
        f"https://kms.mathlab.invalid/key\n{key_file.resolve()}\n{iv_hex}\n",
        encoding="utf-8",
    )

    m3u8_out = out_dir / "playlist.m3u8"
    seg_pattern = str(out_dir / "seg_%04d.ts")

    if mode == "math":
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
    print(f"[1/4] Compressing & AES-128 encrypting ({mode} profile)...")
    res = subprocess.run(cmd)
    if res.returncode != 0:
        raise RuntimeError("FFmpeg failed! Install on Windows via: winget install Gyan.FFmpeg")
    return m3u8_out


class ApiClient:
    def __init__(self, base_url: str):
        self.base_url = base_url.rstrip("/")
        self.jar = http.cookiejar.CookieJar()
        self.opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(self.jar))

    def get_json(self, path: str):
        req = urllib.request.Request(
            self.base_url + path,
            headers={"User-Agent": "MATHLAB-Vault-CLI/7.0"},
            method="GET",
        )
        with self.opener.open(req, timeout=60) as resp:
            return json.loads(resp.read().decode("utf-8"))

    def post_json(self, path: str, payload: dict):
        data = json.dumps(payload).encode("utf-8")
        req = urllib.request.Request(
            self.base_url + path,
            data=data,
            headers={"Content-Type": "application/json", "User-Agent": "MATHLAB-Vault-CLI/7.0"},
            method="POST",
        )
        try:
            with self.opener.open(req, timeout=90) as resp:
                return json.loads(resp.read().decode("utf-8"))
        except urllib.error.HTTPError as e:
            err_body = e.read().decode("utf-8", errors="replace")
            raise RuntimeError(f"API {path} failed ({e.code}): {err_body}")

    def upload_tg_chunk_with_retry(self, video_id: str, seg_index: int, seg_path: Path, max_retries: int = 6):
        raw = seg_path.read_bytes()
        if len(raw) > 18 * 1024 * 1024:
            raise RuntimeError(f"Chunk {seg_path.name} exceeds 18 MB Telegram getFile limit!")
        for attempt in range(1, max_retries + 1):
            req = urllib.request.Request(
                self.base_url + "/api/vault/admin/tg-upload-chunk",
                data=raw,
                headers={
                    "Content-Type": "application/octet-stream",
                    "X-Video-Id": video_id,
                    "X-Seg-Name": seg_path.name,
                    "X-Seg-Index": str(seg_index),
                    "User-Agent": "MATHLAB-Vault-CLI/7.0",
                },
                method="POST",
            )
            try:
                with self.opener.open(req, timeout=120) as resp:
                    return json.loads(resp.read().decode("utf-8"))["uploaded"]
            except urllib.error.HTTPError as e:
                body = e.read().decode("utf-8", errors="replace")
                if e.code == 429:
                    wait_s = 5
                    try:
                        wait_s = max(2, int(json.loads(body).get("retry_after", 5))) + 1
                    except Exception:
                        pass
                    print(f"      [Rate Limit] Telegram asked to wait {wait_s}s...")
                    time.sleep(wait_s)
                    continue
                if attempt == max_retries:
                    raise RuntimeError(f"Chunk {seg_path.name} failed ({e.code}): {body}")
                time.sleep(2 * attempt)
            except Exception as e:
                if attempt == max_retries:
                    raise RuntimeError(f"Chunk {seg_path.name} failed: {e}")
                time.sleep(2 * attempt)


def put_s3_segment_with_retry(upload_url: str, file_path: Path, retries: int = 4):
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
    parser = argparse.ArgumentParser(description="MATHLAB v7 Encrypted HLS Video Packager & Uploader")
    parser.add_argument("video", help="Path to source MP4/MKV/MOV video file")
    parser.add_argument("--site", help="Your live MATHLAB URL")
    parser.add_argument("--user", default="admin", help="Owner username")
    parser.add_argument("--password", help="Owner password")
    parser.add_argument("--title", help="Video lesson title")
    parser.add_argument("--topic", default="مثلثات", help="Math topic tag")
    parser.add_argument("--desc", default="", help="Lesson description")
    parser.add_argument("--mode", choices=["math", "camera", "copy"], default="math")
    parser.add_argument("--tier", choices=["locked", "free"], default="locked")
    parser.add_argument("--backend", choices=["auto", "telegram", "s3"], default="auto")
    parser.add_argument("--node", default="", help="Optional preferred S3 shard name")
    parser.add_argument("--threads", type=int, default=6)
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
    tmp_dir = Path(tempfile.mkdtemp(prefix="mathlab_v7_"))
    try:
        m3u8_path = run_ffmpeg_encrypt(src_path, tmp_dir, args.mode, key_bytes, iv_hex)
        segments, max_dur, total_dur = parse_m3u8_segments(m3u8_path)
        if not segments:
            raise RuntimeError("No HLS segments were generated!")

        for s in segments:
            s["size_bytes"] = (tmp_dir / s["name"]).stat().st_size
        total_bytes = sum(s["size_bytes"] for s in segments)
        out_mb = total_bytes / (1024 * 1024)
        saving_pct = max(0.0, (1.0 - (out_mb / max(0.01, orig_mb))) * 100)
        print(
            f"[2/4] Encrypted {len(segments)} chunks | Original: {orig_mb:.1f} MB -> Encrypted HLS: {out_mb:.1f} MB ({saving_pct:.0f}% saved!)"
        )

        api = ApiClient(site_url)
        print("[3/4] Logging into MATHLAB Edge KMS...")
        api.post_json("/api/auth/login", {"username": args.user, "password": password})

        chosen_backend = args.backend
        if chosen_backend == "auto":
            quota_info = api.get_json("/api/vault/quota")
            shard_names = [sh["name"] for sh in quota_info.get("shards", [])]
            chosen_backend = "telegram" if "telegram_vault" in shard_names else "s3"

        if chosen_backend == "telegram":
            init = api.post_json(
                "/api/vault/admin/tg-init-hls",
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
                },
            )
            video_id = init["video_id"]
            bot_count = max(1, int(init.get("bot_count", 1)))
            # Telegram group/channel limit is ~20 msgs/min (~3.1s/msg) per bot; pace gently to avoid 429!
            pace_sec = max(0.5, 3.1 / bot_count)
            print(f"[4/4] Uploading {len(segments)} AES-128 chunks to Telegram Encrypted Vault ({bot_count} bot, pacing {pace_sec:.1f}s)...")

            t0 = time.time()
            done_bytes = 0
            final_segs = []
            for idx, s in enumerate(segments):
                step_t = time.time()
                res = api.upload_tg_chunk_with_retry(video_id, idx, tmp_dir / s["name"])
                done_bytes += s["size_bytes"]
                final_segs.append(
                    {
                        "name": s["name"],
                        "duration": s["duration"],
                        "size_bytes": s["size_bytes"],
                        "tg_file_id": res["file_id"],
                        "tg_msg_id": res["message_id"],
                        "tg_tok_idx": res["token_index"],
                    }
                )
                pct = int(((idx + 1) / len(segments)) * 100)
                spd = (done_bytes / (1024 * 1024)) / max(0.2, time.time() - t0)
                print(f"      Progress: {pct:3d}% ({idx + 1}/{len(segments)} chunks) | {spd:.2f} MB/s")
                elapsed = time.time() - step_t
                if idx + 1 < len(segments) and elapsed < pace_sec:
                    time.sleep(pace_sec - elapsed)

            api.post_json(
                "/api/vault/admin/tg-finalize-hls",
                {"video_id": video_id, "segments": final_segs},
            )
            print("\n✅ SUCCESS! Locked AES-128 video is LIVE on Telegram Encrypted Vault (0 external signups)!")
            print(f"   Title: {title} | Tier: {args.tier} | Size: {out_mb:.1f} MB | ID: {video_id}")
        else:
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
            print(f"      Assigned Shard: {init['provider']} | Video ID: {video_id}")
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

            print(f"[4/4] Uploading {len(segments)} AES-128 chunks to S3 Mesh ({args.threads} parallel threads)...")
            done_count = 0
            done_bytes = 0
            t0 = time.time()
            with concurrent.futures.ThreadPoolExecutor(max_workers=max(1, args.threads)) as pool:
                futs = {
                    pool.submit(put_s3_segment_with_retry, url_map[s["name"]], tmp_dir / s["name"]): s["name"]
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
            print("\n✅ SUCCESS! Locked AES-128 video is LIVE on S3 Floating Mesh!")
            print(f"   Title: {title} | Tier: {args.tier} | Size: {out_mb:.1f} MB | ID: {video_id}")
    finally:
        shutil.rmtree(tmp_dir, ignore_errors=True)


if __name__ == "__main__":
    main()
