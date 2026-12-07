"""Paso 1 (5 distritos): edificios con viviendas desde el Catastro INSPIRE (BU + AD).
Zona: los 5 distritos piloto (D03). El distrito definitivo lo pone el paso 2 con las secciones del INE.
Salida: /home/claude/cinco/out/edificios.json
"""
import json, sys, re
from lxml import etree
from shapely.geometry import shape, Polygon, MultiPolygon, Point
from shapely.ops import unary_union, transform
from pyproj import Transformer

DATA = "/home/claude/datos_catastro"
BAR = "/mnt/user-data/uploads/YINGO/datos/usera/neighbourhoods.geojson"   # barrios y distritos de Madrid (Inside Airbnb)
OUT = "/home/claude/cinco/out/edificios.json"
DISTRITOS = ["Centro", "Usera", "Puente de Vallecas", "Latina", "Carabanchel"]   # D03

to_utm = Transformer.from_crs(4326, 25830, always_xy=True).transform
to_geo = Transformer.from_crs(25830, 4326, always_xy=True).transform

bars = json.load(open(BAR, encoding="utf-8"))["features"]
zona_geo = unary_union([shape(f["geometry"]) for f in bars if f["properties"]["neighbourhood_group"] in DISTRITOS])
zona = transform(to_utm, zona_geo).buffer(30)
from shapely.prepared import prep
zona_p = prep(zona)
minx, miny, maxx, maxy = zona.bounds
print("zona 5 distritos, área km2", round(zona.area / 1e6, 2))

NS_BU = "http://inspire.jrc.ec.europa.eu/schemas/bu-ext2d/2.0"
def local(tag): return etree.QName(tag).localname

edif = {}
ctx = etree.iterparse(f"{DATA}/A.ES.SDGC.BU.28900.building.gml", events=("end",), huge_tree=True)
n = 0
for ev, el in ctx:
    if local(el.tag) != "Building":
        continue
    n += 1
    gid = el.get("{http://www.opengis.net/gml/3.2}id") or ""
    ref = gid.replace("ES.SDGC.BU.", "")
    env = None
    vals = {}
    rings = []
    for sub in el.iter():
        t = local(sub.tag) if isinstance(sub.tag, str) else ""
        if t == "lowerCorner" and env is None:
            env = [float(x) for x in sub.text.split()]
        elif t in ("currentUse", "numberOfDwellings", "numberOfBuildingUnits", "beginning", "conditionOfConstruction"):
            if sub.text and t not in vals:
                vals[t] = sub.text.strip()
        elif t == "value" and "area" not in vals and sub.text:
            vals["area"] = sub.text.strip()
        elif t == "posList" and sub.text:
            c = [float(x) for x in sub.text.split()]
            rings.append(list(zip(c[0::2], c[1::2])))
    if env and minx - 50 <= env[0] <= maxx + 50 and miny - 50 <= env[1] <= maxy + 50 and rings:
        try:
            polys = [Polygon(r) for r in rings if len(r) >= 4]
            geom = unary_union([p.buffer(0) for p in polys])
            pt = geom.representative_point()
            if zona_p.contains(pt):
                viv = int(vals.get("numberOfDwellings") or 0)
                if viv >= 1:
                    m = re.match(r"(\d{4})", vals.get("beginning", ""))
                    edif[ref] = {
                        "ref": ref,
                        "uso": vals.get("currentUse"),
                        "viviendas": viv,
                        "unidades": int(vals.get("numberOfBuildingUnits") or 0),
                        "anio": int(m.group(1)) if m else None,
                        "estado": vals.get("conditionOfConstruction"),
                        "superficie_m2": float(vals["area"]) if vals.get("area") else None,
                        "x": pt.x, "y": pt.y,
                        "_huella": geom.simplify(0.5).wkt,   # contorno (UTM 30N) para medir el ruido en fachada (Z03)
                    }
        except Exception as e:
            pass
    el.clear()
    while el.getprevious() is not None:
        del el.getparent()[0]
print("edificios leídos", n, "| residenciales en la zona", len(edif))

