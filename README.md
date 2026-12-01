# AUV Buoyancy Virtual Lab

Interactive thermodynamics virtual laboratory (AME 310): a gas-filled
piston-cylinder buoyancy engine for an underwater autonomous vehicle.

## Run locally
    python -m venv venv
    venv\Scripts\activate
    pip install -r requirements.txt
    streamlit run app.py

## Structure
- app.py: Streamlit interface (Free-Play and Mission modes)
- core/: thermodynamics, hydrostatics, spikes, gas model, dynamics, control, missions
- validation/: conservation and accuracy checks
- investigations.py: five investigations (figures saved to figures/)
