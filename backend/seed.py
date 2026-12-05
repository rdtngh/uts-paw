import json
from pathlib import Path

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import engine
from app.models import Item, Kategori

KOLEKSI = Path(__file__).resolve().parent.parent / "app" / "public" / "data" / "koleksi.json"


def seed() -> None:
    data = json.loads(KOLEKSI.read_text(encoding="utf-8"))

    with Session(engine) as db:
        kategori = {k.nama: k for k in db.scalars(select(Kategori))}
        kategori_baru = 0
        for nama in sorted({d["kategori"] for d in data}):
            if nama not in kategori:
                kategori[nama] = Kategori(nama=nama)
                db.add(kategori[nama])
                kategori_baru += 1

        judul_ada = set(db.scalars(select(Item.judul)))
        item_baru = item_lewat = 0
        for d in data:
            if d["judul"] in judul_ada:
                item_lewat += 1
                continue
            db.add(
                Item(
                    judul=d["judul"],
                    kategori=kategori[d["kategori"]],
                    kabupaten=d["kabupaten"],
                    harga_tiket=d["hargaTiket"],
                    jam_buka=d["jamBuka"],
                )
            )
            judul_ada.add(d["judul"])
            item_baru += 1

        db.commit()

    print(f"Kategori: {kategori_baru} ditambah, {len(kategori) - kategori_baru} dilewati")
    print(f"Item    : {item_baru} ditambah, {item_lewat} dilewati")


if __name__ == "__main__":
    seed()
