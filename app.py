"""AUV Buoyancy Virtual Lab - Streamlit interface.
The physics lives in core/. This file only handles controls, plots and animation.
"""
import time
import numpy as np
import plotly.graph_objects as go
from plotly.subplots import make_subplots
import streamlit as st

from core.vehicle import Vehicle
from core.spikes import SpikeConfig
from core.gas import GasConfig
from core.dynamics import simulate
from core.control import depth_hold
from core.missions import dive_strategy, score
from core import thermo as th

st.set_page_config(page_title="AUV Buoyancy Lab", layout="wide")
st.title("AUV Buoyancy Virtual Lab")
st.caption("Closed-system piston-cylinder buoyancy engine for an underwater vehicle")

# ------------------------------------------------------------------ sidebar
mode = st.sidebar.radio("Mode", ["Free-Play", "Mission"])

with st.sidebar.expander("Vehicle", expanded=False):
    d_mm = st.slider("Diameter (mm)", 40, 150, 73)
    m_g = st.slider("Mass (g)", 100, 500, 200)
veh = Vehicle(diameter=d_mm / 1000.0, mass=m_g / 1000.0)

with st.sidebar.expander("Spikes", expanded=True):
    by = st.radio("Define spike amount by", ["Number", "Density (per m^2)"], horizontal=True)
    if by == "Number":
        n_sp = st.slider("Number of spikes", 0, 500, 100)
    else:
        dens = st.slider("Density (spikes/m^2)", 0, 30000, 6000, step=100)
        n_sp = int(round(dens * veh.hull_area))
    L_mm = st.slider("Spike length (mm)", 1.0, 30.0, 10.0, 0.5)
    t_mm = st.slider("Spike thickness (mm)", 0.2, 5.0, 1.0, 0.1)
    ang = st.slider("Angle from flow (deg)", 0, 90, 45)
    curv = st.slider("Curvature (0 straight, 1 fully curved)", 0.0, 1.0, 0.0, 0.05)
    alt = st.checkbox("Alternating pattern", value=False)
spikes = SpikeConfig(n_spikes=n_sp, length=L_mm / 1000.0, thickness=t_mm / 1000.0,
                     angle_deg=float(ang), curvature=curv, alternating=alt,
                     hull_area=veh.hull_area)

with st.sidebar.expander("Gas in the cylinder", expanded=False):
    P0_atm = st.slider("Initial gas pressure (atm)", 0.5, 5.0, 1.0, 0.1)
    V0_cc = st.slider("Gas volume at piston mid-position (cm^3)", 40, 200, 60)
    UA = st.slider("Heat transfer UA (W/K): 0 = adiabatic, large = isothermal",
                   0.0, 5.0, 0.05, 0.01)
gas = GasConfig(P0=P0_atm * 101_325.0, V0=V0_cc * 1e-6, UA=UA)

st.sidebar.markdown("---")
if mode == "Free-Play":
    strategy = st.sidebar.selectbox("Operation", ["Dive then hold", "Depth hold (PD)",
                                                  "Manual piston"])
    z0 = st.sidebar.slider("Start depth (m)", 2.0, 60.0, 2.0, 0.5)
    target = st.sidebar.slider("Target depth (m)", 5.0, 80.0, 50.0, 1.0)
    t_end = st.sidebar.slider("Duration (s)", 30, 600, 300, 10)
    stroke = st.sidebar.slider("Dive piston stroke (cm^3)", -30.0, 30.0, -12.0, 0.5)
    margin = st.sidebar.slider("Switch to hold within (m)", 1.0, 20.0, 5.0, 0.5)
else:
    st.sidebar.markdown("**Mission: reach the target depth within the time limit "
                        "using minimum energy**")
    strategy = "Dive then hold"
    z0 = 2.0
    target = st.sidebar.slider("Target depth (m)", 20.0, 80.0, 50.0, 1.0)
    limit = st.sidebar.slider("Time limit (s)", 60, 400, 200, 10)
    t_end = 600
    stroke = st.sidebar.slider("Dive piston stroke (cm^3)", -30.0, -2.0, -12.0, 0.5)
    margin = st.sidebar.slider("Switch to hold within (m)", 1.0, 20.0, 5.0, 0.5)


def build_cmd():
    if strategy == "Depth hold (PD)":
        return depth_hold(veh, spikes, target)
    if strategy == "Dive then hold":
        return dive_strategy(veh, spikes, target, stroke * 1e-6, margin)
    return lambda t, z, v, dV: stroke * 1e-6


def run_sim():
    return simulate(veh, spikes, build_cmd(), gas=gas, z0=z0, t_end=float(t_end))


def resample(res, n=400):
    tt = np.linspace(res["t"][0], res["t"][-1], n)
    out = {"t": tt}
    for k in ["z", "v", "dV", "E", "Tg", "Pg", "Vg", "Wg", "Q"]:
        out[k] = np.interp(tt, res["t"], res[k])
    return out


