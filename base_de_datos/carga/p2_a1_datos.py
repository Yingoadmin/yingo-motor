"""Paso 2: valores de los criterios A1 de cada edificio (a1_datos).
Entrada: out/edificios.json + descargas de YINGO/datos/usera
Salida:  out/a1_datos.json, out/capas.json, out/secciones.json
"""
import json, csv, math, re, collections
from shapely.geometry import shape, Point
from shapely.ops import transform
from shapely import STRtree
from pyproj import Transformer

D = "/mnt/user-data/uploads/YINGO/datos/usera"
O = "/home/claude/proc/out"
to_utm = Transformer.from_crs(4326, 25830, always_xy=True).transform

edif = json.load(open(f"{O}/edificios.json", encoding="utf-8"))
pts = {e["ref"]: Point(e["x"], e["y"]) for e in edif}

# ---------- OpenStreetMap ----------
osm = json.load(open(f"{D}/export.geojson", encoding="utf-8"))["features"]
capas = collections.defaultdict(list)   # tipo -> [(geom_utm, nombre, extra)]
def nombre(p): return p.get("name") or ""
for f in osm:
    p, g = f["properties"], f.get("geometry")
    if not g:
        continue
    gu = transform(to_utm, shape(g))
    n = nombre(p)
    if p.get("railway") == "subway_entrance":
        capas["metro_cercanias"].append((gu, n or "Boca de metro", {"sub": "boca"}))
    elif p.get("railway") == "station" and "Mercancías" not in n:
        capas["metro_cercanias"].append((gu.centroid if gu.geom_type != "Point" else gu, n, {"sub": p.get("station") or "tren"}))
    elif p.get("highway") == "bus_stop":
        capas["parada_bus"].append((gu, n, {}))
    elif p.get("leisure") == "park" and gu.geom_type in ("Polygon", "MultiPolygon"):
        ha = gu.area / 10000
        if ha > 1:
            capas["zona_verde"].append((gu, n or "Parque sin nombre", {"ha": round(ha, 2)}))
    elif p.get("amenity") == "pharmacy":
        capas["farmacia"].append((gu.centroid, n, {}))
    elif p.get("shop") == "supermarket":
        capas["supermercado"].append((gu.centroid, n, {}))
    elif p.get("amenity") == "school":
        publico = p.get("operator:type") in ("government", "public") or n.startswith((
            "Colegio de Educación Infantil y Primaria", "Instituto de Educación Secundaria", "Colegio Público"))
        if publico and "Adultas" not in n and "compensación" not in n:
            capas["colegio_publico"].append((gu.centroid, n, {}))
    elif (p.get("amenity") in ("clinic", "doctors") or p.get("healthcare")) and "centro de salud" in n.lower() and "Bucodental" not in n:
        capas["centro_salud"].append((gu.centroid, n, {}))
    elif p.get("man_made") == "wastewater_plant" or p.get("landuse") == "landfill":
        capas["edar_vertedero"].append((gu, n or "Vertedero", {}))
print({k: len(v) for k, v in capas.items()})

# ---------- Aire (Ayuntamiento) ----------
est = {}
with open(f"{D}/212629-0-estaciones-control-aire-csv.csv", encoding="utf-8-sig") as fh:
    for r in csv.DictReader(fh, delimiter=";"):
        est[int(r["CODIGO_CORTO"])] = (r["ESTACION"], float(r["LONGITUD"]), float(r["LATITUD"]))
no2 = collections.defaultdict(list)
with open(f"{D}/201410-2-calidad-aire-diario-csv.csv", encoding="utf-8-sig") as fh:
    for r in csv.DictReader(fh, delimiter=";"):
        if r["MAGNITUD"] == "8" and r["ANO"] == "2025":
            for d in range(1, 32):
                v, ok = r.get(f"D{d:02d}"), r.get(f"V{d:02d}")
                if ok == "V" and v not in (None, ""):
                    no2[int(r["ESTACION"])].append(float(v))
for cod, vals in no2.items():
    if len(vals) >= 300 and cod in est:   # solo estaciones con el año casi completo
        n, lon, lat = est[cod]
        capas["estacion_aire"].append((Point(*to_utm(lon, lat)), n, {"no2": round(sum(vals) / len(vals), 1), "dias": len(vals)}))

# ---------- Secciones censales y pisos turísticos ----------
secs = json.load(open(f"{D}/secciones.json", encoding="utf-8"))["features"]
secs = [(s["properties"]["CUSEC"], s["properties"]["CUDIS"], transform(to_utm, shape(s["geometry"])), s["geometry"]) for s in secs if s["properties"]["TIPO"] == "SECCIONADO"]
sec_tree = STRtree([s[2] for s in secs])
def seccion_de(pt):
    for i in sec_tree.query(pt):
        if secs[i][2].contains(pt):
            return secs[i][0]
    return None
