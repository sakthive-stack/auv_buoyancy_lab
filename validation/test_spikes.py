from core.vehicle import Vehicle
from core.spikes import SpikeConfig, spike_drag_area, spike_wetted_area, spike_mass

hull = Vehicle().hull_area
base = SpikeConfig(n_spikes=100, hull_area=hull)
print("baseline CdA:", spike_drag_area(base))

for label, cfg in [
    ("angle 15 deg",   SpikeConfig(n_spikes=100, angle_deg=15, hull_area=hull)),
    ("angle 90 deg",   SpikeConfig(n_spikes=100, angle_deg=90, hull_area=hull)),
    ("curved",         SpikeConfig(n_spikes=100, curvature=1.0, hull_area=hull)),
    ("alternating",    SpikeConfig(n_spikes=100, alternating=True, hull_area=hull)),
    ("thicker (2mm)",  SpikeConfig(n_spikes=100, thickness=0.002, hull_area=hull)),
    ("300 spikes",     SpikeConfig(n_spikes=300, hull_area=hull)),
]:
    print(f"{label:16s} CdA = {spike_drag_area(cfg):.8f}  "
          f"wetted = {spike_wetted_area(cfg):.5f}  mass = {spike_mass(cfg):.4f} kg")
