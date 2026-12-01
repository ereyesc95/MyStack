import sqlite3
from pathlib import Path

con = sqlite3.connect(Path(r"c:\Users\reyedu01\AI Projects\MyStack\data\mystack.db"))
con.row_factory = sqlite3.Row
print("collection_items total", con.execute("select count(*) n from collection_items").fetchone()["n"])
print("by user", [dict(r) for r in con.execute("select colUserID u, count(*) n from collection_items group by colUserID")])
print("sample", [dict(r) for r in con.execute("select colID, colUserID, colArtist, colTitle from collection_items limit 8")])
print(
    "hobby media",
    [
        dict(r)
        for r in con.execute(
            "select hbcID, hbcUserID, hbcName, hbcPreset, hbcMetaJson from hobby_collections "
            "where hbcPreset='media' or lower(hbcName) in ('records','merch','music')"
        )
    ],
)
print("merch_categories", [dict(r) for r in con.execute("select * from merch_categories")])
print("hobby_items on media cols")
for r in con.execute(
    "select h.hbiCollectionID, c.hbcName, count(*) n from hobby_items h "
    "join hobby_collections c on c.hbcID=h.hbiCollectionID "
    "group by h.hbiCollectionID, c.hbcName"
):
    print(dict(r))
