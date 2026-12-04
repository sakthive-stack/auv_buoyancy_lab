"""Assemble the self-contained HTML (engine + drawing + game + page) for Streamlit components."""
import json, pathlib
HERE = pathlib.Path(__file__).parent

def build_html(params, mode, data=None):
    t = (HERE / "lab.html").read_text(encoding="utf-8")
    t = t.replace("/*ENGINE*/", (HERE / "engine.js").read_text(encoding="utf-8"))
    t = t.replace("/*DRAW*/", (HERE / "draw.js").read_text(encoding="utf-8"))
    t = t.replace("/*GAME*/", (HERE / "game.js").read_text(encoding="utf-8"))
    t = t.replace("/*SCENE*/", (HERE / "scene.js").read_text(encoding="utf-8"))
    t = t.replace("/*PARAMS*/null", json.dumps(params))
    t = t.replace("/*DATA*/null", json.dumps(data))
    t = t.replace("/*MODE*/", mode)
    return t
