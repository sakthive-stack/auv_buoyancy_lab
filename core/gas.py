"""Closed gas charge inside the piston-cylinder (fixed mass, ideal gas)."""
from dataclasses import dataclass
from core import thermo as th


@dataclass
class GasConfig:
    P0: float = 101_325.0     # Pa, gas pressure when piston is at dV = 0
    V0: float = 60e-6         # m^3, gas volume when piston is at dV = 0
    T0: float = 293.15        # K, initial gas temperature
    Tw: float = 293.15        # K, surrounding water temperature
    UA: float = 0.05          # W/K, heat-transfer conductance (0 = adiabatic)
    p_fric: float = 0.0       # Pa, piston friction expressed as a pressure (force / area)

    @property
    def mass(self):
        return th.gas_mass(self.P0, self.V0, self.T0)
