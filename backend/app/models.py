from datetime import datetime

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, Integer, String, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


class Kategori(Base):
    __tablename__ = "kategori"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    nama: Mapped[str] = mapped_column(String(50), unique=True, nullable=False)

    items: Mapped[list["Item"]] = relationship(back_populates="kategori")


class Item(Base):
    __tablename__ = "item"
    __table_args__ = (CheckConstraint("harga_tiket >= 0", name="item_harga_tiket_check"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    judul: Mapped[str] = mapped_column(String(120), nullable=False)
    kategori_id: Mapped[int] = mapped_column(
        ForeignKey("kategori.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    kabupaten: Mapped[str] = mapped_column(String(60), nullable=False)
    harga_tiket: Mapped[int] = mapped_column(Integer, nullable=False, default=0, server_default="0")
    jam_buka: Mapped[str] = mapped_column(String(20), nullable=False)
    dibuat: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

    kategori: Mapped[Kategori] = relationship(back_populates="items")
