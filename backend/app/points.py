import csv
from collections import defaultdict
from pathlib import Path

grid = defaultdict(list)
pois = {}
with Path(__file__).with_name("pois.csv").open(encoding="utf8", newline="") as f:
    for key, name, y, x, kind, detail, parent in csv.reader(f):
        lat, lon = float(y), float(x)
        point = dict(
            id=key, name=name, lat=lat, lon=lon, kind=kind, detail=detail, parent=parent
        )
        pois[key] = point
        grid[int(lat * 10), int(lon * 10)].append(point)
