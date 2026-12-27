"""Convierte el Excel YCI (fuente única de verdad, decisión D06) en datos/criterios.json.

Uso:  python3 herramientas/excel_a_json.py fuentes/YCI_v2.4_MVP.xlsx datos/criterios.json

Lee del Excel: los criterios (bloque, impacto, signo, a qué tipologías aplican, texto del baremo),
las penalizaciones mantenidas, los textos de los sellos y, desde la v2.2, la hoja «Índice Yingo»
(curva de cada criterio de la nota del sitio y lo que puede restar como mucho, decisiones D29 y D30). Los pesos se calculan aquí con la misma
regla que la fórmula del Excel: Alto 3 · Medio 2 · Bajo 1 · Dato/Filtro 0. Desde la v2.4, la columna T dice qué
preguntas se hacen también en el cuestionario corto.
"""
import json
import sys

import openpyxl

PESO_IMPACTO = {"Alto": 3, "Medio": 2, "Bajo": 1}


def si(valor):
    return valor == "Sí"


def main(ruta_excel, ruta_json):
    libro = openpyxl.load_workbook(ruta_excel, data_only=False)

    hoja = libro["Criterios MVP"]
    criterios = []
    for fila in hoja.iter_rows(min_row=5, values_only=True):
        ident = fila[0]
        if not ident:
            continue
        impacto, signo = fila[11], fila[12]
        if signo in ("Dato", "Filtro"):
            peso = 0
        else:
            if impacto not in PESO_IMPACTO:
                raise SystemExit(f"{ident}: impacto desconocido «{impacto}»")
            peso = PESO_IMPACTO[impacto]
        criterios.append({
            "id": ident,
            "bloque": fila[1],
            "seccion": fila[2],
            "pregunta": fila[3],
            "fuente": fila[4],
            "fuenteConcreta": fila[5],
            "tipoRespuesta": fila[6],
            "obligatoria": si(fila[7]),
            "aplica": {"piso": si(fila[8]), "habitacion": si(fila[9]), "unifamiliar": si(fila[10])},
            "impacto": impacto,
            "signo": signo,
            "pesoBruto": peso,
            "baremoTexto": fila[15],
            "corto": si(fila[19]) if len(fila) > 19 else False,
        })

    penalizaciones = []
    for fila in libro["Penalizaciones"].iter_rows(min_row=5, values_only=True):
        ident, estado = fila[0], fila[5]
        if ident and str(ident).startswith("P") and estado and str(estado).startswith("Mantenida"):
            penalizaciones.append({
                "id": ident, "condicion": fila[1], "tipo": fila[2], "puntos": float(fila[3]),
            })

    sellos = []
    for fila in libro["Sellos"].iter_rows(min_row=5, values_only=True):
        if fila[0]:
            sellos.append({"nombre": fila[0], "umbral": fila[1], "efecto": fila[3], "descripcion": fila[5]})

    indice = []
    if "Índice Yingo" in libro.sheetnames:
        hoja = libro["Índice Yingo"]
        filas = list(hoja.iter_rows(values_only=True))
        for i, fila in enumerate(filas):
            if fila[5] == "Valor" and fila[0]:
                xs = [v for v in fila[6:14] if v is not None]
                ys = [v for v in filas[i + 1][6:14] if v is not None]
                if len(xs) != len(ys) or len(xs) < 2 or xs != sorted(xs):
                    raise SystemExit(f"{fila[0]}: la curva del índice Yingo está mal (valores {xs}, puntos {ys})")
                indice.append({
                    "id": fila[0], "nombre": fila[1], "mide": fila[2], "unidad": fila[3],
                    "restaHasta": float(fila[4]), "curva": [[float(x), float(y)] for x, y in zip(xs, ys)],
                })

    salida = {
        "version": libro["Resumen"]["A1"].value,
        "origen": ruta_excel.split("/")[-1],
        "criterios": criterios,
        "penalizaciones": penalizaciones,
        "sellos": sellos,
        "indiceYingo": {"criterios": indice},
    }
    with open(ruta_json, "w", encoding="utf-8") as f:
        json.dump(salida, f, ensure_ascii=False, indent=1)
    puntuan = sum(1 for c in criterios if c["pesoBruto"] > 0)
    print(f"{len(criterios)} criterios ({puntuan} puntúan), {len(penalizaciones)} penalizaciones, {len(sellos)} sellos, "
          f"{len(indice)} criterios en el índice Yingo → {ruta_json}")


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
