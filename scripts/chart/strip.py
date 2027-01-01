"""Draws the chart behind the home page lines from NOAA's electronic charts and writes a small file of simplified shapes.

    nix shell --impure --expr 'with import <nixpkgs> {}; python3.withPackages (p: [ p.gdal p.shapely ])' \\
      -c python scripts/chart/strip.py scripts/chart/strip.json <folder of unzipped cells> src/data/strip.json

The cells are free at https://charts.noaa.gov/ENCs/<cell>.zip and are not kept in the repo. strip.json lists them, best
first, and says what to show. North and east have one scale. x is counted from
one point of the drawing, which the page puts where it wants, and y down from the top of the strip."""
import json, math, sys
from osgeo import gdal, ogr
from shapely import wkb
from shapely.affinity import affine_transform, translate
from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import linemerge, unary_union

gdal.UseExceptions()
gdal.SetConfigOption('OGR_S57_OPTIONS', 'UPDATES=APPLY')
P = json.load(open(sys.argv[1])); CELLS, OUT = sys.argv[2:4]
HIGH, FADE = 136, 16
# How far past the strip the drawing goes, up and down, before it has dissolved into the page.
UP, DOWN = P['over']
LEFT, RIGHT = P['reach']
SHEET = box(LEFT, -UP, RIGHT, HIGH + DOWN)


def parts(g, kind): return [p for p in getattr(g, 'geoms', [g]) if p.geom_type == kind and not p.is_empty]
def polygons(g): return [q for p in getattr(g, 'geoms', [g]) for q in parts(p, 'Polygon')]
def lines(g):
    found = parts(g, 'LineString')
    return parts(linemerge(found) if len(found) > 1 else found[0] if found else LineString(), 'LineString')
def calm(g, least, by):
    """Closes narrow gaps, drops what is too small to draw and leaves only the bends that matter at this scale."""
    whole = [Polygon(p.exterior, [h for h in p.interiors if Polygon(h).area > least]) for p in polygons(g.buffer(by).buffer(-2 * by).buffer(by)) if p.area > least]
    return unary_union([p.simplify(by * 0.6) for p in whole]).buffer(0)


# WGS84 radii at the middle of the chart, so that a mile is as long to the north as to the east.
lat0, lon0 = P['origin']; a, e2 = 6378137.0, 0.00669437999
s = 1 - e2 * math.sin(math.radians(lat0)) ** 2
kx = math.radians(a / math.sqrt(s) * math.cos(math.radians(lat0))) / P['metres']
ky = -math.radians(a * (1 - e2) / s ** 1.5) / P['metres']
on_page = lambda g: affine_transform(g, [kx, 0, 0, ky, -lon0 * kx, P['at'] - lat0 * ky])
geometry = lambda f: (lambda g: g if g.is_valid else g.buffer(0))(on_page(wkb.loads(bytes(f.GetGeometryRef().ExportToWkb()))))

cells, covered, used = [], Polygon(), []
for name in P['cells']:
    ds = ogr.Open(f'{CELLS}/{name}/ENC_ROOT/{name}/{name}.000')
    d = ds.GetLayerByName('DSID').GetNextFeature().items()
    cover = unary_union([geometry(f) for f in ds.GetLayerByName('M_COVR') if f.items()['CATCOV'] == 1])
    room = cover.intersection(SHEET.buffer(20)).difference(covered); covered = covered.union(cover)
    if room.area > 1:
        cells.append((ds, room)); used.append(f"{name} {d['DSID_EDTN']}.{d['DSID_UPDN']} {d['DSID_ISDT']}")
assert covered.buffer(0.1).contains(SHEET), 'the cells leave part of the chart empty'


def read(layer):
    for ds, room in cells:
        for f in ds.GetLayerByName(layer) or []:
            if f.GetGeometryRef() is None: continue
            g = geometry(f).intersection(room.buffer(0.02))
            if not g.is_empty: yield g, f.items()


shore = unary_union([g for layer in ('LNDARE', 'SLCONS') for g, _ in read(layer) if g.area])
least, by = P['least'], P['ease']
dots = lambda key: [on_page(Point(o, l)) for l, o in P.get(key, [])]
kept = [p for p in polygons(shore.buffer(0.3).buffer(-0.3)) if p.area > least]
land = unary_union([calm(p.buffer(P['fill']).buffer(-P['fill']), least, by) for p in kept])
jetties = []
for g, i in read('SLCONS'):
    if g.length and not g.area and any(q.distance(g) < 4 for q in dots('jetties')): jetties += lines(g)
jetties = [l.simplify(0.4) for l in lines(unary_union(jetties).difference(land)) if l.length > 4] if jetties else []

# Four lanes side by side, the way ships go: in from the sea, between the jetties, through the cut along its north side and out
# west by the channel south of the docks. src/components/Ridges.astro refuses to build if one touches land.
def flow(points, step=4):
    """A curve through the points that never swings past them."""
    for _ in range(4): points = [points[0]] + [((ax * u + bx * (1 - u)), (ay * u + by_ * (1 - u))) for (ax, ay), (bx, by_) in zip(points, points[1:]) for u in (0.75, 0.25)] + [points[-1]]
    l = LineString(points); n = round(l.length / step); return LineString([l.interpolate(k / n, normalized=True) for k in range(n + 1)])
middle = flow([on_page(Point(o, l)).coords[0] for l, o in P['route']])
def side(d, off):
    p, q, m = middle.interpolate(max(0, d - 2)), middle.interpolate(min(middle.length, d + 2)), middle.interpolate(d)
    k = math.hypot(q.x - p.x, q.y - p.y); return m.x - (q.y - p.y) / k * off, m.y + (q.x - p.x) / k * off
def gap(x):
    g = P['gap']
    for (x0, a_), (x1, b) in zip(g, g[1:]):
        if x <= x1: t = max(0, (x - x0) / (x1 - x0)); return a_ + (b - a_) * t * t * (3 - 2 * t)
    return g[-1][1]
steps = [k * 6 for k in range(int(middle.length // 6) + 1)] + [middle.length]
tracks = [LineString([side(d, (k - 1.5) * gap(middle.interpolate(d).x)) for d in steps]).simplify(0.06) for k in range(4)]
tracks = sorted((LineString(sorted(t.coords)) for t in tracks), key=lambda t: t.coords[0][1])

# The point stands on a lane, counted from the north, at a longitude.
lane = tracks[P['pin']['lane'] - 1]; x = on_page(Point(P['pin']['west'], lat0)).x
pin = lane.intersection(LineString([(x, -FADE), (x, HIGH + FADE)]))
ring = lambda r: [[round(x, 1), round(y, 1)] for x, y in list(r.coords)[:-1]]
shape = lambda g: [ring(r) for p in polygons(g.intersection(SHEET.buffer(8))) if p.area > 1 for r in [p.exterior, *p.interiors]]
line = lambda l, n=1: [[round(x, n), round(y, n)] for x, y in l.coords]
out = dict(cells=used, metres=P['metres'], reach=P['reach'], over=P['over'], land=shape(land), jetties=[line(l) for l in jetties],
    tracks=[line(t, 2) for t in tracks], pin=[round(pin.x, 2), round(pin.y, 2)], lane=P['pin']['lane'])
json.dump(out, open(OUT, 'w'), separators=(',', ':'))
print(used, 'points', sum(map(len, out['land'])))
