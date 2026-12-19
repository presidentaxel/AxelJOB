"""AXE-1577 : banc d'essai Gemini / Claude, mode à blanc et mesures (aucun appel réseau)."""

from __future__ import annotations

import json
import os

import pytest

from backend import config, db, llm
from backend.scripts import bench_llm as bench

CAS = json.loads(bench.CAS.read_text(encoding="utf-8"))
CV = CAS["cvs"][0]
OFFRE = CAS["offres"][0]


def test_dry_run_goes_through_llm_and_restores_everything(tmp_path, monkeypatch) -> None:
    monkeypatch.setenv("LLM_ADAPT", "anthropic:claude-opus-5-5")
    monkeypatch.setenv("ANTHROPIC_API_KEY", "cle-du-shell")
    before = (
        llm.ensure_budget,
        db.record_gemini_usage,
        llm._anthropic_client,
        config.gemini_client,
    )
    out = tmp_path / "resultats.md"

    assert (
        bench.main(["--a-blanc", "--limite", "4", "--cles", "/inexistant", "--out", str(out)]) == 0
    )

    texte = out.read_text(encoding="utf-8")
    assert "Mode à blanc" in texte
    for candidat in bench.CANDIDATS_DEFAUT:
        assert f"| {candidat} | 4 | 100 % | 100 % | 0 |" in texte
    assert "cv04:scan | gemini:" in texte  # le scan passe par l'usage vision
    assert before == (
        llm.ensure_budget,
        db.record_gemini_usage,
        llm._anthropic_client,
        config.gemini_client,
    )
    assert os.environ["LLM_ADAPT"] == "anthropic:claude-opus-5-5"
    assert os.environ["ANTHROPIC_API_KEY"] == "cle-du-shell"


def test_dataset_size_and_fictional_contacts() -> None:
    assert 20 <= len(CAS["paires"]) <= 30
    assert len(CAS["imports"]) == 10
    assert sum(i["mise_en_page"] == "scan" for i in CAS["imports"]) == 3
    assert all(cv["email"].endswith("@example.fr") for cv in CAS["cvs"])
    assert all(cv["telephone"].startswith("06 00 00") for cv in CAS["cvs"])


@pytest.mark.parametrize("cles", ["", "ANTHROPIC_API_KEY=\nGEMINI_API_KEY=''\n"])
def test_real_run_refuses_empty_keys(tmp_path, monkeypatch, cles) -> None:
    fichier = tmp_path / "bench.env"
    fichier.write_text(cles, encoding="utf-8")
    monkeypatch.setattr(llm, "_anthropic_client", lambda: pytest.fail("appel réseau"))
    assert bench.main(["--cles", str(fichier)]) == 2
    assert bench.main(["--cles", str(tmp_path / "absent.env")]) == 2


def test_keys_file_parsing(tmp_path) -> None:
    fichier = tmp_path / "bench.env"
    fichier.write_text(
        "# commentaire\nexport ANTHROPIC_API_KEY='a1'\nGEMINI_API_KEY=\"g1\"\nAUTRE=x\n",
        encoding="utf-8",
    )
    assert bench.charger_cles(fichier) == {"ANTHROPIC_API_KEY": "a1", "GEMINI_API_KEY": "g1"}


def test_faithful_adaptation_scores_clean() -> None:
    m = bench.mesurer_adaptation(CV, OFFRE, bench._reponse_fidele_adapt(CV, OFFRE))
    assert m["json_ok"] and m["ids_ok"] and m["a4_ok"]
    assert m["inventions"] == [] and m["ajouts_non_sources"] == []


def test_adaptation_catches_inventions_and_length() -> None:
    sortie = bench._reponse_fidele_adapt(CV, OFFRE)
    sortie["resume"] = "Titulaire d'un Master, j'ai augmenté l'audience de 45 % sur LinkedIn."
    sortie["experiences"] = sortie["experiences"][:1]
    sortie["experiences"][0]["bullet_points"] *= 4
    m = bench.mesurer_adaptation(CV, OFFRE, sortie)
    assert m["inventions"] == ["45", "master"]
    assert m["ajouts_non_sources"] == ["linkedin"]
    assert not m["ids_ok"] and not m["a4_ok"]


@pytest.mark.parametrize("sortie", [None, [], {"resume": "x"}, {"cv": "x"}])
def test_invalid_json_shapes(sortie) -> None:
    assert bench.mesurer_adaptation(CV, OFFRE, sortie) == {"json_ok": False}
    assert bench.mesurer_import(CV, sortie) == {"json_ok": False}


def test_import_catches_missing_fields_and_inventions() -> None:
    assert bench.mesurer_import(CV, {"cv": CV}) == {
        "json_ok": True,
        "champs": 1.0,
        "experiences_ok": True,
        "inventions": [],
    }
    faux = json.loads(json.dumps(CV))
    faux["email"] = ""
    faux["experiences"][0]["entreprise"] = "Agence Imaginaire"
    faux["experiences"][0]["date_debut"] = "2019"
    m = bench.mesurer_import(CV, {"cv": faux})
    assert m["champs"] < 1
    assert m["inventions"] == ["2019", "Agence Imaginaire"]


def test_scanned_pdf_has_no_text_but_columns_do() -> None:
    texte, image = bench._lire_pdf(bench.pdf_cv(CV, "scan"))
    assert texte == "" and image.startswith(b"\x89PNG")
    texte, image = bench._lire_pdf(bench.pdf_cv(CV, "colonnes"))
    assert image is None and CV["email"] in texte and "Brasserie des Quais" in texte


def test_verdict_against_gemini() -> None:
    base = {"inventions": 0, "champs": 1.0, "a4": 1.0, "mots_cles": 0.5}
    bon = {**base, "json": 1.0, "erreurs": 0}
    assert bench.pret(bon, base) == []
    mauvais = {**bon, "json": 0.9, "inventions": 2, "mots_cles": 0.3}
    assert bench.pret(mauvais, base) == [
        "JSON invalide ou erreur",
        "plus d'inventions que Gemini",
        "reprend moins de mots-clés",
    ]


def test_import_prompt_is_read_from_main_without_importing_it() -> None:
    assert bench.prompt_import().startswith("Tu es un expert en extraction de données de CV.")
