"""Hull spike geometry model.

Angle convention: alpha is measured from the FLOW direction.
  alpha = 0   -> spike lies along the flow (lowest drag)
  alpha = 90  -> spike sticks out perpendicular to the flow (highest drag)

Patterns: "uniform" (evenly spread), "clusters" (groups of `cluster_size` spikes packed
inside a disc of radius `cluster_radius`, bare hull between groups), "octagonal"
(groups of 8 spikes on an octagon of radius `cluster_radius`).

ASSUMPTIONS (list these in your report):
  - Each spike is a thin cylinder of base diameter `thickness` and length `length`
  - Cross-flow principle: drag depends on the velocity component normal to the spike
  - Curved spikes reduce Cd by a curvature factor (0 = straight, 1 = fully curved)
  - Alternating pattern reduces wake interference between neighbours
  - Crowding: spikes shield each other. The shielding uses the LOCAL spike density, which is
    higher inside a cluster than the hull-average density, so clustered spikes add less drag
    per spike than evenly spread ones (an engineering approximation, not a textbook value).
"""
from dataclasses import dataclass
from typing import Optional
import numpy as np

CD_CYL = 1.0          # cross-flow drag coefficient of a cylinder
RHO_SPIKE = 7800.0    # kg/m^3 (steel); may be overridden per config with `rho`


@dataclass
class SpikeConfig:
    n_spikes: int = 0              # number of spikes
    length: float = 0.01           # m
    thickness: float = 0.001       # m (base diameter)
    angle_deg: float = 45.0        # degrees from flow direction
    curvature: float = 0.0         # 0 = straight ... 1 = fully curved
    alternating: bool = False      # alternate angle +/- between neighbours
    hull_area: float = 0.0167      # m^2, hull surface area
    rho: Optional[float] = None    # kg/m^3, spike material (None -> module RHO_SPIKE)
    pattern: str = "uniform"       # uniform | clusters | octagonal
    cluster_size: int = 5          # spikes per cluster (pattern "clusters")
    cluster_radius: float = 0.006  # m, cluster footprint radius

    @property
    def density(self):
        """Spikes per square metre of hull (hull average)."""
        return self.n_spikes / self.hull_area

    @property
    def per_cluster(self):
        return 8 if self.pattern == "octagonal" else max(1, int(self.cluster_size))

    @property
    def n_clusters(self):
        if self.pattern == "uniform" or self.n_spikes <= 0:
            return 0
        return int(np.ceil(self.n_spikes / self.per_cluster))

    @property
    def local_density(self):
        """Spikes per m^2 INSIDE a cluster (equals the hull average for 'uniform')."""
        if self.pattern == "uniform":
            return self.density
        return self.per_cluster / (np.pi * self.cluster_radius ** 2)

    @property
    def coverage(self):
        """Fraction of the hull covered by cluster footprints (1.0 for 'uniform')."""
        if self.pattern == "uniform":
            return 1.0
        return float(min(1.0, self.n_clusters * np.pi * self.cluster_radius ** 2 / self.hull_area))

    @classmethod
    def from_density(cls, density, hull_area, **kw):
        """Build a config from spike density instead of a count."""
        return cls(n_spikes=int(round(density * hull_area)),
                   hull_area=hull_area, **kw)


def _shielding(cfg):
    """Crowding factor in (0, 1]: dense spikes shield each other."""
    local = max(cfg.local_density, cfg.density)       # never less crowded than the average
    footprint = local * cfg.thickness * cfg.length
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
    rho = RHO_SPIKE if cfg.rho is None else cfg.rho
    return spike_volume(cfg) * rho
