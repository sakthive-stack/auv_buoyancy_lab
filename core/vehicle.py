"""Vehicle hull geometry, mass, and baseline drag (sphere)."""
import math
from dataclasses import dataclass


@dataclass
class Vehicle:
    diameter: float = 0.073      # m  <-- MEASURE YOURS (Sphero BOLT ~ 73 mm)
    mass: float = 0.200          # kg <-- WEIGH YOURS (BOLT ~ 200 g)
    cd_smooth: float = 0.47      # smooth sphere
    cd_added_mass: float = 0.5   # added-mass coefficient for a sphere

    @property
    def radius(self):
        return self.diameter / 2.0

    @property
    def hull_area(self):         # m^2, wetted surface
        return 4.0 * math.pi * self.radius**2

    @property
    def frontal_area(self):      # m^2
        return math.pi * self.radius**2

    @property
    def hull_volume(self):       # m^3
        return 4.0 / 3.0 * math.pi * self.radius**3

    @property
    def mean_density(self):      # kg/m^3
        return self.mass / self.hull_volume

    def added_mass(self, rho_water):
        return self.cd_added_mass * rho_water * self.hull_volume


if __name__ == "__main__":
    v = Vehicle()
    print(f"hull area     = {v.hull_area:.5f} m^2")
    print(f"frontal area  = {v.frontal_area:.5f} m^2")
    print(f"volume        = {v.hull_volume*1e6:.1f} cm^3")
    print(f"mean density  = {v.mean_density:.0f} kg/m^3")
