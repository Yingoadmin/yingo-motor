"""Paso 4 (índice Yingo, motor v0.2): CSV para importar en Supabase.
Los CSV se trocean si pasan de ~40 MB, para que el importador de Supabase no se atragante.
"""
import json, csv, os, io
from shapely.geometry import shape, MultiPolygon

O = "/home/claude/indice/out"
C = "/home/claude/indice/carga"
os.makedirs(C, exist_ok=True)
for f in os.listdir(C):
    if f.endswith(".csv"):
        os.remove(f"{C}/{f}")
HOY = "2026-12-07"

edif = json.load(open(f"{O}/edificios_final.json", encoding="utf-8"))
a1 = {x["edificio"]: x for x in json.load(open(f"{O}/a1_datos.json", encoding="utf-8"))}
notas = {x["ref"]: x for x in json.load(open(f"{O}/notas.json", encoding="utf-8"))}
secj = json.load(open(f"{O}/secciones.json", encoding="utf-8"))
ALQ = secj["alquiler"]   # año y columnas usadas del SERPAVI

FUENTES = {
    "osm": ("OpenStreetMap (descarga Overpass del 07/12/2026)", "2026-12-07"),
    "aire": ("Ayuntamiento de Madrid, calidad del aire, datos diarios 2025", "2025"),
    "catastro": ("Dirección General del Catastro, INSPIRE (agosto 2026)", "2026-08-21"),
    "airbnb": ("Inside Airbnb, Madrid (17/09/2026); viviendas: Catastro", "2026-09-17"),
    "ruido": ("Ayuntamiento de Madrid, Mapa Estratégico de Ruido 2021 (tráfico, Lden)", "2021"),
    "ine": ("INE, Atlas de Distribución de Renta de los Hogares 2024, por sección censal", "2024"),
    "serpavi": (f"Ministerio de Vivienda, SERPAVI (base de datos 2011-2024), año {ALQ.get('anio')}", str(ALQ.get("anio"))),
    "callejero": ("Ayuntamiento de Madrid, callejero oficial (29/11/2026)", "2026-11-29"),
}
fuentes_desglose = {k: v[1] for k, v in FUENTES.items()}   # fecha de cada fuente; los nombres, en la ficha y en el registro

edif.sort(key=lambda e: (e["distrito"], e["calle"] or "", e["numero"] or ""))
ids = {e["ref"]: i + 1 for i, e in enumerate(edif)}
B = lambda v: "" if v is None else str(v).lower()
N = lambda v: "" if v is None else v

class Troceado:
    """Escribe un CSV y abre una parte nueva cuando pasa del límite."""
    def __init__(self, base, cabecera, limite=40_000_000):
        self.base, self.cab, self.lim, self.n, self.fh = base, cabecera, limite, 0, None
        self.partes = []
        self._nueva()
    def _nueva(self):
        if self.fh:
            self.fh.close()
        self.n += 1
        nombre = f"{self.base}_parte{self.n}.csv"
        self.partes.append(nombre)
        self.fh = open(f"{C}/{nombre}", "w", encoding="utf-8", newline="")
        self.wr = csv.writer(self.fh)
        self.wr.writerow(self.cab)
    def fila(self, r):
        if self.fh.tell() > self.lim:
            self._nueva()
        self.wr.writerow(r)
    def cerrar(self):
        self.fh.close()
        if len(self.partes) == 1:   # una sola parte: nombre sin «_parte1»
            os.rename(f"{C}/{self.partes[0]}", f"{C}/{self.base}.csv")
            self.partes = [f"{self.base}.csv"]
        return self.partes

# --- 1. secciones_censales ---
t = Troceado("1_secciones_censales", ["codigo", "distrito", "zona", "renta_media_persona", "pisos_turisticos_100",
                                     "indice_alquiler_min", "indice_alquiler_max", "fuentes", "fecha_datos"])
