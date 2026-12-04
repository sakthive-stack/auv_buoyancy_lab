"""AUV Buoyancy Virtual Lab - Streamlit interface (tabs, animation, comparison).
All physics lives in core/. This file only handles controls, drawing and explanation.
"""
import contextlib
import time
from pathlib import Path

import numpy as np
import pandas as pd
import plotly.graph_objects as go
from plotly.subplots import make_subplots
import streamlit as st
import streamlit.components.v1 as components

import core.spikes as spk
from core import hydrostatics as hs
from core import thermo as th
from core.control import depth_hold, neutral_dV
from core.dynamics import simulate
from core.gas import GasConfig
from core.missions import dive_strategy, score
from core.spikes import PATTERNS, SpikeConfig, spike_drag_area, spike_mass, spike_wetted_area
from core.vehicle import Vehicle, SHAPES
from core.export import engine_params, dive_summary
from viz.build import build_html

ASSETS = Path(__file__).parent / "assets"
st.set_page_config(page_title="AUV Buoyancy Lab", page_icon=str(ASSETS / "favicon.png"), layout="wide")
if hasattr(st, "logo"):
    st.logo(str(ASSETS / "logo_full.png"), icon_image=str(ASSETS / "logo.png"))
st.markdown("""
<style>
@import url('https://fonts.googleapis.com/css2?family=Fredoka:wght@400;500;600;700&family=Poppins:wght@400;600;700&family=Inter:wght@400;500;600&display=swap');
html, body, .stApp, [data-testid="stSidebar"], .stMarkdown, p, label, input, textarea, select, button {
    font-family: 'Inter', 'Segoe UI', Arial, sans-serif !important; }
h1, h2, h3, h4, [data-testid="stMetricValue"], .stTabs [data-baseweb="tab"], [data-testid="stSidebar"] h2, [data-testid="stSidebar"] h3 {
    font-family: 'Fredoka', 'Poppins', 'Inter', 'Segoe UI', Arial, sans-serif !important; letter-spacing: 0; }
.stTabs [data-baseweb="tab"] { font-weight: 500; font-size: 1.08rem; padding: 10px 14px; border-radius: 14px 14px 0 0; }
.stTabs [aria-selected="true"] { background: linear-gradient(180deg, rgba(76,195,255,0.22), rgba(76,195,255,0.02)); }
.stApp { background: radial-gradient(1200px 500px at 85% -10%, rgba(0,140,220,0.18), transparent 60%), radial-gradient(900px 500px at 0% 0%, rgba(46,204,113,0.07), transparent 60%); }
.bubbles { position: fixed; inset: 0; pointer-events: none; z-index: 0; overflow: hidden; }
.bubbles span { position: absolute; bottom: -40px; border-radius: 50%; border: 1.5px solid rgba(160,220,255,0.45);
    background-color: rgba(120,200,255,0.10); opacity: 0.6; animation: rise linear infinite; }
@keyframes rise { to { transform: translateY(-115vh) translateX(30px); opacity: 0.1; } }
.swim { position: relative; height: 46px; overflow: hidden; margin: -4px 0 6px 0; }
.swim svg { position: absolute; animation: swim linear infinite; }
@keyframes swim { from { transform: translateX(-80px); } to { transform: translateX(110vw); } }
.wave { height: 16px; margin: 0 0 6px 0; background: url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='80' height='16' viewBox='0 0 80 16'><path d='M0 8 Q10 0 20 8 T40 8 T60 8 T80 8' fill='none' stroke='%234cc3ff' stroke-opacity='0.55' stroke-width='2.5' stroke-linecap='round'/></svg>") repeat-x; animation: waveslide 6s linear infinite; }
@keyframes waveslide { to { background-position: 160px 0; } }
.hero h1 { font-family: 'Fredoka', 'Poppins', sans-serif !important; }
.tag { display:inline-block; padding: 2px 12px; border-radius: 999px; background: rgba(76,195,255,0.14); border: 1px solid rgba(76,195,255,0.35);
    font-family: 'Fredoka', sans-serif; font-size: 0.85rem; margin-right: 6px; }
.hero h1 { margin: 0; font-size: 2.4rem; font-weight: 600;
    background: linear-gradient(90deg, #4cc3ff, #2ecc71); -webkit-background-clip: text; background-clip: text; color: transparent; }
.hero p { margin: 2px 0 0 0; color: #93a1b5; font-size: 0.98rem; }
[data-testid="stMetric"] { background: rgba(76,195,255,0.06); border: 1px solid rgba(76,195,255,0.18);
    border-radius: 12px; padding: 10px 14px; }
</style>
""", unsafe_allow_html=True)
_bub = "".join(f'<span style="left:{(i * 53) % 100}%;width:{8 + (i * 7) % 22}px;height:{8 + (i * 7) % 22}px;'
               f'animation-duration:{14 + (i * 5) % 17}s;animation-delay:-{(i * 3) % 19}s"></span>' for i in range(12))
st.markdown(f'<div class="bubbles">{_bub}</div>', unsafe_allow_html=True)
BLUE, ORANGE, GREEN, RED, GRAY, YEL = "#00b4ff", "#ff8c1a", "#2ecc71", "#ff5c5c", "#8a8f98", "#ffd23f"
MATERIALS = {"Steel (7800 kg/m^3)": 7800.0, "Aluminum (2700 kg/m^3)": 2700.0,
             "Plastic (1200 kg/m^3)": 1200.0}
ATM = 101_325.0


@contextlib.contextmanager
def material(rho):
    old = spk.RHO_SPIKE
    spk.RHO_SPIKE = rho
    try:
        yield
    finally:
        spk.RHO_SPIKE = old


# ------------------------------------------------------------------ explanations
INFO = {
    "n_sp": ("number of spikes", "More spikes add drag area (slower dive) and weight. Heavy spikes make the vehicle sink faster and need more piston travel to get back to neutral."),
    "L_mm": ("spike length", "Longer spikes reach farther into the flow, adding drag area and some weight."),
    "t_mm": ("spike thickness", "Thicker spikes have more frontal area (more drag) and far more mass, because mass grows with thickness squared."),
    "ang": ("spike angle", "0 degrees lies along the flow (almost no drag). 90 degrees sticks straight out (maximum drag)."),
    "curv": ("curvature", "Curved spikes shed the flow better: up to 25 percent less drag per spike."),
    "alt": ("alternating pattern", "Alternating the tilt direction reduces wake interference: about 10 percent less spike drag."),
    "rho": ("spike material", "Denser spikes add weight. The vehicle sinks faster and the piston must travel farther to return to neutral buoyancy."),
    "P0": ("initial gas pressure", "Higher-pressure gas pushes back harder. It helps the piston extend at depth but costs energy to compress near the surface."),
    "V0": ("gas volume", "More gas volume makes a softer gas spring: pressure changes less as the piston moves."),
    "UA": ("heat transfer", "High UA lets heat escape, so the gas stays near the water temperature (isothermal). UA = 0 traps the heat (adiabatic), so the gas heats up when compressed."),
    "stroke": ("dive stroke", "A deeper (more negative) stroke displaces less water, so the vehicle sinks faster but costs more energy to bring back to neutral."),
    "margin": ("switch distance", "How early the controller stops diving and starts holding depth."),
    "target": ("target depth", "Deeper targets mean higher water pressure, which makes pushing the piston out more expensive."),
    "d_mm": ("vehicle diameter", "A bigger hull displaces more water and has more drag area."),
    "m_g": ("vehicle mass", "A heavier vehicle needs the piston to displace more water to reach neutral buoyancy."),
    "z0": ("start depth", "The start depth sets the initial water pressure and how far the vehicle has to travel."),
    "shape": ("hull shape", "Same displaced volume, different drag: the compact capsule is streamlined (low Cd), the sphere is in between, and the torpedo moves broadside when it rises or sinks, so its drag is highest."),
    "pattern": ("spike pattern", "Clusters, polygon groups (triangle to octagon), the equator belt and the polar caps put spikes close together. Close spikes shield each other, so each one adds less drag, and there is bare hull between groups."),
    "strategy": ("operation", "Dive then hold, a depth-hold controller, or a fixed piston command."),
}


