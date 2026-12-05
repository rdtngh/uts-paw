from pydantic import BaseModel, ConfigDict, Field
from pydantic.alias_generators import to_camel


class CamelModel(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)


class KategoriOut(CamelModel):
    id: int
    nama: str


class ItemIn(CamelModel):
    judul: str = Field(min_length=3, max_length=120)
    kategori: str = Field(min_length=1, max_length=50)
    kabupaten: str = Field(min_length=3, max_length=60)
    harga_tiket: int = Field(ge=0)
    jam_buka: str = Field(pattern=r"^\d{2}\.\d{2}-\d{2}\.\d{2}$")


class ItemOut(CamelModel):
    id: str
    judul: str
    kategori: str
    kabupaten: str
    harga_tiket: int
    jam_buka: str
