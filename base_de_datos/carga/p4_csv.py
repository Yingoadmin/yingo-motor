"""Paso 4: CSV para importar en Supabase + SQL de antes y después de la carga."""
import json, csv, os
from shapely.geometry import shape

D = "/mnt/user-data/uploads/YINGO/datos/usera"
O = "/home/claude/proc/out"
C = "/home/claude/proc/carga"
os.makedirs(C, exist_ok=True)

edif = json.load(open(f"{O}/edificios.json", encoding="utf-8"))
a1 = {x["edificio"]: x for x in json.load(open(f"{O}/a1_datos.json", encoding="utf-8"))}
notas = {x["ref"]: x for x in json.load(open(f"{O}/notas.json", encoding="utf-8"))}
z09 = json.load(open(f"{O}/secciones_z09.json", encoding="utf-8"))
FUENTES = z09["fuentes"]
ratio = {s["codigo"]: s for s in z09["secciones"]}
crit = json.load(open("/home/claude/zipcheck/yingo/datos/criterios.json", encoding="utf-8"))
pregunta = {c["id"]: c["pregunta"] for c in crit["criterios"]}
FECHA = {"osm": "2026-12-07", "aire": "2025", "catastro": "2026-08-21", "airbnb": "2026-09-17"}

edif.sort(key=lambda e: (e["calle"] or "", e["numero"] or ""))
ids = {e["ref"]: i + 1 for i, e in enumerate(edif)}
w = lambda name, cols: (open(f"{C}/{name}", "w", encoding="utf-8", newline=""), cols)

# --- secciones_censales ---
secs = [s for s in json.load(open(f"{D}/secciones.json", encoding="utf-8"))["features"]
        if s["properties"]["TIPO"] == "SECCIONADO" and s["properties"]["CUSEC"] in ratio]
with open(f"{C}/1_secciones_censales.csv", "w", encoding="utf-8", newline="") as fh:
    wr = csv.writer(fh)
    wr.writerow(["codigo", "distrito", "zona", "pisos_turisticos_100", "fuentes", "fecha_datos"])
    for s in secs:
        g = shape(s["geometry"])
        if g.geom_type == "Polygon":
            from shapely.geometry import MultiPolygon
            g = MultiPolygon([g])
        r = ratio[s["properties"]["CUSEC"]]
        wr.writerow([s["properties"]["CUSEC"], "Usera", "SRID=4326;" + g.wkt, r["ratio"],
                     json.dumps({"contorno": "INE, secciones censales (API Features, 07/12/2026)",
                                 "pisos_turisticos": f"{FUENTES['airbnb']}: {r['turisticos']} pisos enteros con actividad en el último año / {r['viviendas']} viviendas"},
                                ensure_ascii=False), "2026-12-07"])

# --- edificios ---
with open(f"{C}/2_edificios.csv", "w", encoding="utf-8", newline="") as fh:
    wr = csv.writer(fh)
    wr.writerow(["id", "ref_catastral", "tipo", "calle", "numero", "codigo_postal", "distrito", "barrio",
                 "seccion_censal", "coordenadas", "anio_construccion", "uso_principal", "num_viviendas"])
    for e in edif:
        d = a1[e["ref"]]
        wr.writerow([ids[e["ref"]], e["ref"], e["tipo"], e["calle"], e["numero"], e["codigo_postal"], "Usera",
                     d["barrio"], d["seccion_censal"], f"SRID=4326;POINT({e['lon']} {e['lat']})",
                     e["anio"] if e["anio"] else "", e["uso"], e["viviendas"]])

# --- a1_datos ---
with open(f"{C}/3_a1_datos.csv", "w", encoding="utf-8", newline="") as fh:
    wr = csv.writer(fh)
    cols = ["edificio_id", "z01_metro_m", "z02_paradas_bus_300m", "z04_no2_ugm3", "z05_zona_verde_m",
            "z06_centro_salud_m", "z07_colegios_500m", "z07_colegio_a_menos_1km", "z08_supermercado_300m",
            "z08_farmacia_300m", "z09_pisos_turisticos_100", "z12_anio_construccion", "z15_uso_catastral",
            "p02_edar_vertedero_500m", "fuentes", "fecha_datos"]
    wr.writerow(cols)
    for e in edif:
        d = a1[e["ref"]]
        fu = {"Z01": ["osm", d["z01_estacion"]], "Z02": ["osm"],
              "Z04": ["aire", f"{d['z04_estacion']} a {d['z04_distancia_m']} m"],
              "Z05": ["osm", d["z05_zona_verde"]], "Z06": ["osm", d["z06_centro"]],
              "Z07": ["osm"], "Z08": ["osm"], "Z09": ["airbnb", d["seccion_censal"]],
              "Z12": ["catastro"], "Z15": ["catastro"],
              "P02": ["osm", f"{d['p02_instalacion']} a {d['p02_distancia_m']} m"]}
        wr.writerow([ids[e["ref"]], d["z01_metro_m"], d["z02_paradas_bus_300m"], d["z04_no2_ugm3"], d["z05_zona_verde_m"],
                     d["z06_centro_salud_m"], d["z07_colegios_500m"], str(d["z07_colegio_a_menos_1km"]).lower(),
                     str(d["z08_supermercado_300m"]).lower(), str(d["z08_farmacia_300m"]).lower(),
                     d["z09_pisos_turisticos_100"], d["z12_anio_construccion"] or "", d["z15_uso_catastral"],
                     str(d["p02_edar_vertedero_500m"]).lower(), json.dumps(fu, ensure_ascii=False, separators=(",", ":")), "2026-12-07"])