def pretty(k, v):
    if k == "rho":
        return {7800.0: "steel", 2700.0: "aluminum", 1200.0: "plastic"}.get(v, str(v))
    if k == "alt":
        return "on" if v else "off"
    return f"{v:g}" if isinstance(v, (int, float, np.floating)) else str(v)


def diff_text(pa, pb, keys=None):
    out = []
    for k in (keys or INFO):
        if k in pa and k in pb and pa[k] != pb[k]:
            name, why = INFO[k]
            out.append(f"**{name.capitalize()}**: {pretty(k, pa[k])} \u2192 {pretty(k, pb[k])}. {why}")
    return out


# ------------------------------------------------------------------ model glue
def build(p):
    veh = Vehicle(diameter=p["d_mm"] / 1000.0, mass=p["m_g"] / 1000.0, shape=p.get("shape", "sphere"))
    sp = SpikeConfig(n_spikes=p["n_sp"], length=p["L_mm"] / 1000.0, thickness=p["t_mm"] / 1000.0,
                     angle_deg=float(p["ang"]), curvature=p["curv"], alternating=p["alt"],
                     hull_area=veh.hull_area, pattern=p.get("pattern", "uniform"),
                     cluster_size=p.get("csize", 5), cluster_radius=p.get("crad", 6.0) / 1000.0)
    gas = GasConfig(P0=p["P0"] * ATM, V0=p["V0"] * 1e-6, UA=p["UA"])
    return veh, sp, gas


def make_cmd(p, veh, sp):
    if p["strategy"] == "Depth hold (PD)":
        return depth_hold(veh, sp, p["target"])
    if p["strategy"] == "Dive then hold":
        return dive_strategy(veh, sp, p["target"], p["stroke"] * 1e-6, p["margin"])
    return lambda t, z, v, dV: p["stroke"] * 1e-6


def run_case(p):
    veh, sp, gas = build(p)
    with material(p["rho"]):
        res = simulate(veh, sp, make_cmd(p, veh, sp), gas=gas, z0=p["z0"], t_end=float(p["t_end"]))
        extra = dict(m_spk=spike_mass(sp), cda_spk=spike_drag_area(sp), dVn=neutral_dV(veh, sp))
    sc = score(res, p["target"])
    summ = dict(t_reach=sc["t_reach"], E=sc["E"], overshoot=max(sc["max_overshoot"], 0.0),
                vmax=float(res["v"].max()), amax=float(np.abs(res["a"]).max()),
                Tmax=float(res["Tg"].max() - 273.15), Pmax=float(res["Pg"].max() / ATM),
                z_final=float(res["z"][-1]), cda_spk=extra["cda_spk"],
                m_spk=extra["m_spk"] * 1000.0, dVn=extra["dVn"] * 1e6)
    return res, summ


KEYS = ["z", "v", "a", "dV", "E", "Tg", "Pg", "Vg", "Fb", "W", "Fd", "Pamb", "V_disp", "U", "Wact", "Wg", "Q"]


def resample(res, n=400):
    tt = np.linspace(res["t"][0], res["t"][-1], n)
    d = {"t": tt}
    for k in KEYS:
        d[k] = np.interp(tt, res["t"], res[k])
    d["m_gas"] = res["m_gas"]
    return d


# ------------------------------------------------------------------ sidebar
st.sidebar.title("AUV Buoyancy Lab")
mode = st.sidebar.radio("Mode", ["Free-Play", "Mission"])
P = {}
with st.sidebar.expander("Vehicle", expanded=False):
    P["shape"] = st.selectbox("Hull shape (same volume)", list(SHAPES), index=0,
                              format_func=lambda s: {"sphere": "Sphere", "capsule": "Compact capsule",
                                                     "torpedo": "Torpedo"}[s])
    P["d_mm"] = st.slider("Diameter (mm)", 40, 150, 73)
    P["m_g"] = st.slider("Mass (g)", 100, 500, 200)
with st.sidebar.expander("Spikes", expanded=True):
    by = st.radio("Define spike amount by", ["Number", "Density (per m^2)"], horizontal=True)
    _hull = Vehicle(diameter=P["d_mm"] / 1000.0).hull_area
    if by == "Number":
        P["n_sp"] = st.slider("Number of spikes", 0, 500, 100)
    else:
        dens = st.slider("Density (spikes/m^2)", 0, 30000, 6000, step=100)
        P["n_sp"] = int(round(dens * _hull))
    P["pattern"] = st.selectbox("Spike pattern", list(PATTERNS), format_func=lambda s: PATTERNS[s])
    P["csize"], P["crad"] = 5, 6.0
    if P["pattern"] not in ("uniform", "equator", "poles"):
        if P["pattern"] == "clusters":
            P["csize"] = st.slider("Spikes per cluster", 2, 12, 6)
        P["crad"] = st.slider("Cluster footprint radius (mm)", 2.0, 15.0, 6.0, 0.5)
    P["L_mm"] = st.slider("Spike length (mm)", 1.0, 30.0, 10.0, 0.5)
    P["t_mm"] = st.slider("Spike thickness (mm)", 0.2, 5.0, 1.0, 0.1)
    P["ang"] = st.slider("Angle from flow (deg)", 0, 90, 45)
    P["curv"] = st.slider("Curvature (0 straight, 1 fully curved)", 0.0, 1.0, 0.0, 0.05)
    P["alt"] = st.checkbox("Alternating pattern", value=False)
    mat = st.selectbox("Spike material", list(MATERIALS), index=0)
    P["rho"] = MATERIALS[mat]
with st.sidebar.expander("Gas in the cylinder", expanded=False):
    P["P0"] = st.slider("Initial gas pressure (atm)", 0.5, 5.0, 1.0, 0.1)
    P["V0"] = st.slider("Gas volume at piston mid-position (cm^3)", 40, 200, 60)
    P["UA"] = st.slider("Heat transfer UA (W/K): 0 = adiabatic, large = isothermal", 0.0, 5.0, 0.05, 0.01)
