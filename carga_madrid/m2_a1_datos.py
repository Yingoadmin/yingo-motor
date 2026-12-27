"""Paso 2 (Madrid capital, 21 distritos): distrito, sección censal, calle con tildes y valores de los criterios A1
de cada edificio, con las distancias continuas de D30 y los datos sin valor estimados según D31.
Entradas: out/edificios.json y out/huellas.json (paso 1), descargas de YINGO/datos/usera (Catastro, aire, Airbnb,
barrios: son de toda la ciudad) y de YINGO/datos/madrid (secciones y renta del INE, OpenStreetMap, ruido,
SERPAVI y callejero).
Salidas: out/edificios_final.json, out/a1_datos.json, out/secciones.json
"""
import json, csv, os, glob, re, unicodedata, collections, zipfile
import numpy as np
import rasterio, shapely
from shapely import wkt as shp_wkt
from shapely.geometry import shape, Point
from shapely.ops import transform
from shapely import STRtree
from pyproj import Transformer

U = "/mnt/user-data/uploads/YINGO/Void/Nueva carpeta/usera"
M = "/mnt/user-data/uploads/YINGO/datos/madrid"
D = "/mnt/user-data/uploads/Downloads"
O = "/home/claude/madrid/out"
to_utm = Transformer.from_crs(4326, 25830, always_xy=True).transform
DISTRITO = {f"28079{i + 1:02d}": n for i, n in enumerate([
    "Centro", "Arganzuela", "Retiro", "Salamanca", "Chamartín", "Tetuán", "Chamberí", "Fuencarral-El Pardo",
    "Moncloa-Aravaca", "Latina", "Carabanchel", "Usera", "Puente de Vallecas", "Moratalaz", "Ciudad Lineal",
    "Hortaleza", "Villaverde", "Villa de Vallecas", "Vicálvaro", "San Blas-Canillejas", "Barajas"])}

# ---------- Localizar las descargas (los nombres dan igual) ----------
F_SEC = f"{D}/ine_secciones_madrid.geojson"
F_OSM = f"{D}/osm_madrid.json"        # respuesta original de Overpass, sin pasar a GeoJSON
F_RUIDO = next(iter(glob.glob(f"{M}/*.zip")), None)
F_SERPAVI = next(iter(glob.glob(f"{M}/*.xlsx")), None)
F_CALLE = next(iter(glob.glob(f"{M}/*.csv")), None)
print("archivos:", {k: os.path.basename(v) if v else None for k, v in
                    dict(secciones=F_SEC, osm=F_OSM, ruido=F_RUIDO, serpavi=F_SERPAVI, callejero=F_CALLE).items()})
assert F_SEC and F_OSM and F_RUIDO and F_SERPAVI and F_CALLE, "falta alguna descarga"

edif = json.load(open(f"{O}/edificios.json", encoding="utf-8"))
huellas = json.load(open(f"{O}/huellas.json", encoding="utf-8"))
pts = {e["ref"]: Point(e["x"], e["y"]) for e in edif}

# ---------- Secciones censales del INE con la renta (Z10) ----------
secs = []
for s in json.load(open(F_SEC, encoding="utf-8"))["features"]:
    p = s["properties"]
    if p["cudis"] in DISTRITO and s.get("geometry"):
        secs.append({"codigo": p["cusec"], "cudis": p["cudis"], "renta": p.get("dato1"), "anio": p.get("anyo"),
                     "geo": s["geometry"], "utm": transform(to_utm, shape(s["geometry"]))})
sec_tree = STRtree([s["utm"] for s in secs])
def seccion_de(pt):
    for i in sec_tree.query(pt):
        if secs[i]["utm"].contains(pt):
            return secs[i]
    return None
sec_de = {e["ref"]: seccion_de(pts[e["ref"]]) for e in edif}
fuera = [r for r, s in sec_de.items() if s is None]
edif = [e for e in edif if sec_de[e["ref"]] is not None]
print("secciones", len(secs), "| edificios dentro de la ciudad", len(edif), "| fuera (se quitan)", len(fuera))

