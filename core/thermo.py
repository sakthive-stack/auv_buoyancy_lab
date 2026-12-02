"""Ideal-gas, polytropic process, boundary work, and first-law helpers."""
import numpy as np

R_GAS = 287.0     # J/(kg K), air
CV = 717.5        # J/(kg K)  (so that gamma = (cv + R)/cv = 1.4)
GAMMA = 1.4


def gas_mass(P, V, T, R=R_GAS):
    return P * V / (R * T)


def polytropic_state(P1, V1, T1, P2, n):
    """New volume and temperature for P V^n = const, going from P1 to P2."""
    V2 = V1 * (P1 / P2) ** (1.0 / n)
    T2 = T1 * (P2 / P1) ** ((n - 1.0) / n)
    return V2, T2


def boundary_work(P1, V1, P2, V2, n):
    """Work done BY the gas (J). Negative means compression."""
    if abs(n - 1.0) < 1e-9:
        return P1 * V1 * np.log(V2 / V1)
    return (P2 * V2 - P1 * V1) / (1.0 - n)


def delta_U(m, T1, T2, cv=CV):
    return m * cv * (T2 - T1)


def heat_transfer(m, T1, T2, W_by_gas, cv=CV):
    """First law for a closed system: Q = dU + W_by_gas."""
    return delta_U(m, T1, T2, cv) + W_by_gas