st.sidebar.markdown("---")
budget = st.sidebar.slider("Energy budget (J)", 2.0, 60.0, 15.0, 0.5)
if mode == "Free-Play":
    P["strategy"] = st.sidebar.selectbox("Operation", ["Dive then hold", "Depth hold (PD)", "Manual piston"])
    scen = st.sidebar.selectbox("Start scenario", ["Near surface (2 m)", "Mid-water (25 m)",
                                                   "Deep water (60 m)", "Custom"])
    P["z0"] = {"Near surface (2 m)": 2.0, "Mid-water (25 m)": 25.0, "Deep water (60 m)": 60.0}.get(scen) \
        or st.sidebar.slider("Start depth (m)", 2.0, 70.0, 2.0, 0.5)
    P["target"] = st.sidebar.slider("Target depth (m)", 5.0, 80.0, 50.0, 1.0)
    P["t_end"] = st.sidebar.slider("Duration (s)", 30, 600, 300, 10)
    P["stroke"] = st.sidebar.slider("Dive piston stroke (cm^3)", -30.0, 30.0, -12.0, 0.5)
    P["margin"] = st.sidebar.slider("Switch to hold within (m)", 1.0, 20.0, 5.0, 0.5)
else:
    st.sidebar.markdown("**Mission: reach the target depth within the time limit using minimum energy**")
    P["strategy"], P["z0"], P["t_end"] = "Dive then hold", 2.0, 600
    P["target"] = st.sidebar.slider("Target depth (m)", 20.0, 80.0, 50.0, 1.0)
    limit = st.sidebar.slider("Time limit (s)", 60, 400, 200, 10)
    P["stroke"] = st.sidebar.slider("Dive piston stroke (cm^3)", -30.0, -2.0, -12.0, 0.5)
    P["margin"] = st.sidebar.slider("Switch to hold within (m)", 1.0, 20.0, 5.0, 0.5)

ss = st.session_state
for key, val in [("res", None), ("playing", False), ("idx", 0), ("prev", None), ("cur", None),
                 ("cmp", None)]:
    ss.setdefault(key, val)


# ------------------------------------------------------------------ drawing helpers
def spike_segments(p, R=1.0, n_max=40):
    n = min(p["n_sp"], n_max)
    xs, ys = [], []
    if n == 0:
        return xs, ys
    a = np.radians(p["ang"])
    Lu = (p["L_mm"] / (p["d_mm"] / 2.0)) * R
    for k in range(n):
        tk = 2 * np.pi * (k + 0.5) / n
        px, py = R * np.cos(tk), R * np.sin(tk)
        s = 1.0 if np.cos(tk) >= 0 else -1.0
        if p["alt"] and k % 2 == 1:
            s = -s
        u = 1.0 if np.sin(tk) >= 0 else -1.0
        dx, dy = s * np.sin(a), u * np.cos(a)
        nx, ny = -dy, dx
        for j in range(6):
            t = j / 5.0
            xs.append(px + dx * Lu * t + nx * Lu * p["curv"] * 0.35 * t * t)
            ys.append(py + dy * Lu * t + ny * Lu * p["curv"] * 0.35 * t * t)
        xs.append(None)
        ys.append(None)
    return xs, ys


def draw_hull(fig, p, xref, yref, row, col, cutaway=None, px_per_unit=110):
    fig.add_shape(type="circle", xref=xref, yref=yref, x0=-1, y0=-1, x1=1, y1=1,
                  fillcolor="rgba(120,130,145,0.55)", line=dict(color="#cfd6df", width=3),
                  row=row, col=col)
    xs, ys = spike_segments(p)
    w = max(1.6, p["t_mm"] / p["d_mm"] * 2 * px_per_unit)
    if xs:
        fig.add_trace(go.Scatter(x=xs, y=ys, mode="lines", line=dict(color="#e6ebf2", width=w),
                                 hoverinfo="skip", showlegend=False), row=row, col=col)
    if cutaway:
        xp, pr, label_col = cutaway
        fig.add_shape(type="rect", xref=xref, yref=yref, x0=-0.62, x1=0.62, y0=-0.2, y1=0.2,
                      fillcolor="rgba(20,25,35,0.85)", line=dict(color="#aab", width=2), row=row, col=col)
        gx = -0.62 + 1.24 * xp
        fig.add_shape(type="rect", xref=xref, yref=yref, x0=-0.62, x1=gx, y0=-0.2, y1=0.2,
                      fillcolor=f"rgba(255,{int(200 - 150 * pr)},60,{0.4 + 0.5 * pr})", line_width=0,
                      row=row, col=col)
        fig.add_shape(type="rect", xref=xref, yref=yref, x0=gx, x1=gx + 0.05, y0=-0.26, y1=0.26,
                      fillcolor="white", line_width=0, row=row, col=col)
        fig.add_shape(type="rect", xref=xref, yref=yref, x0=0.66, x1=0.9, y0=-0.12, y1=0.12,
                      fillcolor=label_col, line=dict(color="white", width=1), row=row, col=col)
        fig.add_annotation(x=0.78, y=-0.3, xref=xref, yref=yref, text="motor", showarrow=False,
                           font=dict(size=10, color="white"))


def arrow(fig, xref, yref, x, y, ax_, ay_, color, text):
    fig.add_annotation(x=x, y=y, ax=ax_, ay=ay_, xref=xref, yref=yref, axref=xref, ayref=yref,
                       showarrow=True, arrowhead=3, arrowwidth=4, arrowcolor=color, text="")
    fig.add_annotation(x=x, y=y, xref=xref, yref=yref, text=text, showarrow=False,
                       font=dict(size=12, color=color), yshift=-14 if y > ay_ else 14)


RNG = np.random.default_rng(7)
PX, PY, PPH = RNG.random(70), RNG.random(70), RNG.random(70) * 6.28


