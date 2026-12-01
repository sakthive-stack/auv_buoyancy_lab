"""Hydrostatic pressure and buoyancy (seawater, constant density)."""

RHO_SW = 1025.0      # kg/m^3
G = 9.81             # m/s^2
P_ATM = 101_325.0    # Pa


def ambient_pressure(z):
    """Absolute pressure (Pa) at depth z (m, positive down)."""
    return P_ATM + RHO_SW * G * z


def buoyancy_force(v_displaced):
    """Upward buoyant force (N) for a displaced volume (m^3)."""
    return RHO_SW * G * v_displaced


def neutral_volume(vehicle_mass):
    """Displaced volume (m^3) where buoyancy equals weight."""
    return vehicle_mass / RHO_SW
