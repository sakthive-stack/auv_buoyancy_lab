"""Depth controller: PD law on piston displacement.

Sign convention: z positive down. If the vehicle is too deep (z > target),
the piston extends (dV up) to add buoyancy.
  dV_cmd = dV_neutral + kp*(z - z_target) + kd*v
dV_neutral is the piston position where weight equals buoyancy.
"""
from core import hydrostatics as hs
from core.spikes import spike_volume, spike_mass


def neutral_dV(veh, spikes):
    m = veh.mass + spike_mass(spikes)
    return m / hs.RHO_SW - (veh.hull_volume + spike_volume(spikes))


def depth_hold(veh, spikes, z_target, kp=4e-6, kd=4e-5):
    dVn = neutral_dV(veh, spikes)

    def cmd(t, z, v, dV):
        return dVn + kp * (z - z_target) + kd * v
    return cmd
