"""Paso 4 (Madrid capital): lo que se sube.
  1. CSV para la tabla de paso «carga_madrid» de Supabase (script 08): una fila por edificio, en texto compacto.
     Un disparador de la base de datos la convierte en edificios y mapa_a1.
  2. madrid_edificios.json: el archivo del mapa (identificador = posición, coordenadas y nota) para GitHub Pages.
  3. referencia.jsonl: el desglose completo de cada edificio, para comprobar que la base de datos guarda lo mismo.
Los edificios del piloto conservan su número (el de 2_edificios.csv de la carga del índice Yingo)."""
import csv, json, os, re, gzip
O = "/home/claude/madrid/out"; C = "/home/claude/madrid/carga"; W = "/home/claude/madrid/web"
PILOTO = "/mnt/user-data/uploads/YINGO/Void/Nueva carpeta/carga_indice/2_edificios.csv"
VERSION = "20261227"
os.makedirs(C, exist_ok=True); os.makedirs(W, exist_ok=True)
for f in os.listdir(C): os.remove(f"{C}/{f}")

edif = json.load(open(f"{O}/edificios_final.json", encoding="utf-8"))
a1 = {x["edificio"]: x for x in json.load(open(f"{O}/a1_datos.json", encoding="utf-8"))}
notas = {x["ref"]: x for x in json.load(open(f"{O}/notas.json", encoding="utf-8"))}

# ---- Números: los del piloto se conservan; los nuevos siguen por distrito, calle y número ----
ids = {r["ref_catastral"]: int(r["id"]) for r in csv.DictReader(open(PILOTO, encoding="utf-8"))}
natural = lambda t: [int(p) if p.isdigit() else p for p in re.split(r"(\d+)", t or "")]
nuevos = sorted((e for e in edif if e["ref"] not in ids), key=lambda e: (e["distrito"], e["calle"] or "", [str(p).zfill(6) for p in natural(e["numero"])], e["ref"]))
for i, e in enumerate(nuevos): ids[e["ref"]] = 38290 + i
edif.sort(key=lambda e: ids[e["ref"]])
assert [ids[e["ref"]] for e in edif] == list(range(1, len(edif) + 1))

DETALLE = {"Z01": lambda d: d["z01_estacion"], "Z04": lambda d: f"Estación {d['z04_estacion']}", "Z05": lambda d: d["z05_zona_verde"],
           "Z06": lambda d: d["z06_centro"], "Z07": lambda d: d["z07_colegio"], "Z09": lambda d: f"Sección censal {d['seccion_censal']}",
           "P02": lambda d: d["p02_instalacion"]}
def n(x):
    if x is None: return ""
    return str(int(x)) if float(x) == int(x) else repr(round(float(x), 7))
def limpio(t):
    t = re.sub(r"\s+", " ", t or "").strip()
    return t.replace("~", "-").replace("|", "-")
maximos = {}
CAB = ["id", "ref", "tipo", "calle", "numero", "cp", "distrito", "barrio", "seccion", "lon", "lat", "anio", "uso", "viviendas",
       "nota", "etiqueta", "compra", "criterios", "zona"]