# ------------------------------------------------------------------ state
ss = st.session_state
for key, val in [("res", None), ("playing", False), ("idx", 0)]:
    ss.setdefault(key, val)

c1, c2, c3, c4 = st.columns(4)
if c1.button("Run / Reset", type="primary"):
    with st.spinner("Simulating..."):
        ss.res = run_sim()
        ss.disp = resample(ss.res)
        ss.cfg_used = dict(target=target, mode=mode)
        ss.idx = 0
        ss.playing = False
if c2.button("Play"):
    ss.playing = True
if c3.button("Pause"):
    ss.playing = False
if mode == "Mission" and c4.button("Find best stroke"):
    best = None
    with st.spinner("Sweeping dive strokes..."):
        for s_cc in np.arange(-30.0, -1.0, 1.0):
            r = simulate(veh, spikes,
                         dive_strategy(veh, spikes, target, s_cc * 1e-6, margin),
                         gas=gas, z0=z0, t_end=float(t_end))
            sc = score(r, target)
            if sc["t_reach"] is not None and sc["t_reach"] <= limit:
                if best is None or sc["E"] < best[2]:
                    best = (s_cc, sc["t_reach"], sc["E"])
    if best:
        st.info(f"Best stroke under the {limit} s limit: {best[0]:.0f} cm^3 -> "
                f"{best[1]:.0f} s, {best[2]:.2f} J. Set the stroke slider to this value.")
    else:
        st.warning("No stroke in the sweep meets the time limit. Raise the limit or "
                   "change the spikes or gas settings.")

if ss.res is None:
    st.info("Set your parameters in the sidebar, then press **Run / Reset**.")
    st.stop()

res, d = ss.res, ss.disp
n = len(d["t"])
if ss.playing:
    ss.idx = min(ss.idx + 4, n - 1)
    if ss.idx >= n - 1:
        ss.playing = False
i = st.slider("Time (scrub)", 0, n - 1, key="idx", label_visibility="collapsed")

# ------------------------------------------------------------------ live readout
m1, m2, m3, m4, m5, m6 = st.columns(6)
m1.metric("Time", f"{d['t'][i]:.1f} s")
m2.metric("Depth", f"{d['z'][i]:.2f} m")
m3.metric("Velocity", f"{d['v'][i]:.3f} m/s")
m4.metric("Piston", f"{d['dV'][i] * 1e6:.1f} cm^3")
m5.metric("Gas P / T", f"{d['Pg'][i] / 101325:.2f} atm / {d['Tg'][i] - 273.15:.1f} C")
m6.metric("Energy used", f"{d['E'][i]:.2f} J")

# ------------------------------------------------------------------ animation
zmax = max(float(np.max(d["z"])) * 1.1, target * 1.1, 10.0)
Vmin, Vmax = gas.V0 - 30e-6, gas.V0 + 30e-6
xp = 10.0 * (d["Vg"][i] - Vmin) / (Vmax - Vmin)
pr = min(1.0, max(0.0, (d["Pg"][i] / 101325 - 0.5) / 6.0))
fig = make_subplots(rows=1, cols=2, column_widths=[0.35, 0.65],
                    subplot_titles=("Vehicle in water column", "Piston-cylinder (gas on left)"))
fig.add_shape(type="rect", x0=-1, x1=1, y0=0, y1=zmax, fillcolor="rgba(30,100,200,0.15)",
              line_width=0, row=1, col=1)
fig.add_hline(y=target, line_dash="dash", line_color="gray", row=1, col=1)
fig.add_trace(go.Scatter(x=[0], y=[d["z"][i]], mode="markers",
                         marker=dict(size=34, color="#444", line=dict(width=2, color="black")),
                         showlegend=False), row=1, col=1)
fig.update_xaxes(range=[-1, 1], visible=False, row=1, col=1)
fig.update_yaxes(range=[zmax, -1], title="depth (m)", row=1, col=1)
fig.add_shape(type="rect", x0=0, x1=10, y0=0.2, y1=0.8, line=dict(width=3), row=1, col=2)
fig.add_shape(type="rect", x0=0, x1=xp, y0=0.2, y1=0.8,
              fillcolor=f"rgba(220,{int(200 - 150 * pr)},60,{0.35 + 0.5 * pr})",
              line_width=0, row=1, col=2)
fig.add_shape(type="rect", x0=xp, x1=xp + 0.25, y0=0.15, y1=0.85, fillcolor="black",
              row=1, col=2)
fig.add_shape(type="line", x0=xp + 0.25, x1=11.5, y0=0.5, y1=0.5, line=dict(width=4), row=1, col=2)
fig.update_xaxes(range=[-0.5, 12], visible=False, row=1, col=2)
fig.update_yaxes(range=[0, 1], visible=False, row=1, col=2)
fig.update_layout(height=330, margin=dict(l=10, r=10, t=40, b=10))
st.plotly_chart(fig, width="stretch")

