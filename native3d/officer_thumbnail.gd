extends RefCounted

const Index=preload("res://campaign_face_index.gd")
const SHEET=preload("res://art/atelier/officer-thumbnails.webp")
const CELL:=144
const COLUMNS:=10
static var thumbnails:Dictionary={}

static func for_id(id:String) -> Texture2D:
	if not thumbnails.has(id):
		if id!="shendu" and not Index.FACES.has(id):
			return null
		var slot:=Index.FACES.size() if id=="shendu" else int(Index.FACES[id][0])
		var tile:=AtlasTexture.new()
		tile.atlas=SHEET
		tile.region=Rect2((slot%COLUMNS)*CELL,(slot/COLUMNS)*CELL,CELL,CELL)
		tile.filter_clip=true
		thumbnails[id]=tile
	return thumbnails[id]