def scene(d, i, p, target, gas_V0):
    zmax = max(float(d["z"].max()) * 1.1, target * 1.1, 10.0)
    fig = make_subplots(rows=1, cols=4, column_widths=[0.15, 0.33, 0.37, 0.15], horizontal_spacing=0.03,
                        subplot_titles=("Water column", "AUV cutaway + forces", "Piston-cylinder gas", "Displaced water"))
    # panel 1: water column with depth shading
    for k in range(10):
        fig.add_shape(type="rect", x0=-1, x1=1, y0=zmax * k / 10, y1=zmax * (k + 1) / 10,
                      fillcolor=f"rgba(20,90,180,{0.05 + 0.05 * k})", line_width=0, row=1, col=1)
    fig.add_hline(y=target, line_dash="dash", line_color=YEL, row=1, col=1)
    fig.add_trace(go.Scatter(x=[0], y=[d["z"][i]], mode="markers",
                             marker=dict(size=26, color="#9aa4b2", line=dict(width=3, color="white")),
                             showlegend=False, hoverinfo="skip"), row=1, col=1)
    fig.add_annotation(x=0.95, y=d["z"][i], xref="x", yref="y", xanchor="right", yanchor="bottom",
                       text=f"{d['Pamb'][i] / ATM:.2f} atm", showarrow=False, font=dict(size=12, color="white"))
    fig.update_xaxes(range=[-1, 1], visible=False, row=1, col=1)
    fig.update_yaxes(range=[zmax, -1], title="depth (m)", row=1, col=1)
    # panel 2: cutaway + forces
    Vg = d["Vg"][i]
    Vmin, Vmax = gas_V0 - 30e-6, gas_V0 + 30e-6
    xp = (Vg - Vmin) / (Vmax - Vmin)
    pr = min(1.0, max(0.0, (d["Pg"][i] / ATM - 0.5) / 6.0))
    dE = d["E"][min(i + 1, len(d["E"]) - 1)] - d["E"][max(i - 1, 0)]
    draw_hull(fig, p, "x2", "y2", 1, 2, cutaway=(xp, pr, GREEN if dE > 1e-6 else "#556"))
    W = d["W"][i]
    sc = 1.1
    arrow(fig, "x2", "y2", 0, sc * d["Fb"][i] / W, 0, 0, GREEN, f"buoyancy {d['Fb'][i]:.2f} N")
    arrow(fig, "x2", "y2", 0, -sc * 1.0, 0, 0, RED, f"weight {W:.2f} N")
    if abs(d["Fd"][i]) > 0.01:
        sgn = 1.0 if d["Fd"][i] > 0 else -1.0
        arrow(fig, "x2", "y2", 1.55, sgn * sc * abs(d["Fd"][i]) / W, 1.55, 0, ORANGE,
              f"drag {abs(d['Fd'][i]):.2f} N")
    fig.update_xaxes(range=[-2.2, 2.2], visible=False, row=1, col=2)
    fig.update_yaxes(range=[-2.2, 2.2], visible=False, scaleanchor="x2", scaleratio=1, row=1, col=2)
    # panel 3: piston-cylinder with gas particles
    fig.add_shape(type="rect", x0=0, x1=10, y0=0.2, y1=0.8, line=dict(width=3, color="#cfd6df"), row=1, col=3)
    xpp = 10.0 * xp
    fig.add_shape(type="rect", x0=0, x1=xpp, y0=0.2, y1=0.8,
                  fillcolor=f"rgba(255,{int(200 - 150 * pr)},60,{0.25 + 0.4 * pr})", line_width=0, row=1, col=3)
    fig.add_shape(type="rect", x0=xpp, x1=xpp + 0.3, y0=0.12, y1=0.88, fillcolor="white", line_width=0, row=1, col=3)
    fig.add_shape(type="line", x0=xpp + 0.3, x1=11.4, y0=0.5, y1=0.5, line=dict(width=5, color="#cfd6df"), row=1, col=3)
    fig.add_shape(type="rect", x0=11.4, x1=12.6, y0=0.35, y1=0.65, fillcolor=GREEN if dE > 1e-6 else "#556",
                  line=dict(color="white", width=1), row=1, col=3)
    fig.add_annotation(x=12.0, y=0.25, xref="x3", yref="y3", text="motor", showarrow=False, font=dict(size=11))
    Tn = (d["Tg"][i] - 293.15) / 60.0
    jitter = 0.07 * np.sin(1.3 * i + PPH)
    gx = 0.08 + PX * max(xpp - 0.2, 0.1) + jitter * min(1.0, xpp)
    gy = 0.25 + 0.5 * PY + 0.03 * np.cos(1.1 * i + PPH)
    fig.add_trace(go.Scatter(x=gx, y=gy, mode="markers", showlegend=False, hoverinfo="skip",
                             marker=dict(size=7, color=[min(1, max(0, Tn))] * len(gx), cmin=0, cmax=1,
                                         colorscale=[[0, "#6ec6ff"], [1, "#ff5c33"]])), row=1, col=3)
    dd = d["dV"][min(i + 1, len(d["dV"]) - 1)] - d["dV"][max(i - 1, 0)]
    state = "COMPRESSING" if dd < -1e-9 else ("EXPANDING" if dd > 1e-9 else "HOLDING")
    fig.add_annotation(x=5.0, y=1.0, xref="x3", yref="y3", showarrow=False, font=dict(size=14, color=YEL),
                       text=f"<b>{state}</b>")
    fig.add_annotation(x=5.0, y=0.08, xref="x3", yref="y3", showarrow=False, font=dict(size=12),
                       text=f"gas {d['Pg'][i] / ATM:.2f} atm | {d['Tg'][i] - 273.15:.1f} C | {Vg * 1e6:.0f} cm\u00b3")
    arrow(fig, "x3", "y3", xpp + 0.3, 0.5, xpp + 2.2, 0.5, BLUE, "")
    fig.add_annotation(x=xpp + 1.4, y=0.93, xref="x3", yref="y3", showarrow=False, font=dict(size=11, color=BLUE),
                       text=f"water {d['Pamb'][i] / ATM:.2f} atm")
    fig.update_xaxes(range=[-0.3, 13], visible=False, row=1, col=3)
    fig.update_yaxes(range=[0, 1.1], visible=False, row=1, col=3)
    # panel 4: beaker (Archimedes)
    Vd = d["V_disp"][i]
    Vb = Vd - d["dV"][i]
    lo, hi = Vb - 33e-6, Vb + 33e-6
    frac = (Vd - lo) / (hi - lo)
    neutral = (W / (hs.RHO_SW * hs.G) - lo) / (hi - lo)
    fig.add_shape(type="rect", x0=0.15, x1=0.85, y0=0.1, y1=0.1 + 0.8 * frac, fillcolor="rgba(30,120,220,0.6)",
                  line_width=0, row=1, col=4)
    fig.add_shape(type="rect", x0=0.15, x1=0.85, y0=0.1, y1=0.9, line=dict(color="#cfd6df", width=3), row=1, col=4)
    fig.add_shape(type="line", x0=0.05, x1=0.95, y0=0.1 + 0.8 * neutral, y1=0.1 + 0.8 * neutral,
                  line=dict(color=YEL, dash="dash", width=2), row=1, col=4)
    fig.add_annotation(x=0.5, y=0.1 + 0.8 * neutral, xref="x4", yref="y4", yshift=10, showarrow=False,
                       text="neutral", font=dict(size=10, color=YEL))
    fig.add_annotation(x=0.5, y=0.02, xref="x4", yref="y4", showarrow=False, font=dict(size=11),
                       text=f"{Vd * 1e6:.1f} cm\u00b3 = {Vd * hs.RHO_SW * 1000:.0f} g water")
    fig.add_annotation(x=0.5, y=0.95, xref="x4", yref="y4", showarrow=False, font=dict(size=11, color=GREEN),
                       text=f"F = \u03c1gV = {d['Fb'][i]:.2f} N")
    fig.update_xaxes(range=[0, 1], visible=False, row=1, col=4)
    fig.update_yaxes(range=[0, 1.02], visible=False, row=1, col=4)
    fig.update_layout(height=520, margin=dict(l=10, r=10, t=40, b=10))
    return fig


def line_fig(t, series, title, ytitle, i=None, height=380, xtitle="time (s)", invert=False):
    f = go.Figure()
    for name, y, color in series:
        f.add_trace(go.Scatter(x=t, y=y, name=name, line=dict(color=color, width=2.6)))
        if i is not None:
            f.add_trace(go.Scatter(x=[t[i]], y=[y[i]], mode="markers", showlegend=False,
                                   marker=dict(size=12, color=color, line=dict(width=2, color="white"))))
    f.update_layout(title=title, height=height, margin=dict(l=10, r=10, t=50, b=10), xaxis_title=xtitle,
                    yaxis_title=ytitle, legend=dict(orientation="h", y=-0.22))
    if invert:
        f.update_yaxes(autorange="reversed")
    return f