# ---------- Calles con tildes (callejero oficial del Ayuntamiento) ----------
def llano(t):
    t = unicodedata.normalize("NFD", t or "").encode("ascii", "ignore").decode().upper()
    return re.sub(r"[^A-Z0-9]+", " ", t).strip()
CLASE = {"CL": "CALLE", "AV": "AVENIDA", "PZ": "PLAZA", "PS": "PASEO", "CR": "CARRETERA", "GV": "GRAN VIA",
         "TR": "TRAVESIA", "CM": "CAMINO", "GL": "GLORIETA", "RD": "RONDA", "PJ": "PASAJE", "CJ": "CALLEJON",
         "CU": "CUESTA", "CS": "COSTANILLA", "PQ": "PARQUE", "CO": "COLONIA", "BO": "BARRIO", "PR": "PROLONGACION",
         "AU": "AUTOVIA", "VI": "VIA", "SD": "SENDA", "PB": "POBLADO", "BJ": "BAJADA", "ES": "ESCALINATA",
         "PU": "PUENTE", "PO": "POLIGONO", "UR": "URBANIZACION", "CA": "CAÑADA", "PA": "PASADIZO", "PT": "PISTA"}
ABREV = {"NTRA": "NUESTRA", "NTRO": "NUESTRO", "STA": "SANTA", "STO": "SANTO", "DR": "DOCTOR", "SGDO": "SAGRADO",
         "SGD": "SAGRADO", "GRAL": "GENERAL", "PZA": "PLAZA", "AVDA": "AVENIDA", "HNOS": "HERMANOS"}
VACIAS = {"EL", "LA", "LOS", "LAS", "DE", "DEL", "D", "Y"}
def clave2(t):   # sin artículos ni «de», y con las abreviaturas del Catastro desarrolladas
    return " ".join(ABREV.get(w, w) for w in llano(t).split() if w not in VACIAS)
por_clase, por_nombre = {}, collections.defaultdict(set)
por_clase2, por_nombre2 = {}, collections.defaultdict(set)
with open(F_CALLE, encoding="latin-1") as fh:
    for r in csv.DictReader(fh, delimiter=";"):
        clase, par, nom = r["VIA_CLASE"].strip(), r["VIA_PAR"].strip(), r["VIA_NOMBRE_ACENTOS"].strip()
        bonito = (clase.capitalize() + (" " + par.lower() if par else "") + " " + nom.title()).strip()
        for w in (" De ", " Del ", " La ", " Las ", " Los ", " El ", " Y ", " E "):
            bonito = bonito.replace(w, w.lower())
        bonito = re.sub(r"\b([IVXL]+)\b", lambda m: m.group(1).upper(), bonito, flags=re.I) if re.search(r"\b[IVXL]+\b", nom) else bonito
        clave = llano(r["VIA_NOMBRE"])
        por_clase[(llano(clase), clave)] = bonito
        por_nombre[clave].add(bonito)
        por_clase2[(llano(clase), clave2(r["VIA_NOMBRE"]))] = bonito
        por_nombre2[clave2(r["VIA_NOMBRE"])].add(bonito)
