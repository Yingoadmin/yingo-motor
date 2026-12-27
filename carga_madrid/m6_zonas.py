"""Paso 6 (Madrid capital): las «pirámides» del mapa. De lejos se pinta la nota media de cada barrio y, a media distancia,
la de cada zona (sección censal del INE); los edificios solo se dibujan de cerca. Cada polígono se recorta a la parte
habitada (a unos 60-120 m de un edificio con viviendas), para no colorear montes, parques ni el aeropuerto.
Salidas: web/madrid_barrios.json y web/madrid_zonas.json, con los contornos en diferencias de cienmilésimas de grado."""
import json, gzip, collections, warnings
import numpy as np, shapely
from shapely import wkt
from shapely.geometry import shape, Point, Polygon, MultiPolygon
from shapely.ops import transform, unary_union
from pyproj import Transformer
warnings.filterwarnings("ignore")
R = "/home/claude/madrid"; O = f"{R}/out"
U = "/mnt/user-data/uploads/YINGO/Void/Nueva carpeta/usera"; D = "/mnt/user-data/uploads/Downloads"
utm = Transformer.from_crs(4326, 25830, always_xy=True).transform; geo = Transformer.from_crs(25830, 4326, always_xy=True).transform
edif = {e["ref"]: e for e in json.load(open(f"{O}/edificios_final.json", encoding="utf-8"))}
a1 = {x["edificio"]: x for x in json.load(open(f"{O}/a1_datos.json", encoding="utf-8"))}
nota = {x["ref"]: x["A1"]["valor"] for x in json.load(open(f"{O}/notas.json", encoding="utf-8"))}
huella = json.load(open(f"{O}/huellas.json", encoding="utf-8"))
pol_barrio = {}
for f in json.load(open(f"{U}/neighbourhoods.geojson", encoding="utf-8"))["features"]:
    pol_barrio[f["properties"]["neighbourhood"]] = transform(utm, shape(f["geometry"])).buffer(0)
pol_sec = {f["properties"]["cusec"]: transform(utm, shape(f["geometry"])).buffer(0)
           for f in json.load(open(f"{D}/ine_secciones_madrid.geojson", encoding="utf-8"))["features"]}
grupos = {"barrios": collections.defaultdict(list), "zonas": collections.defaultdict(list)}
for r in edif:
    grupos["barrios"][a1[r]["barrio"]].append(r); grupos["zonas"][a1[r]["seccion_censal"]].append(r)

def limpia(g, minimo, hueco):
    ps = [p for p in getattr(g, "geoms", [g]) if p.geom_type == "Polygon"]
    ps = [Polygon(p.exterior, [i for i in p.interiors if Polygon(i).area > hueco]) for p in ps]
    grandes = [p for p in ps if p.area > minimo] or [max(ps, key=lambda p: p.area)]
    return MultiPolygon(grandes)
def codifica(anillo):
    x, y = geo(*np.array(anillo.coords).T); xy = np.round(np.c_[x, y] * 1e5).astype(int)
    xy = xy[np.r_[True, np.any(np.diff(xy, axis=0) != 0, axis=1)]]
    d = np.vstack([xy[:1], np.diff(xy, axis=0)]); return d.ravel().tolist()

for nombre, polis, margen, cierra, tol, minimo, hueco in (("barrios", pol_barrio, 120, 60, 18, 15000, 40000), ("zonas", pol_sec, 60, 30, 5, 1500, 8000)):
    sal = []
    for clave, refs in sorted(grupos[nombre].items()):
        mancha = shapely.union_all([wkt.loads(huella[r]).buffer(margen, quad_segs=2) for r in refs]).buffer(-cierra, quad_segs=2)
        g = limpia(mancha.intersection(polis[clave]) or polis[clave], minimo, hueco).simplify(tol)
        g = limpia(g.buffer(0), minimo * 0.5, hueco)
        mayor = max(g.geoms, key=lambda p: p.area)
        xs = np.array([[edif[r]["x"], edif[r]["y"]] for r in refs]); c = Point(*np.median(xs, axis=0))
        c = c if mayor.contains(c) else mayor.representative_point()
        lon, lat = geo(c.x, c.y)
        z = {"m": round(float(np.mean([nota[r] for r in refs])) + 1e-9, 1), "e": len(refs), "p": [round(lon * 1e5), round(lat * 1e5)],
             "g": [[codifica(p.exterior)] + [codifica(i) for i in p.interiors] for p in g.geoms]}
        distrito = collections.Counter(edif[r]["distrito"] for r in refs).most_common(1)[0][0]
        z = {"n": clave, "d": distrito, **z} if nombre == "barrios" else {"b": collections.Counter(a1[r]["barrio"] for r in refs).most_common(1)[0][0], **z}
        sal.append(z)
    t = json.dumps({"version": "20261227", "edificios": len(edif), "zonas": sal}, ensure_ascii=False, separators=(",", ":"))
    open(f"{R}/web/madrid_{nombre}.json", "w", encoding="utf-8").write(t)
    et = collections.Counter("MB" if z["m"] >= 7.5 else "B" if z["m"] >= 6 else "R" if z["m"] >= 4.5 else "Bajo" if z["m"] >= 3 else "Muy bajo" for z in sal)
    print(nombre, len(sal), "|", round(len(t) / 1e3), "KB; comprimido", round(len(gzip.compress(t.encode())) / 1e3), "KB |", dict(et), "|", min(z["m"] for z in sal), max(z["m"] for z in sal), "| vértices", sum(len(a) // 2 for z in sal for p in z["g"] for a in p))