# ------------------------------------------------------------------ plots
pf = make_subplots(rows=2, cols=3,
                   specs=[[{}, {}, {}], [{"secondary_y": True}, {}, {}]],
                   subplot_titles=(
    "Depth (m)", "Piston displacement (cm^3)", "Velocity (m/s)",
    "Gas pressure (atm) and temperature (C)", "P-V diagram (gas)", "Energy used (J)"))
t = d["t"]
pf.add_trace(go.Scatter(x=t, y=d["z"], name="depth"), row=1, col=1)
pf.add_hline(y=target, line_dash="dash", line_color="gray", row=1, col=1)
pf.add_trace(go.Scatter(x=t, y=d["dV"] * 1e6, name="piston"), row=1, col=2)
pf.add_trace(go.Scatter(x=t, y=d["v"], name="velocity"), row=1, col=3)
pf.add_trace(go.Scatter(x=t, y=d["Pg"] / 101325, name="P (atm)"), row=2, col=1)
pf.add_trace(go.Scatter(x=t, y=d["Tg"] - 273.15, name="T (C)", line=dict(dash="dot")),
             row=2, col=1, secondary_y=True)
pf.add_trace(go.Scatter(x=d["Vg"] * 1e6, y=d["Pg"] / 101325, name="P-V"), row=2, col=2)
pf.add_trace(go.Scatter(x=t, y=d["E"], name="energy"), row=2, col=3)
for (r_, c_, key, sc_) in [(1, 1, "z", 1), (1, 2, "dV", 1e6), (1, 3, "v", 1),
                           (2, 1, "Pg", 1 / 101325), (2, 2, "Pg", 1 / 101325),
                           (2, 3, "E", 1)]:
    xv = d["Vg"][i] * 1e6 if (r_, c_) == (2, 2) else t[i]
    pf.add_trace(go.Scatter(x=[xv], y=[d[key][i] * sc_], mode="markers",
                            marker=dict(size=10, color="red"), showlegend=False),
                 row=r_, col=c_)
pf.update_yaxes(autorange="reversed", row=1, col=1)
pf.update_xaxes(title_text="time (s)", row=1, col=1)
pf.update_xaxes(title_text="gas volume (cm^3)", row=2, col=2)
pf.update_layout(height=620, showlegend=False, margin=dict(l=10, r=10, t=40, b=10))
st.plotly_chart(pf, width="stretch")

# ------------------------------------------------------------------ feedback
st.subheader("Performance feedback")
tg = ss.cfg_used["target"]
sc = score(res, tg)
dU = res["m_gas"] * th.CV * (res["Tg"][-1] - gas.T0)
resid = abs(dU - (res["Q"][-1] - res["Wg"][-1]))
f1, f2, f3, f4 = st.columns(4)
f1.metric("Total energy", f"{sc['E']:.2f} J")
f2.metric("Time within +/-0.5 m of target",
          "not reached" if sc["t_reach"] is None else f"{sc['t_reach']:.0f} s")
f3.metric("Overshoot", f"{max(sc['max_overshoot'], 0):.2f} m")
f4.metric("Energy-balance residual", f"{resid:.1e} J")

if ss.cfg_used["mode"] == "Mission":
    ok = sc["t_reach"] is not None and sc["t_reach"] <= limit
    if ok:
        st.success(f"MISSION COMPLETE: reached {tg:.0f} m in {sc['t_reach']:.0f} s "
                   f"(limit {limit} s) using {sc['E']:.2f} J.")
    else:
        st.error(f"MISSION NOT MET: target {tg:.0f} m within {limit} s "
                 f"(reach time: {sc['t_reach']}). Try a deeper stroke or a larger switch margin.")

if res["z"].max() > 100:
    st.warning("Operating limit exceeded: depth over 100 m.")
if res["Pg"].max() > 10 * 101325:
    st.warning("Operating limit exceeded: gas pressure over 10 atm.")
if res["Tg"].max() > 373.15:
    st.warning("Gas temperature exceeded 100 C (strong compression with low heat transfer).")
if sc["t_reach"] is None and ss.cfg_used["mode"] == "Free-Play":
    st.info("The vehicle did not settle within +/-0.5 m of the target in this run.")

with st.expander("Modeling assumptions"):
    st.markdown("""
- Ideal gas, fixed mass in the cylinder (closed system), uniform pressure and temperature
- First law with lumped heat transfer: m cv dT/dt = UA (Tw - T) - P dV/dt (UA = 0 is adiabatic)
- Massless piston: actuator force = (P_ambient - P_gas) x area; no energy recovery, efficiency 0.6
- Hydrostatic pressure with constant seawater density; vehicle is a rigid sphere
- Vertical motion only; quadratic drag with sphere Cd = 0.47 plus a spike drag model; added mass 0.5 x displaced water
- Spike effects use engineering approximations (cross-flow principle, shielding, curvature and alternating factors)
""")

# ------------------------------------------------------------------ playback loop
if ss.playing:
    time.sleep(0.05)
    st.rerun()
