import matplotlib.pyplot as plt
from core.vehicle import Vehicle
from core.spikes import SpikeConfig
from core.dynamics import simulate
from core.control import depth_hold, neutral_dV

veh = Vehicle()
spikes = SpikeConfig(n_spikes=100, hull_area=veh.hull_area)
target = 30.0

print(f"neutral piston position = {neutral_dV(veh, spikes)*1e6:.2f} cm^3")
res = simulate(veh, spikes, depth_hold(veh, spikes, target), z0=10.0, t_end=200.0)
print(f"final depth   = {res['z'][-1]:.3f} m  (target {target} m)")
print(f"max depth     = {res['z'].max():.3f} m  (overshoot {res['z'].max()-target:.3f} m)")
print(f"energy used   = {res['E'][-1]:.2f} J")

fig, ax = plt.subplots(3, 1, sharex=True)
ax[0].plot(res["t"], res["z"]); ax[0].axhline(target, ls="--", color="gray")
ax[0].set_ylabel("depth (m)"); ax[0].invert_yaxis()
ax[1].plot(res["t"], res["dV"] * 1e6); ax[1].set_ylabel("piston dV (cm^3)")
ax[2].plot(res["t"], res["E"]); ax[2].set_ylabel("energy (J)")
ax[2].set_xlabel("time (s)")
plt.show()
