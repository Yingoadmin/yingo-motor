"""Paso 5: mapa de prueba (HTML autónomo para abrir en el navegador de Javier)."""
import json, csv
csv.field_size_limit(10**8)
C = "/home/claude/proc/carga"
ETQ = ["Excepcional", "Muy bueno", "Bueno", "Regular", "Bajo", "Muy bajo"]
rows = []
for r in csv.DictReader(open(f"{C}/4_mapa_a1.csv", encoding="utf-8")):
    d = json.loads(r["desglose"])
    lon, lat = r["coordenadas"].split("(")[1].rstrip(")").split()
    crit = [[c["id"], c.get("valor"), c.get("puntos"), c.get("peso"), c.get("detalle"), c.get("fuente")]
            for c in d["criterios"] if "puntos" in c]
    pen = [[p["id"], p["puntos"], p.get("detalle")] for p in d["penalizaciones"]]
    rows.append([round(float(lon), 6), round(float(lat), 6), float(r["nota"]), ETQ.index(r["etiqueta"]),
                 f'{r["calle"]} {r["numero"]}', d["barrio"], d["viviendas"], d["anio"], r["tipo"][0], crit, pen,
                 d["nota_compra"]])
fuentes = json.loads(next(csv.DictReader(open(f"{C}/4_mapa_a1.csv", encoding="utf-8")))["desglose"])["fuentes"]
crit = {c["id"]: c["pregunta"] for c in json.load(open("/home/claude/zipcheck/yingo/datos/criterios.json", encoding="utf-8"))["criterios"]}
tpl = open("/home/claude/proc/mapa_plantilla.html", encoding="utf-8").read()
html = (tpl.replace("/*DATOS*/[]", json.dumps(rows, ensure_ascii=False, separators=(",", ":")))
           .replace("/*FUENTES*/{}", json.dumps(fuentes, ensure_ascii=False))
           .replace("/*PREGUNTAS*/{}", json.dumps(crit, ensure_ascii=False)))
open("/mnt/user-data/outputs/Yingo_prueba_mapa_Usera.html", "w", encoding="utf-8").write(html)
print(len(rows), len(html))