viv_sec = collections.Counter()
sec_de = {}
for e in edif:
    s = seccion_de(pts[e["ref"]])
    sec_de[e["ref"]] = s
    if s:
        viv_sec[s] += e["viviendas"]
tur_sec = collections.Counter()
with open(f"{D}/listings.csv", encoding="utf-8") as fh:
    for r in csv.DictReader(fh):          # solo ubicación, tipo y actividad; nunca el anfitrión (T10)
        if r["room_type"] != "Entire home/apt":
            continue
        try:
            if int(r["number_of_reviews_ltm"] or 0) < 1:
                continue
            pt = Point(*to_utm(float(r["longitude"]), float(r["latitude"])))
        except ValueError:
            continue
        s = seccion_de(pt)
        if s:
            tur_sec[s] += 1
ratio_sec = {s: round(100 * tur_sec[s] / v, 2) for s, v in viv_sec.items() if v > 0}

# ---------- Barrios (si está el archivo) ----------
barrio_de = {}
try:
    bar = json.load(open(f"{D}/neighbourhoods.geojson", encoding="utf-8"))["features"]
    bar = [(b["properties"].get("neighbourhood"), b["properties"].get("neighbourhood_group"), transform(to_utm, shape(b["geometry"]))) for b in bar if b.get("geometry")]
    for e in edif:
        barrio_de[e["ref"]] = next((n for n, g, geo in bar if geo.contains(pts[e["ref"]])), None)
    print("barrios asignados", sum(1 for v in barrio_de.values() if v))
except FileNotFoundError:
    print("sin neighbourhoods.geojson: barrio vacío")

# ---------- Cálculo por edificio ----------
arbol = {k: STRtree([g for g, _, _ in v]) for k, v in capas.items()}
def mas_cercano(tipo, pt):
    i = arbol[tipo].nearest(pt)
    g, n, x = capas[tipo][i]
    return g.distance(pt), n, x
def cuantos(tipo, pt, radio):
    return [capas[tipo][i] for i in arbol[tipo].query(pt.buffer(radio)) if capas[tipo][i][0].distance(pt) <= radio]

FUENTES = {
    "osm": "OpenStreetMap (descarga Overpass del 07/12/2026)",
    "aire": "Ayuntamiento de Madrid, calidad del aire, datos diarios 2025",
    "catastro": "Dirección General del Catastro, INSPIRE (agosto 2026)",
    "airbnb": "Inside Airbnb, Madrid (17/09/2026); viviendas: Catastro",
}
a1 = []
for e in edif:
    pt = pts[e["ref"]]
    dm, nm, xm = mas_cercano("metro_cercanias", pt)
    if xm.get("sub") == "boca":   # boca sin nombre: se nombra por la estación más cercana
        nm = min(((g.distance(pt), n) for g, n, x in capas["metro_cercanias"] if x.get("sub") != "boca" and n), default=(0, nm))[1]
    bus = len(cuantos("parada_bus", pt, 300))
    da, na, xa = mas_cercano("estacion_aire", pt)
    dv, nv, xv = mas_cercano("zona_verde", pt)
    ds, ns, _ = mas_cercano("centro_salud", pt)
    c500 = len(cuantos("colegio_publico", pt, 500))
    c1k = len(cuantos("colegio_publico", pt, 1000)) > 0
    sup = len(cuantos("supermercado", pt, 300)) > 0
    far = len(cuantos("farmacia", pt, 300)) > 0
    de, ne, _ = mas_cercano("edar_vertedero", pt)
    s = sec_de[e["ref"]]
    a1.append({
        "edificio": e["ref"], "seccion_censal": s, "barrio": barrio_de.get(e["ref"]),
        "z01_metro_m": round(dm), "z01_estacion": nm,
        "z02_paradas_bus_300m": bus,
        "z04_no2_ugm3": xa["no2"], "z04_estacion": na, "z04_distancia_m": round(da),
        "z05_zona_verde_m": round(dv), "z05_zona_verde": nv,
        "z06_centro_salud_m": round(ds), "z06_centro": ns,
        "z07_colegios_500m": c500, "z07_colegio_a_menos_1km": c1k,
        "z08_supermercado_300m": sup, "z08_farmacia_300m": far,
        "z09_pisos_turisticos_100": ratio_sec.get(s),
        "z12_anio_construccion": e["anio"],
        "z15_uso_catastral": e["uso"],
        "p02_edar_vertedero_500m": de <= 500, "p02_distancia_m": round(de), "p02_instalacion": ne,
    })
json.dump(a1, open(f"{O}/a1_datos.json", "w", encoding="utf-8"), ensure_ascii=False)
json.dump({"fuentes": FUENTES,
           "secciones": [{"codigo": s, "viviendas": viv_sec[s], "turisticos": tur_sec[s], "ratio": ratio_sec.get(s)} for s in viv_sec]},
          open(f"{O}/secciones_z09.json", "w", encoding="utf-8"), ensure_ascii=False)
print("a1_datos", len(a1))