for s in secj["secciones"]:
    if s["viviendas"] == 0:
        continue   # sección sin edificios con viviendas (parques, polígonos): no hace falta
    g = shape(s["geo"])
    if g.geom_type == "Polygon":
        g = MultiPolygon([g])
    al = s["alquiler"]
    fu = {"contorno": "INE, secciones censales del Atlas de Renta 2024 (07/12/2026)",
          "renta": FUENTES["ine"][0],
          "pisos_turisticos": f"{FUENTES['airbnb'][0]}: {s['turisticos']} pisos enteros con actividad en el último año / {s['viviendas']} viviendas"}
    if al:
        fu["alquiler"] = f"{FUENTES['serpavi'][0]}: {al['texto']}"
    if s.get("renta_estimada"):
        fu["renta"] += f" (estimada: {s['renta_estimada']})"
    t.fila([s["codigo"], s["distrito"], "SRID=4326;" + g.wkt, N(round(s["renta"]) if s["renta"] is not None else None),
            N(s["ratio"]), N(al["min"] if al else None), N(al["max"] if al else None),
            json.dumps(fu, ensure_ascii=False), HOY])
p_sec = t.cerrar()

# --- 2. edificios ---
t = Troceado("2_edificios", ["id", "ref_catastral", "tipo", "calle", "numero", "codigo_postal", "distrito", "barrio",
                             "seccion_censal", "coordenadas", "anio_construccion", "uso_principal", "num_viviendas"])
for e in edif:
    d = a1[e["ref"]]
    t.fila([ids[e["ref"]], e["ref"], e["tipo"], e["calle"], e["numero"], e["codigo_postal"], e["distrito"],
            d["barrio"], d["seccion_censal"], f"SRID=4326;POINT({e['lon']} {e['lat']})",
            e["anio"] if e["anio"] else "", e["uso"], e["viviendas"]])
p_edif = t.cerrar()

# --- 3. a1_datos ---
t = Troceado("3_a1_datos", ["edificio_id", "z01_metro_m", "z02_paradas_bus_300m", "z03_ruido_lden_db", "z04_no2_ugm3",
                            "z05_zona_verde_m", "z06_centro_salud_m", "z07_colegios_500m", "z07_colegio_a_menos_1km",
                            "z08_supermercado_300m", "z08_farmacia_300m", "z09_pisos_turisticos_100", "z10_renta_media",
                            "z11_indice_alquiler_min", "z11_indice_alquiler_max", "z12_anio_construccion",
                            "z15_uso_catastral", "p02_edar_vertedero_500m", "z02_parada_bus_m", "z07_colegio_m",
                            "z08_supermercado_m", "z08_farmacia_m", "p02_distancia_m", "estimados", "fuentes", "fecha_datos"])
for e in edif:
    d = a1[e["ref"]]
    fu = {"Z01": ["osm", d["z01_estacion"]], "Z02": ["osm"], "Z03": ["ruido"],
          "Z04": ["aire", f"{d['z04_estacion']} a {d['z04_distancia_m']} m"],
          "Z05": ["osm", d["z05_zona_verde"]], "Z06": ["osm", d["z06_centro"]],
          "Z07": ["osm", d["z07_colegio"]], "Z08": ["osm"], "Z09": ["airbnb", d["seccion_censal"]],
          "Z10": ["ine", d["seccion_censal"]], "Z11": ["serpavi", d["seccion_censal"]],
          "Z12": ["catastro"], "Z15": ["catastro"],
          "P02": ["osm", f"{d['p02_instalacion']} a {d['p02_distancia_m']} m"]}
    t.fila([ids[e["ref"]], d["z01_metro_m"], d["z02_paradas_bus_300m"], N(d["z03_ruido_lden_db"]), d["z04_no2_ugm3"],
            d["z05_zona_verde_m"], d["z06_centro_salud_m"], d["z07_colegios_500m"], B(d["z07_colegio_a_menos_1km"]),
            B(d["z08_supermercado_300m"]), B(d["z08_farmacia_300m"]), N(d["z09_pisos_turisticos_100"]),
            N(d["z10_renta_media"]), N(d["z11_indice_alquiler_min"]), N(d["z11_indice_alquiler_max"]),
            d["z12_anio_construccion"] or "", d["z15_uso_catastral"], B(d["p02_edar_vertedero_500m"]),
            d["z02_parada_bus_m"], d["z07_colegio_m"], d["z08_supermercado_m"], d["z08_farmacia_m"], d["p02_distancia_m"],
            json.dumps(d["estimados"], ensure_ascii=False, separators=(",", ":")),
            json.dumps(fu, ensure_ascii=False, separators=(",", ":")), HOY])
