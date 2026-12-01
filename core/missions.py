"""Mission logic: strategies and engineering-based scoring (no arbitrary points)."""
import numpy as np
from core.control import neutral_dV


def dive_strategy(veh, spikes, target, dive_dV, margin, kp=4e-6, kd=4e-5):
    """Hold piston at dive_dV until within `margin` metres of target,
    then switch to the PD depth hold."""
    dVn = neutral_dV(veh, spikes)

    def cmd(t, z, v, dV):
        if z < target - margin:
            return dive_dV
        return dVn + kp * (z - target) + kd * v
    return cmd


def score(res, target, tol=0.5):
    """Time to enter and STAY within +/- tol of target, energy, overshoot."""
    t, z = res["t"], res["z"]
    inside = np.abs(z - target) <= tol
    t_reach = None
    for i in range(len(t)):
        if inside[i:].all():
            t_reach = float(t[i])
            break
    return {"t_reach": t_reach, "E": float(res["E"][-1]),
            "max_overshoot": float(z.max() - target), "z_final": float(z[-1])}
