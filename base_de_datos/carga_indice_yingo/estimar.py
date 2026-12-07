"""Datos sin valor (D31): media de al menos 3 puntos de medida cercanos; si no los hay, media del barrio;
si no, del distrito; si no, de todo lo cargado. Cada valor estimado guarda cómo se estimó, para la ficha."""
import statistics as st
from shapely import STRtree
from shapely.geometry import shape
from shapely.ops import transform
from pyproj import Transformer

RADIO_EDIFICIOS = 300      # m: «cercanos» para datos de cada edificio (ruido, año…)
RADIO_SECCIONES = 1000     # m: «cercanas» para datos de cada sección censal (renta, alquiler)
MINIMO = 3

def _media(vals, entero):
    m = st.mean(vals)
    return round(m) if entero else round(m, 1)

def estimar_edificios(a1, pt_de, campo, nombre, entero=False):
    con = [a for a in a1 if a[campo] is not None]
    if len(con) == len(a1):
        return 0
    arbol = STRtree([pt_de[a["edificio"]] for a in con])
    por_barrio, por_distrito = {}, {}
    for a in con:
        por_barrio.setdefault(a["barrio"], []).append(a[campo])
        por_distrito.setdefault(a["distrito"], []).append(a[campo])
    todos = [a[campo] for a in con]
    n = 0
    for a in a1:
        if a[campo] is not None:
            continue
        pt = pt_de[a["edificio"]]
        cerca = sorted((pt.distance(pt_de[con[i]["edificio"]]), con[i][campo]) for i in arbol.query(pt.buffer(RADIO_EDIFICIOS)))
        if len(cerca) >= MINIMO:
            vals = [v for _, v in cerca[:MINIMO]]
            texto = f"media de los {MINIMO} edificios más cercanos con dato (a menos de {RADIO_EDIFICIOS} m)"
        elif len(por_barrio.get(a["barrio"], [])) >= MINIMO:
            vals, texto = por_barrio[a["barrio"]], f"media del barrio {a['barrio']}"
        elif len(por_distrito.get(a["distrito"], [])) >= MINIMO:
            vals, texto = por_distrito[a["distrito"]], f"media del distrito {a['distrito']}"
        else:
            vals, texto = todos, "media de los 5 distritos piloto"
        a[campo] = _media(vals, entero)
        a["estimados"][nombre] = texto
        n += 1
    return n

def estimar_secciones(secs, alq_sec):
    """Renta (Z10) y alquiler de referencia (Z11) de las secciones que no los tienen."""
    cen = {s["codigo"]: s["utm"].centroid for s in secs}
    def vecinas(s, tiene):
        cand = sorted((cen[s["codigo"]].distance(cen[o["codigo"]]), o) for o in secs if o is not s and tiene(o))
        return [o for d, o in cand if d <= RADIO_SECCIONES][:MINIMO]
    nr = na = 0
    for s in secs:
        if s["renta"] is None:
            v = vecinas(s, lambda o: o["renta"] is not None)
            if len(v) >= MINIMO:
                s["renta"] = st.mean(o["renta"] for o in v); s["renta_estimada"] = f"media de las {MINIMO} secciones censales más cercanas con dato"
            else:
                mismas = [o["renta"] for o in secs if o["cudis"] == s["cudis"] and o["renta"] is not None]
                s["renta"] = st.mean(mismas); s["renta_estimada"] = "media del distrito"
            nr += 1
        if s["codigo"] not in alq_sec:
            v = vecinas(s, lambda o: o["codigo"] in alq_sec)
            if len(v) >= MINIMO:
                base, texto = [alq_sec[o["codigo"]] for o in v], f"media de las {MINIMO} secciones censales más cercanas con dato"
            else:
                base = [alq_sec[o["codigo"]] for o in secs if o["cudis"] == s["cudis"] and o["codigo"] in alq_sec]
                texto = "media del distrito"
            d = {"min": round(st.mean(b["min"] for b in base)), "max": round(st.mean(b["max"] for b in base)),
                 "mediana": round(st.mean(b["mediana"] for b in base if b["mediana"] is not None)),
                 "m2_mediana": round(st.mean(b["m2_mediana"] for b in base if b["m2_mediana"] is not None), 2),
                 "viviendas": None, "anio": base[0]["anio"], "estimado": texto}
            d["texto"] = f"estimado ({texto}): alquiler mensual de pisos entre {d['min']} y {d['max']} €"
            alq_sec[s["codigo"]] = d
            na += 1
    return nr, na
