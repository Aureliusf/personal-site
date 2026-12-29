"""Lays the coast, the jetties and the charted depths round Government Cut on the grid that tide.mjs runs on.

    <the same python as strip.py> scripts/chart/bed.py scripts/chart/strip.json <folder of unzipped cells> <bed.bin>

Writes one float to a cell, metres of water below mean low water, 0 on land, row by row from the north west."""
import array, json, math, sys
from osgeo import gdal, ogr
gdal.UseExceptions(); ogr.UseExceptions()
gdal.SetConfigOption('OGR_S57_OPTIONS', 'UPDATES=APPLY')
P = json.load(open(sys.argv[1])); CELLS, OUT = sys.argv[2:4]; B = P['bed']
(south, west), (north, east), D = B['from'], B['to'], B['metres']
a, e2 = 6378137.0, 0.00669437999; s = 1 - e2 * math.sin(math.radians(P['origin'][0])) ** 2
kx, ky = math.radians(a / math.sqrt(s) * math.cos(math.radians(P['origin'][0]))), math.radians(a * (1 - e2) / s ** 1.5)
W, H = round((east - west) * kx / D), round((north - south) * ky / D)
def sheet(kind=gdal.GDT_Float32, n=1):
    d = gdal.GetDriverByName('MEM').Create('', W * n, H * n, 1, kind); d.SetGeoTransform((west, D / kx / n, 0, north, 0, -D / ky / n)); return d
def burn(d, jobs, touch=False):
    for g, v in jobs:
        ds = ogr.GetDriverByName('MEM').CreateDataSource(''); l = ds.CreateLayer('a'); f = ogr.Feature(l.GetLayerDefn()); f.SetGeometry(g); l.CreateFeature(f)
        gdal.RasterizeLayer(d, [1], l, burn_values=[v], options=['ALL_TOUCHED=TRUE'] if touch else [])
deep, dry = sheet(), sheet(gdal.GDT_Byte, 3)
def read(layer):
    # The best cell is listed first, so it is laid last.
    for name in reversed(P['cells']):
        ds = ogr.Open(f'{CELLS}/{name}/ENC_ROOT/{name}/{name}.000')
        for f in ds.GetLayerByName(layer) or []:
            g = f.GetGeometryRef()
            if g is not None: yield g.Clone(), f.items()
def middle(i): return max(0.5, (i['DRVAL1'] + min(i['DRVAL2'] if i.get('DRVAL2') is not None else i['DRVAL1'], i['DRVAL1'] * 1.6 + 2)) / 2)
burn(deep, [(g, middle(i)) for g, i in read('DEPARE') if i['DRVAL1'] is not None and g.GetDimension() == 2])
burn(deep, [(g, i['DRVAL1']) for g, i in read('DRGARE') if i['DRVAL1'] is not None and g.GetDimension() == 2])
# Past the last contour one area runs from 18 metres down to 183, so there the soundings on the chart say how deep it is.
wide, sound = sheet(gdal.GDT_Byte), []
burn(wide, [(g, 1) for g, i in read('DEPARE') if i['DRVAL1'] is not None and g.GetDimension() == 2 and (i.get('DRVAL2') or i['DRVAL1']) - i['DRVAL1'] > 40])
for g, _ in read('SOUNDG'):
    for k in range(max(1, g.GetGeometryCount())):
        q = g.GetGeometryRef(k) if g.GetGeometryCount() else g
        sound.append(((q.GetX() - west) * kx / D, (north - q.GetY()) * ky / D, q.GetZ()))
burn(dry, [(g, 1) for l in ('LNDARE', 'SLCONS') for g, i in read(l) if g.GetDimension() == 2])
# A jetty is thinner than a cell, so every cell it touches is stone.
near = lambda g: any(g.Distance(ogr.CreateGeometryFromWkt(f'POINT({o} {l})')) < 3e-4 for l, o in P['jetties'])
stone = sheet(gdal.GDT_Byte); burn(stone, [(g, 1) for g, i in read('SLCONS') if g.GetDimension() == 1 and near(g)], True)
get = lambda d, t, k, n=1: array.array(t, d.GetRasterBand(1).ReadRaster(0, 0, W * n, H * n, buf_type=k))
z, d, j, open_sea = get(deep, 'f', gdal.GDT_Float32), get(dry, 'B', gdal.GDT_Byte, 3), get(stone, 'B', gdal.GDT_Byte), get(wide, 'B', gdal.GDT_Byte)
for r in range(H):
    for c in range(W):
        if j[r * W + c] or sum(d[(r * 3 + p) * W * 3 + c * 3 + q] for p in range(3) for q in range(3)) > 4: z[r * W + c] = 0
for r in range(0, H, 5):
    for c in range(0, W, 5):
        if any(open_sea[min(H - 1, r + p) * W + min(W - 1, c + q)] for p in (0, 4) for q in (0, 4)):
            close = sorted(((x - c - 2) ** 2 + (y - r - 2) ** 2 + 25, v) for x, y, v in sound)[:8]
            deep_here = max(18.3, sum(v / d2 for d2, v in close) / sum(1 / d2 for d2, _ in close))
            for p in range(r, min(H, r + 5)):
                for q in range(c, min(W, c + 5)):
                    if open_sea[p * W + q]: z[p * W + q] = deep_here
# Where the chart gives no depth, as over the spoil grounds at sea, the water is as deep as the water beside it.
land = lambda i: j[i] or sum(d[(i // W * 3 + p) * W * 3 + i % W * 3 + q] for p in range(3) for q in range(3)) > 4
gaps = {i for i in range(W * H) if not z[i] and not land(i)}
while gaps:
    laid = {i: v for i in gaps if (v := [z[k] for k in (i - 1, i + 1, i - W, i + W) if 0 <= k < W * H and abs(k % W - i % W) < 2 and z[k]])}
    if not laid: break
    for i, v in laid.items(): z[i] = sum(v) / len(v)
    gaps -= laid.keys()
z.tofile(open(OUT, 'wb')); print(W, H, 'cells of', D, 'm; wet', sum(v > 0 for v in z), 'deepest', max(z), 'soundings', len(sound))
