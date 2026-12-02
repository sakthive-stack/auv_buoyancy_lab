"""Vehicle hull geometry, mass, and baseline drag.

Three hull shapes, all with the SAME displaced volume as a sphere of the given diameter,
so the neutral-buoyancy mass is identical and only the drag changes:
  sphere  : Cd = 0.47 on the frontal area
  capsule : compact capsule (L/D = 2) moving along its axis (vertical), Cd = 0.30
  torpedo : long torpedo (L/D = 6) lying HORIZONTAL, so vertical motion is cross-flow, Cd = 0.90
Drag coefficients are engineering approximations (see report, Modeling Assumptions).
"""
import math
from dataclasses import dataclass

# shape: (length/diameter, drag coefficient, added-mass coefficient, axial?)
SHAPES = {
    "sphere": (1.0, 0.47, 0.50, True),
    "capsule": (2.0, 0.30, 0.25, True),
    "torpedo": (6.0, 0.90, 0.90, False),
}


@dataclass
class Vehicle:
    diameter: float = 0.073      # m  (diameter of the equal-volume sphere)
    mass: float = 0.200          # kg
    shape: str = "sphere"
    cd_added_mass: float = 0.5   # kept for backward compatibility (sphere value)

    # ---- derived geometry
    @property
    def _lam(self):
        return SHAPES[self.shape][0]

    @property
    def radius(self):
        """Hull cross-section radius r (m)."""
        R = self.diameter / 2.0
        lam = self._lam
        return R * ((4.0 / 3.0) / (2.0 * lam - 2.0 / 3.0)) ** (1.0 / 3.0)

    @property
    def length(self):
        return 2.0 * self.radius * self._lam

    @property
    def hull_volume(self):       # m^3, equal to the sphere volume by construction
        return 4.0 / 3.0 * math.pi * (self.diameter / 2.0) ** 3

    @property
    def hull_area(self):         # m^2, wetted surface
        return 4.0 * math.pi * self.radius ** 2 * self._lam

    @property
    def frontal_area(self):      # m^2, projected area normal to vertical motion
        r, lam = self.radius, self._lam
        if SHAPES[self.shape][3]:
            return math.pi * r ** 2
        return 4.0 * r ** 2 * (lam - 1.0) + math.pi * r ** 2

    @property
    def cd_smooth(self):
        return SHAPES[self.shape][1]

    @property
    def mean_density(self):      # kg/m^3
        return self.mass / self.hull_volume

    def added_mass(self, rho_water):
        return SHAPES[self.shape][2] * rho_water * self.hull_volume


if __name__ == "__main__":
    for s in SHAPES:
        v = Vehicle(shape=s)
        print(f"{s:8s} r={v.radius*1000:5.1f} mm  L={v.length*1000:6.1f} mm  "
              f"hull area={v.hull_area:.5f} m^2  frontal={v.frontal_area:.5f} m^2  "
              f"CdA={v.cd_smooth*v.frontal_area:.6f}  vol={v.hull_volume*1e6:.1f} cm^3  "
              f"density={v.mean_density:.0f}")