OTROS_TIPOS = {"CT": ["COSTANILLA", "CUESTA"], "CN": ["CAMINO"], "PI": ["PARTICULAR"], "PL": ["POLIGONO"]}
TIPO_TEXTO = {"CN": "Camino", "LG": "Lugar", "PI": "Particular", "PL": "Polígono"}
por_clase3 = {(c, n.replace(" ", "")): v for (c, n), v in por_clase2.items()}
sin_tilde = 0
for e in edif:
    raw = (e.get("via_catastro") or "").strip()
    tipo, _, nom = raw.partition(" ")
    clave = llano(nom)
    nuevo = por_clase.get((llano(CLASE.get(tipo, tipo)), clave))
    if not nuevo and len(por_nombre.get(clave, ())) == 1:
        nuevo = next(iter(por_nombre[clave]))
    if not nuevo:
        nuevo = por_clase2.get((llano(CLASE.get(tipo, tipo)), clave2(nom)))
    if not nuevo and len(por_nombre2.get(clave2(nom), ())) == 1:
        nuevo = next(iter(por_nombre2[clave2(nom)]))
    if not nuevo:      # tipos que el Catastro abrevia de otra forma, y nombres con apóstrofo («ODONNELL»)
        for cl in OTROS_TIPOS.get(tipo, [CLASE.get(tipo, tipo)]):
            nuevo = nuevo or por_clase2.get((llano(cl), clave2(nom))) or por_clase3.get((llano(cl), clave2(re.sub(r"\(.*?\)", "", nom)).replace(" ", "")))
    if not nuevo and tipo in TIPO_TEXTO:
        nuevo = TIPO_TEXTO[tipo] + " " + e["calle"].split(" ", 1)[-1]
        sin_tilde += 1
    if nuevo:
        e["calle"] = nuevo
    else:
        sin_tilde += 1
print("calles con nombre oficial", len(edif) - sin_tilde, "| sin encontrar en el callejero", sin_tilde)

# ---------- OpenStreetMap ----------
from osm_bruto import leer_osm
osm = leer_osm(F_OSM)
capas = collections.defaultdict(list)
def nombre(p): return p.get("name") or ""
for f in osm:
    p, g = f["properties"], f.get("geometry")
    if not g:
        continue
    gu = transform(to_utm, g)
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
        # OpenStreetMap marca también como vertedero montones de escombros de unos metros: solo cuentan los de 1 ha o más
        if p.get("man_made") == "wastewater_plant" or gu.area >= 10000:
            capas["edar_vertedero"].append((gu, n or "Vertedero", {}))
print({k: len(v) for k, v in capas.items()})

# ---------- Aire (Ayuntamiento) ----------
est = {}
with open(f"{U}/212629-0-estaciones-control-aire-csv.csv", encoding="utf-8-sig") as fh:
    for r in csv.DictReader(fh, delimiter=";"):
        est[int(r["CODIGO_CORTO"])] = (r["ESTACION"], float(r["LONGITUD"]), float(r["LATITUD"]))
no2 = collections.defaultdict(list)
with open(f"{U}/201410-2-calidad-aire-diario-csv.csv", encoding="utf-8-sig") as fh:
    for r in csv.DictReader(fh, delimiter=";"):
        if r["MAGNITUD"] == "8" and r["ANO"] == "2025":
            for d in range(1, 32):
                v, ok = r.get(f"D{d:02d}"), r.get(f"V{d:02d}")
                if ok == "V" and v not in (None, ""):
                    no2[int(r["ESTACION"])].append(float(v))
for cod, vals in no2.items():
    if len(vals) >= 300 and cod in est:
        n, lon, lat = est[cod]
        capas["estacion_aire"].append((Point(*to_utm(lon, lat)), n, {"no2": round(sum(vals) / len(vals), 1), "dias": len(vals)}))

# ---------- Pisos turísticos por sección (Z09) ----------
viv_sec, tur_sec = collections.Counter(), collections.Counter()
for e in edif:
    viv_sec[sec_de[e["ref"]]["codigo"]] += e["viviendas"]
with open(f"{U}/listings.csv", encoding="utf-8") as fh:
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
            tur_sec[s["codigo"]] += 1
ratio_sec = {s: round(100 * tur_sec[s] / v, 2) for s, v in viv_sec.items() if v > 0}

# ---------- Alquiler de referencia por sección (Z11, SERPAVI) ----------
from serpavi import leer_serpavi          # serpavi.py: lee la hoja «Secciones censales» del Excel del Ministerio
alq_sec, alq_info = leer_serpavi(F_SERPAVI, {s["codigo"] for s in secs})
print("secciones con alquiler de referencia", len(alq_sec), "de", len(secs), "|", alq_info)

