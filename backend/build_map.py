"""Rebuild from extracted Geofabrik Bangladesh free shapefiles and geoBoundaries ADM2."""

import csv
import json
import sys
from pathlib import Path

import shapefile
import shapely

root = Path(__file__).resolve().parent
source = Path(sys.argv[1])
districts = {
    x["name"]: x["id"]
    for x in json.loads((root / "app/catalog.json").read_text("utf8"))
    if x["type"] == "district"
}
aliases = dict(
    Barisal="Barishal",
    Bogra="Bogura",
    Brahamanbaria="Brahmanbaria",
    Chittagong="Chattogram",
    Comilla="Cumilla",
    Jessore="Jashore",
    Maulvibazar="Moulvibazar",
    Nawabganj="Chapainababganj",
)
features = json.loads((source / "bd.geojson").read_text("utf8"))["features"]
tree = shapely.STRtree([shapely.geometry.shape(x["geometry"]) for x in features])
tourism = "museum attraction archaeological castle viewpoint waterfall ruins monument memorial park zoo theme_park".split()
services = "hotel guesthouse motel restaurant cafe hospital pharmacy police fire_station atm bus_station railway_station fuel".split()


def tag_invalid(name, k):
    return k in tourism and (
        name.lower()
        in {
            "tourist spot",
            "museum",
            "monument",
            "river",
            "bridge",
            "circle",
            "historical landmark",
            "park (baseball)",
            "global best content tec bangladesh",
        }
        or name.lower().startswith("tourist attraction")
    )


rows = {}
for file in sorted(source.glob("gis_osm_*.shp")):
    if not file.name.startswith(
        ("gis_osm_pois", "gis_osm_transport", "gis_osm_traffic")
    ):
        continue
    for x in shapefile.Reader(str(file)).iterShapeRecords():
        k = x.record.fclass
        name = x.record.name.strip()
        if not name or k not in services + tourism:
            continue
        if tag_invalid(name, k):
            continue
        area = "_a_" in file.name
        pt = (
            shapely.geometry.shape(x.shape.__geo_interface__).representative_point()
            if area
            else shapely.Point(x.shape.points[0])
        )
        match = tree.query(pt, predicate="within")
        if not len(match):
            continue
        district = features[match[0]]["properties"]["shapeName"]
        parent = districts[aliases.get(district, district)]
        id = ("area-" if area else "node-") + x.record.osm_id
        tag = (
            "attraction"
            if k in tourism
            else "hotel"
            if k in ("guesthouse", "motel")
            else k
        )
        rows.setdefault(
            (name, tag, round(pt.y, 3), round(pt.x, 3)),
            [id, name, round(pt.y, 6), round(pt.x, 6), tag, k, parent],
        )
highlights = []
for d in sorted(districts.values()):
    group = [
        x for x in rows.values() if x[6] == d and x[4] == "attraction" and len(x[1]) > 3
    ]
    if not group:
        print("Missing", d)
    for id, name, lat, lon, tag, k, parent in sorted(
        group, key=lambda x: tourism.index(x[5])
    )[:3]:
        highlights.append(
            dict(
                id=id,
                name=name,
                bn=name,
                type="landmark",
                lat=lat,
                lon=lon,
                parent=parent,
                kind=k,
                spots=[],
            )
        )
for folder in [root / "app", root.parent / "frontend"]:
    (folder / "landmarks.json").write_text(
        json.dumps(highlights, ensure_ascii=False, indent=1), encoding="utf8"
    )
with (root / "app/pois.csv").open("w", encoding="utf8", newline="") as out:
    csv.writer(out, lineterminator="\n").writerows(rows.values())
print(len(rows), len(highlights))
