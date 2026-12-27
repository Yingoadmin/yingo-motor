"""Lee la respuesta original de Overpass («out geom») y devuelve cada elemento con su geometría (lon, lat).
Los parques que son relaciones se cierran uniendo sus tramos exteriores y quitando los interiores."""
import json
from shapely.geometry import Point, Polygon, LineString
from shapely.ops import polygonize, unary_union, linemerge

def _anillos(miembros, papel):
    lineas = [LineString([(p["lon"], p["lat"]) for p in m["geometry"] if p]) for m in miembros
              if m["type"] == "way" and (m.get("role") or "outer") == papel and len([p for p in m.get("geometry") or [] if p]) >= 2]
    return unary_union([p.buffer(0) for p in polygonize(unary_union(lineas))]) if lineas else None

def leer_osm(ruta):
    salida = []
    for e in json.load(open(ruta, encoding="utf-8"))["elements"]:
        g = None
        if e["type"] == "node":
            g = Point(e["lon"], e["lat"])
        elif e["type"] == "way":
            c = [(p["lon"], p["lat"]) for p in e.get("geometry") or [] if p]
            if len(c) >= 4 and c[0] == c[-1]:
                g = Polygon(c).buffer(0)
            elif len(c) >= 2:
                g = LineString(c)
        else:
            fuera = _anillos(e.get("members") or [], "outer")
            if fuera is not None and not fuera.is_empty:
                dentro = _anillos(e["members"], "inner")
                g = fuera.difference(dentro) if dentro is not None and not dentro.is_empty else fuera
        if g is not None and not g.is_empty:
            salida.append({"properties": e.get("tags") or {}, "geometry": g, "id": f"{e['type']}/{e['id']}"})
    return salida
