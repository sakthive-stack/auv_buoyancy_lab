import numpy as np
import matplotlib.pyplot as plt
from core.vehicle import Vehicle
from core.spikes import SpikeConfig
from core.dynamics import simulate
from core.missions import dive_strategy, score

veh = Vehicle()
spikes = SpikeConfig(n_spikes=100, hull_area=veh.hull_area)
TARGET, LIMIT = 50.0, 200.0     # m, s

rows = []
print("stroke(cm^3)  t_reach(s)  energy(J)")
for dive_cm3 in np.arange(-30, -5, 2):
    res = simulate(veh, spikes,
                   dive_strategy(veh, spikes, TARGET, float(dive_cm3) * 1e-6, margin=5.0),
                   z0=2.0, t_end=900.0)
    s = score(res, TARGET)
    rows.append((float(dive_cm3), s["t_reach"], s["E"]))
    t_txt = "none" if s["t_reach"] is None else f"{s['t_reach']:.0f}"
    print(f"{dive_cm3:10.0f}  {t_txt:>10}  {s['E']:9.2f}")

ok = [r for r in rows if r[1] is not None and r[1] <= LIMIT]
best = min(ok, key=lambda r: r[2])
print(f"\nMISSION: reach {TARGET:.0f} m within {LIMIT:.0f} s, minimum energy")
print(f"BEST: stroke {best[0]:.0f} cm^3 -> {best[1]:.0f} s, {best[2]:.2f} J")

t = [r[1] for r in rows if r[1] is not None]
E = [r[2] for r in rows if r[1] is not None]
plt.plot(t, E, "o-")
plt.axvline(LIMIT, ls="--", color="gray")
plt.xlabel("time to reach 50 m (s)")
plt.ylabel("energy used (J)")
plt.title("Energy vs speed trade-off (dashed = time limit)")
plt.show()