p_a1 = t.cerrar()

# --- 4. mapa_a1 ---
UNIDAD = {"Z01": "m", "Z02": "m", "Z03": "dB(A) Lden", "Z04": "µg/m³ de NO₂", "Z05": "m", "Z06": "m", "Z07": "m",
          "Z08": "m", "Z09": "por 100 viviendas", "Z12": "año", "P02": "m"}
DETALLE = {"Z01": lambda d: d["z01_estacion"], "Z03": lambda d: "Fachada más expuesta al tráfico",
           "Z04": lambda d: f"Estación {d['z04_estacion']}", "Z05": lambda d: d["z05_zona_verde"], "Z06": lambda d: d["z06_centro"],
           "Z07": lambda d: d["z07_colegio"], "Z09": lambda d: f"Sección censal {d['seccion_censal']}",
           "P02": lambda d: d["p02_instalacion"]}
FUENTE = {"Z01": "osm", "Z02": "osm", "Z03": "ruido", "Z04": "aire", "Z05": "osm", "Z06": "osm", "Z07": "osm",
          "Z08": "osm", "Z09": "airbnb", "Z12": "catastro", "P02": "osm"}
t = Troceado("4_mapa_a1", ["edificio_id", "tipo", "calle", "numero", "distrito", "coordenadas", "nota", "etiqueta",
                           "penalizaciones", "desglose", "criterios_sin_dato", "version_motor", "version_excel"])
for e in edif:
    d, n = a1[e["ref"]], notas[e["ref"]]
    crits = []
    for x in n["A1"]["detalle"]:
        cid = x["id"]
        # La unidad y la fuente de cada criterio son fijas: las pone la ficha del mapa (así el CSV pesa menos)
        c = {"id": cid, "valor": x["valor"], "puntos": round(x["puntos"], 2), "resta": round(x["resta"], 4), "max": x["restaHasta"]}
        if cid in DETALLE and cid != "Z03" and DETALLE[cid](d): c["detalle"] = DETALLE[cid](d)
        if cid in d["estimados"]: c["estimado"] = d["estimados"][cid]
        crits.append(c)
    crits.append({"id": "Z14", "estado": "por vivienda, en la fase 3"})
    pens = [{"id": p["id"], "condicion": p["condicion"], "puntos": p["puntos"]} for p in n["penalizaciones"]]
    zona = {"seccion": d["seccion_censal"]}
    if d["z10_renta_media"] is not None:
        zona["renta_persona"] = {"valor": d["z10_renta_media"], "anio": 2024}
        if "Z10" in d["estimados"]: zona["renta_persona"]["estimado"] = d["estimados"]["Z10"]
    if d["z11_detalle"]:
        zona["alquiler_referencia"] = {k: v for k, v in d["z11_detalle"].items() if k != "texto"}
    desglose = {"barrio": d["barrio"], "viviendas": e["viviendas"], "anio": e["anio"], "indice": "yingo",
                "criterios": crits, "penalizaciones": pens, "zona": zona,
                "nota_compra": n["compra"]["valor"] if n["compra"] else None,
                "fuentes": fuentes_desglose}
    t.fila([ids[e["ref"]], e["tipo"], e["calle"], e["numero"], e["distrito"], f"SRID=4326;POINT({e['lon']} {e['lat']})",
            n["A1"]["valor"], n["A1"]["etiqueta"], sum(p["puntos"] for p in n["penalizaciones"]),
            json.dumps(desglose, ensure_ascii=False, separators=(",", ":")), "{Z14}", "0.2.0", "YCI v2.2 MVP"])
p_mapa = t.cerrar()

print("edificios", len(ids))
for f in sorted(os.listdir(C)):
    print(f, round(os.path.getsize(f"{C}/{f}") / 1e6, 1), "MB")
json.dump({"secciones": p_sec, "edificios": p_edif, "a1_datos": p_a1, "mapa_a1": p_mapa},
          open(f"{O}/partes.json", "w"), ensure_ascii=False)
