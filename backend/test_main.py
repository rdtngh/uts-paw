import pytest
from fastapi.testclient import TestClient
from sqlalchemy import delete
from sqlalchemy.orm import Session

from app.database import engine
from app.main import app
from app.models import Item

PREFIX = "[TEST] "
TIDAK_ADA = 999_999_999
KUNCI = {"id", "judul", "kategori", "kabupaten", "hargaTiket", "jamBuka"}

client = TestClient(app)


def hapus_data_test() -> None:
    with Session(engine) as db:
        db.execute(delete(Item).where(Item.judul.startswith(PREFIX)))
        db.commit()


@pytest.fixture(autouse=True)
def bersihkan():
    hapus_data_test()
    yield
    hapus_data_test()


def contoh(**ubah) -> dict:
    data = {
        "judul": PREFIX + "Air Terjun Uji",
        "kategori": "Alam",
        "kabupaten": "Tanggamus",
        "hargaTiket": 10000,
        "jamBuka": "08.00-16.00",
    }
    return data | ubah


@pytest.fixture
def item_baru() -> dict:
    res = client.post("/item", json=contoh())
    assert res.status_code == 201
    return res.json()


def test_daftar_kategori():
    res = client.get("/kategori")
    assert res.status_code == 200
    nama = {k["nama"] for k in res.json()}
    assert {"Alam", "Budaya", "Kuliner", "Pantai"} <= nama


def test_daftar_item_bentuk_sama_dengan_koleksi_json():
    res = client.get("/item")
    assert res.status_code == 200
    data = res.json()
    assert len(data) >= 12
    assert all(set(d) == KUNCI for d in data)
    assert all(isinstance(d["id"], str) and isinstance(d["hargaTiket"], int) for d in data)
    ids = [int(d["id"]) for d in data]
    assert ids == sorted(ids)


def test_daftar_item_filter_kategori():
    data = client.get("/item", params={"kategori": "Pantai"}).json()
    assert data and all(d["kategori"] == "Pantai" for d in data)


def test_daftar_item_pencarian_tidak_peka_huruf_besar():
    data = client.get("/item", params={"q": "PANTAI"}).json()
    assert data and all("pantai" in d["judul"].lower() for d in data)


def test_detail_item_200(item_baru):
    res = client.get(f"/item/{item_baru['id']}")
    assert res.status_code == 200
    assert res.json() == item_baru


def test_detail_item_404():
    res = client.get(f"/item/{TIDAK_ADA}")
    assert res.status_code == 404
    assert res.json()["detail"] == "Destinasi tidak ditemukan"


def test_tambah_item_201():
    res = client.post("/item", json=contoh())
    assert res.status_code == 201
    body = res.json()
    assert set(body) == KUNCI
    assert body | {"id": "x"} == contoh() | {"id": "x"}
    assert client.get(f"/item/{body['id']}").status_code == 200


def test_tambah_item_kategori_tidak_dikenal_422():
    res = client.post("/item", json=contoh(kategori="Gunung"))
    assert res.status_code == 422
    msg = res.json()["detail"][0]["msg"]
    assert "Gunung" in msg and "tidak dikenal" in msg


@pytest.mark.parametrize(
    "ubah",
    [
        {"judul": "ab"},
        {"kabupaten": "X"},
        {"hargaTiket": -1},
        {"jamBuka": "8-16"},
    ],
)
def test_tambah_item_data_tidak_valid_422(ubah):
    res = client.post("/item", json=contoh(**ubah))
    assert res.status_code == 422
    assert res.json()["detail"][0]["msg"]


def test_ubah_item_200(item_baru):
    baru = contoh(judul=PREFIX + "Diubah", kategori="Budaya", hargaTiket=0)
    res = client.put(f"/item/{item_baru['id']}", json=baru)
    assert res.status_code == 200
    assert res.json() == baru | {"id": item_baru["id"]}
    assert client.get(f"/item/{item_baru['id']}").json()["kategori"] == "Budaya"


def test_ubah_item_404():
    res = client.put(f"/item/{TIDAK_ADA}", json=contoh())
    assert res.status_code == 404
    assert res.json()["detail"] == "Destinasi tidak ditemukan"


def test_ubah_item_kategori_tidak_dikenal_422(item_baru):
    res = client.put(f"/item/{item_baru['id']}", json=contoh(kategori="Gunung"))
    assert res.status_code == 422
    assert client.get(f"/item/{item_baru['id']}").json()["kategori"] == "Alam"


def test_hapus_item_204(item_baru):
    res = client.delete(f"/item/{item_baru['id']}")
    assert res.status_code == 204
    assert res.content == b""
    assert client.get(f"/item/{item_baru['id']}").status_code == 404


def test_hapus_item_404():
    res = client.delete(f"/item/{TIDAK_ADA}")
    assert res.status_code == 404
    assert res.json()["detail"] == "Destinasi tidak ditemukan"


def test_cors_vite_dev():
    res = client.options(
        "/item",
        headers={"Origin": "http://localhost:5173", "Access-Control-Request-Method": "POST"},
    )
    assert res.headers["access-control-allow-origin"] == "http://localhost:5173"
