"""Package the Python model constants for the browser engine (single source of truth)."""
import numpy as np
from core import hydrostatics as hs
from core import thermo as th
from core.control import neutral_dV
from core.spikes import SIDES, spike_drag_area, spike_mass, spike_volume, spike_wetted_area
from core.vehicle import SHAPES


def _cdax(veh):
    """Horizontal drag area: the capsule moves broadside, the torpedo moves along its axis."""
    import math
    r, L = veh.radius, veh.length
    if veh.shape == "capsule":
        return 0.9 * (2 * r * L - (4 - math.pi) * r * r)
    if veh.shape == "torpedo":
        return 0.25 * math.pi * r * r
    return 0.47 * math.pi * r * r


def engine_params(veh, sp, gas, eta=0.6, dV_max=30e-6, rate_max=5e-6, tau=1.0, paint=None):
    m = veh.mass + spike_mass(sp)
    return {
        "m": m,
        "mEff": m + veh.added_mass(hs.RHO_SW),
        "Vbody": veh.hull_volume + spike_volume(sp),
        "CdA": veh.cd_smooth * veh.frontal_area + spike_drag_area(sp),
        "CdAspk": spike_drag_area(sp),
        "CdAhull": veh.cd_smooth * veh.frontal_area,
        "mg": gas.mass, "V0": gas.V0, "T0": gas.T0, "Tw": gas.Tw, "UA": gas.UA,
        "P0": gas.P0, "pFric": gas.p_fric,
        "dVmax": dV_max, "rateMax": rate_max, "tau": tau, "eta": eta,
        "dVn": neutral_dV(veh, sp),
        "mSpk": spike_mass(sp),
        "CdAx": _cdax(veh) + spike_drag_area(sp),
        "thrust": {"hMax": 1.5, "vMax": 0.5, "kP": 2.2},
        "paint": paint or {"hull": "#9aa6b5", "accent": "#ff9a3c", "spikes": "#e6ebf2", "light": "#4cc3ff",
                           "stripe": "stripe", "name": "Aqua-1"},
        "geom": {"shape": veh.shape, "r": veh.radius, "L": veh.length,
                 "axial": bool(SHAPES[veh.shape][3]), "D": veh.diameter},
        "spikes": {"n": int(sp.n_spikes), "L": sp.length, "t": sp.thickness, "ang": sp.angle_deg,
                   "curv": sp.curvature, "alt": bool(sp.alternating), "pattern": sp.pattern,
                   "k": int(sp.per_cluster), "nClusters": int(sp.n_clusters), "cr": sp.cluster_radius,
                   "sides": SIDES.get(sp.pattern, 0), "cover": float(sp.coverage)},
    }


def dive_summary(veh, sp, gas):
    """Facts for the 'what do my choices do' panels (used by the app)."""
    p = engine_params(veh, sp, gas)
    def vt(dV):
        F = p["m"] * hs.G - hs.RHO_SW * hs.G * (p["Vbody"] + dV)
        return float(np.sign(F) * np.sqrt(abs(2 * F / (hs.RHO_SW * p["CdA"]))))
    return dict(
        neutral_cm3=p["dVn"] * 1e6,
        reachable=abs(p["dVn"]) <= p["dVmax"],
        sink_speed=vt(-p["dVmax"]),
        rise_speed=-vt(p["dVmax"]),
        spike_mass_g=p["mSpk"] * 1000,
        spike_cda_cm2=p["CdAspk"] * 1e4,
        hull_cda_cm2=p["CdAhull"] * 1e4,
        total_cda_cm2=p["CdA"] * 1e4,
        wetted_cm2=float(spike_wetted_area(sp)) * 1e4,
    )
