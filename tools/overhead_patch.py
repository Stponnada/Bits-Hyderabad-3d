"""Targeted corrections to public/campus.json from the aerial survey (drone panorama + satellite),
so the whole dataset does not have to be regenerated.  Idempotent; run from the repo root after
tools/preprocess.py:  python3 tools/overhead_patch.py
"""
import json, math, os, random
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PATH = os.path.join(ROOT, 'public', 'campus.json')
d = json.load(open(PATH))
random.seed(11)
E = (0.899, 0.438)          # campus grid: along the main axis (roughly east-south-east)
N = (0.438, -0.899)         # across it (roughly north-north-east)
SURVEY = 'overhead'         # marks what this script added, so a rerun replaces it


def pip(x, z, p):
    c = False; j = len(p) - 1
    for i in range(len(p)):
        if (p[i][1] > z) != (p[j][1] > z) and x < (p[j][0] - p[i][0]) * (z - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]: c = not c
        j = i
    return c


def seg(x, z, a, b):
    dx, dz = b[0] - a[0], b[1] - a[1]; l2 = dx * dx + dz * dz or 1
    t = max(0, min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / l2))
    return math.hypot(x - a[0] - t * dx, z - a[1] - t * dz)


def ccw(p):
    a = sum(p[i][0] * p[(i + 1) % len(p)][1] - p[(i + 1) % len(p)][0] * p[i][1] for i in range(len(p)))
    return p if a > 0 else p[::-1]


def rect(c, w, h):
    return ccw([[round(c[0] + E[0] * u * w / 2 + N[0] * v * h / 2, 2), round(c[1] + E[1] * u * w / 2 + N[1] * v * h / 2, 2)]
                for u, v in ((-1, -1), (1, -1), (1, 1), (-1, 1))])


def strip(a, b, w):
    l = math.hypot(b[0] - a[0], b[1] - a[1]); nx, nz = -(b[1] - a[1]) / l * w / 2, (b[0] - a[0]) / l * w / 2
    return ccw([[round(x, 2), round(z, 2)] for x, z in ((a[0] + nx, a[1] + nz), (b[0] + nx, b[1] + nz), (b[0] - nx, b[1] - nz), (a[0] - nx, a[1] - nz))])


# --- NE staff apartments: the mapped 'houses' are four towers (roofs at 32, 32, 35 and 46 m from the
# drone), and the long shapes between them are car-park canopies, not buildings.
by = {b['id']: b for b in d['buildings']}
for i, lv in ((1529156763, 10), (1529156764, 10), (1529156765, 11), (-181, 14)):
    by[i].update(kind='apartment', levels=lv)
by[-181]['outer'] = rect((573.5, -91), 24, 33)
d['buildings'] = [b for b in d['buildings'] if b['id'] not in (-178, -179, -180)]
d['areas'] = [a for a in d['areas'] if a.get('src') != SURVEY]
add = lambda kind, pts, **k: d['areas'].append({'kind': kind, 'name': '', 'sport': '', 'surface': '', 'pts': pts, 'src': SURVEY, **k})
for ax, az, bx, bz, w in [
    (463.7, -151.3, 454.7, -131.7, 4.5), (468.3, -139.2, 462.5, -125.3, 5.5), (510.8, -137.5, 499.7, -110, 5), (521.3, -133.3, 507.5, -105, 5),
    (555.8, -115.8, 550.3, -105, 6.5), (547.5, -99.2, 544.2, -90, 6), (555.8, -71.7, 581.7, -62.5, 6), (600.8, -96.7, 585, -61.7, 5),
    (529.4, 100.2, 548, 110.8, 6), (528, 170.8, 513, 200.8, 5), (508, 260.8, 500, 282.8, 4), (455, 280.8, 483, 291.8, 5)]:
    add('carport', strip((ax, az), (bx, bz), w))

# --- the mapped 'Infinity Pool' is a dry, kidney-shaped sunken lawn with a bare southern end
for a in d['areas']:
    if a['name'] == 'Infinity Pool':
        a.update(kind='grass', name='', wasPool=True)
KIDNEY = next(a for a in d['areas'] if a.get('wasPool'))['pts']
PLOT = [[318, 9.5], [343.5, 22.5], [305.5, 100], [280, 87.5]]
d['areas'] = [a for a in d['areas'] if not (a['kind'] == 'grass' and len(a['pts']) == 4 and not a.get('src')
              and abs(sum(p[0] for p in a['pts']) / 4 - 312) < 4 and abs(sum(p[1] for p in a['pts']) / 4 - 55) < 4)]

# --- mown lawns that were missing
LAWNS = [[[318, -205], [372, -190], [398, -178], [410, -170], [402, -150], [330, -186]],
         [[111, -197], [124, -193], [158, -188], [147, -182], [128, -134], [118, -146], [114, -170]]]
for p in LAWNS: add('grass', ccw(p))

# --- trees: off the new lawns and canopies; a row round the sunken lawn
hard = [a['pts'] for a in d['areas'] if a['kind'] == 'carport']
near = lambda x, z, p, r: pip(x, z, p) or min(seg(x, z, p[i], p[(i + 1) % len(p)]) for i in range(len(p))) < r
d['trees'] = [t for t in d['trees'] if len(t) < 5 and not any(pip(t[0], t[1], p) for p in LAWNS) and not any(near(t[0], t[1], p, 1.5) for p in hard)
              and not near(t[0], t[1], by[-181]['outer'], 2) and not pip(t[0], t[1], KIDNEY)]
roads = [(r['pts'][i], r['pts'][i + 1], r['w'] / 2 + 2) for r in d['roads'] for i in range(len(r['pts']) - 1)]
placed = []
for _ in range(4000):
    if len(placed) >= 46: break
    x, z = random.uniform(278, 345), random.uniform(8, 102)
    if not pip(x, z, PLOT) or near(x, z, KIDNEY, 1.5) or any(seg(x, z, a, b) < w for a, b, w in roads): continue
    if any(math.hypot(x - p[0], z - p[1]) < 3.6 for p in placed): continue
    placed.append([round(x, 1), round(z, 1), round(random.uniform(.6, .95), 2), 0, 1])   # 5th field: added here
d['trees'] += placed
json.dump(d, open(PATH, 'w'), separators=(',', ':'))
print('buildings', len(d['buildings']), 'areas', len(d['areas']), 'trees', len(d['trees']), 'added', len(placed))
