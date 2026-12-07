"""Alquiler de referencia por sección censal (Z11) desde la base de datos del SERPAVI (Ministerio de Vivienda).
Se usa el último año disponible y la vivienda colectiva (VC): rango entre el percentil 25 y el 75 del alquiler
mensual de todo el inmueble, más la mediana en €/m². El SERPAVI usa el seccionado del Censo 2021; las secciones
se casan por código, y las que han cambiado de código desde 2021 se quedan sin dato (no puntúa: solo es contexto).
"""
import openpyxl


def leer_serpavi(ruta, codigos):
    wb = openpyxl.load_workbook(ruta, read_only=True)
    ws = wb["Secciones censales"]
    filas = ws.iter_rows(values_only=True)
    cab = list(next(filas))
    anios = sorted({int(c[-2:]) for c in cab if isinstance(c, str) and c.startswith("ALQTBID12_M_VC_")})
    aa = f"{anios[-1]:02d}"
    i = {k: cab.index(k) for k in ("CUSEC", f"ALQTBID12_25_VC_{aa}", f"ALQTBID12_75_VC_{aa}",
                                   f"ALQTBID12_M_VC_{aa}", f"ALQM2_LV_M_VC_{aa}", f"BI_ALVHEPCO_TVC_{aa}")}
    salida = {}
    for r in filas:
        cod = str(r[i["CUSEC"]] or "").zfill(10)
        if cod not in codigos:
            continue
        p25, p75 = r[i[f"ALQTBID12_25_VC_{aa}"]], r[i[f"ALQTBID12_75_VC_{aa}"]]
        if p25 is None or p75 is None:
            continue
        med, m2, n = r[i[f"ALQTBID12_M_VC_{aa}"]], r[i[f"ALQM2_LV_M_VC_{aa}"]], r[i[f"BI_ALVHEPCO_TVC_{aa}"]]
        d = {"min": round(p25), "max": round(p75), "mediana": round(med) if med is not None else None,
             "m2_mediana": round(m2, 2) if m2 is not None else None, "viviendas": n, "anio": 2000 + int(aa)}
        d["texto"] = (f"alquiler mensual de pisos (vivienda colectiva) entre {d['min']} y {d['max']} € "
                      f"(percentiles 25 y 75), mediana {d['mediana']} €, {d['m2_mediana']} €/m², "
                      f"{n} viviendas alquiladas declaradas en {d['anio']}")
        salida[cod] = d
    info = {"anio": 2000 + int(aa), "columnas": [f"ALQTBID12_25_VC_{aa}", f"ALQTBID12_75_VC_{aa}",
                                                 f"ALQTBID12_M_VC_{aa}", f"ALQM2_LV_M_VC_{aa}"],
            "seccionado": "Censo 2021"}
    return salida, info
