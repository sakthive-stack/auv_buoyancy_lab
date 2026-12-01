"""Hull spike geometry model.

Angle convention: alpha is measured from the FLOW direction.
  alpha = 0   -> spike lies along the flow (lowest drag)
  alpha = 90  -> spike sticks out perpendicular to the flow (highest drag)

ASSUMPTIONS (list these in your report):
  - Each spike is a thin cylinder of base diameter `thickness` and length `length`
  - Cross-flow principle: drag depends on the velocity component normal to the spike
  - Curved spikes reduce Cd by a curvature factor (0 = straight, 1 = fully curved)
  - Alternating pattern reduces wake interference between neighbours
  - Crowding: dense spikes shield each other (shielding factor)
"""
from dataclasses import dataclass
import numpy as np

CD_CYL = 1.0          # cross-flow drag coefficient of a cylinder
RHO_SPIKE = 7800.0    # kg/m^3 (steel); change to your material


@dataclass
class SpikeConfig:
    n_spikes: int = 0              # number of spikes
    length: float = 0.01           # m
    thickness: float = 0.001       # m (base diameter)
    angle_deg: float = 45.0        # degrees from flow direction
    curvature: float = 0.0         # 0 = straight ... 1 = fully curved
    alternating: bool = False      # alternate angle +/- between neighbours
    hull_area: float = 0.0167      # m^2, hull surface area

    @property
    def density(self):
        """Spikes per square metre of hull."""
        return self.n_spikes / self.hull_area

    @classmethod
    def from_density(cls, density, hull_area, **kw):
        """Build a config from spike density instead of a count."""
        return cls(n_spikes=int(round(density * hull_area)),
                   hull_area=hull_area, **kw)


def _shielding(cfg):
    """Crowding factor in (0, 1]: dense spikes shield each other."""
    footprint = cfg.density * cfg.thickness * cfg.length
    return 1.0 / (1.0 + 5.0 * footprint)


def _alternating_factor(cfg):
    return 0.9 if cfg.alternating else 1.0


def spike_drag_area(cfg):
    """Total Cd*A (m^2) contributed by all spikes."""
    if cfg.n_spikes <= 0:
        return 0.0
    a = np.radians(cfg.angle_deg)
    A1 = cfg.thickness * cfg.length * np.sin(a) + (np.pi / 4) * cfg.thickness**2 * np.cos(a)
    cd1 = CD_CYL * np.sin(a) ** 2 * (1.0 - 0.25 * cfg.curvature)
    return cfg.n_spikes * A1 * cd1 * _shielding(cfg) * _alternating_factor(cfg)


def spike_wetted_area(cfg):
    """Extra wetted area (m^2) from spike side surfaces."""
    return cfg.n_spikes * np.pi * cfg.thickness * cfg.length


def spike_volume(cfg):
    """Total solid volume of spikes (m^3)."""
    return cfg.n_spikes * (np.pi / 4) * cfg.thickness**2 * cfg.length


def spike_mass(cfg):
    return spike_volume(cfg) * RHO_SPIKE
