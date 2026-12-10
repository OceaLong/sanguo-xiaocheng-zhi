extends Button

const Palette=preload("res://campaign_theme.gd")
const WorldMap=preload("res://campaign_world.gd")
const SURVEY=preload("res://art/county-survey.webp")
# Bounds of the square orthographic terrain capture in world X/Z.
const SURVEY_ORIGIN:=Vector2(-25,-59)
const SURVEY_SIZE:=128.0
const OWNED:=Color("#44897e")
const ENEMY:=Color("#a96753")
const INSET:=7.0
var world:Dictionary={}
var by_id:Dictionary={}
var now:=0

func _ready() -> void:
	custom_minimum_size=Vector2(142,103)
	tooltip_text="打开全境形势"
	accessibility_name="全境形势图"
	add_theme_stylebox_override("normal",Palette.box(Palette.DEEP,Palette.EDGE,0,0))
	add_theme_stylebox_override("hover",Palette.box(Palette.SHELL,Palette.GOLD,0,0))

func present(data:Dictionary) -> void:
	world=data
	by_id.clear()
	for tile in world.get("tiles",[]):
		by_id[int(tile.id)]=tile
	update_time(int(world.get("now",0)))

func update_time(at:int) -> void:
	now=at
	queue_redraw()

func _center(tile:Dictionary,scale_xz:Vector2) -> Vector2:
	var xz:=Vector2(WorldMap.EASTING[int(tile.x)],WorldMap.NORTHING[int(tile.y)])
	return Vector2.ONE*INSET+(xz-SURVEY_ORIGIN)*scale_xz

func _draw() -> void:
	if by_id.is_empty():return
	var extent:=size-Vector2.ONE*INSET*2.0
	var scale_xz:=extent/SURVEY_SIZE
	draw_texture_rect(SURVEY,Rect2(Vector2.ONE*INSET,extent),false)
	for tile in by_id.values():
		var center:=_center(tile,scale_xz)
		if tile.owner in ["player","enemy"]:
			var fill:=OWNED if tile.owner=="player" else ENEMY
			var area:=WorldMap.tile_bounds(int(tile.x),int(tile.y))
			var region:=Rect2(Vector2.ONE*INSET+(area.position-SURVEY_ORIGIN)*scale_xz,area.size*scale_xz)
			draw_rect(region,Color(fill,.48))
			draw_rect(region,fill.lightened(.23),false,1.)
		if tile.kind=="city":
			var capital:bool=int(tile.id) in [int(world.home),int(world.enemyHome)]
			var radius:=4.3 if capital else 2.9
			draw_colored_polygon(PackedVector2Array([center+Vector2.UP*radius,center+Vector2.RIGHT*radius,center+Vector2.DOWN*radius,center+Vector2.LEFT*radius]),Palette.GOLD if capital else Palette.TEXT)
	var home:Dictionary=by_id[int(world.home)]
	for army in world.get("armies",[]):
		var job=army.get("busy")
		if job is Dictionary and job.get("tile")!=null and by_id.has(int(job.tile)) and int(job.tile)!=int(world.home):
			_route(home,by_id[int(job.tile)],job,scale_xz,Palette.TEXT)
	var inbound=world.get("invasion")
	if inbound is Dictionary and by_id.has(int(inbound.from)) and by_id.has(int(inbound.tile)):
		_route(by_id[int(inbound.from)],by_id[int(inbound.tile)],inbound,scale_xz,Color("#ffc399"))

func _route(origin:Dictionary,destination:Dictionary,order:Dictionary,scale_xz:Vector2,tint:Color) -> void:
	var a:=_center(origin,scale_xz)
	var b:=_center(destination,scale_xz)
	draw_line(a,b,tint,1.5,true)
	if order.has("started") and int(order.at)>int(order.started):
		var t:=clampf(float(now-int(order.started))/float(int(order.at)-int(order.started)),0,1)
		draw_circle(a.lerp(b,t),2.8,tint,true,-1,true)