partes, fh, wr = [], None, None
refj = open(f"{O}/referencia.jsonl", "w", encoding="utf-8")
local = []
for e in edif:
    if fh is None or fh.tell() > 22_600_000:
        if fh: fh.close()
        partes.append(f"madrid_parte{len(partes) + 1}.csv")
        fh = open(f"{C}/{partes[-1]}", "w", encoding="utf-8", newline=""); wr = csv.writer(fh, lineterminator="\n"); wr.writerow(CAB)
    d, r = a1[e["ref"]], notas[e["ref"]]
    assert not r["penalizaciones"], e["ref"]
    cs, crits = [], []
    for x in r["A1"]["detalle"]:
        cid = x["id"]; maximos.setdefault(cid, x["restaHasta"]); assert maximos[cid] == x["restaHasta"]
        v = x["valor"]; det = limpio(DETALLE[cid](d)) if cid in DETALLE else ""; est = d["estimados"].get(cid, "")
        p, q = round(x["puntos"], 2), round(x["resta"], 4)
        cs.append("~".join([cid, f"{n(v['supermercado'])}/{n(v['farmacia'])}" if isinstance(v, dict) else n(v), n(p), n(q), det, est]).rstrip("~"))
        c = {"id": cid, "valor": v, "puntos": p, "resta": q, "max": x["restaHasta"]}
        if det: c["detalle"] = det
        if est: c["estimado"] = est
        crits.append(c)
    crits.append({"id": "Z14", "estado": "por vivienda, en la fase 3"})
    z = d["z11_detalle"] or {}
    zona = "~".join([n(d["z10_renta_media"]), d["estimados"].get("Z10", ""), n(z.get("min")), n(z.get("max")), n(z.get("mediana")),
                     n(z.get("m2_mediana")), n(z.get("viviendas")), n(z.get("anio")), z.get("estimado") or ""]).rstrip("~")
    zj = {"seccion": d["seccion_censal"]}
    if d["z10_renta_media"] is not None:
        zj["renta_persona"] = {"valor": d["z10_renta_media"], "anio": 2024}
        if "Z10" in d["estimados"]: zj["renta_persona"]["estimado"] = d["estimados"]["Z10"]
    if z: zj["alquiler_referencia"] = {k: v for k, v in z.items() if k != "texto"}
    compra = r["compra"]["valor"]
    fila = [ids[e["ref"]], e["ref"], e["tipo"], limpio(e["calle"]), limpio(e["numero"]), e["codigo_postal"] or "", e["distrito"], d["barrio"],
            d["seccion_censal"], e["lon"], e["lat"], n(e["anio"]), e["uso"], e["viviendas"], n(r["A1"]["valor"]), r["A1"]["etiqueta"], n(compra),
            "|".join(cs), zona]
    wr.writerow(fila)
    local.append("\t".join(str(fila[i]) for i in (2, 3, 4, 6, 7, 8, 11, 13, 14, 15, 16, 17, 18)))
    refj.write(json.dumps({"id": fila[0], "ref": e["ref"], "nota": r["A1"]["valor"], "desglose": {"barrio": d["barrio"], "viviendas": e["viviendas"], "anio": e["anio"],
               "indice": "yingo", "criterios": crits, "penalizaciones": [], "zona": zj, "nota_compra": compra}}, ensure_ascii=False) + "\n")
fh.close(); refj.close()
print("máximos", json.dumps(maximos))
print("compra distinta de la nota del sitio:", sum(notas[e["ref"]]["compra"]["valor"] != notas[e["ref"]]["A1"]["valor"] for e in edif))

# ---- Archivo del mapa: diferencias entre edificios consecutivos, en cienmilésimas de grado (≈1 m) ----
xs = [round(e["lon"] * 1e5) for e in edif]; ys = [round(e["lat"] * 1e5) for e in edif]
dif = lambda v: [v[0]] + [b - a for a, b in zip(v, v[1:])]
mapa = {"version": VERSION, "zona": "Madrid capital", "edificios": len(edif), "x": dif(xs), "y": dif(ys),
        "n": [round(notas[e["ref"]]["A1"]["valor"] * 10) for e in edif]}
t = json.dumps(mapa, ensure_ascii=False, separators=(",", ":"))
open(f"{W}/madrid_edificios.json", "w", encoding="utf-8").write(t)
lt = "\n".join(local)
open(f"{O}/local.tsv", "w", encoding="utf-8").write(lt)
print("mapa", len(t) / 1e6, "MB; comprimido", len(gzip.compress(t.encode(), 6)) / 1e6)
print("local", len(lt.encode()) / 1e6, "MB; comprimido", len(gzip.compress(lt.encode(), 9)) / 1e6)
for p in partes: print(p, os.path.getsize(f"{C}/{p}") / 1e6, "MB")
print("edificios", len(edif), "| piloto", len(edif) - len(nuevos))
