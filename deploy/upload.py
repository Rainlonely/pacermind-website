#!/usr/bin/env python3
"""Upload a release over SSH with bounded stalls and retry-safe receiver semantics."""
import argparse
import os
from pathlib import Path
import selectors
import subprocess
import time


def upload(archive, command, stall=60, report=10, total_timeout=300):
    size = archive.stat().st_size
    process = subprocess.Popen(command, stdin=subprocess.PIPE)
    started = last_progress = last_report = time.monotonic()
    sent = 0
    try:
        os.set_blocking(process.stdin.fileno(), False)
        with selectors.DefaultSelector() as selector, archive.open('rb') as source:
            selector.register(process.stdin, selectors.EVENT_WRITE)
            pending = b''
            while sent < size:
                now = time.monotonic()
                if now - last_progress > stall or now - started > total_timeout:
                    raise TimeoutError(f'Upload stalled or exceeded time limit at {sent}/{size} bytes')
                if process.poll() is not None:
                    raise RuntimeError(f'SSH exited with status {process.returncode}')
                if now - last_report >= report:
                    print(f'Upload: {sent}/{size} bytes ({sent / size:.1%}), {sent / max(now-started, 1):.0f} bytes/s', flush=True)
                    last_report = now
                if not selector.select(timeout=1):
                    continue
                if not pending:
                    pending = source.read(65536)
                try:
                    count = os.write(process.stdin.fileno(), pending)
                except BlockingIOError:
                    continue
                pending = pending[count:]
                sent += count
                last_progress = time.monotonic()
        process.stdin.close()
        print(f'Queued {sent} bytes to SSH; waiting for remote transfer and validation', flush=True)
        code = process.wait(timeout=max(0, total_timeout - (time.monotonic() - started)))
        if code:
            raise RuntimeError(f'SSH exited with status {code}')
    finally:
        if process.poll() is None:
            process.kill()
            process.wait()


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('archive', type=Path)
    parser.add_argument('command', nargs=argparse.REMAINDER)
    args = parser.parse_args()
    for attempt in range(1, 4):
        print(f'Upload attempt {attempt}/3', flush=True)
        try:
            upload(args.archive, args.command)
            return
        except (OSError, RuntimeError, TimeoutError, subprocess.TimeoutExpired) as error:
            print(f'Upload failed: {error}', flush=True)
            if attempt == 3:
                raise SystemExit(1)
            time.sleep(10 * attempt)


if __name__ == '__main__':
    main()