# ---- Direcciones ----
TIPOS = {"CL": "Calle", "AV": "Avenida", "PZ": "Plaza", "PS": "Paseo", "CR": "Carretera", "GV": "Gran Vía",
         "TR": "Travesía", "CM": "Camino", "GL": "Glorieta", "RD": "Ronda", "PJ": "Pasaje", "CJ": "Callejón",
         "CU": "Cuesta", "CS": "Costanilla", "PQ": "Parque", "CO": "Colonia", "BO": "Barrio", "PR": "Prolongación",
         "AU": "Autovía", "VI": "Vía", "SD": "Senda", "PB": "Poblado", "BJ": "Bajada", "ES": "Escalinata",
         "PU": "Puente", "PO": "Polígono", "UR": "Urbanización", "CA": "Cañada", "PA": "Pasadizo", "PT": "Pista"}
def nombre_via(txt):
    txt = (txt or "").strip()
    tipo, _, resto = txt.partition(" ")
    resto = resto.strip().title()
    for w in (" De ", " Del ", " La ", " Las ", " Los ", " El ", " Y "):
        resto = resto.replace(w, w.lower())
    return f"{TIPOS.get(tipo, tipo.title())} {resto}".strip()

vias, cps, dirs = {}, {}, {}
ctx = etree.iterparse(f"{DATA}/A.ES.SDGC.AD.28900.gml", events=("end",), huge_tree=True)
for ev, el in ctx:
    t = local(el.tag)
    if t == "ThoroughfareName":
        gid = el.get("{http://www.opengis.net/gml/3.2}id")
        txt = next((s.text for s in el.iter() if isinstance(s.tag, str) and local(s.tag) == "text"), None)
        vias[gid] = (txt or "").strip()
    elif t == "PostalDescriptor":
        gid = el.get("{http://www.opengis.net/gml/3.2}id")
        cps[gid] = gid.split(".")[-1]
    elif t == "Address":
        lid = next((s.text for s in el.iter() if isinstance(s.tag, str) and local(s.tag) == "localId"), "")
        ref = lid.split(".")[-1]
        if ref in edif:
            pos = next((s.text for s in el.iter() if isinstance(s.tag, str) and local(s.tag) == "pos"), None)
            num = next((s.text for s in el.iter() if isinstance(s.tag, str) and local(s.tag) == "designator" and s.text and s.text.strip()), None)
            comps = [s.get("{http://www.w3.org/1999/xlink}href", "").lstrip("#") for s in el.iter()
                     if isinstance(s.tag, str) and local(s.tag) == "component"]
            if pos:
                x, y = map(float, pos.split())
                dirs.setdefault(ref, []).append({"x": x, "y": y, "num": (num or "").strip(), "comps": comps})
    else:
        continue
    el.clear()
    while el.getprevious() is not None:
        del el.getparent()[0]
print("vías", len(vias), "| edificios con dirección", len(dirs))

out = []
for ref, e in edif.items():
    ds = dirs.get(ref)
    if not ds:
        continue
    d = min(ds, key=lambda d: (d["x"] - e["x"]) ** 2 + (d["y"] - e["y"]) ** 2)
    via_raw = next((vias.get(c) for c in d["comps"] if c.startswith("ES.SDGC.TN")), None)
    via = nombre_via(via_raw) if via_raw else None
    cp = next((cps.get(c) for c in d["comps"] if c.startswith("ES.SDGC.PD")), None)
    lon, lat = to_geo(e["x"], e["y"])
    e.update({"calle": via, "via_catastro": via_raw, "numero": d["num"], "codigo_postal": cp, "lon": round(lon, 7), "lat": round(lat, 7),
              "n_direcciones": len(ds),
              "tipo": "unifamiliar" if e["viviendas"] == 1 else "plurifamiliar"})
    out.append(e)
huellas = {e["ref"]: e.pop("_huella") for e in out}
for e in edif.values():
    e.pop("_huella", None)
json.dump(huellas, open(OUT.replace("edificios.json", "huellas.json"), "w", encoding="utf-8"))
json.dump(out, open(OUT, "w", encoding="utf-8"), ensure_ascii=False)
print("edificios con dirección guardados", len(out))
