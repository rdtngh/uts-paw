"""Test fitur AI saran kategori. tanya_llm selalu di-monkeypatch: tidak ada panggilan ke model sungguhan.

Daftar kategori tetap diambil dari database (Alam, Budaya, Kuliner, Pantai dari seed).
"""
import json

import httpx
import pytest
from fastapi.testclient import TestClient

from app import ai
from app.main import app

client = TestClient(app)
URL = "/ai/saran-kategori"


@pytest.fixture
def llm_palsu(monkeypatch):
    monkeypatch.setattr(ai, "LLM_MODE", "sungguhan")
    panggilan = []

    def pasang(balasan=None, galat=None):
        async def palsu(sistem: str, isi: str) -> str:
            panggilan.append((sistem, isi))
            if galat:
                raise galat
            return balasan

        monkeypatch.setattr(ai, "tanya_llm", palsu)
        return panggilan

    return pasang


@pytest.fixture
def tiruan_cepat(monkeypatch):
    monkeypatch.setattr(ai, "LLM_MODE", "tiruan")
    monkeypatch.setattr(ai, "JEDA_TIRUAN", 0)


def test_saran_valid_200_dan_kategori_dari_db_masuk_prompt(llm_palsu):
    panggilan = llm_palsu(json.dumps({"kategori": "Pantai", "alasan": "Judul memuat kata pantai.", "keyakinan": 0.95}))
    res = client.post(URL, json={"judul": "Pantai Gigi Hiu", "kabupaten": "Tanggamus"})
    assert res.status_code == 200
    assert res.json() == {"kategori": "Pantai", "alasan": "Judul memuat kata pantai.", "keyakinan": 0.95, "yakin": True}
    sistem, isi = panggilan[0]
    for nama in ["Alam", "Budaya", "Kuliner", "Pantai"]:  # daftar diambil dari tabel kategori
        assert f'"{nama}"' in sistem
    assert "<destinasi>" in isi and "Pantai Gigi Hiu" in isi


def test_huruf_kecil_dinormalkan_ke_nama_di_db(llm_palsu):
    llm_palsu(json.dumps({"kategori": "budaya", "alasan": "Tugu adalah monumen.", "keyakinan": 0.8}))
    res = client.post(URL, json={"judul": "Tugu Adipura"})
    assert res.status_code == 200
    assert res.json()["kategori"] == "Budaya"


def test_keyakinan_rendah_tetap_200_dengan_yakin_false(llm_palsu):
    llm_palsu(json.dumps({"kategori": "Alam", "alasan": "Mungkin bukit, tapi ambigu.", "keyakinan": 0.4}))
    res = client.post(URL, json={"judul": "Bukit Pangonan"})
    assert res.status_code == 200
    assert res.json()["yakin"] is False
    assert res.json()["kategori"] == "Alam"


def test_kategori_asing_502(llm_palsu):
    llm_palsu(json.dumps({"kategori": "Belanja", "alasan": "Ada toko.", "keyakinan": 0.9}))
    res = client.post(URL, json={"judul": "Pasar Bawah"})
    assert res.status_code == 502
    assert res.json()["detail"] == "Model AI tidak memberi saran kategori yang valid"


def test_bukan_json_502(llm_palsu):
    llm_palsu("Menurut saya ini adalah pantai yang indah.")
    res = client.post(URL, json={"judul": "Pantai Gigi Hiu"})
    assert res.status_code == 502


def test_keyakinan_di_luar_0_1_502(llm_palsu):
    llm_palsu(json.dumps({"kategori": "Pantai", "alasan": "Pantai.", "keyakinan": 95}))
    res = client.post(URL, json={"judul": "Pantai Gigi Hiu"})
    assert res.status_code == 502


def test_alasan_terlalu_panjang_502(llm_palsu):
    llm_palsu(json.dumps({"kategori": "Pantai", "alasan": "x" * 201, "keyakinan": 0.9}))
    res = client.post(URL, json={"judul": "Pantai Gigi Hiu"})
    assert res.status_code == 502


def test_layanan_ai_mati_502(llm_palsu):
    llm_palsu(galat=httpx.ConnectError("Connection refused"))
    res = client.post(URL, json={"judul": "Pantai Gigi Hiu"})
    assert res.status_code == 502
    assert res.json()["detail"] == "Layanan AI tidak dapat dihubungi"


def test_judul_pendek_422(llm_palsu):
    panggilan = llm_palsu(json.dumps({"kategori": "Pantai", "alasan": "-", "keyakinan": 1}))
    res = client.post(URL, json={"judul": "ab"})
    assert res.status_code == 422
    assert res.json()["detail"][0]["loc"] == ["body", "judul"]
    assert panggilan == []  # model tidak dipanggil sama sekali


def test_judul_terlalu_panjang_422(llm_palsu):
    llm_palsu("{}")
    res = client.post(URL, json={"judul": "a" * 121})
    assert res.status_code == 422


@pytest.mark.parametrize(
    "judul, kategori",
    [
        ("Pantai Gigi Hiu", "Pantai"),
        ("Teluk Kiluan", "Pantai"),
        ("Tugu Adipura", "Budaya"),
        ("Museum Lampung", "Budaya"),
        ("Kopi Lampung Rumah Kopi", "Kuliner"),
        ("Bukit Pangonan", "Alam"),
    ],
)
def test_mode_tiruan_kata_kunci(tiruan_cepat, judul, kategori):
    res = client.post(URL, json={"judul": judul})
    assert res.status_code == 200
    assert res.json()["kategori"] == kategori
    assert res.json()["yakin"] is True


def test_mode_tiruan_tanpa_kata_kunci_kurang_yakin(tiruan_cepat):
    res = client.post(URL, json={"judul": "Xyz Abc"})
    assert res.status_code == 200
    assert res.json()["yakin"] is False
