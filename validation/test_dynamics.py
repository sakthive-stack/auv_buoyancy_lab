import matplotlib.pyplot as plt
from core.vehicle import Vehicle
from core.spikes import SpikeConfig
from core.dynamics import simulate

veh = Vehicle()
spikes = SpikeConfig(n_spikes=100, hull_area=veh.hull_area)

# Open loop: piston fully retracted (-30 cm^3) -> vehicle should sink
res = simulate(veh, spikes, cmd=lambda t, z, v, dV: -30e-6, z0=10.0, t_end=60.0)
print(f"final depth    = {res['z'][-1]:.2f} m")
print(f"final velocity = {res['v'][-1]:.3f} m/s")
print(f"energy used    = {res['E'][-1]:.3f} J")

fig, ax = plt.subplots(3, 1, sharex=True)
ax[0].plot(res["t"], res["z"]);  ax[0].set_ylabel("depth (m)"); ax[0].invert_yaxis()
ax[1].plot(res["t"], res["v"]);  ax[1].set_ylabel("velocity (m/s)")
ax[2].plot(res["t"], res["dV"] * 1e6); ax[2].set_ylabel("piston dV (cm^3)")
ax[2].set_xlabel("time (s)")
plt.show()