def pv_fig(d, i=None, height=380, extra=None):
    V = d["Vg"] * 1e6
    Pg = d["Pg"] / ATM
    P0, V0 = Pg[0], V[0]
    Vr = np.linspace(max(V.min() * 0.9, 1), V.max() * 1.1, 120)
    f = go.Figure()
    f.add_trace(go.Scatter(x=Vr, y=P0 * V0 / Vr, name="isotherm (PV = const)", line=dict(color=GRAY, dash="dot")))
    f.add_trace(go.Scatter(x=Vr, y=P0 * (V0 / Vr) ** th.GAMMA, name="adiabat (PV^\u03b3 = const)", line=dict(color=GRAY, dash="dash")))
    f.add_trace(go.Scatter(x=V, y=Pg, name="simulated gas", line=dict(color=BLUE, width=3)))
    if extra is not None:
        f.add_trace(go.Scatter(x=extra["Vg"] * 1e6, y=extra["Pg"] / ATM, name="case B", line=dict(color=ORANGE, width=3)))
    if i is not None:
        f.add_trace(go.Scatter(x=[V[i]], y=[Pg[i]], mode="markers", showlegend=False,
                               marker=dict(size=13, color=RED, line=dict(width=2, color="white"))))
    f.update_layout(title="Gas P\u2013V diagram (simulation vs ideal curves)", height=height,
                    xaxis_title="gas volume (cm\u00b3)", yaxis_title="gas pressure (atm)",
                    margin=dict(l=10, r=10, t=50, b=10), legend=dict(orientation="h", y=-0.25))
    return f


def show(fig, key):
    fig.update_layout(font=dict(family="Inter, Segoe UI, Arial, sans-serif"), title_font=dict(family="Poppins, Inter, Arial, sans-serif"))
    st.plotly_chart(fig, width="stretch", key=key)


def fmt_t(x):
    return "not reached" if x is None else f"{x:.0f} s"


# ------------------------------------------------------------------ paint (Hangar) - read before the engine params are built
PAINT_DEFAULT = {"name": "AUV-1", "hull": "#9aa6b5", "accent": "#ff9a3c", "spikes": "#c8d3e0", "light": "#7be0ff", "stripe": "stripe"}
for _k, _v in PAINT_DEFAULT.items():
    st.session_state.setdefault("paint_" + _k, _v)
PAINT = {k: st.session_state["paint_" + k] for k in PAINT_DEFAULT}
# ------------------------------------------------------------------ tabs
hc1, hc2 = st.columns([1, 9], vertical_alignment="center")
hc1.image(str(ASSETS / "logo.png"), width=84)
hc2.markdown('<div class="hero"><h1>AUV Buoyancy Virtual Lab</h1>'
             '<p>Piston-cylinder buoyancy engine for an underwater vehicle: gas, pressure, drag, and energy</p></div>',
             unsafe_allow_html=True)


def _fish(col, y, dur, delay, scale=1.0):
    return (f'<svg style="top:{y}px;animation-duration:{dur}s;animation-delay:-{delay}s" width="{int(44 * scale)}" height="{int(26 * scale)}" viewBox="0 0 44 26">'
            f'<path d="M3 13 L13 3 L13 23 Z" fill="{col}"/><ellipse cx="25" cy="13" rx="17" ry="10" fill="{col}"/>'
            f'<ellipse cx="22" cy="9" rx="8" ry="3" fill="#fff" opacity="0.28"/>'
            f'<circle cx="34" cy="11" r="3.2" fill="#fff"/><circle cx="35" cy="11" r="1.6" fill="#10233f"/></svg>')


st.markdown('<div class="swim">' + _fish("#ffb347", 6, 26, 3) + _fish("#ff7aa8", 22, 34, 14, 0.8) + _fish("#7be0c3", 2, 42, 25, 1.1) + _fish("#8fb8ff", 18, 30, 9, 0.7)
            + '</div><div class="wave"></div>', unsafe_allow_html=True)
_t = st.tabs(["\U0001F3AE Pilot Game", "\U0001F3A8 Hangar", "\U0001F30A Live Lab", "\U0001F4CA Mission & Analysis", "\u2696\uFE0F Compare", "\U0001F52C Physics Lab", "\U0001F41A Hull & Spikes"])
tabs = [_t[0], _t[2], _t[3], _t[4], _t[5], _t[6], _t[1]]       # keep the original indices; Hangar is tabs[6]

# ============================================================ PILOT GAME + LIVE LAB
veh0, sp0, gas0 = build(P)
with material(P["rho"]):
    ENG = engine_params(veh0, sp0, gas0, paint=PAINT)
    DS = dive_summary(veh0, sp0, gas0)


def embed(mode, height, params=None, data=None):
    html = build_html(params or ENG, mode, data)
    if hasattr(st, "iframe"):
        st.iframe(html, height=height)          # newer Streamlit
    else:
        components.html(html, height=height, scrolling=False)


if not DS["reachable"]:
    st.warning(f"With this hull, spikes and mass, neutral buoyancy needs the piston at {DS['neutral_cm3']:.1f} cm\u00b3, "
               "outside its \u00b130 cm\u00b3 stroke. The vehicle cannot hover: reduce spike mass or vehicle mass.")

with tabs[0]:
    st.markdown("**Pilot the AUV through the rock gates.** The sub moves forward by itself. **You control depth only with the piston**: "
                "extend it (\u2191 / W) to displace more water and rise, retract it (\u2193 / S) to sink, SPACE returns it to neutral. "
                "Click the game once so it receives your keyboard. New here? Start with the **Tutorial** level (or the \u2753 How to play button). "
                "Collect pearls for combo points and race the **AI ghost** for the lowest energy use. Your hull, spikes, gas and paint settings are used.")
    embed("game", 1210)
    st.caption(f"Your vehicle: terminal speed {DS['sink_speed']:.2f} m/s sinking and {DS['rise_speed']:.2f} m/s rising with the piston fully "
               f"in/out. Spike drag area is {DS['spike_cda_cm2']:.2f} cm\u00b2 against {DS['hull_cda_cm2']:.2f} cm\u00b2 for the bare hull. "
               "Gates are scaled up for play (the real vehicle is 7 cm); the levels with a green check can be completed by an autopilot with your vehicle.")

with tabs[1]:
    st.markdown("**Live lab:** fly the vehicle yourself or switch on the depth-hold controller. Watch the water pressure rise with depth, "
                "the gas compress in the cylinder, buoyancy follow the displaced-water volume, and the P\u2013V point move with the piston.")
    embed("lab", 850)

