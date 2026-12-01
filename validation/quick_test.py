import numpy as np
from core import thermo as th, hydrostatics as hs

trap = getattr(np, "trapezoid", None) or np.trapz

# Vehicle descends from surface to 50 m, gas compresses to ambient pressure
P1, T1, V1 = hs.P_ATM, 293.15, 0.020      # 20 L of gas at the surface
z = 50.0
P2 = hs.ambient_pressure(z)
m = th.gas_mass(P1, V1, T1)

for name, n in [("isothermal", 1.0), ("adiabatic", th.GAMMA)]:
    V2, T2 = th.polytropic_state(P1, V1, T1, P2, n)
    W = th.boundary_work(P1, V1, P2, V2, n)
    Q = th.heat_transfer(m, T1, T2, W)
    V = np.linspace(V1, V2, 20001)
    Pn = P1 * (V1 / V) ** n
    W_num = trap(Pn, V)
    print(f"{name:10s} V2={V2*1000:.2f} L  T2={T2-273.15:.1f} C  "
          f"W={W:.1f} J  W_num={W_num:.1f} J  Q={Q:.2f} J")
