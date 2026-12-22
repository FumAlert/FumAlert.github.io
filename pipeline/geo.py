"""Small geographic helpers (WGS84 lon/lat, standard library only)."""
import math

EARTH_RADIUS_KM = 6371.0088


def haversine_km(lat1, lon1, lat2, lon2):
    """Great-circle distance in kilometres."""
    p1, p2 = math.radians(lat1), math.radians(lat2)
    a = (math.sin((p2 - p1) / 2) ** 2
         + math.cos(p1) * math.cos(p2) * math.sin(math.radians(lon2 - lon1) / 2) ** 2)
    return 2 * EARTH_RADIUS_KM * math.asin(min(1.0, math.sqrt(a)))


def _polygons(geometry):
    if geometry["type"] == "Polygon":
        return [geometry["coordinates"]]
    if geometry["type"] == "MultiPolygon":
        return geometry["coordinates"]
    raise ValueError(f"Unsupported geometry type: {geometry['type']}")


def _in_ring(lon, lat, ring):
    inside = False
    j = len(ring) - 1
    for i in range(len(ring)):
        xi, yi = ring[i][0], ring[i][1]
        xj, yj = ring[j][0], ring[j][1]
        if (yi > lat) != (yj > lat) and lon < (xj - xi) * (lat - yi) / (yj - yi) + xi:
            inside = not inside
        j = i
    return inside


def point_in_geometry(lat, lon, geometry):
    """Ray-casting test. Holes (such as Bucharest inside Ilfov) are respected."""
    return any(
        _in_ring(lon, lat, rings[0]) and not any(_in_ring(lon, lat, h) for h in rings[1:])
        for rings in _polygons(geometry)
    )


def distance_to_geometry_km(lat, lon, geometry):
    """Distance to the nearest edge, using a local flat projection (fine below ~50 km)."""
    kx = 111.32 * math.cos(math.radians(lat))
    ky = 110.57
    best = math.inf
    for rings in _polygons(geometry):
        for ring in rings:
            for a, b in zip(ring, ring[1:]):
                ax, ay = (a[0] - lon) * kx, (a[1] - lat) * ky
                bx, by = (b[0] - lon) * kx, (b[1] - lat) * ky
                dx, dy = bx - ax, by - ay
                length2 = dx * dx + dy * dy
                t = 0 if length2 == 0 else max(0, min(1, -(ax * dx + ay * dy) / length2))
                best = min(best, math.hypot(ax + t * dx, ay + t * dy))
    return best


class CountyLocator:
    """Assigns a point to a Romanian county using a GeoJSON FeatureCollection."""

    def __init__(self, collection, border_tolerance_km=1.0):
        self.tolerance = border_tolerance_km
        self.items = []
        for feature in collection["features"]:
            points = [p for rings in _polygons(feature["geometry"]) for p in rings[0]]
            lons, lats = [p[0] for p in points], [p[1] for p in points]
            self.items.append((feature["properties"]["name"], feature["geometry"],
                               (min(lons), min(lats), max(lons), max(lats))))

    def _candidates(self, lat, lon, margin):
        for name, geometry, (west, south, east, north) in self.items:
            if west - margin <= lon <= east + margin and south - margin <= lat <= north + margin:
                yield name, geometry

    def locate(self, lat, lon):
        """Return (county, near_border), or None when the point is not in Romania.

        near_border is True for a pixel centre just outside the national border:
        its footprint can still overlap Romania, so it is kept but flagged.
        """
        for name, geometry in self._candidates(lat, lon, 0):
            if point_in_geometry(lat, lon, geometry):
                return name, False
        nearest = min(((distance_to_geometry_km(lat, lon, g), n)
                       for n, g in self._candidates(lat, lon, 0.05)), default=None)
        if nearest and nearest[0] <= self.tolerance:
            return nearest[1], True
        return None
