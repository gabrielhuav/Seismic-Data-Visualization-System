"""Verify a served deployment against the local, versioned copy. Python >= 3.10."""
import argparse
import gzip
import io
import json
import hashlib
from pathlib import Path
import urllib.request
import urllib.parse
import itertools

ROOT = Path(__file__).resolve().parents[1] / 'docs'


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('url', help='Base URL of the atlas')
    parser.add_argument('--postgres', action='store_true', help='Require PostgreSQL as backend')
    args = parser.parse_args()

    def read(path):
        url = urllib.parse.urljoin(args.url.rstrip('/') + '/', path)
        with urllib.request.urlopen(url, timeout=100) as r:
            if path == 'data/events.bin' and args.postgres and r.headers.get('X-Catalogo') != 'PostgreSQL':
                raise ValueError('Missing PostgreSQL backend')
            raw = r.read()
            if r.headers.get('Content-Encoding') == 'gzip' and not path.endswith('.gz'):
                raw = gzip.decompress(raw)
            return raw

    def plain(data):
        return gzip.decompress(data) if data.startswith(b'\x1f\x8b') else data

    for path in sorted(ROOT.rglob('*')):
        if not path.is_file():
            continue
        if (path.suffix not in {'.html', '.css', '.js', '.json', '.gz', '.png', '.svg', '.woff2'}
                and path.name not in {'impact.bin', 'figura-4.csv', 'economia_ce2019.csv'}):
            continue
        rel = path.relative_to(ROOT).as_posix()
        remote, local = plain(read(rel)), plain(path.read_bytes())
        if path.suffix not in {'.png', '.woff2'}:
            remote = remote.replace(b'\r\n', b'\n')
            local = local.replace(b'\r\n', b'\n')
        if remote != local:
            raise ValueError('File differs from working tree: ' + rel)
    expected = (ROOT / 'data/events.bin').read_bytes()
    meta = json.loads((ROOT / 'data/manifest.json').read_text(encoding='utf8'))
    if hashlib.sha256(expected).hexdigest() != meta['sha256']:
        raise ValueError('Local catalog hash differs from manifest')
    actual = read('data/events.bin')
    rows = 0
    with gzip.GzipFile(fileobj=io.BytesIO(expected)) as archived, io.BytesIO(plain(actual)) as served:
        for rows, (a, b) in enumerate(itertools.zip_longest(archived, served), 1):
            if a is None or b is None or json.loads(a) != json.loads(b):
                raise ValueError(f'Catalog mismatch at row {rows}: {a!r} / {b!r}')
    if rows != meta['events']:
        raise ValueError('Wrong number of rows')
    print(f'OK: application, data, and {rows:,} identical events at {args.url}')


if __name__ == '__main__':
    main()