# ============================================================ MISSION & ANALYSIS
with tabs[2]:
    c1, c2, c4 = st.columns([1, 1, 2])
    if c1.button("Run / Reset", type="primary"):
        with st.spinner("Simulating..."):
            ss.prev = ss.cur
            res, summ = run_case(P)
            ss.res, ss.disp, ss.summ = res, resample(res), summ
            ss.cur = dict(p=dict(P), summ=summ)
            ss.cfg_used = dict(target=P["target"], mode=mode, limit=(limit if mode == "Mission" else None))
            ss.gas_V0 = P["V0"] * 1e-6
            ss.p_used = dict(P)
            with material(P["rho"]):
                ss.eng_used = engine_params(*build(P))
            ss.idx, ss.playing = len(ss.disp["t"]) - 1, False
    if mode == "Mission" and c4.button("Find best stroke"):
        best = None
        with st.spinner("Sweeping dive strokes..."):
            for s_cc in np.arange(-30.0, -1.0, 1.0):
                q = dict(P, stroke=float(s_cc))
                _, sm = run_case(q)
                if sm["t_reach"] is not None and sm["t_reach"] <= limit and (best is None or sm["E"] < best[2]):
                    best = (s_cc, sm["t_reach"], sm["E"])
        if best:
            st.info(f"Best stroke under the {limit} s limit: {best[0]:.0f} cm^3 -> {best[1]:.0f} s, "
                    f"{best[2]:.2f} J. Set the stroke slider to this value.")
        else:
            st.warning("No stroke meets the time limit. Raise the limit or change the spikes or gas.")

    if ss.res is None:
        st.info("Set your parameters in the sidebar, then press **Run / Reset**.")
    else:
        res, d = ss.res, ss.disp
        n = len(d["t"])
        rdata = {k: [float(x) for x in d[k]] for k in KEYS + ["t"]}
        rdata["target"] = float(ss.cfg_used["target"])
        embed("replay", 700, params=ss.eng_used, data=rdata)
        i = st.slider("Scrub time for the numbers and graphs below", 0, n - 1, key="idx")
        m1, m2, m3, m4, m5, m6 = st.columns(6)
        m1.metric("Time", f"{d['t'][i]:.1f} s")
        m2.metric("Depth", f"{d['z'][i]:.2f} m")
        m3.metric("Velocity", f"{d['v'][i]:.3f} m/s")
        m4.metric("Acceleration", f"{d['a'][i]:.3f} m/s\u00b2")
        m5.metric("Water pressure", f"{d['Pamb'][i] / ATM:.2f} atm")
        m6.metric("Gas P / T", f"{d['Pg'][i] / ATM:.2f} atm / {d['Tg'][i] - 273.15:.0f} C")
        used = float(d["E"][i])
        st.progress(min(1.0, used / budget), text=f"Energy used: {used:.2f} J of a {budget:.1f} J budget")
        if used > budget:
            st.error("Energy budget exceeded.")

        if ss.prev is not None:
            ch = diff_text(ss.prev["p"], ss.cur["p"])
            if ch:
                a_, b_ = ss.prev["summ"], ss.cur["summ"]
                with st.expander("What changed since your last run?", expanded=True):
                    for line in ch:
                        st.markdown("- " + line)
                    st.markdown(
                        f"**Result:** time to target {fmt_t(a_['t_reach'])} \u2192 {fmt_t(b_['t_reach'])}, "
                        f"energy {a_['E']:.2f} J \u2192 {b_['E']:.2f} J, "
                        f"peak speed {a_['vmax']:.3f} \u2192 {b_['vmax']:.3f} m/s, "
                        f"peak gas temperature {a_['Tmax']:.0f} \u2192 {b_['Tmax']:.0f} C.")

        if ss.playing:
            st.caption("Full graphs appear when you pause. Live values are shown above.")
        else:
            t = d["t"]
            gl, gr = st.columns(2)
            with gl:
                show(line_fig(t, [("depth", d["z"], BLUE)], "Depth", "depth (m)", i, invert=True), "g_depth")
                show(line_fig(t, [("acceleration", d["a"], ORANGE)], "Acceleration", "m/s\u00b2", i), "g_acc")
                show(line_fig(t, [("gas pressure", d["Pg"] / ATM, BLUE), ("water pressure", d["Pamb"] / ATM, GREEN)],
                              "Gas vs water pressure", "atm", i), "g_press")
                show(line_fig(t, [("energy", d["E"], YEL)], "Energy used", "J", i), "g_energy")
            with gr:
                show(line_fig(t, [("velocity", d["v"], GREEN)], "Velocity", "m/s", i), "g_vel")
                show(line_fig(t, [("piston", d["dV"] * 1e6, BLUE)], "Piston displacement", "cm\u00b3", i), "g_piston")
                show(pv_fig(d, i), "g_pv")
                show(line_fig(t, [("gas temperature", d["Tg"] - 273.15, RED)], "Gas temperature", "\u00b0C", i), "g_temp")

            st.subheader("Performance feedback")
            sc = score(res, ss.cfg_used["target"])
            sm = ss.summ
            f1, f2, f3, f4 = st.columns(4)
            f1.metric("Total energy", f"{sc['E']:.2f} J")
            f2.metric("Time within \u00b10.5 m of target", fmt_t(sc["t_reach"]))
            f3.metric("Overshoot", f"{sm['overshoot']:.2f} m")
            dU = res["m_gas"] * th.CV * (res["Tg"][-1] - ss.p_used.get("T0", 293.15))
            f4.metric("Peak acceleration", f"{sm['amax']:.3f} m/s\u00b2")
            if ss.cfg_used["mode"] == "Mission":
                lim = ss.cfg_used["limit"]
                if sc["t_reach"] is not None and sc["t_reach"] <= lim:
                    st.success(f"MISSION COMPLETE: reached {ss.cfg_used['target']:.0f} m in {sc['t_reach']:.0f} s "
                               f"(limit {lim} s) using {sc['E']:.2f} J.")
                else:
                    st.error(f"MISSION NOT MET: target {ss.cfg_used['target']:.0f} m within {lim} s. "
                             "Try a deeper stroke or a larger switch distance.")
            if res["z"].max() > 100:
                st.warning("Operating limit exceeded: depth over 100 m.")
            if res["Pg"].max() > 10 * ATM:
                st.warning("Operating limit exceeded: gas pressure over 10 atm.")
            if res["Tg"].max() > 373.15:
                st.warning("Gas temperature exceeded 100 C (strong compression with low heat transfer).")

