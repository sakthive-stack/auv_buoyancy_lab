"""Vehicle depth dynamics with a piston-controlled displaced volume.

State: y = [z, v, dV, E]
  z  : depth (m, positive down)
  v  : vertical velocity (m/s, positive down)
  dV : extra displaced volume from the piston (m^3)
  E  : cumulative electrical energy used by the piston (J)

Newton (down positive):
  (m + m_added) dv/dt = m g - rho g V_disp - 0.5 rho CdA v|v|
Piston power: P = P_amb(z) * d(dV)/dt  (only pushing OUT costs energy; no regen)

ASSUMPTIONS: constant seawater density, piston rate-limited, efficiency eta.
"""
import numpy as np
from scipy.integrate import solve_ivp
from core import hydrostatics as hs
from core.spikes import spike_drag_area, spike_volume, spike_mass


def simulate(veh, spikes, cmd, z0=10.0, t_end=60.0, dV0=0.0,
             dV_max=30e-6, rate_max=5e-6, tau=1.0, eta=0.6,
             rtol=1e-8, atol=1e-10):
    """cmd(t, z, v, dV) -> commanded dV (m^3). Returns dict of arrays."""
    m = veh.mass + spike_mass(spikes)
    m_eff = m + veh.added_mass(hs.RHO_SW)
    V_body = veh.hull_volume + spike_volume(spikes)
    CdA = veh.cd_smooth * veh.frontal_area + spike_drag_area(spikes)

    def rhs(t, y):
        z, v, dV, E = y
        target = float(np.clip(cmd(t, z, v, dV), -dV_max, dV_max))
        ddV = float(np.clip((target - dV) / tau, -rate_max, rate_max))
        F_net = (m * hs.G
                 - hs.RHO_SW * hs.G * (V_body + dV)
                 - 0.5 * hs.RHO_SW * CdA * v * abs(v))
        P_piston = hs.ambient_pressure(z) * ddV
        dE = max(0.0, P_piston) / eta
        return [v, F_net / m_eff, ddV, dE]

    surfaced = lambda t, y: y[0]
    surfaced.terminal = True
    surfaced.direction = -1

    sol = solve_ivp(rhs, (0.0, t_end), [z0, 0.0, dV0, 0.0],
                    method="RK45", rtol=rtol, atol=atol,
                    max_step=0.1, events=surfaced)
    return {"t": sol.t, "z": sol.y[0], "v": sol.y[1],
            "dV": sol.y[2], "E": sol.y[3]}
