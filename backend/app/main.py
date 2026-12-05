from typing import Annotated

from fastapi import Depends, FastAPI, HTTPException, Response, status
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.ai import router as ai_router
from app.database import get_db
from app.models import Item, Kategori
from app.schemas import ItemIn, ItemOut, KategoriOut

app = FastAPI(title="API Destinasi Wisata Lampung")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://localhost:4173"],
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(ai_router)

Db = Annotated[Session, Depends(get_db)]


def ke_out(item: Item) -> ItemOut:
    return ItemOut(
        id=str(item.id),
        judul=item.judul,
        kategori=item.kategori.nama,
        kabupaten=item.kabupaten,
        harga_tiket=item.harga_tiket,
        jam_buka=item.jam_buka,
    )


def cari_item(db: Session, item_id: int) -> Item:
    item = db.get(Item, item_id, options=[joinedload(Item.kategori)])
    if item is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Destinasi tidak ditemukan")
    return item


def cari_kategori(db: Session, nama: str) -> Kategori:
    kategori = db.scalar(select(Kategori).where(Kategori.nama == nama))
    if kategori is None:
        pilihan = ", ".join(db.scalars(select(Kategori.nama).order_by(Kategori.nama)))
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_CONTENT,
            [
                {
                    "type": "kategori_tidak_dikenal",
                    "loc": ["body", "kategori"],
                    "msg": f"Kategori '{nama}' tidak dikenal. Pilih salah satu: {pilihan}",
                    "input": nama,
                }
            ],
        )
    return kategori


@app.get("/kategori", response_model=list[KategoriOut])
def daftar_kategori(db: Db):
    return db.scalars(select(Kategori).order_by(Kategori.id)).all()


@app.get("/item", response_model=list[ItemOut])
def daftar_item(db: Db, kategori: str | None = None, q: str | None = None):
    stmt = select(Item).join(Item.kategori).options(joinedload(Item.kategori)).order_by(Item.id)
    if kategori:
        stmt = stmt.where(Kategori.nama == kategori)
    if q:
        stmt = stmt.where(Item.judul.ilike(f"%{q}%"))
    return [ke_out(i) for i in db.scalars(stmt)]


@app.get("/item/{item_id}", response_model=ItemOut)
def detail_item(item_id: int, db: Db):
    return ke_out(cari_item(db, item_id))


@app.post("/item", response_model=ItemOut, status_code=status.HTTP_201_CREATED)
def tambah_item(data: ItemIn, db: Db):
    item = Item(
        judul=data.judul,
        kategori=cari_kategori(db, data.kategori),
        kabupaten=data.kabupaten,
        harga_tiket=data.harga_tiket,
        jam_buka=data.jam_buka,
    )
    db.add(item)
    db.commit()
    db.refresh(item)
    return ke_out(item)


@app.put("/item/{item_id}", response_model=ItemOut)
def ubah_item(item_id: int, data: ItemIn, db: Db):
    item = cari_item(db, item_id)
    item.judul = data.judul
    item.kategori = cari_kategori(db, data.kategori)
    item.kabupaten = data.kabupaten
    item.harga_tiket = data.harga_tiket
    item.jam_buka = data.jam_buka
    db.commit()
    db.refresh(item)
    return ke_out(item)


@app.delete("/item/{item_id}", status_code=status.HTTP_204_NO_CONTENT)
def hapus_item(item_id: int, db: Db):
    db.delete(cari_item(db, item_id))
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