# ============================================================ COMPARE
with tabs[3]:
    st.markdown("**Case A** is whatever is set in the sidebar. Choose what is different in **Case B**, then run both.")
    b1, b2, b3, b4 = st.columns(4)
    B = dict(P)
    B["n_sp"] = b1.slider("B: number of spikes", 0, 500, P["n_sp"], key="b_n")
    B["ang"] = b1.slider("B: angle (deg)", 0, 90, P["ang"], key="b_ang")
    B["L_mm"] = b2.slider("B: spike length (mm)", 1.0, 30.0, P["L_mm"], 0.5, key="b_L")
    B["t_mm"] = b2.slider("B: spike thickness (mm)", 0.2, 5.0, P["t_mm"], 0.1, key="b_t")
    B["curv"] = b3.slider("B: curvature", 0.0, 1.0, P["curv"], 0.05, key="b_c")
    B["alt"] = b3.checkbox("B: alternating", value=P["alt"], key="b_alt")
    bm = b3.selectbox("B: material", list(MATERIALS), index=list(MATERIALS.values()).index(P["rho"]), key="b_mat")
    B["rho"] = MATERIALS[bm]
    B["shape"] = b1.selectbox("B: hull shape", list(SHAPES), index=list(SHAPES).index(P["shape"]), key="b_shape")
    B["pattern"] = b2.selectbox("B: spike pattern", list(PATTERNS), index=list(PATTERNS).index(P["pattern"]),
                                format_func=lambda s: PATTERNS[s], key="b_pat")
    B["UA"] = b4.slider("B: heat transfer UA", 0.0, 5.0, P["UA"], 0.01, key="b_ua")
    B["P0"] = b4.slider("B: gas pressure (atm)", 0.5, 5.0, P["P0"], 0.1, key="b_p0")
    B["stroke"] = b4.slider("B: dive stroke (cm^3)", -30.0, 30.0, P["stroke"], 0.5, key="b_st")
    if st.button("Run comparison", type="primary"):
        with st.spinner("Running both cases..."):
            ra, sa = run_case(P)
            rb, sb = run_case(B)
            ss.cmp = dict(A=(ra, sa, dict(P)), B=(rb, sb, dict(B)), target=P["target"])
    if ss.cmp is None:
        st.info("Press **Run comparison** to simulate A and B side by side.")
    elif ss.playing:
        st.caption("Press Run comparison first.")
    else:
        ra, sa, pa = ss.cmp["A"]
        rb, sb, pb = ss.cmp["B"]
        da, db = resample(ra), resample(rb)
        rows = [
            ("Time to reach target (s)", sa["t_reach"], sb["t_reach"], "low"),
            ("Energy used (J)", sa["E"], sb["E"], "low"),
            ("Overshoot (m)", sa["overshoot"], sb["overshoot"], "low"),
            ("Peak speed (m/s)", sa["vmax"], sb["vmax"], None),
            ("Peak acceleration (m/s^2)", sa["amax"], sb["amax"], None),
            ("Peak gas temperature (C)", sa["Tmax"], sb["Tmax"], None),
            ("Peak gas pressure (atm)", sa["Pmax"], sb["Pmax"], None),
            ("Spike drag area (cm^2)", sa["cda_spk"] * 1e4, sb["cda_spk"] * 1e4, None),
            ("Spike mass (g)", sa["m_spk"], sb["m_spk"], None),
            ("Neutral piston position (cm^3)", sa["dVn"], sb["dVn"], None),
        ]
        tbl = []
        for name, x, y, better in rows:
            if x is None or y is None:
                tbl.append([name, "n/a" if x is None else f"{x:.3f}", "n/a" if y is None else f"{y:.3f}", "", ""])
                continue
            win = ""
            if better == "low" and abs(x - y) > 1e-9:
                win = "A" if x < y else "B"
            tbl.append([name, f"{x:.3f}", f"{y:.3f}", f"{y - x:+.3f}", win])
        st.dataframe(pd.DataFrame(tbl, columns=["Metric", "Case A", "Case B", "B - A", "Better"]),
                     hide_index=True, width="stretch")
        notes = diff_text(pa, pb)
        if notes:
            st.markdown("**What differs, and why it matters**")
            for line in notes:
                st.markdown("- " + line)
        if sa["t_reach"] is not None and sb["t_reach"] is not None:
            dt, de = sb["t_reach"] - sa["t_reach"], sb["E"] - sa["E"]
            st.success(f"Case B is {abs(dt):.0f} s {'slower' if dt > 0 else 'faster'} and uses "
                       f"{abs(de):.2f} J {'more' if de > 0 else 'less'} energy than Case A.")
        cl, cr = st.columns(2)
        t = da["t"]
        def ov(key, scale, title, yt, name, inv=False):
            f = go.Figure()
            f.add_trace(go.Scatter(x=da["t"], y=da[key] * scale, name="Case A", line=dict(color=BLUE, width=2.8)))
            f.add_trace(go.Scatter(x=db["t"], y=db[key] * scale, name="Case B", line=dict(color=ORANGE, width=2.8)))
            f.update_layout(title=title, height=380, xaxis_title="time (s)", yaxis_title=yt,
                            margin=dict(l=10, r=10, t=50, b=10), legend=dict(orientation="h", y=-0.22))
            if inv:
                f.update_yaxes(autorange="reversed")
            show(f, name)
        with cl:
            ov("z", 1, "Depth", "m", "c_z", True)
            ov("a", 1, "Acceleration", "m/s\u00b2", "c_a")
            ov("Pg", 1 / ATM, "Gas pressure", "atm", "c_pg")
            ov("E", 1, "Energy used", "J", "c_e")
        with cr:
            ov("v", 1, "Velocity", "m/s", "c_v")
            ov("dV", 1e6, "Piston displacement", "cm\u00b3", "c_dv")
            show(pv_fig(da, None, extra=db), "c_pv")
            ov("Tg", 1, "Gas temperature (K)", "K", "c_tg")

# ============================================================ PHYSICS LAB
with tabs[4]:
    if ss.res is None:
        st.info("Run a simulation first (Mission & Analysis tab). This tab explains the physics behind it.")
    elif ss.playing:
        st.caption("Physics graphs return when the Simulator animation is paused.")
    else:
        d, i = ss.disp, ss.idx
        t = d["t"]
        st.markdown("Move the time slider in the Mission & Analysis tab to move the red markers.")
        pl, pr_ = st.columns(2)
        with pl:
            zz = np.linspace(0, max(float(d["z"].max()) * 1.2, 60), 100)
            f = go.Figure()
            f.add_trace(go.Scatter(x=zz, y=(hs.P_ATM + hs.RHO_SW * hs.G * zz) / ATM, name="P = P_atm + \u03c1gz",
                                   line=dict(color=BLUE, width=3)))
            f.add_trace(go.Scatter(x=[d["z"][i]], y=[d["Pamb"][i] / ATM], mode="markers", showlegend=False,
                                   marker=dict(size=13, color=RED, line=dict(width=2, color="white"))))
            f.update_layout(title="Water pressure rises about 1 atm every 10 m", height=400,
                            xaxis_title="depth (m)", yaxis_title="pressure (atm)", margin=dict(l=10, r=10, t=50, b=10))
            show(f, "p_depth")
            show(line_fig(t, [("velocity", d["v"], GREEN), ("acceleration", d["a"], ORANGE)],
                          "Velocity and acceleration (smooth, from Newton's second law)", "m/s, m/s\u00b2", i), "p_va")
        with pr_:
            Vd = d["V_disp"] * 1e6
            Vv = np.linspace(Vd.min() * 0.97, Vd.max() * 1.03, 50)
            Wt = float(d["W"][0])
            f = go.Figure()
            f.add_trace(go.Scatter(x=Vv, y=hs.RHO_SW * hs.G * Vv * 1e-6, name="buoyant force F = \u03c1gV",
                                   line=dict(color=GREEN, width=3)))
            f.add_hline(y=Wt, line_dash="dash", line_color=RED, annotation_text="vehicle weight")
            f.add_trace(go.Scatter(x=[Vd[i]], y=[d["Fb"][i]], mode="markers", showlegend=False,
                                   marker=dict(size=13, color=YEL, line=dict(width=2, color="white"))))
            f.update_layout(title="Displaced water volume sets the buoyant force", height=400,
                            xaxis_title="displaced water volume (cm\u00b3)", yaxis_title="force (N)",
                            margin=dict(l=10, r=10, t=50, b=10), legend=dict(orientation="h", y=-0.22))
            show(f, "p_arch")
            show(line_fig(t, [("buoyancy", d["Fb"], GREEN), ("weight", d["W"], RED), ("drag", np.abs(d["Fd"]), ORANGE),
                              ("net (down +)", d["W"] - d["Fb"] - d["Fd"], BLUE)],
                          "Forces on the vehicle", "N", i), "p_forces")
        st.markdown(
            "- **Pressure:** the water pressure on the piston grows with depth, so pushing the piston out gets more expensive the deeper you are.\n"
            "- **Buoyancy:** the piston changes how much water the vehicle displaces. Net force = weight \u2212 buoyancy \u2212 drag, and acceleration = net force / (mass + added mass).\n"
            "- **Gas:** the simulated gas follows the ideal curves: along the isotherm when heat transfer is high, steeper along the adiabat when it is low.")

