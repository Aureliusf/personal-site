"""Packs a run of tide.mjs into the small file the page plays: one whole tide that joins up with itself.

    <a python with numpy> scripts/chart/pack.py scripts/chart/strip.json <run.bin> src/assets/tide.bin [patterns]

The current is a sum of a few fixed patterns, each rising and falling in its own time (the largest terms of a singular value
decomposition). The page adds them up again. Whole numbers, zipped."""
import gzip, json, math, struct, sys
import numpy as np
P = json.load(open(sys.argv[1])); META = json.load(open(sys.argv[2] + '.json')); OUT = sys.argv[3]; MANY = int(sys.argv[4]) if len(sys.argv) > 4 else 56; FAR = int(sys.argv[5]) if len(sys.argv) > 5 else 20
c0, r0, cw, rh = META['keep']; T = META['tide']; B = P['bed']
raw = np.memmap(sys.argv[2], dtype='<f4', mode='r').reshape(-1, rh, cw, 2); times = np.array(META['times'][:len(raw)])
# Cells of the run to units of the strip.
a, e2 = 6378137.0, 0.00669437999; lat0, lon0 = P['origin']; s = 1 - e2 * math.sin(math.radians(lat0)) ** 2
kx, ky = math.radians(a / math.sqrt(s) * math.cos(math.radians(lat0))) / P['metres'], math.radians(a * (1 - e2) / s ** 1.5) / P['metres']
X = ((B['from'][1] + (c0 + np.arange(cw) + 0.5) / META['w'] * (B['to'][1] - B['from'][1])) - lon0) * kx
Y = P['at'] - ((B['to'][0] - (r0 + np.arange(rh) + 0.5) / META['h'] * (B['to'][0] - B['from'][0])) - lat0) * ky
FINE = float(sys.argv[6]) if len(sys.argv) > 6 else 0.04  # the least step of speed that is kept, as a share of the usual speed at that point
EACH = 150  # seconds between the moments that are kept
N = round(T / EACH); start = times[0] + 1; over = times[-1] - 1 - start - T; assert over > 0, 'the run is shorter than a tide and a bit'
over = min(over, 5400)


def sheet(STEP, X0, Y0, NX, NY, MANY):
    """One part of the water, at points STEP units apart."""
    near = lambda axis, at: np.clip(1.15 - np.abs(axis[None, :] - at[:, None]) / STEP * 1.15, 0, None)
    WX, WY = near(X, X0 + STEP * np.arange(NX)), near(Y, Y0 + STEP * np.arange(NY))
    wet = np.isfinite(raw[0, :, :, 0]); share = WY @ wet @ WX.T; good = share > 0.12 * (WY.sum(1)[:, None] * WX.sum(1)[None, :])
    def at(t):
        k = np.searchsorted(times, t) - 1; k = min(max(k, 0), len(times) - 2); f = (t - times[k]) / (times[k + 1] - times[k])
        m = np.nan_to_num(raw[k]) * (1 - f) + np.nan_to_num(raw[k + 1]) * f
        return np.stack([(WY @ m[:, :, d] @ WX.T)[good] / share[good] for d in (0, 1)])
    F = []
    for n in range(N):
        t = n * T / N; m = at(start + t)
        # The last tide runs into the first over slack water, when little moves.
        if t < over: f = t / over; f = f * f * (3 - 2 * f); m = m * f + at(start + T + t) * (1 - f)
        F.append(m.ravel())
    F = np.array(F); mean = F.mean(0); U, S, V = np.linalg.svd(F - mean, full_matrices=False)
    modes = np.vstack([mean, V[:MANY] * S[:MANY, None] / math.sqrt(N)]); beats = U[:, :MANY] * math.sqrt(N)
    # Every point has a scale of its own, by how fast the water runs there, so that slow water is as exact as fast water.
    pace = np.sqrt((F.reshape(N, 2, -1) ** 2).sum(1).mean(0)); scale = np.clip(np.round(np.log2(np.maximum(pace * FINE, 1e-5) * 1e5) * 8), 0, 127).astype(int); real = np.tile(2 ** (scale / 8) / 1e5, 2)
    q = np.round(modes / real).astype(int); assert np.abs(q).max() < 128, np.abs(q).max()
    b = np.round(beats / 0.04).astype(int); b = np.clip(b, -127, 127); d = np.vstack([b[:1], np.diff(b, axis=0)]); d = (d + 128) % 256 - 128
    # The height of the ebb: when the water between the jetties runs hardest out to sea.
    col, row = np.meshgrid(X0 + STEP * np.arange(NX), Y0 + STEP * np.arange(NY)); cut = ((col > 0) & (col < 60) & (abs(row - (P['at'] - 9) - 0.46 * col) < 25))[good]
    still = int(F.reshape(N, 2, -1)[:, 0, cut].mean(1).argmax()); n = int(good.sum())
    body = struct.pack('<8h', X0, Y0, STEP, NX, NY, MANY, N, still) + np.packbits(good.ravel()).tobytes() + scale.astype(np.int8).tobytes() + q.reshape(MANY + 1, 2, n).astype(np.int8).tobytes() + d.T.astype(np.int8).tobytes()
    back = q * real; G = back[0] + (b * 0.04) @ back[1:]; slow = np.hypot(*F.reshape(N, 2, -1).transpose(1, 0, 2)).mean(0) < 0.05; err = np.sqrt(((G - F) ** 2).mean()); step = np.sqrt((np.diff(np.vstack([G, G[:1]]), axis=0) ** 2).mean(1))
    print('points', n, 'patterns', MANY, 'still', still, 'rms err', round(err, 3), 'of', round(np.sqrt((F ** 2).mean()), 3), 'in slow water', round(float(np.sqrt(((G - F).reshape(N, 2, -1)[:, :, slow] ** 2).mean())), 4), 'of', round(float(np.sqrt((F.reshape(N, 2, -1)[:, :, slow] ** 2).mean())), 4), 'seam step', round(float(step[-1] / np.median(step)), 2), 'of a usual one')
    return body + b'\0' * (len(body) % 2)


# The strip itself in detail, then all the water round it, coarser.
z = gzip.compress(sheet(10, -480, -2, 118, 15, MANY) + sheet(20, -530, -270, 95, 31, FAR), 9, mtime=0); open(OUT, 'wb').write(z)
print('moments', N, 'KB', round(len(z) / 1024, 1), 'blend h', round(over / 3600, 2), 'start h', round(start / 3600, 2))