# ---------- Ruido en fachada (Z03, Mapa Estratégico de Ruido 2021, Lden) ----------
with zipfile.ZipFile(F_RUIDO) as z:
    tif = next(n for n in z.namelist() if n.lower().endswith("lden_2021.tif"))
ruta_tif = f"/vsizip/{F_RUIDO}/{tif}"
ruido = {}
with rasterio.open(ruta_tif) as ras:      # mismo muestreo que en el piloto (cada 2,5 m a 2 m del contorno), en bloque
    print("ruido:", ras.crs, ras.res, ras.nodata, ras.width, "x", ras.height)
    banda, nod, inv = ras.read(1), ras.nodata, ~ras.transform
    for e in edif:
        g = shp_wkt.loads(huellas[e["ref"]])
        anillo = g.buffer(2).exterior if g.geom_type == "Polygon" else g.buffer(2).convex_hull.exterior
        n = max(4, int(anillo.length // 2.5))
        xy = shapely.get_coordinates(shapely.line_interpolate_point(anillo, np.arange(n) * anillo.length / n))
        col = np.floor(inv.a * xy[:, 0] + inv.c).astype(int); fil = np.floor(inv.e * xy[:, 1] + inv.f).astype(int)
        ok = (col >= 0) & (col < ras.width) & (fil >= 0) & (fil < ras.height)
        v = banda[fil[ok], col[ok]].astype(float)
        v = v[np.isfinite(v) & (v > 0) & ((v != nod) if nod is not None else True)]
        if len(v):
            ruido[e["ref"]] = float(v.max())
print("edificios con ruido", len(ruido), "de", len(edif))

# ---------- Barrios ----------
barrio_de = {}
bar = json.load(open(f"{U}/neighbourhoods.geojson", encoding="utf-8"))["features"]
bar = [(b["properties"].get("neighbourhood"), transform(to_utm, shape(b["geometry"]))) for b in bar if b.get("geometry")]
bar_tree = STRtree([g for _, g in bar])
for e in edif:
    pt = pts[e["ref"]]
    barrio_de[e["ref"]] = next((bar[i][0] for i in bar_tree.query(pt) if bar[i][1].contains(pt)), None)

# ---------- Cálculo por edificio ----------
arbol = {k: STRtree([g for g, _, _ in v]) for k, v in capas.items()}
def mas_cercano(tipo, pt):
    i = arbol[tipo].nearest(pt)
    g, n, x = capas[tipo][i]
    return g.distance(pt), n, x
def cuantos(tipo, pt, radio):
    return [capas[tipo][i] for i in arbol[tipo].query(pt.buffer(radio)) if capas[tipo][i][0].distance(pt) <= radio]
estaciones = [(g, n) for g, n, x in capas["metro_cercanias"] if x.get("sub") != "boca" and n]

a1, final = [], []
for e in edif:
    pt = pts[e["ref"]]
    s = sec_de[e["ref"]]
    dm, nm, xm = mas_cercano("metro_cercanias", pt)
    if xm.get("sub") == "boca":
        nm = min(((g.distance(pt), n) for g, n in estaciones), default=(0, nm))[1]
    da, na, xa = mas_cercano("estacion_aire", pt)
    dv, nv, xv = mas_cercano("zona_verde", pt)
    ds, ns, _ = mas_cercano("centro_salud", pt)
    de, ne, _ = mas_cercano("edar_vertedero", pt)
    alq = alq_sec.get(s["codigo"])
    a1.append({
        "edificio": e["ref"], "seccion_censal": s["codigo"], "distrito": DISTRITO[s["cudis"]], "barrio": barrio_de.get(e["ref"]),
        "z01_metro_m": round(dm), "z01_estacion": nm,
        "z02_paradas_bus_300m": len(cuantos("parada_bus", pt, 300)),
        "z03_ruido_lden_db": round(ruido[e["ref"]], 1) if e["ref"] in ruido else None,
        "z04_no2_ugm3": xa["no2"], "z04_estacion": na, "z04_distancia_m": round(da),
        "z05_zona_verde_m": round(dv), "z05_zona_verde": nv,
        "z06_centro_salud_m": round(ds), "z06_centro": ns,
        "z02_parada_bus_m": round(mas_cercano("parada_bus", pt)[0]),
        "z07_colegio_m": round(mas_cercano("colegio_publico", pt)[0]), "z07_colegio": mas_cercano("colegio_publico", pt)[1],
        "z08_supermercado_m": round(mas_cercano("supermercado", pt)[0]), "z08_farmacia_m": round(mas_cercano("farmacia", pt)[0]),
        "z07_colegios_500m": len(cuantos("colegio_publico", pt, 500)),
        "z07_colegio_a_menos_1km": len(cuantos("colegio_publico", pt, 1000)) > 0,
        "z08_supermercado_300m": len(cuantos("supermercado", pt, 300)) > 0,
        "z08_farmacia_300m": len(cuantos("farmacia", pt, 300)) > 0,
        "z09_pisos_turisticos_100": ratio_sec.get(s["codigo"]),
        "z10_renta_media": round(s["renta"]) if s["renta"] is not None else None,
        "z11_indice_alquiler_min": alq["min"] if alq else None,
        "z11_indice_alquiler_max": alq["max"] if alq else None,
        "z11_detalle": alq,
        "z12_anio_construccion": e["anio"],
        "z15_uso_catastral": e["uso"],
        "p02_edar_vertedero_500m": de <= 500, "p02_distancia_m": round(de), "p02_instalacion": ne,
    })
    final.append({**e, "distrito": DISTRITO[s["cudis"]]})
# ---------- Datos sin valor (D31) ----------
# Media de al menos 3 puntos de medida cercanos; si no los hay, la del barrio; si no, la del distrito;
# si no, la de toda la ciudad.
from estimar import estimar_edificios, estimar_secciones
for a in a1: a["estimados"] = {}
pt_de = {a["edificio"]: pts[a["edificio"]] for a in a1}
for campo, nombre in (("z03_ruido_lden_db", "Z03"), ("z12_anio_construccion", "Z12"), ("z04_no2_ugm3", "Z04"),
                      ("z09_pisos_turisticos_100", "Z09")):
    n = estimar_edificios(a1, pt_de, campo, nombre, entero=(campo == "z12_anio_construccion"))
    print("estimados", nombre, n)
sec_info = {s["codigo"]: s for s in secs}
n_r, n_a = estimar_secciones(secs, alq_sec)
print("secciones con renta estimada", n_r, "| con alquiler estimado", n_a)
for a in a1:
    s = sec_info[a["seccion_censal"]]
    if a["z10_renta_media"] is None and s["renta"] is not None:
        a["z10_renta_media"] = round(s["renta"]); a["estimados"]["Z10"] = s["renta_estimada"]
    alq = alq_sec.get(a["seccion_censal"])
    if a["z11_detalle"] is None and alq:
        a["z11_detalle"] = alq; a["z11_indice_alquiler_min"] = alq["min"]; a["z11_indice_alquiler_max"] = alq["max"]
        a["estimados"]["Z11"] = alq["estimado"]
json.dump(a1, open(f"{O}/a1_datos.json", "w", encoding="utf-8"), ensure_ascii=False)
json.dump(final, open(f"{O}/edificios_final.json", "w", encoding="utf-8"), ensure_ascii=False)
json.dump({"alquiler": alq_info, "secciones": [
    {"codigo": s["codigo"], "distrito": DISTRITO[s["cudis"]], "geo": s["geo"], "renta": s["renta"], "anio_renta": s["anio"],
     "viviendas": viv_sec[s["codigo"]], "turisticos": tur_sec[s["codigo"]], "ratio": ratio_sec.get(s["codigo"]),
     "renta_estimada": s.get("renta_estimada"), "alquiler": alq_sec.get(s["codigo"])} for s in secs]},
    open(f"{O}/secciones.json", "w", encoding="utf-8"), ensure_ascii=False)
print("a1_datos", len(a1), "| por distrito", collections.Counter(x["distrito"] for x in a1))