# ============================================================ HULL & SPIKES
with tabs[5]:
    veh, sp, gas = build(P)
    embed("hull", 855)
    if P["n_sp"] > 64:
        st.caption(f"The picture shows at most 64 of your {P['n_sp']} spikes.")
    right = st.container()
    with right:
        with material(P["rho"]):
            cda_h = veh.cd_smooth * veh.frontal_area
            cda_s = spike_drag_area(sp)
            m_s = spike_mass(sp)
            smooth = SpikeConfig(n_spikes=0, hull_area=veh.hull_area)
            dVn_s, dVn_0 = neutral_dV(veh, sp), neutral_dV(veh, smooth)
            wet = spike_wetted_area(sp)

            def vt(cfg, cda):
                m = veh.mass + spk.spike_mass(cfg)
                Vb = veh.hull_volume + spk.spike_volume(cfg)
                F = m * hs.G - hs.RHO_SW * hs.G * (Vb - 30e-6)
                return float(np.sqrt(max(F, 0) * 2 / (hs.RHO_SW * cda)))
            v_s, v_0 = vt(sp, cda_h + cda_s), vt(smooth, cda_h)
        st.subheader("What your spikes do")
        k1, k2 = st.columns(2)
        k1.metric("Spike drag area", f"{cda_s * 1e4:.2f} cm\u00b2", f"{cda_s / cda_h * 100:.0f}% of the bare hull's")
        k2.metric("Spike weight", f"{m_s * 1000:.1f} g")
        k3, k4 = st.columns(2)
        k3.metric("Neutral piston position", f"{dVn_s * 1e6:.1f} cm\u00b3", f"{(dVn_s - dVn_0) * 1e6:+.1f} vs smooth")
        k4.metric("Fully-retracted sink speed", f"{v_s:.3f} m/s", f"{(v_s / v_0 - 1) * 100:+.0f}% vs smooth")
        st.metric("Added surface area", f"{wet * 1e4:.1f} cm\u00b2")
        f = go.Figure([go.Bar(x=["Bare hull", "Spikes"], y=[cda_h * 1e4, cda_s * 1e4], marker_color=[GRAY, ORANGE])])
        f.update_layout(title="Drag area Cd\u00b7A (cm\u00b2)", height=260, margin=dict(l=10, r=10, t=50, b=10))
        show(f, "hull_bar")
        st.markdown(
            f"- Drag area from spikes is **{cda_s / cda_h * 100:.0f}%** of the hull's, which changes the sink speed by "
            f"**{(v_s / v_0 - 1) * 100:+.0f}%** (drag slows it, spike weight speeds it).\n"
            f"- The spikes weigh **{m_s * 1000:.1f} g**, which moves the neutral piston position by "
            f"**{(dVn_s - dVn_0) * 1e6:+.1f} cm\u00b3**: the piston must travel that much farther to hold depth.")
    st.markdown("---")
    st.subheader("How the spike layout changes performance")
    rows = []
    with material(P["rho"]):
        for pat in PATTERNS:
            cfg = SpikeConfig(n_spikes=P["n_sp"], length=P["L_mm"] / 1000.0, thickness=P["t_mm"] / 1000.0,
                              angle_deg=float(P["ang"]), curvature=P["curv"], alternating=P["alt"],
                              hull_area=veh.hull_area, pattern=pat, cluster_size=P["csize"],
                              cluster_radius=P["crad"] / 1000.0)
            ds = dive_summary(veh, cfg, gas)
            rows.append([PATTERNS[pat], f"{ds['spike_cda_cm2']:.2f}", f"{ds['total_cda_cm2']:.2f}", f"{cfg.coverage * 100:.0f}%",
                         f"{cfg.local_density:,.0f}", f"{ds['sink_speed']:.3f}"])
    st.dataframe(pd.DataFrame(rows, columns=["Pattern", "Spike Cd\u00b7A (cm\u00b2)", "Total Cd\u00b7A (cm\u00b2)",
                                              "Hull covered", "Local density (/m\u00b2)", "Sink speed (m/s)"]),
                 hide_index=True, width="stretch")
    st.markdown("Same number, length, thickness and angle of spikes, laid out nine ways. Packing spikes into clusters or polygon groups raises the *local* "
                "density, so they shield each other and add less drag than the same spikes spread evenly (an engineering approximation; "
                "see the report's assumptions). Yellow outlines in the picture mark each polygon group; the layout gallery in the Hull Studio shows all nine.")
    st.subheader("Hull model")
    up = st.file_uploader("Upload a picture of your 3D hull (optional)", type=["png", "jpg", "jpeg"])
    asset = next(iter(sorted(Path("assets").glob("hull*"))), None) if Path("assets").exists() else None
    if up is not None:
        st.image(up, caption="Uploaded hull model", width=520)
    elif asset is not None:
        st.image(str(asset), caption="3D hull model (assets folder)", width=520)
    else:
        st.info("Add a picture to an assets folder named hull.png, or upload one above.")

# ============================================================ assumptions + playback
with st.expander("Modeling assumptions"):
    st.markdown("""
- Ideal gas, fixed mass in the cylinder (closed system), uniform pressure and temperature
- First law with lumped heat transfer: m cv dT/dt = UA (Tw - T) - P dV/dt (UA = 0 is adiabatic)
- Massless piston: actuator force = (P_ambient - P_gas) x area; no energy recovery, efficiency 0.6
- Hydrostatic pressure with constant seawater density; vehicle is a rigid sphere
- Vertical motion only; quadratic drag with sphere Cd = 0.47 plus a spike drag model; added mass 0.5 x displaced water
- Spike effects use engineering approximations (cross-flow principle, shielding, curvature and alternating factors)
- The spike drawing is schematic (up to 40 spikes shown)
""")

# ============================================================ HANGAR
with tabs[6]:
    st.markdown("**Hangar:** paint and name your vehicle. Colours show up live below and carry over into the Pilot Game, Live Lab and Hull Studio. "
                "Colours are cosmetic; the hull shape, spike pattern and spike count (sidebar) are what change the physics.")
    hc = st.columns([2.2, 1, 1, 1, 1, 1.5])
    hc[0].text_input("Vehicle name", max_chars=16, key="paint_name")
    hc[1].color_picker("Hull", key="paint_hull")
    hc[2].color_picker("Accent / fins", key="paint_accent")
    hc[3].color_picker("Spikes", key="paint_spikes")
    hc[4].color_picker("Lights", key="paint_light")
    hc[5].selectbox("Stripe style", ["stripe", "bands", "dots", "checker", "racing", "none"], key="paint_stripe")
    def apply_preset(vals):
        for k, v in zip(["hull", "accent", "spikes", "light", "stripe"], vals):
            st.session_state["paint_" + k] = v

    presets = {"Sunny submarine": ("#f4b942", "#e94f8a", "#c8d3e0", "#7dffb0", "stripe"), "Deep sea ninja": ("#2b2f3a", "#7b5cff", "#9aa6b5", "#ff4d6d", "racing"),
               "Mint candy": ("#8ff0d0", "#ff8ac2", "#ffffff", "#ffe27a", "bands"), "Coral reef": ("#ff7a59", "#ffd23f", "#ffe0cf", "#4cc3ff", "dots"),
               "Classic navy": ("#34507a", "#e8eef7", "#b8c4d6", "#9be7ff", "checker")}
    pc = st.columns(len(presets))
    for (nm, vals), col in zip(presets.items(), pc):
        col.button(nm, key="pre_" + nm, width="stretch", on_click=apply_preset, args=(vals,))
    embed("hangar", 625)