# --- mapa_a1 ---
UNIDAD = {"Z01": "m", "Z02": "paradas a 300 m", "Z04": "µg/m³ de NO₂", "Z05": "m", "Z06": "m", "Z09": "por 100 viviendas", "Z12": "año"}
DETALLE = {"Z01": lambda d: d["z01_estacion"], "Z04": lambda d: f"Estación {d['z04_estacion']}",
           "Z05": lambda d: d["z05_zona_verde"], "Z06": lambda d: d["z06_centro"],
           "Z07": lambda d: f"{d['z07_colegios_500m']} a menos de 500 m",
           "Z08": lambda d: ("supermercado " + ("sí" if d["z08_supermercado_300m"] else "no") + ", farmacia " + ("sí" if d["z08_farmacia_300m"] else "no")),
           "Z09": lambda d: f"Sección censal {d['seccion_censal']}"}
FUENTE = {"Z01": "osm", "Z02": "osm", "Z04": "aire", "Z05": "osm", "Z06": "osm", "Z07": "osm", "Z08": "osm", "Z09": "airbnb", "Z12": "catastro"}
with open(f"{C}/4_mapa_a1.csv", "w", encoding="utf-8", newline="") as fh:
    wr = csv.writer(fh)
    wr.writerow(["edificio_id", "tipo", "calle", "numero", "distrito", "coordenadas", "nota", "etiqueta",
                 "penalizaciones", "desglose", "criterios_sin_dato", "version_motor", "version_excel"])
    for e in edif:
        d, n = a1[e["ref"]], notas[e["ref"]]
        crits = []
        for x in n["A1"]["detalle"]:
            cid = x["id"]
            c = {"id": cid, "valor": n["entradas"][cid], "puntos": x["puntos"], "peso": round(x["pesoEfectivo"], 3), "fuente": FUENTE[cid]}
            if cid in UNIDAD: c["unidad"] = UNIDAD[cid]
            if cid in DETALLE: c["detalle"] = DETALLE[cid](d)
            crits.append(c)
        crits.append({"id": "Z03", "estado": "sin dato en la prueba"})
        crits.append({"id": "Z14", "estado": "por vivienda, en la fase 3"})
        pens = [{"id": p["id"], "condicion": p["condicion"], "puntos": p["puntos"],
                 **({"detalle": f"{d['p02_instalacion']} a {d['p02_distancia_m']} m"} if p["id"] == "P02" else {})}
                for p in n["penalizaciones"]]
        desglose = {"barrio": d["barrio"], "viviendas": e["viviendas"], "anio": e["anio"],
                    "criterios": crits, "penalizaciones": pens,
                    "nota_compra": n["compra"]["valor"] if n["compra"] else None,
                    "fuentes": {k: {"nombre": v, "fecha": FECHA[k]} for k, v in FUENTES.items()}}
        wr.writerow([ids[e["ref"]], e["tipo"], e["calle"], e["numero"], "Usera", f"SRID=4326;POINT({e['lon']} {e['lat']})",
                     n["A1"]["valor"], n["A1"]["etiqueta"], sum(p["puntos"] for p in n["penalizaciones"]),
                     json.dumps(desglose, ensure_ascii=False, separators=(",", ":")), "{Z03,Z14}", "0.1.0", "YCI v2.1 MVP"])

# --- criterios (SQL, son pocos) ---
def q(s): return "null" if s is None else "'" + str(s).replace("'", "''") + "'"
rows = [f"({q(c['id'])}, {q(c['bloque'])}, {q(c['pregunta'])}, {q(c.get('impacto'))}, {q(c.get('signo'))}, "
        f"{c.get('pesoBruto') if c.get('pesoBruto') is not None else 'null'}, {q(c.get('baremoTexto'))}, "
        f"{q(c.get('fuenteConcreta') or c.get('fuente'))}, 'YCI v2.1 MVP')" for c in crit["criterios"]]
open(f"{O}/criterios_values.sql", "w", encoding="utf-8").write(",\n".join(rows))
print("ids", len(ids), "secciones", len(secs), "criterios", len(rows))
for f in sorted(os.listdir(C)):
    print(f, os.path.getsize(f"{C}/{f}"))
